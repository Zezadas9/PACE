/**
 * PACE — Service worker.
 *
 * Exists for one reason: without it, an app added to the iPhone home screen is
 * a bookmark. It opens, finds no server, and shows nothing. With it, the shell
 * is cached and the app opens offline like a real app.
 *
 * Strategy, deliberately small:
 *   - navigations go to the network first and fall back to the cached shell, so
 *     a new deploy is picked up the moment the phone is online;
 *   - ficheiros com impressao digital no nome (o que o Vite gera em /assets/)
 *     sao cache-first: aquele URL nunca muda de conteudo, e uma copia em cache
 *     nunca fica velha;
 *   - os restantes — os icones, o manifesto — sao servidos da cache e
 *     atualizados em segundo plano. O nome deles nao muda quando a arte muda, e
 *     sem isto um icone corrigido so chegava ao telemovel quando alguem se
 *     lembrasse de subir a versao da cache. Foi assim que icones ja corrigidos
 *     continuaram semanas por corrigir no telemovel.
 *
 * Bump CACHE_VERSION when the precached list below changes.
 */

const CACHE_VERSION = 'v9';
const CACHE = `pace-${CACHE_VERSION}`;

/**
 * Uma cache a parte, que nao muda com a versao, para o pouco que o lembrete
 * da sequencia precisa de saber: quantos dias tem a sequencia. A aplicacao
 * escreve-o; o push le-o. Sem ele, o texto do aviso seria sempre o generico.
 */
const STATE_CACHE = 'pace-estado';
const STREAK_KEY = './_sequencia';
/** A equipa: onde se pergunta quem deu um toque, e com que senha. */
const TEAM_KEY = './_equipa';
/** Os textos dos avisos na lingua escolhida. Sem eles, ficam em portugues. */
const TEXTS_KEY = './_textos';
/** A hora do ultimo toque ja mostrado. */
const TOUCH_KEY = './_toque';

/**
 * A versao da arte dos icones. GERADO por tools/stamp-icons.cjs.
 *
 * Os nomes dos ficheiros sao fixos; o conteudo nao. Sem isto, um icone
 * corrigido ficava escondido atras da copia em cache — que foi exatamente o
 * que aconteceu, mais do que uma vez. Com o resumo dos bytes no URL, arte nova
 * e um URL novo, e um URL novo nunca esta em cache.
 */
const ICONS_VERSION = '7aec8f4d';

// So os que ainda sao imagens. Os outros sao vetor e vao dentro da aplicacao.
const ICON_NAMES = [
  'frequencia',
  'imc-alto',
  'imc-baixo',
  'imc-normal',
  'relaxamento',
  'saude',
];

/** Relative on purpose: the app is served from a repository subpath on Pages. */
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './apple-touch-icon.png',
  // A barra de navegacao e os ecras sao feitos destes icones: sem eles,
  // offline, a aplicacao aparece vazia.
  ...ICON_NAMES.map((name) => `./icons/${name}.png?v=${ICONS_VERSION}`),
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // One missing file must not fail the whole install.
      .then((cache) => Promise.allSettled(SHELL.map((url) => cache.add(url))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key !== CACHE && key !== STATE_CACHE)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    // So a aplicacao se guarda como a aplicacao. As paginas de legal/ tambem sao
    // navegacoes, e guardadas aqui apareciam em vez dela quando faltasse a rede.
    const root = new URL('./', self.location.href).pathname;
    const isApp = url.pathname === root || url.pathname === `${root}index.html`;
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (isApp && response.ok) {
            const copy = response.clone();
            void caches.open(CACHE).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html').then((hit) => hit ?? Response.error())),
    );
    return;
  }

  // O Vite poe tudo o que tem impressao digital no nome em /assets/. Fora dai,
  // o nome nao muda quando o conteudo muda — e por isso e que estes precisam de
  // ser revalidados. Uma regra por pasta le-se; uma regra por forma do nome
  // apanhava "melhor-sequencia.png" como se fosse um hash.
  const fingerprinted = url.pathname.includes('/assets/');

  event.respondWith(
    caches.match(request).then((hit) => {
      const fresh = fetch(request).then((response) => {
        // Respostas opacas ou com erro nao valem a pena guardar.
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          void caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      });

      if (!hit) return fresh;
      if (fingerprinted) return hit;

      // Serve o que esta em cache e vai buscar o novo para a proxima vez: rapido
      // agora, atualizado a seguir. Se nao houver rede, o `catch` deixa a copia
      // em cache continuar a ser a resposta.
      void fresh.catch(() => undefined);
      return hit;
    }),
  );
});

