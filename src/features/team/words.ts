/** As frases da equipa. Servem para quem quer que as leia, seja quem for. */

import { distance } from '../../core/utils/format';
import type { DistanceUnit } from '../../core/types';
import { MAX_MEMBERS, missing, showTeamCode, type TeamView } from '../../domain/team';
import type { TripPlace } from '../../domain/trips';
import type { JoinProblem } from '../../services/team';

export const TEAM_PROBLEMS: Record<JoinProblem, string> = {
  offline: 'Não cheguei ao servidor. Tenta outra vez daqui a pouco.',
  unsupported: 'As equipas ainda não estão ligadas no servidor. Tenta mais tarde.',
  rate_limited: 'Foram muitos pedidos seguidos. Espera um bocadinho.',
  denied: 'O servidor não reconheceu este telemóvel.',
  no_team: 'Não encontro essa equipa. Se acabou de ser criada, espera um minuto.',
  no_member: 'Essa pessoa já não está na equipa.',
  team_full: `Esta equipa já tem ${MAX_MEMBERS} pessoas.`,
  still_active: 'Essa pessoa deu notícias há pouco tempo.',
  invalid: 'O código tem 8 letras e números, como ABCD-2345.',
};

/** O que os outros veem. Diz-se antes de se entrar, e fica no fundo do ecrã. */
export const PRIVACY = 'A equipa só vê a tua alcunha, os teus km e se já fizeste alguma coisa hoje. '
  + 'Nunca o teu peso, o que comes nem por onde andaste.';

export function daysTogether(days: number): string {
  if (days === 0) return 'Por acender';
  return days === 1 ? '1 dia' : `${days} dias`;
}

/** "Ana, Rui e tu": quem lê fica para o fim. */
export function listNames(names: string[]): string {
  if (names.length < 2) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`;
}

/** A frase por baixo da chama: o que falta para o dia de hoje contar. */
export function flameLine(view: TeamView): string {
  if (view.members.length < 2) return 'A chama acende quando houver pelo menos duas pessoas.';
  if (view.flame.today) return 'Hoje já conta.';
  const waiting = missing(view);
  const others = waiting.filter((member) => !member.me).map((member) => member.nick);
  const me = waiting.length > others.length;
  if (waiting.length === 0) return 'Hoje só há uma pessoa ativa. A chama fica à espera.';
  if (me && others.length === 0) return 'Só faltas tu para o dia contar.';
  return `Para o dia contar, falta: ${listNames(me ? [...others, 'tu'] : others)}.`;
}

export function memberState(member: TeamView['members'][number]): string {
  if (member.done) return 'Já fez hoje';
  return member.paused ? 'Em pausa' : 'Falta hoje';
}

export function touchesLine(names: string[]): string {
  return names.length === 1
    ? `${names[0]} deu-te um toque`
    : `${listNames(names)} deram-te um toque`;
}

export function tripLine(place: TripPlace, unit: DistanceUnit): string {
  return place.next ? `Próxima paragem: ${place.next.name}, a ${distance(place.toNext, unit)}.` : 'É o fim da viagem.';
}

export function inviteLink(code: string): string {
  return `${window.location.origin}${window.location.pathname}#/equipa/${code}`;
}

export function inviteText(code: string): string {
  return `Anda fazer equipa comigo na PACE: uma chama em comum e uma viagem com os km de toda a gente.\n${
    inviteLink(code)}\nSe já tens a PACE no ecrã principal, abre-a, vai a Perfil, Equipa, e escreve o código ${
    showTeamCode(code)}.`;
}
