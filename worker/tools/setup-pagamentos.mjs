/**
 * PACE — preparar os pagamentos no Cloudflare. Corre-se uma vez:
 *
 *   npm run worker:pagamentos-setup
 *
 * Pede o que só tu podes saber (a chave do Stripe), gera o que tem de ser
 * secreto, e cria o armazenamento das licenças. Os segredos vão direitos para os
 * secrets do Worker pelo stdin do wrangler — nenhum fica em ficheiro.
 *
 * Só o que é público é escrito no wrangler.toml: o preço. Enquanto ele estiver
 * vazio, a aplicação não cobra nada a ninguém — é o estado em que o repositório
 * vive.
 *
 * O que fazer antes no painel do Stripe está no README, em "Configurar".
 */

import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { createInterface } from 'node:readline/promises';

const CONFIG = new URL('../wrangler.toml', import.meta.url);
const toml = () => readFileSync(CONFIG, 'utf8');
const rl = createInterface({ input: process.stdin, output: process.stdout });

function wrangler(args, input) {
  const result = spawnSync('npx', ['wrangler', ...args], {
    input,
    stdio: [input === undefined ? 'inherit' : 'pipe', 'inherit', 'inherit'],
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    console.error(`\nO wrangler falhou em: wrangler ${args.join(' ')}`);
    process.exit(result.status ?? 1);
  }
}

function capture(args) {
  const result = spawnSync('npx', ['wrangler', ...args], {
    encoding: 'utf8',
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: process.platform === 'win32',
  });
  return `${result.stdout ?? ''}${result.stderr ?? ''}`;
}

/** Escreve (ou substitui) uma variável pública no bloco [vars]. */
function setVar(name, value) {
  const linha = `${name} = "${value}"`;
  const texto = toml();
  writeFileSync(CONFIG, new RegExp(`^${name}\\s*=.*$`, 'm').test(texto)
    ? texto.replace(new RegExp(`^${name}\\s*=.*$`, 'm'), linha)
    : texto.replace(/^\[vars\]\s*$/m, (bloco) => `${bloco}\n${linha}`));
}

/*
 * O que ficou por preencher.
 *
 * Uma resposta em branco salta o passo em vez de abortar tudo: uma conta nova
 * do Stripe demora a ser aprovada, e ficar preso num prompt por causa disso era
 * um mau desenho. Volta-se a correr, e so falta o que falta.
 */
const pendentes = [];

/** O que uma variável pública tem agora no wrangler.toml. */
const getVar = (name) => toml().match(new RegExp(`^${name}\\s*=\\s*"([^"]*)"`, 'm'))?.[1] ?? '';

/**
 * Um segredo, pedido pelo wrangler e nao por nos.
 *
 * O valor nunca passa por este script. Quem o pede e o wrangler, que o esconde
 * enquanto se escreve e o manda direito para a Cloudflare. Ganha-se mais do
 * que discricao: um prompt nosso a espera de texto engolia tudo o que se
 * escrevesse, e um comando escrito por engano ficava guardado como se fosse
 * uma chave. Ja aconteceu tres vezes.
 */
async function secret(name, descricao) {
  if (capture(['secret', 'list']).includes(`"${name}"`)) {
    const resposta = (await rl.question(`${name} ja esta guardado. Substituir? (s/N) `)).trim();
    if (resposta.toLowerCase() !== 's') return;
  }

  console.log('');
  console.log(descricao);
  const tem = (await rl.question('Tens isso a mao agora? (s/N) ')).trim().toLowerCase();
  if (tem !== 's') {
    pendentes.push(name);
    return;
  }

  console.log('O wrangler vai pedir o valor. Cola e carrega em Enter — nao se ve o que escreves.');
  wrangler(['secret', 'put', name]);
}

/* --- O armazenamento das licenças ------------------------------------------ */

const NAMESPACE = 'pace-licencas';

function hasBinding() {
  return /binding\s*=\s*"LICENCAS"/.test(toml());
}

function existingId() {
  const output = capture(['kv', 'namespace', 'list']);
  const pares = [
    ...output.matchAll(/"id"\s*:\s*"([0-9a-f]{32})"[^}]*?"title"\s*:\s*"([^"]+)"/g),
    ...output.matchAll(/"title"\s*:\s*"([^"]+)"[^}]*?"id"\s*:\s*"([0-9a-f]{32})"/g),
  ];
  for (const [, primeiro, segundo] of pares) {
    const id = /^[0-9a-f]{32}$/.test(primeiro) ? primeiro : segundo;
    const titulo = id === primeiro ? segundo : primeiro;
    if (titulo.includes(NAMESPACE)) return id;
  }
  return null;
}