/** Os mesmos textos que src/services/pushTexts.ts manda traduzidos. */
const TEXTS = {
  touchOne: '{0} deu-te um toque 👋',
  touchMany: '{0} e {1} deram-te um toque 👋',
  touchBody: '{0} está à tua espera. Basta uma coisa hoje.',
  streakTitle: 'A tua chama está à espera 🔥',
  streakBody: 'Basta uma coisa hoje para chegares aos {0} dias. Dez minutos contam.',
  streakStart: 'Basta uma coisa hoje para começares uma sequência. Dez minutos contam.',
};

const fill = (text, ...values) => text.replace(/\{(\d)\}/g, (_, index) => String(values[Number(index)]));

async function readState(key) {
  try {
    const hit = await (await caches.open(STATE_CACHE)).match(key);
    return hit ? await hit.json() : null;
  } catch {
    return null;
  }
}

/** Espera-se pouco: um push que nao mostra nada faz o sistema cortar os avisos. */
const TOUCH_TIMEOUT_MS = 6000;
const TOUCH_FRESH_MS = 12 * 3600 * 1000;

/**
 * Quem deu um toque desde o ultimo aviso.
 *
 * O push nao diz porque veio. Se ha um toque por mostrar, foi por isso; se nao
 * ha, foi o lembrete da sequencia.
 */
async function newTouches() {
  const team = await readState(TEAM_KEY);
  if (!team) return null;
  const seen = (await readState(TOUCH_KEY))?.at ?? '';
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TOUCH_TIMEOUT_MS);
  try {
    const { url, ...who } = team;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(who),
      signal: abort.signal,
    });
    if (!response.ok) return null;
    const answer = await response.json();
    // Um toque de ontem que nao chegou ja nao serve: hoje e outro dia.
    const recent = new Date(Date.now() - TOUCH_FRESH_MS).toISOString();
    const fresh = answer.touches.filter((touch) => touch.at > seen && touch.at > recent);
    if (fresh.length === 0) return null;
    const last = fresh.map((touch) => touch.at).sort().at(-1);
    await (await caches.open(STATE_CACHE)).put(TOUCH_KEY, new Response(JSON.stringify({ at: last })));
    return { team: answer.team, names: fresh.map((touch) => touch.nick) };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * O lembrete da sequencia, e os toques da equipa.
 *
 * O push chega vazio — o servidor nao sabe nada da sequencia, de proposito — e
 * o texto escreve-se aqui, com o numero que a aplicacao deixou na cache. So
 * chega quando o dia ainda nao fechou: e o servidor que decide isso.
 *
 * `tag` fixa: se por algum motivo chegarem dois, o segundo substitui o
 * primeiro em vez de se empilhar.
 */
self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    const [touched, saved] = await Promise.all([newTouches(), readState(TEXTS_KEY)]);
    const texts = { ...TEXTS, ...saved };
    if (touched) {
      const { names } = touched;
      await self.registration.showNotification(
        names.length === 1
          ? fill(texts.touchOne, names[0])
          : fill(texts.touchMany, names.slice(0, -1).join(', '), names.at(-1)),
        {
          body: fill(texts.touchBody, touched.team),
          tag: 'pace-equipa',
          renotify: true,
          icon: './apple-touch-icon.png',
          badge: './apple-touch-icon.png',
          data: { route: '/equipa' },
        },
      );
      return;
    }

    // Sem o numero, fica o texto generico.
    const days = Number((await readState(STREAK_KEY))?.days) || 0;

    const body = days > 0
      ? fill(texts.streakBody, days + 1)
      : texts.streakStart;

    await self.registration.showNotification(texts.streakTitle, {
      body,
      tag: 'pace-sequencia',
      icon: './apple-touch-icon.png',
      badge: './apple-touch-icon.png',
      data: { route: '/hoje' },
    });
  })());
});

/**
 * Notification taps.
 *
 * Focus an open window if there is one, otherwise open the app, and tell it
 * which route the notification pointed at.
 */
self.addEventListener('notificationclick', (event) => {
  const route = event.notification?.data?.route ?? null;
  event.notification.close();

  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    });

    for (const client of clients) {
      client.postMessage({ type: 'notification-tap', route });
      if ('focus' in client) return client.focus();
    }

    if (self.clients.openWindow) {
      return self.clients.openWindow(route ? `./#${route}` : './');
    }
    return undefined;
  })());
});
