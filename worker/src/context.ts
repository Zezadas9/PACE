/**
 * O contexto, resumido para o modelo.
 *
 * Não se envia o contexto em bruto por três razões, todas práticas: custa
 * tokens a sério, enche a janela com identificadores que não dizem nada, e
 * manda para fora mais do que é preciso para responder. O que sai daqui é um
 * resumo legível, com limites em tudo, feito só dos campos que o assistente
 * usa mesmo.
 *
 * O que não vier autorizado chega aqui vazio — o filtro de consentimento
 * acontece no cliente, antes do pedido — e um campo vazio vira uma linha a
 * dizer que não há dados, para o modelo poder ser honesto em vez de inventar.
 */

import type { CoachContextInput } from './schema';

const MAX_LINES_PER_SECTION = 8;
/** Os treinos e os hábitos vão todos: a pessoa pode pedir para tirar qualquer um. */
const MAX_ITEMS = 30;
/** Duas semanas chegam para "na próxima segunda" e para o começo de um plano. */
const DAYS_AHEAD = 14;
const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
/** Uma semana de refeições. Mais do que isto é histórico, e está nos totais. */
const MAX_MEALS = 40;
const MAX_FOODS_PER_MEAL = 25;

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function bool(value: unknown): boolean {
  return value === true;
}

function field(record: unknown, key: string): unknown {
  return record && typeof record === 'object' ? (record as Record<string, unknown>)[key] : undefined;
}

/** Ordena por data descendente e corta: o recente é o que informa. */
function recent<T>(items: T[], dateOf: (item: T) => string | null, limit: number): T[] {
  return items
    .filter((item) => dateOf(item) != null)
    .sort((a, b) => (dateOf(b) ?? '').localeCompare(dateOf(a) ?? ''))
    .slice(0, limit);
}

/**
 * Hoje e os dias a seguir, cada um com o seu dia da semana.
 *
 * Só com a data, o modelo fazia as contas de cabeça e errava: marcava "segunda,
 * 5 de janeiro" num ano em que é terça.
 */
function calendar(today: string): string {
  const start = Date.parse(`${today}T12:00:00Z`);
  const day = (ahead: number): string => {
    const date = new Date(start + ahead * 86_400_000);
    return `${WEEKDAYS[date.getUTCDay()]} ${date.toISOString().slice(0, 10)}`;
  };
  if (Number.isNaN(start)) return `Data de hoje: ${today}.`;
  return `Data de hoje: ${day(0)}.\nOs dias a seguir: ${
    Array.from({ length: DAYS_AHEAD }, (_, index) => day(index + 1)).join(', ')}.`;
}

function section(title: string, lines: string[], max = MAX_LINES_PER_SECTION): string {
  if (lines.length === 0) return `${title}: sem dados.`;
  return `${title}:\n${lines.slice(0, max).map((line) => `- ${line}`).join('\n')}`;
}

const MEALS: Record<string, string> = {
  breakfast: 'pequeno-almoço', lunch: 'almoço', dinner: 'jantar', snack: 'snack', supper: 'ceia',
};

const UNITS: Record<string, [string, string]> = {
  g: ['g', 'g'], ml: ['ml', 'ml'], unit: ['unidade', 'unidades'], portion: ['porção', 'porções'],
};

/** Texto escrito pela pessoa: numa linha só, para não se fazer passar por outra. */
function line(value: unknown, max: number): string | null {
  return str(value)?.replace(/\s+/g, ' ').slice(0, max) ?? null;
}

/** "Iogurte grego (Marca X), 1 porção: 120 kcal, 10 g proteína, …". */
function foodLine(item: unknown): string {
  const quantity = num(field(item, 'quantity'));
  const unit = UNITS[str(field(item, 'unit')) ?? ''];
  const brand = line(field(item, 'brand'), 60);
  const amount = quantity != null && unit
    ? `, ${Math.round(quantity * 100) / 100} ${unit[quantity === 1 ? 0 : 1]}` : '';
  const values = ([
    ['kcal', 'kcal'], ['protein', 'g proteína'], ['carbs', 'g hidratos'],
    ['fat', 'g gordura'], ['fiber', 'g fibra'],
  ] as const).flatMap(([key, label]) => {
    const found = num(field(item, key));
    return found == null ? [] : [`${Math.round(found * 10) / 10} ${label}`];
  });
  const known = values.length === 0
    ? 'sem valores nutricionais'
    : `${values.join(', ')}${bool(field(item, 'estimated')) ? ' (valores estimados)' : ''}`;
  return `${line(field(item, 'name'), 80) ?? 'Alimento'}${brand ? ` (${brand})` : ''}${amount}: ${known}`;
}