function store() {
  if (hasBinding()) {
    console.log('Armazenamento das licenças: já ligado.');
    return;
  }
  let id = existingId();
  if (!id) {
    wrangler(['kv', 'namespace', 'create', NAMESPACE, '--binding', 'LICENCAS', '--update-config']);
    if (hasBinding()) {
      console.log('Armazenamento das licenças: criado e ligado.');
      return;
    }
    id = existingId();
  }
  if (!id) {
    console.error('Criei o armazenamento mas nao consegui descobrir o id dele.');
    console.error('Corre `npx wrangler kv namespace list` e acrescenta ao wrangler.toml:');
    console.error('');
    console.error('[[kv_namespaces]]');
    console.error('binding = "LICENCAS"');
    console.error('id = "<o id>"');
    process.exit(1);
  }
  writeFileSync(CONFIG, `${toml().trimEnd()}

# Onde ficam as licencas. Escrito por tools/setup-pagamentos.mjs.
[[kv_namespaces]]
binding = "LICENCAS"
id = "${id}"
`);
  console.log('Armazenamento das licenças: ligado.');
}

/* --- A volta toda ----------------------------------------------------------- */

// Assina os cartoes de licenca. Gerado aqui, nunca escrito em lado nenhum: se
// se perder, os cartoes que andam por ai deixam de valer e a aplicacao pede
// outro — o que acontece sozinho na abertura seguinte.
if (!capture(['secret', 'list']).includes('"LICENCE_SECRET"')) {
  const bytes = webcrypto.getRandomValues(new Uint8Array(32));
  wrangler(['secret', 'put', 'LICENCE_SECRET'], Buffer.from(bytes).toString('base64url'));
  console.log('Chave de assinatura das licenças: criada.');
} else {
  console.log('Chave de assinatura das licenças: já existe.');
}

await secret('STRIPE_SECRET_KEY', 'A chave do Stripe, a verdadeira: começa por rk_live_ ou sk_live_.\nA de teste (com _test_) é só para o ficheiro .dev.vars deste computador.');
await secret('ACCESS_CODE', 'O código que dá a PREMIUM grátis para sempre a quem o souber.\nInventa um difícil de adivinhar, com 12 letras e números ou mais.');
await secret('ACCESS_CODE_MAX', 'O código que dá a MAX grátis para sempre a quem o souber.\nTem de ser diferente do da premium.');

async function pedirPreco(versao, variavel) {
  const preco = (await rl.question(
    `\nO preço da ${versao} no Stripe (começa por price_):\n(Enter para deixar como está)\n> `,
  )).trim();

  if (!preco) {
    if (!getVar(variavel)) pendentes.push(`o preço da ${versao}`);
    return;
  }
  if (!/^price_[A-Za-z0-9]+$/.test(preco)) {
    console.error('');
    console.error('Um preço do Stripe começa por "price_", e o que escreveste não.');
    console.error('Se copiaste o do produto (prod_…), o do preço está dentro dele.');
    console.error('Se querias correr um comando, sai primeiro com Ctrl+C.');
    process.exit(1);
  }
  // Os antigos da Max ficam a seguir: é por eles que se sabe quem já a paga.
  const antigos = variavel === 'STRIPE_PRICE_ID_MAX'
    ? getVar(variavel).split(',').filter((antigo) => antigo && antigo !== preco) : [];
  setVar(variavel, [preco, ...antigos].join(','));
  console.log(`Preço da ${versao}: escrito no wrangler.toml.`);
}

await pedirPreco('premium', 'STRIPE_PRICE_ID');
await pedirPreco('Max', 'STRIPE_PRICE_ID_MAX');

store();
rl.close();
if (pendentes.length > 0) {
  console.log(`\nFicou por preencher: ${pendentes.join(', ')}.`);
  console.log('Volta a correr `npm run worker:pagamentos-setup` quando tiveres isso.');
  console.log('O que já está feito fica como está, e até lá não se cobra nada a ninguém.');
} else {
  console.log('\nFalta publicar o Worker:\n\n  npm run worker:deploy\n');
}
