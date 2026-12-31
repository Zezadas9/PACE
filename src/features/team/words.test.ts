import { describe, expect, it } from 'vitest';
import type { TeamMember, TeamView } from '../../domain/team';
import { flameLine, listNames, touchesLine } from './words';

const person = (nick: string, patch: Partial<TeamMember> = {}): TeamMember => ({
  id: nick, nick, me: false, metres: 0, done: false, paused: false, touched: false, removable: false, ...patch,
});
const view = (members: TeamMember[], today = false): TeamView => ({
  code: 'ABCD2345', name: 'Equipa', flame: { days: 2, best: 2, rest: 0, today }, members,
  trip: { id: 'costa', metres: 0 }, finished: [], touches: [],
});

describe('as frases da equipa', () => {
  it('diz quem falta, com quem lê no fim', () => {
    const me = person('Zé', { me: true });
    expect(flameLine(view([me]))).toContain('pelo menos duas pessoas');
    expect(flameLine(view([me, person('Ana', { done: true })]))).toBe('Só faltas tu para o dia contar.');
    expect(flameLine(view([me, person('Ana'), person('Rui')]))).toBe('Para o dia contar, falta: Ana, Rui e tu.');
    expect(flameLine(view([{ ...me, done: true }, person('Ana')]))).toBe('Para o dia contar, falta: Ana.');
    expect(flameLine(view([{ ...me, done: true }, person('Ana', { paused: true })]))).toContain('fica à espera');
    expect(flameLine(view([{ ...me, done: true }, person('Ana', { done: true })], true))).toBe('Hoje já conta.');
  });

  it('junta nomes sem tropeçar', () => {
    expect(listNames([])).toBe('');
    expect(touchesLine(['Ana'])).toBe('Ana deu-te um toque');
    expect(touchesLine(['Ana', 'Rui'])).toBe('Ana e Rui deram-te um toque');
  });
});
