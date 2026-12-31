/**
 * A assinatura, dentro das apps.
 *
 * A Apple e a Google não deixam uma app vender por fora da loja delas, nem abrir
 * o que se paga com códigos próprios. O estado vem do mesmo servidor; comprar e
 * gerir fica fechado até as compras da loja existirem.
 */

import type {
  AccountCredentials, CheckoutResult, LicenceInfo, LicencePort, RedeemResult,
} from '../types';

export class StoreLicencePort implements LicencePort {
  readonly codes = false;

  constructor(private readonly server: LicencePort) {}

  async status(device: string, account: AccountCredentials | null): Promise<LicenceInfo | null> {
    const info = await this.server.status(device, account);
    return info && { ...info, canBuy: false, canBuyMax: false, canManage: false };
  }

  async redeem(): Promise<RedeemResult> { return { ok: false, error: 'invalid' }; }
  async checkout(): Promise<CheckoutResult> { return 'failed'; }
  async manage(): Promise<string | null> { return null; }
}
