/**
 * Os textos dos avisos que chegam com a aplicação fechada, na língua escolhida.
 *
 * Quem os escreve no ecrã é o service worker, que não tem dicionários: deixam-se
 * prontos na cache onde ele já lê a sequência. Ver `TEXTS` em `public/sw.js`.
 */

import { t } from '../i18n';

export const PUSH_TEXTS: Readonly<Record<string, string>> = {
  touchOne: t('{0} deu-te um toque 👋'),
  touchMany: t('{0} e {1} deram-te um toque 👋'),
  touchBody: t('{0} está à tua espera. Basta uma coisa hoje.'),
  streakTitle: t('A tua chama está à espera 🔥'),
  streakBody: t('Basta uma coisa hoje para chegares aos {0} dias. Dez minutos contam.'),
  streakStart: t('Basta uma coisa hoje para começares uma sequência. Dez minutos contam.'),
};

export async function rememberPushTexts(): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open('pace-estado');
    await cache.put('./_textos', new Response(JSON.stringify(PUSH_TEXTS), {
      headers: { 'content-type': 'application/json' },
    }));
  } catch {
    /* Sem eles, o aviso sai em português. */
  }
}
