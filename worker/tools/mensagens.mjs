/**
 * PACE — ler o que as pessoas escreveram, e os problemas que enviaram:
 *
 *   npm run worker:mensagens
 *
 * Mostra tudo, do mais antigo para o mais recente, e no fim pergunta se é para
 * apagar o que se acabou de ler. Sem apagar, cada mensagem desaparece sozinha ao
 * fim de noventa dias.
 */

import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';

const windows = process.platform === 'win32';
const KEY = /^mensagem:[0-9TZ:.-]+:[0-9a-f]{8}$/;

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

const listing = kv('list', '--prefix', 'mensagem:');
const names = JSON.parse(listing.slice(listing.indexOf('['))).map(({ name }) => name).filter((name) => KEY.test(name));
if (names.length === 0) {
  console.log('Não há mensagens.');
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
  console.log(`${clean(message.at).replace('T', ' ').slice(0, 16)}  ${message.kind === 'erro' ? 'UM PROBLEMA' : 'UMA MENSAGEM'}`);
  if (message.text) console.log(`\n${clean(message.text)}`);
  if (message.failure) console.log(`\n${clean(message.failure)}`);
  console.log(`\n${[message.build, message.language, message.place, message.device].map(clean).join(' | ')}`);
  console.log(message.email ? `Responder a: ${clean(message.email)}` : 'Não deixou email para responder.');
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
const answer = await rl.question(`\nApagar ${names.length === 1 ? 'esta mensagem' : `estas ${names.length} mensagens`}? (s/N) `);
rl.close();
if (answer.trim().toLowerCase() === 's') {
  for (const name of names) kv('delete', name);
  console.log('Apagado.');
}
