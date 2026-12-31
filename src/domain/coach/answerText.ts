/** Uma resposta da IA em texto corrido, para a pessoa a poder denunciar. */

import type { CoachBlock, CoachTurn } from './types';

function blockText(block: CoachBlock): string {
  switch (block.kind) {
    case 'list': return block.items.map((item) => `- ${item}`).join('\n');
    case 'metrics': return block.items.map(({ label, value, note }) => `${label}: ${value}${note ? ` (${note})` : ''}`).join('\n');
    case 'references': return '';
    default: return block.text;
  }
}

/** O que a IA disse e o nome do que propôs. O que a pessoa perguntou não entra. */
export function answerText({ blocks, actions }: Pick<CoachTurn, 'blocks' | 'actions'>, limit = 4000): string {
  return [...blocks.map(blockText), ...actions.map((action) => `[${action.label}]`)]
    .map((part) => part.trim()).filter((part) => part !== '').join('\n\n').slice(0, limit);
}