function mealLine(meal: Record<string, unknown> & { items: unknown[] }): string {
  const time = str(field(meal, 'time'));
  const notes = line(field(meal, 'notes'), 160);
  const more = meal.items.length - MAX_FOODS_PER_MEAL;
  return `${str(field(meal, 'date'))}${time ? ` às ${time}` : ''}, `
    + `${MEALS[str(field(meal, 'type')) ?? ''] ?? 'refeição'}: `
    + `${meal.items.slice(0, MAX_FOODS_PER_MEAL).map(foodLine).join('; ')}`
    + `${more > 0 ? `; e mais ${more} alimentos` : ''}${notes ? `. Nota: ${notes}` : ''}`;
}

export function summarizeContext(context: CoachContextInput): string {
  const parts: string[] = [calendar(context.today)];

  const profile = context.profile;
  parts.push(profile
    ? `Perfil: ${[
      profile.ageYears != null ? `${profile.ageYears} anos` : null,
      profile.gender && profile.gender !== 'undisclosed' ? profile.gender : null,
      profile.heightCm != null ? `${profile.heightCm} cm` : null,
      profile.weightKg != null ? `${profile.weightKg} kg` : null,
    ].filter(Boolean).join(', ') || 'sem dados'}.`
    : 'Perfil: não autorizado ou por preencher.');

  parts.push(section('Objetivos', context.goals
    .filter((goal) => bool(field(goal, 'active')))
    .map((goal) => str(field(goal, 'label')) ?? str(field(goal, 'type')) ?? '')
    .filter((label) => label !== '')));

  const exerciseNames = new Map<string, string>();
  for (const exercise of context.exercises) {
    const id = str(field(exercise, 'id'));
    const name = str(field(exercise, 'name'));
    if (id && name) exerciseNames.set(id, name);
  }

  const weekdayNames = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  parts.push(section('Planos de treino', context.workouts
    .filter((workout) => !bool(field(workout, 'archived')))
    .map((workout) => {
      const blocks = field(workout, 'blocks');
      const list = Array.isArray(blocks) ? blocks : [];
      const days = field(workout, 'weekdays');
      const dayLabels = Array.isArray(days)
        ? days.map((day) => weekdayNames[Number(day)] ?? '').filter(Boolean).join(', ')
        : '';
      const names = list
        .map((block) => exerciseNames.get(str(field(block, 'exerciseId')) ?? '') ?? null)
        .filter((name): name is string => name != null)
        .slice(0, 6);
      return `${str(field(workout, 'title')) ?? 'Plano'} (${str(field(workout, 'type')) ?? 'treino'}`
        + `${dayLabels ? `, ${dayLabels}` : ''}): ${list.length} blocos`
        + `${names.length > 0 ? ` — ${names.join(', ')}` : ''}`;
    }), MAX_ITEMS));

  parts.push(section('Sessões de treino recentes', recent(
    context.sessions.filter((session) => bool(field(session, 'completed'))),
    (session) => str(field(session, 'date')),
    6,
  ).map((session) => {
    const duration = num(field(session, 'durationSec'));
    const rpe = num(field(session, 'perceivedEffort'));
    return `${str(field(session, 'date'))}: `
      + `${duration != null ? `${Math.round(duration / 60)} min` : 'duração por registar'}`
      + `${rpe != null ? `, RPE ${rpe}` : ', sem RPE'}`
      + `${str(field(session, 'difficulty')) ? `, ${str(field(session, 'difficulty'))}` : ''}`;
  })));

  parts.push(section('Atividades recentes', recent(
    context.activities.filter((activity) => field(activity, 'endedAt') != null),
    (activity) => str(field(activity, 'date')),
    6,
  ).map((activity) => {
    const distance = num(field(activity, 'distanceM'));
    const duration = num(field(activity, 'durationSec'));
    return `${str(field(activity, 'date'))}: ${str(field(activity, 'type')) ?? 'atividade'}`
      + `${distance != null ? `, ${(distance / 1000).toFixed(1)} km` : ''}`
      + `${duration != null ? `, ${Math.round(duration / 60)} min` : ''}`;
  })));

  parts.push(section('Hábitos', context.habits
    .filter((habit) => !bool(field(habit, 'archived')))
    .map((habit) => `${str(field(habit, 'title')) ?? 'Hábito'}`
      + ` (${str(field(habit, 'frequency')) ?? 'diário'}`
      + `${bool(field(habit, 'essential')) ? ', essencial' : ''})`), MAX_ITEMS));

  const nights = recent(context.sleep, (night) => str(field(night, 'date')), 7);
  parts.push(section('Sono, por noite (escrito à mão, não é uma medição)', nights.map((night) => {
    const minutes = num(field(night, 'durationMin'));
    const bed = str(field(night, 'bedtime'));
    const wake = str(field(night, 'wakeTime'));
    const quality = num(field(night, 'quality'));
    const awakenings = num(field(night, 'awakenings'));
    return `${str(field(night, 'date'))}: `
      + `${minutes != null ? `${Math.floor(minutes / 60)} h ${Math.round(minutes % 60)} min` : 'duração por registar'}`
      + `${bed && wake ? ` (das ${bed} às ${wake})` : ''}`
      + `${quality != null ? `, qualidade ${quality} de 5` : ''}`
      + `${awakenings ? `, acordou ${awakenings} vezes` : ''}`;
  })));

  // Alimentação: os totais chegam já somados. O cálculo honesto — com o que é
  // desconhecido em vez de zero — vive no domínio da aplicação, e não se
  // duplica aqui nem se deixa ao modelo.
  const mealDays = new Set(context.meals.map((meal) => str(field(meal, 'date'))).filter(Boolean));
  const waterToday = context.water
    .filter((entry) => str(field(entry, 'date')) === context.today)
    .reduce((sum, entry) => sum + (num(field(entry, 'ml')) ?? 0), 0);
  parts.push(context.meals.length === 0
    ? 'Alimentação: sem registos.'
    : `Alimentação: ${context.meals.length} refeições registadas em ${mealDays.size} dias; `
      + `água hoje: ${waterToday} ml.`);

  const digest = context.nutrition;
  if (digest && digest.days.length > 0) {
    parts.push(section(
      'Alimentação por dia (hoje ainda pode ir a meio; um valor desconhecido não é zero)',
      digest.days.map((day) => {
        const amount = (key: string, unit: string): string => {
          const found = num(field(day, key));
          return `${found == null ? 'desconhecido' : Math.round(found)} ${unit}`;
        };
        const missing = num(field(day, 'unknownItems')) ?? 0;
        return `${str(field(day, 'date'))}: ${amount('kcal', 'kcal')}, `
          + `${amount('protein', 'g proteína')}, ${amount('carbs', 'g hidratos')}, `
          + `${amount('fat', 'g gordura')}, ${amount('fiber', 'g fibra')}`
          + `${missing > 0 ? ` (falta o valor de ${missing} alimentos: o total real é maior)` : ''}`;
      }),
    ));
  }
  // Sem o nome do que se comeu, "este snack é saudável?" não tinha resposta.
  if (digest && digest.meals.length > 0) {
    parts.push(`O que a pessoa comeu (a primeira é a última refeição registada):\n${digest.meals
      .slice(0, MAX_MEALS)
      .map((meal) => `- ${mealLine(meal)}`)
      .join('\n')}`);
  }
  if (digest && digest.targets.length > 0) {
    const units: Record<string, string> = {
      calories: 'kcal', protein: 'g de proteína', carbs: 'g de hidratos',
      fat: 'g de gordura', fiber: 'g de fibra', water: 'ml de água',
    };
    parts.push(`Metas diárias que a pessoa definiu: ${digest.targets
      .map((goal) => {
        const target = num(field(goal, 'target'));
        const unit = units[str(field(goal, 'metric')) ?? ''];
        return target != null && unit ? `${target} ${unit}` : null;
      })
      .filter(Boolean)
      .join(', ')}.`);
  }

  const plan = context.runPlan;
  if (plan) {
    const sessions = field(plan, 'sessions');
    const list = Array.isArray(sessions) ? sessions : [];
    const next = list.find((session) => str(field(session, 'status')) === 'planned');
    const goalM = num(field(plan, 'goalDistanceM'));
    parts.push(`Plano de corrida: ${str(field(plan, 'title')) ?? 'plano'}`
      + `${goalM != null ? `, meta ${(goalM / 1000).toFixed(0)} km` : ''}`
      + `, ${list.filter((s) => str(field(s, 'status')) === 'done').length}/${list.length} sessões feitas`
      + `${next ? `; próxima a ${str(field(next, 'date'))}` : ''}.`);
  } else {
    parts.push('Plano de corrida: nenhum ativo.');
  }

  return parts.join('\n\n');
}
