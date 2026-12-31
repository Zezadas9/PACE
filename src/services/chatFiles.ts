/**
 * Os ficheiros que continuam na conversa.
 *
 * O modelo não se lembra de nada: cada pergunta leva a conversa outra vez. Só
 * que a conversa guardada diz "(plano.docx)" e não o que lá está, e a segunda
 * pergunta sobre um ficheiro chegava à IA sem ele. Aqui decide-se o que volta a
 * seguir, e escreve-se em cada mensagem antiga onde é que isso está.
 *
 * Vivem à parte dos dados da aplicação, só neste telemóvel, e só enquanto a
 * mensagem de onde vieram ainda acompanhar o pedido.
 */

import { MAX_LINKS } from '../core/utils/links';
import type { AssistantAttachment, ChatFiles } from '../platform/types';

/** Quantas partes pode levar um pedido. O servidor tem o mesmo limite. */
export const MAX_PARTS = 12;

/**
 * O total que atravessa a rede, em base64.
 *
 * O servidor aceita 8 MB por pedido; fica folga para o contexto e o histórico.
 */
export const MAX_TOTAL_CHARS = 6 * 1024 * 1024;

export interface Carried {
  parts: AssistantAttachment[];
  links: string[];
  /** O que a IA lê em cada mensagem antiga, pelo id da mensagem. */
  notes: Map<string, string>;
}

const size = (parts: AssistantAttachment[]): number =>
  parts.reduce((total, part) => total + part.data.length, 0);

const isImage = (part: AssistantAttachment): boolean => part.kind === 'image';

/**
 * O que volta a seguir com uma pergunta nova.
 *
 * Os documentos e os links voltam sempre que couberem, do mais recente para o
 * mais antigo. Das fotografias voltam só as últimas, e só se a pergunta não
 * trouxer outras: a do almoço ao lado da do jantar só confundia as duas.
 */
export function carry(
  kept: ChatFiles[], fresh: { parts: AssistantAttachment[]; links: string[] },
): Carried {
  let room = MAX_PARTS - fresh.parts.length;
  let chars = MAX_TOTAL_CHARS - size(fresh.parts);
  let images = !fresh.parts.some(isImage);
  const links = new Set(fresh.links);

  const chosen: Array<{ id: string; parts: AssistantAttachment[]; links: string[] }> = [];
  for (const files of [...kept].reverse()) {
    const wanted = files.parts.filter((part) => images || !isImage(part));
    if (files.parts.some(isImage)) images = false;
    const fits = wanted.length <= room && size(wanted) <= chars;
    const parts = fits ? wanted : [];
    room -= parts.length;
    chars -= size(parts);
    const again = files.links.filter((link) => {
      if (links.has(link) || links.size >= MAX_LINKS) return false;
      links.add(link);
      return true;
    });
    chosen.unshift({ id: files.messageId, parts, links: again });
  }

  const carried: Carried = { parts: [], links: [], notes: new Map() };
  for (const { id, parts, links: again } of chosen) {
    const places = [
      ...place('Anexo', carried.parts.length, parts.length),
      ...place('Link', carried.links.length, again.length),
    ];
    if (places.length > 0) {
      carried.notes.set(id, `[O que foi junto a esta mensagem continua disponível: ${places.join(' e ')}.]`);
    }
    carried.parts.push(...parts);
    carried.links.push(...again);
  }
  return carried;
}

function place(what: string, before: number, count: number): string[] {
  if (count === 0) return [];
  return [count === 1 ? `${what} ${before + 1}` : `${what}s ${before + 1} a ${before + count}`];
}

/** "(plano.docx)" ou "(2 fotos)" no fim de uma mensagem: levou alguma coisa. */
const HAD_FILES = /\((?:.*\.(?:pdf|docx|docm|xlsx|xlsm|pptx|csv|tsv|txt|md|json|ics)\b|\d+ (?:fotos?|photos?|v[ií]d[eé]os?)\b).*\)$/i;

export const GONE = '[O que foi junto a esta mensagem já não vem. Se fizer falta, pede que o mande outra vez.]';

/** A nota de uma mensagem que levou alguma coisa que já não segue, ou null. */
export function goneNote(text: string): string | null {
  return HAD_FILES.test(text.trim()) ? GONE : null;
}
