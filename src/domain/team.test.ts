import { describe, expect, it } from 'vitest';
import { createActivitySession, createHabit } from '../core/factories';
import type { ProgressDataset } from './progress';
import {
  goalMark, goalNews, missing, onDay, readTeamCode, showTeamCode, teamDays, type TeamMember, type TeamView,
} from './team';
import { countryLength } from './countries';

const TODAY = '2026-12-31';

const empty: ProgressDataset = {
  habits: [], habitEntries: [], tasks: [], workouts: [], workoutSessions: [], activitySessions: [], meals: [], foods: [],
};

const run = (date: string, distanceM: number | null, ended = true) => createActivitySession({
  type: 'run', date, distanceM, endedAt: ended ? `${date}T10:00:00.000Z` : null,
});

const member = (patch: Partial<TeamMember>): TeamMember => ({
  id: 'a', nick: 'Ana', me: false, metres: 0, done: false, paused: false, touched: false, removable: false, ...patch,
});

const view = (patch: Partial<TeamView> = {}): TeamView => ({
  code: 'ABCD2345', name: 'Passo a passo', flame: { days: 3, best: 5, rest: 0, today: true },
  members: [member({ me: true, done: true }), member({ id: 'b', nick: 'Rui', done: true, touched: true })],
  metres: 0, touches: [{ nick: 'Rui', at: '2026-12-31T10:00:00Z' }],
  ...patch,
});

describe('o que se entrega à equipa', () => {
  it('soma os metros do dia, e só os do que acabou', () => {
    const data = { ...empty, activitySessions: [run(TODAY, 5000.4), run(TODAY, 1200), run(TODAY, 9000, false)] };
    expect(teamDays(data, '2026-12-01', TODAY)).toEqual({ [TODAY]: 6200 });
  });

  it('um dia com um hábito feito conta com zero metros, e um dia parado não vai', () => {
    const habit = createHabit({ title: 'Ler' });
    const data: ProgressDataset = {
      ...empty,
      habits: [habit],
      habitEntries: [{
        id: 'e', habitId: habit.id, date: '2026-12-30', completed: true, value: 1, completedAt: null,
      }],
    };
    expect(teamDays(data, '2026-12-01', TODAY)).toEqual({ '2026-12-30': 0 });
  });

  it('não leva o que se fez antes de entrar, nem o que já passou do prazo', () => {
    const data = { ...empty, activitySessions: [run('2026-12-10', 1000), run('2026-12-28', 2000), run('2026-12-30', 3000)] };
    expect(teamDays(data, '2026-12-29', TODAY)).toEqual({ '2026-12-30': 3000 });
    expect(Object.keys(teamDays(data, '2026-01-01', TODAY))).toEqual(['2026-12-28', '2026-12-30']);
  });

  it('um engano de mil quilómetros não estraga o pedido', () => {
    expect(teamDays({ ...empty, activitySessions: [run(TODAY, 1e6)] }, TODAY, TODAY)).toEqual({ [TODAY]: 300_000 });
  });
});

describe('o código da equipa', () => {
  it('lê-se com traço, em minúsculas, com letras trocadas ou dentro do convite', () => {
    expect(readTeamCode('ABCD-2345')).toBe('ABCD2345');
    expect(readTeamCode(' abcd 2345 ')).toBe('ABCD2345');
    expect(readTeamCode('OBCD-I34L')).toBe('0BCD1341');
    expect(readTeamCode('Anda! https://exemplo.pt/PACE/#/equipa/ABCD2345\nou escreve o código')).toBe('ABCD2345');
    expect(readTeamCode('ABCD')).toBeNull();
    expect(readTeamCode('UBCD-2345')).toBeNull();
    expect(showTeamCode('ABCD2345')).toBe('ABCD-2345');
  });
});

describe('o que se recebe da equipa', () => {
  it('uma resposta de ontem guarda os km e esquece o hoje', () => {
    const today = onDay(view(), '2026-12-30', TODAY);
    expect(today.flame).toEqual({ days: 3, best: 5, rest: 0, today: false });
    expect(today.members.some((one) => one.done || one.touched)).toBe(false);
    expect(today.touches).toEqual([]);
    expect(onDay(view(), TODAY, TODAY)).toEqual(view());
  });

  it('quem está em pausa não falta', () => {
    const waiting = missing(view({ members: [member({}), member({ id: 'b', paused: true }), member({ id: 'c', done: true })] }));
    expect(waiting.map((one) => one.id)).toEqual(['a']);
  });

  it('diz cada quarto do caminho uma vez, e a chegada de cada volta', () => {
    const length = countryLength('PT');
    const at = (part: number): TeamView => view({ metres: part * length });
    expect(goalNews(at(0.3), 'PT', null)).toBeNull();
    expect(goalNews(at(0.3), 'PT', goalMark(at(0), 'PT'))).toEqual({ kind: 'part', part: 1 });
    expect(goalNews(at(0.3), 'PT', goalMark(at(0.26), 'PT'))).toBeNull();
    expect(goalNews(at(1.1), 'PT', goalMark(at(0.3), 'PT'))).toEqual({ kind: 'finish', times: 1 });
    expect(goalNews(at(1.6), 'PT', goalMark(at(1.1), 'PT'))).toEqual({ kind: 'part', part: 2 });
    expect(goalNews(at(3), 'PT', goalMark(at(1.6), 'PT'))).toEqual({ kind: 'finish', times: 3 });
    // Um dia corrigido faz o total descer: não é notícia, nem agora nem quando voltar a subir.
    expect(goalNews(at(0.9), 'PT', goalMark(at(1.1), 'PT'))).toBeNull();
  });

  it('noutro país não há com que comparar, e num pequeno só conta a chegada', () => {
    const far = view({ metres: 400_000 });
    expect(goalNews(far, 'ES', goalMark(view(), 'PT'))).toBeNull();
    const length = countryLength('LU');
    expect(length).toBeLessThan(100_000);
    const start = goalMark(view(), 'LU');
    expect(goalNews(view({ metres: 0.6 * length }), 'LU', start)).toBeNull();
    expect(goalNews(view({ metres: length }), 'LU', start)).toEqual({ kind: 'finish', times: 1 });
  });
});
