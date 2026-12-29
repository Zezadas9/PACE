/**
 * A conta, vista do telemóvel.
 *
 * Leva e traz um bloco cifrado. Não sabe o que lá vai dentro nem conhece o
 * código: isso é de `services/account.ts`, que cifra antes de chegar aqui.
 */

import type {
  AccountCredentials, AccountPort, AccountRead, AccountSave,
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
}

/** Sem servidor não há onde guardar, e os ecrãs não oferecem a conta. */
export class UnavailableAccountPort implements AccountPort {
  available(): boolean { return false; }
  async read(): Promise<AccountRead> { return { state: 'failed' }; }
  async save(): Promise<AccountSave> { return { state: 'failed' }; }
  async remove(): Promise<boolean> { return false; }
}
