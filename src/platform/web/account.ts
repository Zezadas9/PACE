/**
 * A conta, vista do telemóvel.
 *
 * Leva e traz um bloco cifrado. Não sabe o que lá vai dentro: isso é de
 * `services/account.ts`, que cifra antes de chegar aqui. O código da conta só
 * passa por aqui quando alguém liga um email para a poder recuperar.
 */

import { language } from '../../i18n';
import type {
  AccountCredentials, AccountPort, AccountRead, AccountSave, LinkAnswer, LinkedEmail, MailCode,
  MailProof, RecoveryAnswer,
} from '../types';

/** A conta que acompanha os pedidos à IA. Vive aqui para o assistente a alcançar. */
let current: AccountCredentials | null = null;

export function setAccountCredentials(value: AccountCredentials | null): void {
  current = value;
}

export function accountCredentials(): AccountCredentials | null {
  return current;
}

export class RemoteAccountPort implements AccountPort {
  constructor(private readonly baseUrl: string) {}

  available(): boolean {
    return true;
  }

  private async post(path: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> } | null> {
    try {
      const response = await fetch(`${this.baseUrl.replace(/\/+$/, '')}/api/conta/${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      return {
        status: response.status,
        body: await response.json().catch(() => ({})) as Record<string, unknown>,
      };
    } catch {
      return null;
    }
  }

  async read(credentials: AccountCredentials, known: string | null): Promise<AccountRead> {
    const answer = await this.post('ler', { ...credentials, known });
    if (!answer) return { state: 'failed' };
    // Só `no_account` quer dizer que não existe. Um servidor por atualizar
    // também responde 404, e tomá-lo por uma conta apagada assustava alguém.
    if (answer.body.error === 'no_account') return { state: 'missing' };
    const { version, updatedAt, data } = answer.body;
    if (answer.status !== 200 || typeof version !== 'string' || typeof updatedAt !== 'string') {
      return { state: 'failed' };
    }
    return { state: 'ok', version, updatedAt, data: typeof data === 'string' ? data : null };
  }

  async save(
    credentials: AccountCredentials, base: string | null, data: string,
  ): Promise<AccountSave> {
    const answer = await this.post('guardar', { ...credentials, base, data });
    if (answer?.status === 409) return { state: 'conflict' };
    const { version, updatedAt } = answer?.body ?? {};
    if (answer?.status !== 200 || typeof version !== 'string' || typeof updatedAt !== 'string') {
      return { state: 'failed' };
    }
    return { state: 'ok', version, updatedAt };
  }

  async remove(credentials: AccountCredentials): Promise<boolean> {
    return (await this.post('apagar', credentials))?.status === 200;
  }

  /* --- Recuperar pelo email --- */

  private known: Promise<boolean> | null = null;

  /** Um servidor antigo não sabe disto, e não diz nada: conta como não. */
  recovery(): Promise<boolean> {
    this.known ??= fetch(`${this.baseUrl.replace(/\/+$/, '')}/health`)
      .then((response) => response.json() as Promise<{ recovery?: unknown }>)
      .then((health) => health.recovery === true)
      .catch(() => { this.known = null; return false; });
    return this.known;
  }

  async linkedEmail(credentials: AccountCredentials): Promise<LinkedEmail> {
    const answer = await this.post('email/estado', credentials);
    if (answer?.status !== 200) return { state: 'failed' };
    return { state: 'ok', email: typeof answer.body.email === 'string' ? answer.body.email : null };
  }

  private async mailCode(path: string, body: object): Promise<MailCode> {
    const answer = await this.post(path, { ...body, language: language() });
    if (answer?.status === 200 && typeof answer.body.ticket === 'string') {
      return { state: 'sent', ticket: answer.body.ticket };
    }
    if (answer?.status === 429) return { state: 'limit' };
    return { state: answer?.body.error === 'invalid_email' ? 'email' : 'failed' };
  }

  askLink(credentials: AccountCredentials, email: string): Promise<MailCode> {
    return this.mailCode('email/pedir', { ...credentials, email });
  }

  askRecovery(email: string): Promise<MailCode> {
    return this.mailCode('recuperar/pedir', { email });
  }

  async confirmLink(credentials: AccountCredentials, proof: MailProof, account: string): Promise<LinkAnswer> {
    const answer = await this.post('email/confirmar', { ...credentials, ...proof, account });
    if (answer?.status === 200 && typeof answer.body.email === 'string') {
      return { state: 'ok', email: answer.body.email };
    }
    if (answer?.status === 429) return { state: 'limit' };
    if (answer?.body.error === 'wrong_code') return { state: 'code' };
    return { state: answer?.body.error === 'email_in_use' ? 'taken' : 'failed' };
  }

  async unlinkEmail(credentials: AccountCredentials): Promise<boolean> {
    return (await this.post('email/tirar', credentials))?.status === 200;
  }

  async openRecovery(proof: MailProof): Promise<RecoveryAnswer> {
    const answer = await this.post('recuperar/abrir', proof);
    if (answer?.status === 200 && typeof answer.body.account === 'string') {
      return { state: 'ok', account: answer.body.account };
    }
    if (answer?.status === 429) return { state: 'limit' };
    if (answer?.body.error === 'wrong_code') return { state: 'code' };
    return { state: answer?.body.error === 'no_account' ? 'unknown' : 'failed' };
  }
}

/** Sem servidor não há onde guardar, e os ecrãs não oferecem a conta. */
export class UnavailableAccountPort implements AccountPort {
  available(): boolean { return false; }
  async read(): Promise<AccountRead> { return { state: 'failed' }; }
  async save(): Promise<AccountSave> { return { state: 'failed' }; }
  async remove(): Promise<boolean> { return false; }
  async recovery(): Promise<boolean> { return false; }
  async linkedEmail(): Promise<LinkedEmail> { return { state: 'failed' }; }
  async askLink(): Promise<MailCode> { return { state: 'failed' }; }
  async confirmLink(): Promise<LinkAnswer> { return { state: 'failed' }; }
  async unlinkEmail(): Promise<boolean> { return false; }
  async askRecovery(): Promise<MailCode> { return { state: 'failed' }; }
  async openRecovery(): Promise<RecoveryAnswer> { return { state: 'failed' }; }
}
