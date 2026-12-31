/**
 * O bocado do Stripe que este Worker usa.
 *
 * Abrir um pagamento e saber em que ficou, saber como está uma assinatura, e
 * abrir as páginas onde a pessoa a gere ou muda de versão. O cartão é escrito na
 * página do Stripe e nunca passa por aqui.
 *
 * Os pagamentos vão com `managed_payments`: é o Stripe que vende, cobra o IVA
 * de cada país e responde pelas facturas. Por isso não se manda nada de
 * impostos nem de formas de pagamento, que nesse modo são recusados.
 */

import type { Language } from './linguas';

const API = 'https://api.stripe.com/v1';
/** Fixa, para uma mudança do lado deles não mexer nas respostas daqui. */
const VERSION = '2026-09-30.endive';
const TIMEOUT_MS = 10_000;

export interface Subscription {
  subscription: string;
  customer: string;
  status: string;
  /** O que se paga: é o preço que diz qual é a versão. */
  price: string | null;
  /** A linha da assinatura onde está esse preço. É preciso para o mudar. */
  item: string | null;
  /** Quando volta a cobrar. Null quando já não volta. */
  renewsAt: string | null;
  /** Quando acaba, se foi cancelada ou já acabou. */
  endsAt: string | null;
}

export interface Session {
  id: string;
  status: 'open' | 'complete' | 'expired';
  url: string | null;
  subscription: Subscription | null;
}

interface RawSubscription {
  id?: string;
  customer?: string | { id?: string };
  status?: string;
  cancel_at?: number | null;
  cancel_at_period_end?: boolean;
  ended_at?: number | null;
  items?: { data?: Array<{ id?: string; price?: { id?: string }; current_period_end?: number }> };
}

interface RawSession {
  id?: string;
  status?: string;
  url?: string | null;
  subscription?: string | RawSubscription | null;
}

const iso = (seconds: number | null | undefined): string | null =>
  (typeof seconds === 'number' ? new Date(seconds * 1000).toISOString() : null);

function readSubscription(raw: RawSubscription): Subscription | null {
  const customer = typeof raw.customer === 'string' ? raw.customer : raw.customer?.id;
  if (!raw.id || !customer || !raw.status) return null;
  const item = raw.items?.data?.[0];
  const period = iso(item?.current_period_end);
  const endsAt = iso(raw.ended_at) ?? iso(raw.cancel_at)
    ?? (raw.cancel_at_period_end ? period : null);
  return {
    subscription: raw.id,
    customer,
    status: raw.status,
    price: item?.price?.id ?? null,
    item: item?.id ?? null,
    endsAt,
    renewsAt: endsAt ? null : period,
  };
}

function readSession(raw: RawSession): Session | null {
  const { id, status } = raw;
  if (!id || (status !== 'open' && status !== 'complete' && status !== 'expired')) return null;
  return {
    id,
    status,
    url: raw.url ?? null,
    subscription: raw.subscription && typeof raw.subscription === 'object'
      ? readSubscription(raw.subscription) : null,
  };
}

/** `missing`: o Stripe não conhece isto. `failed`: não se conseguiu perguntar. */
export type Answer<T> = T | 'missing' | 'failed';

export class Stripe {
  constructor(private readonly key: string, private readonly fetcher: typeof fetch = fetch) {}

  private async call<T>(path: string, fields?: Record<string, string>): Promise<Answer<T>> {
    // Fora do objeto: chamado como método, o `fetch` do Workers recusa-se.
    const { fetcher } = this;
    try {
      const response = await fetcher(`${API}${path}`, {
        method: fields ? 'POST' : 'GET',
        headers: {
          Authorization: `Bearer ${this.key}`,
          'Stripe-Version': VERSION,
          ...(fields ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
        },
        body: fields ? new URLSearchParams(fields).toString() : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) return await response.json() as T;
      // O código do erro diz o que está mal na configuração. A mensagem fica
      // de fora, porque pode trazer partes do pedido.
      const body = await response.json().catch(() => ({})) as { error?: { code?: string; param?: string } };
      console.warn('stripe', response.status, body.error?.code ?? '', body.error?.param ?? '');
      return response.status === 404 ? 'missing' : 'failed';
    } catch {
      return 'failed';
    }
  }

  async subscription(id: string): Promise<Answer<Subscription>> {
    const raw = await this.call<RawSubscription>(`/subscriptions/${encodeURIComponent(id)}`);
    return typeof raw === 'string' ? raw : readSubscription(raw) ?? 'failed';
  }

  async session(id: string): Promise<Answer<Session>> {
    const raw = await this.call<RawSession>(
      `/checkout/sessions/${encodeURIComponent(id)}?expand%5B%5D=subscription`,
    );
    return typeof raw === 'string' ? raw : readSession(raw) ?? 'failed';
  }

  async startCheckout(order: {
    price: string; device: string; successUrl: string; cancelUrl: string; language: Language;
  }): Promise<Answer<Session>> {
    const raw = await this.call<RawSession>('/checkout/sessions', {
      mode: 'subscription',
      'managed_payments[enabled]': 'true',
      'line_items[0][price]': order.price,
      'line_items[0][quantity]': '1',
      // Para se encontrar a compra de alguém que escreva a dizer que não abriu.
      client_reference_id: order.device,
      // Os códigos de desconto escrevem-se na página do Stripe.
      allow_promotion_codes: 'true',
      locale: order.language,
      success_url: order.successUrl,
      cancel_url: order.cancelUrl,
    });
    return typeof raw === 'string' ? raw : readSession(raw) ?? 'failed';
  }

  /** Fecha um pagamento que ninguém acabou. Falso se já não se consegue fechar. */
  async expire(session: string): Promise<boolean> {
    const raw = await this.call<RawSession>(`/checkout/sessions/${encodeURIComponent(session)}/expire`, {});
    return typeof raw !== 'string';
  }

  /** A página onde se muda o cartão, se vêem as facturas e se cancela. */
  async portal(
    customer: string, returnUrl: string, language: Language, flow: Record<string, string> = {},
  ): Promise<string | null> {
    const raw = await this.call<{ url?: string }>('/billing_portal/sessions', {
      customer, return_url: returnUrl, locale: language, ...flow,
    });
    return typeof raw === 'string' ? null : raw.url ?? null;
  }

  /**
   * A página que confirma uma mudança de versão.
   *
   * Diz quanto se paga agora e quanto se passa a pagar, e só muda alguma coisa
   * depois de a pessoa confirmar lá. Aqui nunca se mexe numa assinatura.
   */
  async changePlan(order: {
    customer: string; subscription: string; item: string; price: string;
    returnUrl: string; doneUrl: string; language: Language;
  }): Promise<string | null> {
    const change = 'flow_data[subscription_update_confirm]';
    return this.portal(order.customer, order.returnUrl, order.language, {
      'flow_data[type]': 'subscription_update_confirm',
      [`${change}[subscription]`]: order.subscription,
      [`${change}[items][0][id]`]: order.item,
      [`${change}[items][0][price]`]: order.price,
      [`${change}[items][0][quantity]`]: '1',
      'flow_data[after_completion][type]': 'redirect',
      'flow_data[after_completion][redirect][return_url]': order.doneUrl,
    });
  }
}
