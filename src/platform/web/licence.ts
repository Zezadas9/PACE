/**
 * A licença, vista do telemóvel.
 *
 * Fala com o Worker e mais nada. Não sabe preços, não sabe cartões de crédito
 * e não decide nada: pergunta o estado, recebe um cartão assinado, e é o
 * servidor que manda. Do lado de cá o cartão é só um texto que se guarda e se
 * mostra nos pedidos seguintes.
 *
 * Sem Worker configurado, a porta diz `unmanaged` e a aplicação não cobra nada
 * a ninguém — é o estado em que o repositório vive antes de a loja existir.
 */

import { language } from '../../i18n';
import type {
  AccountCredentials, CheckoutResult, LicenceInfo, LicencePort, Plan, RedeemResult,
} from '../types';

/** O cartão que acompanha as perguntas à IA. */
let card: string | null = null;

export function setCard(value: string | null): void {
  card = value;
}

/**
 * O cabeçalho que prova que há premium.
 *
 * Vazio quando não há cartão — e aí o Worker responde 402, que é exactamente o
 * que deve acontecer.
 */
export function cardHeaders(): Record<string, string> {
  return card ? { authorization: `Bearer ${card}` } : {};
}

async function post(url: string, body: unknown): Promise<Response | null> {
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    return null;
  }
}

export class RemoteLicencePort implements LicencePort {
  readonly codes = true;

  constructor(private readonly baseUrl: string) {}

  private url(path: string): string {
    return `${this.baseUrl.replace(/\/+$/, '')}${path}`;
  }

  async status(device: string, account: AccountCredentials | null): Promise<LicenceInfo | null> {
    const response = await post(this.url('/api/licenca'), { device, account });
    if (!response?.ok) return null;
    return await response.json() as LicenceInfo;
  }

  async redeem(device: string, code: string): Promise<RedeemResult> {
    const response = await post(this.url('/api/licenca/codigo'), { device, code });
    if (response?.ok) return { ok: true, info: await response.json() as LicenceInfo };
    return { ok: false, error: response?.status === 400 ? 'invalid' : 'offline' };
  }

  async checkout(
    device: string, account: AccountCredentials | null, standalone: boolean, plan: Plan,
  ): Promise<CheckoutResult> {
    const response = await post(
      this.url('/api/pagamento/checkout'), { device, account, standalone, plan, language: language() },
    );
    if (response?.status === 409) return 'paid';
    const url = await address(response);
    return url ? { url } : 'failed';
  }

  async manage(device: string): Promise<string | null> {
    return address(await post(this.url('/api/pagamento/gerir'), { device, language: language() }));
  }
}

async function address(response: Response | null): Promise<string | null> {
  if (!response?.ok) return null;
  const { url } = await response.json() as { url?: unknown };
  return typeof url === 'string' ? url : null;
}

/** Sem backend não há nada a cobrar, e a aplicação abre para toda a gente. */
export class UnmanagedLicencePort implements LicencePort {
  readonly codes = false;
  async status(): Promise<LicenceInfo> { return { state: 'unmanaged' }; }
  async redeem(): Promise<RedeemResult> { return { ok: false, error: 'invalid' }; }
  async checkout(): Promise<CheckoutResult> { return 'failed'; }
  async manage(): Promise<string | null> { return null; }
}
