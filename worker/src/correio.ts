/**
 * Os emails que a PACE envia: o código para recuperar a conta, e as mensagens
 * que as pessoas escrevem a quem faz a aplicação.
 *
 * Vão pela Brevo, que aceita um remetente confirmado sem se ter um domínio.
 * Quem quiser mudar de serviço muda este ficheiro, e mais nenhum.
 *
 * Sem chave e sem remetente configurados não se envia nada, e a aplicação não
 * oferece o que dependa disso.
 */

export interface CorreioEnv {
  /** A chave da Brevo. É um secret; ver tools/setup-email.mjs. */
  EMAIL_API_KEY?: string;
  /** De quem são os emails, e para onde vão as mensagens. É público. */
  EMAIL_FROM?: string;
}

const API = 'https://api.brevo.com/v3/smtp/email';
const TIMEOUT_MS = 10_000;

const EMAIL = /^[^\s@<>"',;:()[\]\\]+@[^\s@<>"',;:()[\]\\]+\.[^\s@<>"',;:()[\]\\.]{2,}$/;

/** O email limpo e em minúsculas, ou null se não for um. */
export function readEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && EMAIL.test(email) ? email : null;
}

export function emailConfigured(env: CorreioEnv): boolean {
  return Boolean(env.EMAIL_API_KEY?.trim() && readEmail(env.EMAIL_FROM));
}

const escapeHtml = (text: string): string => text
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface Email {
  to: string;
  subject: string;
  /** Um parágrafo por linha. Vai em texto e em HTML, com as mesmas palavras. */
  lines: string[];
  /** Uma linha que se quer ver ao longe: o código. */
  strong?: string;
  replyTo?: string | null;
}

/** Falso quando não saiu. O porquê fica no log, sem o endereço de ninguém. */
export async function sendEmail(
  env: CorreioEnv, email: Email, fetcher: typeof fetch = fetch,
): Promise<boolean> {
  const from = readEmail(env.EMAIL_FROM);
  const key = env.EMAIL_API_KEY?.trim();
  if (!from || !key) return false;

  const html = email.lines.map((line) => (line === email.strong
    ? `<p style="font-size:26px;letter-spacing:2px;font-family:monospace">${escapeHtml(line)}</p>`
    : `<p>${escapeHtml(line)}</p>`)).join('');

  try {
    const response = await fetcher(API, {
      method: 'POST',
      headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: 'PACE', email: from },
        to: [{ email: email.to }],
        ...(email.replyTo ? { replyTo: { email: email.replyTo } } : {}),
        subject: email.subject,
        textContent: email.lines.join('\n\n'),
        htmlContent: `<html><body style="font-family:sans-serif;font-size:16px;line-height:1.5">${html}</body></html>`,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return true;
    console.warn('email', response.status);
    return false;
  } catch {
    console.warn('email', 'sem resposta');
    return false;
  }
}
