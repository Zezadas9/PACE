/**
 * PACE — a assinatura, do lado do telemóvel.
 *
 * Há três versões. A **normal** é a PACE inteira menos a IA, é grátis e nunca se
 * fecha. A **premium** é a IA, que custa dinheiro a cada pergunta. A **Max** é
 * mais IA, e um resumo por semana.
 *
 * Este ficheiro guarda o cartão de licença que o Worker emite, diz se há
 * premium, e trata dos caminhos que a dão: pagar, entrar na conta de quem já
 * paga, ou escrever um código.
 *
 * O que se decide aqui é só o que se mostra. Quem abre a IA é o Worker, que
 * verifica o cartão a cada pergunta.
 */

import type { LicenceSettings } from '../core/types';
import type { Repositories } from '../data/repositories';
import type { CheckoutResult, LicenceInfo, Plan, Platform, Questions } from '../platform/types';
import { setCard } from '../platform/web/licence';
import { credentialsOf } from './account';
import { t } from '../i18n';

/** O que se mostra. Quem cobra é o Stripe: mudar aqui obriga a mudar lá. */
export const PRICE = t('5,99 € por mês');
export const MAX_PRICE = t('11,99 € por mês');

/** As perguntas que cada versão anuncia. Um teste do Worker confirma que batem certo. */
export const PREMIUM_QUESTIONS = 100;
export const MAX_QUESTIONS = 150;
export const MAX_SIMPLE_QUESTIONS = 30;

/** Um identificador opaco deste aparelho. Não diz nada sobre ninguém. */
function newDevice(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Até quando um cartão vale, lido do próprio cartão.
 *
 * Sem verificar a assinatura — isso é do servidor, que tem o segredo. Aqui só
 * se lê a data para saber quando voltar a perguntar. Um cartão adulterado não
 * abre porta nenhuma: o Worker recusa-o na primeira vez que o vir.
 */
export function cardExpiry(card: string): string | null {
  const body = card.split('.')[1];
  if (!body) return null;
  try {
    const base64 = body.replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))) as { exp?: number };
    return typeof claims.exp === 'number' ? new Date(claims.exp * 1000).toISOString() : null;
  } catch {
    return null;
  }
}

/**
 * Tem a premium?
 *
 * Enquanto o servidor não disser nada, sim: não se anuncia a premium a quem
 * talvez já a tenha. Uma experiência que acabou sem rede também conta como
 * acabada.
 */
export function hasPremium(licence: LicenceSettings, now: Date = new Date()): boolean {
  if (licence.state === 'free') return false;
  return licence.endsAt === null || new Date(licence.endsAt).getTime() > now.getTime();
}

/**
 * Tem a Max?
 *
 * Sem pagamentos ligados toda a gente tem tudo. Antes de o servidor responder,
 * não: ao contrário da premium, aqui só se perde um atalho.
 */
export function hasMax(licence: LicenceSettings, now: Date = new Date()): boolean {
  if (licence.state === 'unmanaged') return true;
  return licence.plan === 'max' && hasPremium(licence, now);
}

/** O nome da versão, para títulos e avisos. */
export const planName = ({ plan }: LicenceSettings): string => (plan === 'max' ? t('Max') : 'premium');

/** Quantos dias faltam da experiência, para o ecrã poder contar. */
export function trialDaysLeft(licence: LicenceSettings, now: Date = new Date()): number | null {
  if (licence.state !== 'trial' || !licence.endsAt) return null;
  const left = new Date(licence.endsAt).getTime() - now.getTime();
  return Math.max(0, Math.ceil(left / (24 * 3600 * 1000)));
}

/** Quantas perguntas restam, por extenso. Null quando não se contam. */
export function questionsText({ state, questions }: LicenceSettings): string | null {
  if (!questions) return null;
  if (questions.left === 0 && questions.simple) {
    return questions.simple.left === 0
      ? t('Já não tens perguntas à IA hoje. Amanhã há mais.')
      : t('Já usaste as {0} perguntas do mês com a IA mais forte. Agora responde uma mais simples: {1} hoje.', questions.limit, questions.simple.left === 1 ? t('resta 1') : t('restam {0}', questions.simple.left));
  }
  const when = state === 'trial' ? t('na experiência') : t('este mês');
  if (questions.left === 0) return t('Já não tens perguntas à IA {0}.', when);
  return questions.left === 1
    ? t('Resta 1 pergunta à IA {0}.', when)
    : t('Restam {0} perguntas à IA {1}.', questions.left, when);
}

