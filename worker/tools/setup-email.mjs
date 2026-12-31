/**
 * PACE — ligar o email. Corre-se uma vez:
 *
 *   npm run worker:email-setup
 *
 * Serve para duas coisas: recuperar a conta pelo email, e receber por lá as
 * mensagens que as pessoas escrevem. Enquanto não estiver feito, a aplicação não
 * oferece a primeira, e as mensagens leem-se com `npm run worker:mensagens`.
 *
 * Antes disto, na Brevo (brevo.com): confirmar o email da PACE como remetente, e
 * criar uma chave de API. A chave vai direita para os secrets do Worker, pedida
 * pelo wrangler: não passa por aqui nem fica em ficheiro nenhum.
 */

import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { createInterface } from 'node:readline/promises';

const CONFIG = new URL('../wrangler.toml', import.meta.url);
const toml = () => readFileSync(CONFIG, 'utf8');
const rl = createInterface({ input: process.stdin, output: process.stdout });
const windows = process.platform === 'win32';

function wrangler(args, input) {
  const result = spawnSync('npx', ['wrangler', ...args], {
    input, stdio: [input === undefined ? 'inherit' : 'pipe', 'inherit', 'inherit'], shell: windows,
  });
  if (result.status !== 0) {
    console.error(`\nO wrangler falhou em: wrangler ${args.join(' ')}`);
    console.error('Se for a primeira vez, entra primeiro com: npm run worker:login');
    process.exit(result.status ?? 1);
  }
}

const listed = spawnSync('npx', ['wrangler', 'secret', 'list'], {
  encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'], shell: windows,
});
// Sem saber o que já existe, não se cria nada: um segredo novo por cima do antigo
// deixava sem recuperação quem já a tivesse ligado.
if (listed.status !== 0) {
  console.error('\nNão consegui ver o que já está guardado. Entra primeiro com: npm run worker:login');
  process.exit(1);
}
const has = (name) => listed.stdout.includes(`"${name}"`);

const current = /^EMAIL_FROM\s*=\s*"([^"]*)"/m.exec(toml())?.[1] ?? '';
const typed = (await rl.question(
  `O email da PACE, já confirmado como remetente na Brevo${current ? ` (Enter para ficar ${current})` : ''}:\n> `,
)).trim() || current;
if (!/^[^\s@"]+@[^\s@"]+\.[^\s@"]{2,}$/.test(typed)) {
  console.error('\nIsso não parece um email. Volta a correr quando o tiveres.');
  process.exit(1);
}
writeFileSync(CONFIG, toml().replace(/^EMAIL_FROM\s*=.*$/m, () => `EMAIL_FROM = "${typed}"`));

const replace = !has('EMAIL_API_KEY')
  || (await rl.question('A chave da Brevo já está guardada. Substituir? (s/N) ')).trim().toLowerCase() === 's';
rl.close();
if (replace) {
  console.log('\nO wrangler vai pedir a chave da Brevo (começa por xkeysib-). Cola e carrega em Enter — não se vê o que escreves.');
  wrangler(['secret', 'put', 'EMAIL_API_KEY']);
}

if (has('RECOVERY_SECRET')) {
  console.log('O segredo da recuperação: já existe, fica o mesmo.');
} else {
  wrangler(['secret', 'put', 'RECOVERY_SECRET'],
    Buffer.from(webcrypto.getRandomValues(new Uint8Array(32))).toString('base64url'));
  console.log('O segredo da recuperação: criado.');
}
console.log('\nFalta publicar o Worker:\n\n  npm run worker:deploy\n');
