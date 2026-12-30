import { describe, expect, it } from 'vitest';
import type { MonthRecap } from '../../domain/month';
import { hasArt } from '../../ui/art';
import { monthCard } from '../share/card';
import { monthPages, monthPath, monthTotals } from './pages';

const vazio: MonthRecap = {
  month: '2026-12-01', over: true, days: [], activeDays: 0, countedDays: 31, perfectDays: 0, bestRun: 0,
  workouts: null, outings: null, sleep: null, meals: null, waterMl: null, habits: null,
};
const novembro: MonthRecap = { ...vazio, month: '2026-11-01', countedDays: 30 };
const cheio: MonthRecap = {
  ...vazio,
  activeDays: 23, perfectDays: 4, bestRun: 12,
  workouts: { count: 14, minutes: 570, favourite: { title: 'Pernas', times: 5 } },
  outings: { count: 9, minutes: 260, distanceM: 52_300, longestM: 12_000 },
  sleep: { nights: 26, goodNights: 18, averageMin: 432 },
  meals: { count: 74, days: 25 },
  waterMl: 48_500,
  habits: { count: 60, favourite: { title: 'Beber água', times: 26 } },
};

const page = (recap: MonthRecap, id: string, previous: MonthRecap | null = null) =>
  monthPages(recap, previous, 'km').find((entry) => entry.id === id);

describe('as páginas do mês', () => {
  it('um mês cheio tem uma página para cada coisa, com um desenho que existe', () => {
    const pages = monthPages(cheio, null, 'km');
    expect(pages.map((entry) => entry.id))
      .toEqual(['capa', 'movimento', 'treinos', 'sequencia', 'habitos', 'refeicoes', 'sono']);
    for (const entry of pages.slice(1)) expect(hasArt(entry.art ?? '')).toBe(true);
    expect(page(cheio, 'capa')).toMatchObject({ big: 'Dezembro', line: 'Fizeste alguma coisa em 23 dias de 31.' });
    expect(page(cheio, 'treinos')?.extras).toEqual(['O que mais fizeste: Pernas, 5 vezes.']);
    expect(page(cheio, 'refeicoes')?.extras).toEqual(['E 48,5 litros de água.']);
    expect(page(cheio, 'sono')).toMatchObject({ big: 18, extras: ['Em média, 7 h 12 por noite.'] });
  });

  it('o que não foi registado não tem página', () => {
    expect(monthPages(vazio, null, 'km').map((entry) => entry.id)).toEqual(['capa']);
    expect(page(vazio, 'capa')?.line).toBeUndefined();
    expect(monthTotals(vazio, 'km')).toEqual([]);
  });

  it('no singular também se lê bem', () => {
    const recap: MonthRecap = {
      ...vazio, activeDays: 1, workouts: { count: 1, minutes: 45, favourite: null },
      outings: { count: 1, minutes: 30, distanceM: null, longestM: null },
    };
    expect(page(recap, 'capa')?.line).toBe('Fizeste alguma coisa em 1 dia de 31.');
    expect(page(recap, 'treinos')).toMatchObject({ unit: 'treino feito', line: '45 min ao todo' });
    expect(page(recap, 'movimento')).toMatchObject({ big: 1, unit: 'saída' });
  });

  it('a distância tem uma imagem que é uma conta certa', () => {
    const say = (distanceM: number) => page({ ...cheio, outings: { ...cheio.outings!, distanceM } }, 'movimento')?.extras;
    expect(say(900)).toEqual([]);
    expect(say(10_000)).toEqual(['São 25 voltas a uma pista de atletismo.']);
    expect(say(25_000)).toEqual(['Mais do que uma meia maratona.']);
    expect(say(52_300)).toEqual(['Mais do que uma maratona inteira.']);
    expect(say(90_000)).toEqual(['Dava para 2 maratonas.']);
  });

  it('compara com o mês anterior sem ralhar, e só quando há com que comparar', () => {
    const antes = (count: number): MonthRecap => ({ ...novembro, workouts: { count, minutes: 60, favourite: null } });
    const last = (previous: MonthRecap | null) => page(cheio, 'treinos', previous)?.extras.slice(1);
    expect(last(antes(11))).toEqual(['Mais 3 treinos do que em novembro.']);
    expect(last(antes(14))).toEqual(['O mesmo que em novembro.']);
    expect(last(antes(20))).toEqual(['Em novembro foram 20 treinos.']);
    expect(last(novembro)).toEqual([]);
    expect(page({ ...cheio, over: false }, 'treinos', antes(11))?.extras).toHaveLength(1);
  });

  it('uma noite curta não tem zero noites boas à vista', () => {
    const recap: MonthRecap = { ...vazio, sleep: { nights: 5, goodNights: 0, averageMin: 370 } };
    expect(page(recap, 'sono')).toMatchObject({ big: '6 h 10', unit: 'por noite', line: 'em 5 noites registadas' });
  });
});

describe('a sequência', () => {
  const dias = Array.from({ length: 31 }, (_, index) => ({ date: `2026-12-${index + 1}`, active: true, counts: true }));
  it('com mais dias do que o mês, diz que já vinha de trás', () => {
    expect(page({ ...cheio, days: dias }, 'sequencia')?.line).toBeUndefined();
    expect(page({ ...cheio, days: dias, bestRun: 34 }, 'sequencia')?.line).toBe('Já vinha de trás.');
  });
});

describe('o mês partilhado', () => {
  it('leva os feitos, e não o que se come nem os hábitos', () => {
    const card = monthCard(cheio, 'km');
    expect(card).toMatchObject({ eyebrow: 'O meu dezembro', big: '23', unit: 'dias ativos' });
    expect(card.stats?.map((stat) => stat.label)).toEqual(['distância', 'treinos', 'dias seguidos', 'noites de 7 h']);
    expect(JSON.stringify(card)).not.toMatch(/Beber água|refei/);
  });

  it('o endereço é o do mês', () => {
    expect(monthPath('2026-12-01')).toBe('/mes/2026-12');
  });
});