function remember(repos: Repositories, info: LicenceInfo): LicenceSettings {
  const licence = repos.settings.updateLicence({
    state: info.state,
    plan: info.plan ?? null,
    card: info.card ?? null,
    validUntil: info.card ? cardExpiry(info.card) : null,
    endsAt: info.endsAt ?? null,
    renewsAt: info.renewsAt ?? null,
    canManage: info.canManage ?? false,
    canBuy: info.canBuy ?? false,
    canBuyMax: info.canBuyMax ?? false,
    questions: info.questions ?? null,
    ...(info.state === 'paid' || info.state === 'lifetime' ? { checkoutAt: null } : {}),
    checkedAt: new Date().toISOString(),
  }).licence;
  setCard(licence.card);
  return licence;
}

/** Depois de cada resposta, para o ecrã não ter de ir perguntar. */
export function rememberQuestions(repos: Repositories, questions: Questions): void {
  repos.settings.updateLicence({ questions });
}

/** O identificador deste aparelho, criado na primeira vez que faz falta. */
function deviceOf(repos: Repositories): string {
  const current = repos.settings.get().licence.device;
  if (current) return current;
  const device = newDevice();
  repos.settings.updateLicence({ device });
  return device;
}

/** Há um pagamento aberto há menos de um dia, que é o que o Stripe o deixa durar. */
export function checkoutPending(licence: LicenceSettings, now: Date = new Date()): boolean {
  return licence.checkoutAt !== null
    && now.getTime() - new Date(licence.checkoutAt).getTime() < 24 * 3600 * 1000;
}

/**
 * Quando vale a pena voltar a perguntar.
 *
 * Não a cada abertura: o cartão vale dias, e um pedido por abertura era um
 * pedido por nada.
 */
export function shouldSync(licence: LicenceSettings, now: Date = new Date()): boolean {
  if (!licence.checkedAt || checkoutPending(licence, now)) return true;
  // Um mes novo traz perguntas novas.
  if (licence.checkedAt.slice(0, 7) !== now.toISOString().slice(0, 7)) return true;
  // E na Max, gastas as do mes, um dia novo tambem.
  if (licence.questions?.left === 0 && licence.questions.simple
    && licence.checkedAt.slice(0, 10) !== now.toISOString().slice(0, 10)) return true;
  if (now.getTime() - new Date(licence.checkedAt).getTime() > 6 * 3600 * 1000) return true;
  // Um cartao a chegar ao fim pede confirmacao mais cedo, para a IA nao recusar
  // uma pergunta a quem pagou.
  return Boolean(
    licence.validUntil
    && new Date(licence.validUntil).getTime() - now.getTime() < 2 * 24 * 3600 * 1000,
  );
}

/**
 * Pergunta o estado ao servidor e guarda-o.
 *
 * Sem resposta — sem rede, servidor em baixo — fica o que já estava.
 */
export async function syncLicence(repos: Repositories, platform: Platform): Promise<LicenceSettings> {
  const info = await credentialsOf(repos)
    .then((account) => platform.licence.status(deviceOf(repos), account))
    .catch(() => null);
  if (!info) {
    setCard(repos.settings.get().licence.card);
    return repos.settings.get().licence;
  }
  return remember(repos, info);
}

/**
 * Abre um pagamento, ou a página que muda de versão a quem já paga a outra.
 * `paid` quando afinal já estava pago, e a versão já abriu.
 */
export async function startCheckout(
  repos: Repositories, platform: Platform, plan: Plan = 'premium',
): Promise<CheckoutResult> {
  const result = await credentialsOf(repos)
    .then((account) => platform.licence.checkout(
      deviceOf(repos), account, platform.info.isStandalone, plan,
    ))
    .catch(() => 'failed' as const);
  if (result === 'paid') await syncLicence(repos, platform);
  if (typeof result === 'object') {
    repos.settings.updateLicence({ checkoutAt: new Date().toISOString() });
  }
  return result;
}

/** O endereço onde se muda o cartão, se vêem as facturas e se cancela. */
export async function manageUrl(repos: Repositories, platform: Platform): Promise<string | null> {
  return platform.licence.manage(deviceOf(repos)).catch(() => null);
}

export type RedeemOutcome = 'ok' | 'invalid' | 'offline';

/** Um código de acesso, que dá a premium ou a Max sem pagar. */
export async function redeemCode(
  repos: Repositories,
  platform: Platform,
  code: string,
): Promise<RedeemOutcome> {
  const result = await platform.licence
    .redeem(deviceOf(repos), code.trim())
    .catch(() => ({ ok: false, error: 'offline' } as const));
  if (!result.ok) return result.error;
  remember(repos, result.info);
  return 'ok';
}
