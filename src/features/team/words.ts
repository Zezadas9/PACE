/** As frases da equipa. Servem para quem quer que as leia, seja quem for. */

import { SITE_URL } from '../../core/constants';
import { longDistance } from '../../core/utils/format';
import type { DistanceUnit } from '../../core/types';
import {
  MAX_MEMBERS, missing, showTeamCode, type GoalNews, type TeamView,
} from '../../domain/team';
import type { Crossing } from '../../domain/countries';
import type { JoinProblem } from '../../services/team';
import { isNativeApp } from '../../platform/native';
import { t } from '../../i18n';

export const TEAM_PROBLEMS: Record<JoinProblem, string> = {
  offline: t('Não cheguei ao servidor. Tenta outra vez daqui a pouco.'),
  unsupported: t('As equipas ainda não estão ligadas no servidor. Tenta mais tarde.'),
  rate_limited: t('Foram muitos pedidos seguidos. Espera um bocadinho.'),
  denied: t('O servidor não reconheceu este telemóvel.'),
  no_team: t('Não encontro essa equipa. Se acabou de ser criada, espera um minuto.'),
  no_member: t('Essa pessoa já não está na equipa.'),
  team_full: t('Esta equipa já tem {0} pessoas.', MAX_MEMBERS),
  still_active: t('Essa pessoa deu notícias há pouco tempo.'),
  daily_limit: t('Por hoje já chega. Amanhã podes publicar mais.'),
  payload_too_large: t('Este ficheiro é grande demais.'),
  invalid: t('O código tem 8 letras e números, como ABCD-2345.'),
};

/** O que os outros veem. Diz-se antes de se entrar, e fica no fundo do ecrã. */
export const PRIVACY = t('A equipa vê a tua alcunha, os teus km, se já fizeste alguma coisa hoje e o que decidires publicar. Nunca o teu peso nem o que comes.');

export function daysTogether(days: number): string {
  if (days === 0) return t('Por acender');
  return days === 1 ? t('1 dia') : t('{0} dias', days);
}

/** "Ana, Rui e tu": quem lê fica para o fim. */
export function listNames(names: string[]): string {
  if (names.length < 2) return names[0] ?? '';
  return t('{0} e {1}', names.slice(0, -1).join(', '), names.at(-1));
}

/** A frase por baixo da chama: o que falta para o dia de hoje contar. */
export function flameLine(view: TeamView): string {
  if (view.members.length < 2) return t('A chama acende quando houver pelo menos duas pessoas.');
  if (view.flame.today) return t('Hoje já conta.');
  const waiting = missing(view);
  const others = waiting.filter((member) => !member.me).map((member) => member.nick);
  const me = waiting.length > others.length;
  if (waiting.length === 0) return t('Hoje só há uma pessoa ativa. A chama fica à espera.');
  if (me && others.length === 0) return t('Só faltas tu para o dia contar.');
  return t('Para o dia contar, falta: {0}.', listNames(me ? [...others, t('tu')] : others));
}

export function memberState(member: TeamView['members'][number]): string {
  if (member.done) return t('Já fez hoje');
  return member.paused ? t('Em pausa') : t('Falta hoje');
}

export function touchesLine(names: string[]): string {
  return names.length === 1
    ? t('{0} deu-te um toque', names[0])
    : t('{0} deram-te um toque', listNames(names));
}

export function timesLine(times: number): string {
  return times === 1 ? t('uma vez') : t('{0} vezes', times);
}

/** O que falta para a meta, e quantas vezes já lá se chegou. */
export function goalLine(goal: Crossing, unit: DistanceUnit): string {
  const left = t('Faltam {0}', longDistance(goal.left, unit));
  return goal.times === 0 ? `${left}.` : t('Já lá chegaram {0}. {1} para a próxima.', timesLine(goal.times), left);
}

const PARTS = { 1: t('Um quarto do caminho'), 2: t('Metade do caminho'), 3: t('Três quartos do caminho') } as const;

export function newsTitle(news: GoalNews): string {
  return news.kind === 'finish' ? t('Meta cumprida!') : `${PARTS[news.part]}!`;
}

export function inviteLink(code: string): string {
  // Dentro da app não há um endereço que se possa enviar a alguém.
  const page = isNativeApp() ? SITE_URL : `${window.location.origin}${window.location.pathname}`;
  return `${page}#/equipa/${code}`;
}

export function inviteText(code: string): string {
  return t('Anda fazer equipa comigo na PACE: uma chama em comum e os km de toda a gente a somar.\n{0}\nSe já tens a PACE no ecrã principal, abre-a, vai a Perfil, Equipa, e escreve o código {1}.', inviteLink(code), showTeamCode(code));
}
