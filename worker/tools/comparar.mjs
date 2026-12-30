/**
 * PACE — a mesma pergunta às duas IAs, lado a lado:
 *
 *   npm run worker:comparar -- prato.jpg
 *   npm run worker:comparar -- "Cria-me um treino de pernas de 45 minutos"
 *
 * A Max responde com a mais simples depois de gastas as perguntas do mês. Isto
 * serve para ver se ela chega, com as tuas fotografias e as tuas perguntas, e
 * quanto custa mesmo cada uma. São dois pedidos a sério, pagos na tua conta da
 * Anthropic, com a chave que está em worker/.dev.vars.
 */

import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

/** Dólares por milhão de tokens: o que entra e o que sai. Guardar o prompt custa 1,25x, e relê-lo 0,1x. */
const PRICES = { 'claude-sonnet-5': [2, 10], 'claude-haiku-5-5': [0.1, 0.5] };
const TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

const worker = fileURLToPath(new URL('..', import.meta.url).href);
const vars = `${worker}.dev.vars`;
const key = process.env.ANTHROPIC_API_KEY
  ?? (existsSync(vars) ? readFileSync(vars, 'utf8').match(/^ANTHROPIC_API_KEY\s*=\s*"?([^"\s]+)/m)?.[1] : null);
if (!key) {
  console.error('Falta a chave: copia worker/.dev.vars.example para worker/.dev.vars e preenche ANTHROPIC_API_KEY.');
  process.exit(1);
}

// O npm muda de pasta: o caminho da fotografia é o de onde se escreveu o comando.
const from = (path) => resolve(process.env.INIT_CWD ?? process.cwd(), path);
const args = process.argv.slice(2);
const files = args.filter((arg) => existsSync(from(arg)) || TYPES[extname(arg).toLowerCase()]);
const text = args.filter((arg) => !files.includes(arg)).join(' ');
const photos = files.map(from);
const problem = args.length === 0 ? 'Diz o que perguntar: uma fotografia, ou uma frase entre aspas.'
  : photos.map((path) => {
    if (!existsSync(path)) return `Não encontro ${path}.`;
    if (!TYPES[extname(path).toLowerCase()]) return 'A fotografia tem de ser .jpg, .png ou .webp.';
    return statSync(path).size > 2 * 1024 * 1024 ? 'A fotografia tem mais de 2 MB. Reduz o tamanho e tenta outra vez.' : null;
  }).find(Boolean);
if (problem) {
  console.error(problem);
  process.exit(1);
}

const vite = await createServer({
  root: worker, configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, ws: false },
});
const { askClaude, DEFAULT_MODEL, SIMPLE_MODEL } = await vite.ssrLoadModule('/src/anthropic.ts');
const { requestSchema } = await vite.ssrLoadModule('/src/schema.ts');

const request = requestSchema.parse({
  message: text || 'O que tem esta refeição, e quantas calorias?',
  context: {
    today: new Date().toISOString().slice(0, 10), settings: { enabled: false, categories: {} }, profile: null,
  },
  attachments: photos.map((path) => ({
    kind: 'image',
    mediaType: TYPES[extname(path).toLowerCase()],
    data: readFileSync(path).toString('base64'),
    origin: 'photo',
  })),
});

for (const model of [DEFAULT_MODEL, SIMPLE_MODEL]) {
  const started = Date.now();
  const reply = await askClaude(request, key, model, true);
  console.log(`\n=== ${model} (${((Date.now() - started) / 1000).toFixed(1)} s) ===`);
  if (!reply.ok) {
    console.log('Não respondeu:', reply.failure, reply.upstreamStatus ?? '', reply.upstreamMessage ?? '');
    continue;
  }
  for (const block of reply.turn.blocks) {
    const items = block.items?.map((item) => (typeof item === 'string' ? item : `${item.label}: ${item.value}`));
    console.log(block.text ?? items?.map((item) => `- ${item}`).join('\n') ?? '');
  }
  for (const action of reply.turn.actions) {
    console.log(`[${action.label}]`);
    for (const item of action.draft?.items ?? []) {
      if (item.foodName) console.log(`  ${item.foodName}: ${item.quantity} ${item.unit}, ${item.food?.kcalPer100g ?? '?'} kcal por 100 g`);
    }
  }
  const [input, output] = PRICES[model] ?? [0, 0];
  const { usage } = reply;
  const dollars = (usage.input_tokens * input + (usage.cache_creation_input_tokens ?? 0) * input * 1.25
    + (usage.cache_read_input_tokens ?? 0) * input * 0.1 + usage.output_tokens * output) / 1e6;
  console.log(`Custou ${(dollars * 100).toFixed(2)} cêntimos de dólar.`);
}
await vite.close();
