/**
 * PACE — ler o que as pessoas escreveram, os problemas e as denúncias que enviaram:
 *
 *   npm run worker:mensagens
 *
 * Mostra tudo, do mais antigo para o mais recente. Depois de cada denúncia pergunta
 * se é para apagar a publicação denunciada, e no fim se é para apagar o que se
 * acabou de ler. Sem apagar, cada mensagem desaparece sozinha ao
 * fim de noventa dias.
 */

import { spawnSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';

const windows = process.platform === 'win32';
const KEY = /^mensagem:[0-9TZ:.-]+:[0-9a-f]{8}$/;
const FILE = /^[0-9a-f]{16}\.(jpg|mp4|webm)$/;
const TITLES = { erro: 'UM PROBLEMA', denuncia: 'UMA DENÚNCIA' };

function kv(...args) {
  const result = spawnSync('npx', ['wrangler', 'kv', 'key', ...args, '--binding', 'PUSH', '--remote'], {
    encoding: 'utf8', stdio: ['inherit', 'pipe', 'pipe'], shell: windows,
  });
  if (result.status !== 0) {
    console.error(result.stderr);
    console.error('Não cheguei às mensagens. Se for a primeira vez, entra com: npm run worker:login');
    process.exit(1);
  }
  return result.stdout;
}

/** Quem escreveu isto não é de confiança: nada de comandos escondidos para o terminal. */
const clean = (text) => String(text ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '');

const rl = createInterface({ input: process.stdin, output: process.stdout });
const yes = async (question) => (await rl.question(`\n${question} (s/N) `)).trim().toLowerCase() === 's';

/** Tira a publicação a quem a fez, com as fotografias e os vídeos dela. */
function removePost({ team, author, post }) {
  const key = `posts:${team}:${author}`;
  const known = JSON.parse(kv('list', '--prefix', key).replace(/^[^[]*/, '')).some(({ name }) => name === key);
  const posts = known ? JSON.parse(kv('get', key, '--text')) : [];
  const gone = posts.find(({ id }) => id === post);
  if (!gone) return false;
  const rest = posts.filter((entry) => entry !== gone);
  if (rest.length === 0) {
    kv('delete', key);
  } else {
    // Vai por um ficheiro: o terminal do Windows estraga o que tem aspas.
    const file = 'publicacoes.tmp.json';
    writeFileSync(file, JSON.stringify(rest));
    try {
      kv('put', key, '--path', file, '--ttl', String(30 * 24 * 3600));
    } finally {
      rmSync(file, { force: true });
    }
  }
  for (const { id } of gone.files) if (FILE.test(id)) kv('delete', `ficheiro:${team}:${author}:${id}`);
  return true;
}

const listing = kv('list', '--prefix', 'mensagem:');
const names = JSON.parse(listing.slice(listing.indexOf('['))).map(({ name }) => name).filter((name) => KEY.test(name));
if (names.length === 0) {
  console.log('Não há mensagens.');
  rl.close();
  process.exit(0);
}

for (const name of names) {
  let message;
  try {
    message = JSON.parse(kv('get', name, '--text'));
  } catch {
    continue;
  }
  console.log('\n----------------------------------------');
  console.log(`${clean(message.at).replace('T', ' ').slice(0, 16)}  ${TITLES[message.kind] ?? 'UMA MENSAGEM'}`);
  if (message.text) console.log(`\n${clean(message.text)}`);
  if (message.failure) console.log(`\n${clean(message.failure)}`);
  if (message.kind === 'denuncia') {
    const { team, author, post } = message.about ?? {};
    const known = /^[0-9A-Z]{8}$/.test(team) && /^[0-9a-f]{16}$/.test(author) && /^[0-9a-f]{16}$/.test(post);
    if (known && await yes('Apagar esta publicação para toda a equipa?')) {
      console.log(removePost({ team, author, post }) ? 'Publicação apagada.' : 'Já não existia.');
    }
    continue;
  }
  console.log(`\n${[message.build, message.language, message.place, message.device].map(clean).join(' | ')}`);
  console.log(message.email ? `Responder a: ${clean(message.email)}` : 'Não deixou email para responder.');
}

const clear = await yes(`Apagar ${names.length === 1 ? 'esta mensagem' : `estas ${names.length} mensagens`}?`);
rl.close();
if (clear) {
  for (const name of names) kv('delete', name);
  console.log('Apagado.');
}
