/**
 * O dia, em cinco blocos.
 *
 * Treino, refeições, água, movimento e sono, cada um com a sua cor e os números
 * de hoje. Tocar no bloco abre a área; o botão regista logo ali. O que não foi
 * registado diz-se por palavras, e nunca com um zero.
 */

import type { CSSProperties, ReactElement, ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import * as format from '../../core/utils/format';
import { durationOf } from '../../domain/sleep';
import { workoutFacts, workoutKind } from '../../domain/sport';
import type { TodayModel } from '../../services/dashboard';
import { overview } from '../../services/sleep';
import { useApp } from '../../app/providers/appContext';
import { BrandIcon, type BrandIconName } from '../../ui/BrandIcon';
import { Icon } from '../../ui/Icon';
import { t } from '../../i18n';

type Workout = NonNullable<TodayModel['workout']>;

export function DayTiles({ model, onOpenWorkout, onLogWorkout, onDrink }: {
  model: TodayModel;
  onOpenWorkout: (workout: Workout) => void;
  /** Dar um treino por feito: o de hoje, ou outro qualquer. */
  onLogWorkout: (workout?: Workout['workout']) => void;
  onDrink: () => void;
}): ReactElement {
  const { repos } = useApp();
  const navigate = useNavigate();

  return (
    <section className="day-tiles" aria-label={t('O teu dia')}>
      <WorkoutTile workout={model.workout} onOpen={onOpenWorkout} onLog={onLogWorkout} />
      <Tile
        tone="green" art="refeicoes" name={t('Refeições')} {...food(model)}
        onOpen={() => navigate('/alimentacao')}
        add={{
          label: t('Juntar uma refeição'),
          onClick: () => navigate('/alimentacao', { state: { registar: true } }),
        }}
      />
      <Tile
        tone="blue" art="hidratacao" name={t('Água')} {...water(model)} fills
        onOpen={() => navigate('/alimentacao')}
        add={{ label: t('Juntar 250 ml de água'), onClick: onDrink }}
      />
      <Tile
        tone="teal" art="corrida" name={t('Movimento')} {...movement(model)}
        onOpen={() => navigate('/atividade')}
        add={{ label: t('Preparar uma corrida'), onClick: () => navigate('/atividade/preparar/run') }}
      />
      <Tile
        tone="violet" art="sono" name={t('Sono')} {...sleep(overview(repos, model.date))}
        onOpen={() => navigate('/sono')}
      />
    </section>
  );
}

interface Reading {
  value: string;
  unit?: string;
  sub: string;
  /** De 0 a 1, e só quando há uma meta. */
  ratio?: number | null;
}

/** A meta diária de uma coisa, se a pessoa a definiu. */
const goalOf = (model: TodayModel, metric: string) => model.nutritionGoals
  .find((item) => item.goal.metric === metric && item.goal.period === 'day') ?? null;

function food(model: TodayModel): Reading {
  const view = model.nutrition;
  if (!view || view.mealCount === 0) return { value: t('O que comeste?'), sub: t('Ainda sem refeições') };
  const kcal = view.totals.values.kcal;
  const meals = view.mealCount === 1 ? t('1 refeição') : t('{0} refeições', view.mealCount);
  if (kcal === null) return { value: meals, sub: t('Sem calorias conhecidas') };
  const goal = goalOf(model, 'calories');
  // Há alimentos sem valor: o total verdadeiro é maior do que este.
  const least = view.totals.unknown.kcal > 0 ? t('ou mais, ') : '';
  return {
    value: format.number(Math.round(kcal), 0),
    unit: 'kcal',
    sub: `${least}${goal ? t('de {0}', format.number(goal.target, 0)) : meals}`,
    ratio: goal?.ratio ?? null,
  };
}

function water(model: TodayModel): Reading {
  const ml = model.nutrition?.waterMl ?? 0;
  const goal = goalOf(model, 'water');
  const target = goal ? t('de {0} ml', format.number(goal.target, 0)) : null;
  if (ml === 0) return { value: t('Um copo?'), sub: goal ? t('A meta são {0} ml', format.number(goal.target, 0)) : t('São 250 ml') };
  return { value: format.number(ml, 0), unit: 'ml', sub: target ?? t('hoje'), ratio: goal?.ratio ?? null };
}

function movement(model: TodayModel): Reading {
  const done = model.activity;
  if (!done) return { value: t('Vais correr?'), sub: t('Ou caminhar, ou pedalar') };
  const time = format.duration(done.durationSec);
  if (done.distanceM <= 0) return { value: time, sub: t('hoje') };
  const [value = '', unit] = format.distance(done.distanceM, model.preferences.distanceUnit).split(' ');
  return { value, unit, sub: t('em {0}', time) };
}

function sleep({ today, week }: ReturnType<typeof overview>): Reading {
  const minutes = today ? durationOf(today) : null;
  if (!today) return { value: t('Como dormiste?'), sub: t('Regista a noite') };
  if (minutes === null) return { value: t('Noite registada'), sub: t('Sem as horas') };
  return {
    value: format.duration(minutes * 60),
    sub: week.averageMin === null ? t('esta noite') : t('média de {0}', format.duration(week.averageMin * 60)),
  };
}

function Tile({ tone, art, name, value, unit, sub, ratio, fills = false, onOpen, add }: Reading & {
  tone: string;
  art: BrandIconName;
  name: string;
  /** Enche o bloco de baixo para cima, em vez de uma barra. */
  fills?: boolean;
  onOpen: () => void;
  add?: { label: string; onClick: () => void };
}): ReactElement {
  const percent = ratio == null ? null : `${Math.round(Math.min(1, Math.max(0, ratio)) * 100)}%`;
  return (
    <Shell tone={tone} name={name} label={`${name}: ${value}${unit ? ` ${unit}` : ''}, ${sub}`} onOpen={onOpen}>
      {percent && fills ? <i className="day-tile-fill" style={{ height: percent }} /> : null}
      <BrandIcon name={art} size={68} className="day-tile-art" />
      <span className="day-tile-value" data-words={String(!/^\d/.test(value))}>
        {value}{unit ? <small>{unit}</small> : null}
      </span>
      <span className="day-tile-sub">{sub}</span>
      {percent && !fills ? (
        <i className="day-tile-bar" style={{ '--ratio': percent } as CSSProperties} />
      ) : null}
      {add ? (
        <button type="button" className="day-tile-add" aria-label={add.label} onClick={add.onClick}>
          <Icon name="plus" />
        </button>
      ) : null}
    </Shell>
  );
}

function WorkoutTile({ workout, onOpen, onLog }: {
  workout: TodayModel['workout'];
  onOpen: (workout: Workout) => void;
  onLog: (workout?: Workout['workout']) => void;
}): ReactElement {
  const navigate = useNavigate();
  // Tocar no bloco não arranca um treino por engano: isso é do botão.
  const open = (): void => (workout?.running ? onOpen(workout) : void navigate('/treino'));
  const title = workout?.title ?? t('Sem treino marcado');
  const sub = !workout ? t('Treinaste na mesma? Regista aqui.')
    : workout.completed ? t('Feito. Bom trabalho.')
      : [
        workout.workout ? workoutKind(workout.workout) : null,
        ...workoutFacts(workout.blockCount, workout.estimatedMin),
      ].filter(Boolean).join(' · ');

  return (
    <Shell tone="coral" name={t('Treino de hoje')} label={t('Treino de hoje: {0}', title)} onOpen={open} wide>
      <BrandIcon name="treinos" size={160} className="day-tile-art" />
      <span className="day-tile-value">{title}</span>
      <span className="day-tile-sub">{sub}</span>
      {workout?.running ? (
        <i
          className="day-tile-bar"
          style={{ '--ratio': `${Math.round(workout.progress * 100)}%` } as CSSProperties}
        />
      ) : null}
      <div className="day-tile-actions">
        {workout && !workout.completed ? (
          <>
            <button type="button" onClick={() => onOpen(workout)}>{workout.running ? t('Continuar') : t('Começar')}</button>
            {workout.workout && !workout.running ? (
              <button type="button" onClick={() => onLog(workout.workout)}>{t('Já fiz')}</button>
            ) : null}
          </>
        ) : (
          <button type="button" onClick={() => onLog()}>{workout ? t('Registar outro') : t('Treinei')}</button>
        )}
      </div>
    </Shell>
  );
}

function Shell({ tone, name, label, wide = false, onOpen, children }: {
  tone: string;
  name: string;
  label: string;
  wide?: boolean;
  onOpen: () => void;
  children: ReactNode;
}): ReactElement {
  return (
    <div className="day-tile" data-tone={tone} data-wide={wide}>
      <button type="button" className="day-tile-open" aria-label={label} onClick={onOpen} />
      <span className="day-tile-name">{name}</span>
      {children}
    </div>
  );
}
