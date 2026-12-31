/** Mexe na PACE dentro da app, pela mesma porta das ferramentas de programador do Chrome. */

export const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

export async function until(what, ask, ms = 30_000) {
  const end = Date.now() + ms;
  for (;;) {
    const answer = await Promise.resolve().then(ask).catch(() => null);
    if (answer) return answer;
    if (Date.now() > end) throw new Error(`à espera de: ${what}`);
    await wait(300);
  }
}

/** Corre dentro da página, antes de cada pedido. */
const HELPERS = `(() => {
  if (window.__pace) return;
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest('[inert]'); };
  const name = (e) => (e.getAttribute('aria-label') || e.innerText || '').replace(/\\s+/g, ' ').trim();
  const all = (selector) => [...document.querySelectorAll(selector)].filter(seen);
  window.__pace = {
    text: () => document.body.innerText,
    click(text) {
      const found = all('button, a, [role=switch], [role=radio]');
      const target = found.filter((e) => name(e) === text).at(-1) ?? found.find((e) => name(e).startsWith(text));
      if (!target) return false;
      target.scrollIntoView({ block: 'center' });
      target.click();
      return true;
    },
    pick(selector) { const target = all(selector)[0]; target?.click(); return Boolean(target); },
    fill(selector, value) {
      const target = all(selector)[0];
      if (!target) return false;
      const kind = target.tagName === 'SELECT' ? HTMLSelectElement : HTMLInputElement;
      Object.getOwnPropertyDescriptor(kind.prototype, 'value').set.call(target, value);
      target.dispatchEvent(new Event(target.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
      return true;
    },
  };
})();`;

/** Liga-se à página que estiver aberta em `port`. */
export async function connect(port) {
  const target = await until(`a página da app na porta ${port}`, async () => {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    return list.find(({ type, url }) => type === 'page' && /localhost/.test(url));
  }, 60_000);
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });

  const problems = [];
  const waiting = new Map();
  let last = 0;
  socket.onmessage = ({ data }) => {
    const { id, result, error, method, params } = JSON.parse(data);
    if (id) {
      waiting.get(id)?.(error ? { error } : result);
      waiting.delete(id);
    } else if (method === 'Runtime.exceptionThrown') {
      const { exception, text } = params.exceptionDetails;
      void inWords(exception ?? { value: text }).then((words) => problems.push(`por apanhar: ${words}`));
    } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      void Promise.all(params.args.map(inWords)).then((words) => problems.push(words.join(' ')));
    }
  };
  // Com a ligação cortada, quem estava à espera tem de o saber.
  socket.onclose = () => { for (const answer of waiting.values()) answer({ error: { message: 'a app desligou-se' } }); };
  const send = (method, params = {}) => new Promise((resolve) => {
    if (socket.readyState !== WebSocket.OPEN) { resolve({ error: { message: 'a app desligou-se' } }); return; }
    last += 1;
    waiting.set(last, resolve);
    socket.send(JSON.stringify({ id: last, method, params }));
  });
  /** Um objeto chega só com o nome: é preciso ir perguntar à página o que tem dentro. */
  const inWords = async ({ value, description, objectId, className }) => {
    if (!objectId || className !== 'Object') return value ?? description;
    const { result } = await send('Runtime.callFunctionOn', {
      objectId, functionDeclaration: 'function () { return JSON.stringify(this); }', returnByValue: true,
    });
    return result?.value ?? description;
  };
  await send('Runtime.enable');

  const run = async (expression) => {
    const { result, exceptionDetails, error } = await send('Runtime.evaluate', {
      expression: `${HELPERS} ${expression}`, awaitPromise: true, returnByValue: true, userGesture: true,
    });
    if (error || exceptionDetails) throw new Error(exceptionDetails?.exception?.description ?? error?.message ?? 'falhou');
    return result.value;
  };
  const call = (name, ...args) => run(`window.__pace.${name}(${args.map((arg) => JSON.stringify(arg)).join(', ')})`);

  return {
    problems,
    run,
    text: () => call('text'),
    route: () => run('location.hash'),
    go: async (route) => { await run(`location.hash = ${JSON.stringify(route)}`); await wait(900); },
    fill: (selector, value) => call('fill', selector, value),
    pick: (selector) => call('pick', selector),
    click: async (text) => { await until(`o botão "${text}"`, () => call('click', text), 10_000); await wait(500); },
    says: (text, ms) => until(`o texto "${text}"`, async () => (await call('text')).includes(text), ms),
    close: () => socket.close(),
  };
}

/** Responde às perguntas do início, como quem abre a PACE pela primeira vez. */
export async function begin(page) {
  await page.click('Começar');
  for (let step = 0; step < 12 && !(await page.run("location.hash.startsWith('#/hoje')")); step += 1) {
    await page.fill('input[id*=name]', 'Rita');
    await page.fill('[id*=birth][id*=day]', '10');
    await page.fill('select[id*=birth]', '1');
    await page.fill('[id*=birth][id*=year]', '2000');
    await page.fill('input[id*=height]', '170');
    await page.fill('input[id*=weight]', '70');
    if (/alcançar/.test(await page.text())) await page.pick('.ob-body button[aria-pressed=false]');
    await page.pick('.ob-foot .btn-primary');
    await wait(600);
  }
  await page.click('Saltar');
}
