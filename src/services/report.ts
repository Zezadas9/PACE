/**
 * Escrever a quem faz a PACE: uma mensagem, ou um problema.
 *
 * Nada sai daqui sem um toque de quem está a usar, e o que vai é o que se vê: o
 * que a pessoa escreveu, a versão da PACE, o ecrã, o telemóvel e a falha. Os
 * registos dela nunca vão. Ao denunciar uma resposta da IA, vai essa resposta.
 *
 * Não passa pela plataforma, de propósito: quando a aplicação não chega a
 * arrancar, isto é a única coisa que ainda tem de funcionar.
 */

import { APP } from '../core/constants';
import { language } from '../i18n';
import { isNativeApp } from '../platform/native';

const TIMEOUT_MS = 15_000;

const server = (): string => import.meta.env.VITE_PACE_API_URL?.trim().replace(/\/+$/, '') ?? '';

export const canReport = (): boolean => server() !== '';

/** O que falhou, em texto curto e sem endereços inteiros. */
export function describeFailure(error: Error, componentStack?: string | null): string {
  const lines = (text: string | null | undefined, limit: number): string[] => (text ?? '')
    .split('\n').map((line) => line.trim()).filter((line) => line !== '').slice(0, limit);
  const head = `${error.name}: ${error.message}`;
  const stack = lines(error.stack, 9).filter((line) => line !== head);
  return [head, ...stack, ...lines(componentStack, 6)]
    .join('\n')
    .replace(/(?:https?|file|capacitor):\/\/[^\s)]*\/([^/\s)]+)/g, '$1')
    .slice(0, 3000);
}

/**
 * O ecrã em que se estava, sem o que o endereço possa ter de pessoal: o código
 * de uma equipa anda no endereço do convite.
 */
export function placeOf(hash: string): string {
  const [first = '', second = ''] = hash.replace(/^#?\/?/, '').split(/[/?]/);
  const known = ['sessao', 'preparar', 'detalhe', 'historico', 'plano', 'dados', 'corrida'];
  return `/${/^[a-z-]{1,20}$/.test(first) ? first : ''}${known.includes(second) ? `/${second}` : ''}`;
}

export interface Details {
  build: string;
  place: string;
  device: string;
}

/** O que vai com a mensagem, para quem a envia o poder ler antes. */
export function details(): Details {
  const installed = window.matchMedia?.('(display-mode: standalone)').matches;
  return {
    build: `${APP.version} (${__BUILD_ID__})`,
    place: placeOf(window.location.hash),
    device: `${navigator.userAgent}${isNativeApp() ? ' [app]' : installed ? ' [instalada]' : ''}`.slice(0, 400),
  };
}

export type ReportOutcome = 'sent' | 'email' | 'limit' | 'failed';

export async function sendReport(report: {
  kind: 'mensagem' | 'erro';
  text: string;
  email?: string;
  failure?: string | null;
}): Promise<ReportOutcome> {
  try {
    const response = await fetch(`${server()}/api/mensagem`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        kind: report.kind,
        text: report.text,
        email: report.email?.trim() || null,
        failure: report.failure ?? null,
        language: language(),
        ...details(),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return 'sent';
    if (response.status === 429) return 'limit';
    const body = await response.json().catch(() => ({})) as { error?: string };
    return body.error === 'invalid_email' ? 'email' : 'failed';
  } catch {
    return 'failed';
  }
}
