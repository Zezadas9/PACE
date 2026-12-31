import { describe, expect, it } from 'vitest';
import { answerText } from './answerText';

describe('a resposta da IA numa denúncia', () => {
  it('leva o que a IA disse e o nome do que propôs', () => {
    expect(answerText({
      blocks: [
        { kind: 'text', text: 'Hoje descansa.' },
        { kind: 'list', items: ['Água', 'Sono'] },
        { kind: 'metrics', items: [{ label: 'Sono', value: '7 h', note: 'média' }] },
        { kind: 'references', ids: ['x'] },
      ],
      actions: [{ kind: 'open', label: 'Abrir o sono', path: '/sono' }],
    })).toBe('Hoje descansa.\n\n- Água\n- Sono\n\nSono: 7 h (média)\n\n[Abrir o sono]');
  });

  it('não passa do que o servidor aceita', () => {
    expect(answerText({ blocks: [{ kind: 'text', text: 'a'.repeat(9000) }], actions: [] })).toHaveLength(4000);
  });
});
