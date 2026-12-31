/**
 * PACE — a conta.
 *
 * Uma conta é um código, e mais nada: sem palavra-passe, e sem email para quem
 * não quiser. Do código saem três coisas — o nome da conta, a senha para a abrir,
 * e a chave que cifra os dados — e só as duas primeiras saem do telemóvel. O
 * servidor guarda um bloco que não sabe ler.
 *
 * Isto resolve o ponto mais fraco da aplicação, que era ter tudo num telemóvel
 * só. E tem um preço que os ecrãs têm de dizer: sem o código, ninguém recupera
 * a conta. Quem não quiser esse risco liga um email, e aí o servidor passa a ter
 * uma cópia cifrada do código, para o poder devolver. É a pessoa que escolhe.
 *
 * Do que vai para a conta ficam de fora as coisas deste aparelho: a licença, os
 * avisos — que cada telemóvel autoriza por si — e o próprio código.
 */

import { APP } from '../core/constants';
import type { AccountSettings } from '../core/types';
import { mergeSnapshots } from '../data/merge';
import { emptySnapshot, type Snapshot } from '../data/snapshot';
import type { Store } from '../data/store';
import type { Repositories } from '../data/repositories';
import type { AccountCredentials, LinkAnswer, LinkedEmail, MailCode, MailProof, Platform } from '../platform/types';
import { setAccountCredentials } from '../platform/web/account';

export interface AccountContext {
  repos: Repositories;
  store: Store;
  platform: Platform;
}

/* --- O código ---------------------------------------------------------------------- */

/** Sem I, L, O nem U: são as letras que se confundem ao copiar à mão. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_LENGTH = 20;

/** "PACE-7K2QM-…": cem bits ao acaso, que não se adivinham. */
export function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  return format([...bytes].map((byte) => ALPHABET[byte % 32]).join(''));
}

function format(symbols: string): string {
  return ['PACE', ...(symbols.match(/.{5}/g) ?? [])].join('-');
}

/** Aceita o código como a pessoa o escrever: minúsculas, espaços, O por 0. */
export function readCode(typed: string): string | null {
  const text = typed.toUpperCase().replace(/[^0-9A-Z]/g, '');
  const symbols = (text.length === CODE_LENGTH + 4 && text.startsWith('PACE') ? text.slice(4) : text)
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  const valid = symbols.length === CODE_LENGTH && [...symbols].every((symbol) => ALPHABET.includes(symbol));
  return valid ? format(symbols) : null;
}

/* --- Cifrar ------------------------------------------------------------------------- */

interface Keys {
  credentials: AccountCredentials;
  key: CryptoKey;
}

/** Quem é a conta deste telemóvel, para o servidor. Null sem conta. */
export async function credentialsOf(repos: Repositories): Promise<AccountCredentials | null> {
  const { code } = accountOf(repos);
  return code ? (await keysOf(code)).credentials : null;
}

const encoder = new TextEncoder();

function hex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function keysOf(code: string): Promise<Keys> {
  const secret = await crypto.subtle.importKey(
    'raw', encoder.encode(code), 'HKDF', false, ['deriveBits', 'deriveKey'],
  );
  const derive = (info: string): HkdfParams => ({
    name: 'HKDF', hash: 'SHA-256', salt: encoder.encode('pace-conta-1'), info: encoder.encode(info),
  });
  const [id, token, key] = await Promise.all([
    crypto.subtle.deriveBits(derive('id'), secret, 128),
    crypto.subtle.deriveBits(derive('senha'), secret, 256),
    crypto.subtle.deriveKey(
      derive('dados'), secret, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
    ),
  ]);
  return { credentials: { id: hex(id), token: hex(token) }, key };
}

async function through(
  bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream,
): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

const IV_BYTES = 12;

/** Um byte a dizer se vai comprimido, doze ao acaso, e o resto cifrado. Em base64. */
async function seal(json: string, key: CryptoKey): Promise<string> {
  const zipped = typeof CompressionStream !== 'undefined';
  const plain = encoder.encode(json);
  const body = zipped ? await through(plain, new CompressionStream('gzip')) : plain;
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, body));

  const all = new Uint8Array(1 + IV_BYTES + sealed.length);
  all[0] = zipped ? 1 : 0;
  all.set(iv, 1);
  all.set(sealed, 1 + IV_BYTES);
  // Aos bocados: `String.fromCharCode` com um megabyte de argumentos rebenta.
  let binary = '';
  for (let at = 0; at < all.length; at += 0x8000) {
    binary += String.fromCharCode(...all.subarray(at, at + 0x8000));
  }
  return btoa(binary);
}

async function open(data: string, key: CryptoKey): Promise<Snapshot> {
  const all = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
  const body = new Uint8Array(await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: all.slice(1, 1 + IV_BYTES) }, key, all.slice(1 + IV_BYTES),
  ));
  const plain = all[0] === 1 ? await through(body, new DecompressionStream('gzip')) : body;
  return JSON.parse(new TextDecoder().decode(plain)) as Snapshot;
}

/* --- O que vai e o que fica ----------------------------------------------------------- */

/** O que é da pessoa, sem o que é deste telemóvel. */
function portable(snapshot: Snapshot): Snapshot {
  const blank = emptySnapshot().settings;
  return {
    ...snapshot,
    savedAt: null,
    appVersion: APP.version,
    settings: {
      ...snapshot.settings,
      licence: blank.licence,
      account: blank.account,
      backup: blank.backup,
      notifications: blank.notifications,
    },
  };
}

/** Escreve por cima, deixando ficar o que é deste telemóvel. */
function apply(store: Store, next: Snapshot): void {
  const here = store.snapshot.settings;
  store.replace({
    ...next,
    settings: {
      ...next.settings,
      licence: here.licence,
      account: here.account,
      backup: here.backup,
      notifications: here.notifications,
      // Uma PACE mais antiga no outro telemóvel não sabe o que é uma equipa.
      team: next.settings.team ?? here.team,
    },
  });
}

async function fingerprint(json: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', encoder.encode(json)));
}

const packed = (store: Store): string => JSON.stringify(portable(store.snapshot));

export function accountOf(repos: Repositories): AccountSettings {
  return repos.settings.get().account;
}

/* --- Sincronizar ---------------------------------------------------------------------- */

/**
 * - `off`: não há conta neste telemóvel.
 * - `ok`: a conta e o telemóvel dizem o mesmo.
 * - `offline`: não se chegou ao servidor. Nada se perdeu.
 * - `later`: o servidor ainda não mostra o que se guardou há pouco.
 * - `missing`: a conta foi apagada noutro telemóvel.
 * - `outdated`: o outro telemóvel tem uma versão mais recente da PACE.
 */
export type SyncOutcome = 'off' | 'ok' | 'offline' | 'later' | 'missing' | 'outdated';

/** O KV do servidor leva até um minuto a espalhar o que se escreve. */
const SETTLE_MS = 5 * 60_000;

let running: Promise<SyncOutcome> | null = null;

/** Uma de cada vez: duas ao mesmo tempo guardavam uma por cima da outra. */
export function syncAccount(context: AccountContext): Promise<SyncOutcome> {
  running ??= sync(context)
    // Um bloco que não se deixa abrir não é motivo para mexer em nada aqui.
    .catch((): SyncOutcome => 'offline')
    .finally(() => { running = null; });
  return running;
}

async function sync({ repos, store, platform }: AccountContext): Promise<SyncOutcome> {
  const { code } = accountOf(repos);
  if (!code) {
    setAccountCredentials(null);
    return 'off';
  }
  const { credentials, key } = await keysOf(code);
  setAccountCredentials(credentials);

  // Outro telemóvel pode guardar entre a leitura e a escrita. Recomeça-se.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const account = accountOf(repos);
    const before = packed(store);
    const unchanged = await fingerprint(before) === account.hash;

    const remote = await platform.account.read(credentials, account.version);
    if (accountOf(repos).code !== code) return 'off';
    if (remote.state === 'failed') return 'offline';

    if (remote.state === 'missing') {
      if (account.version === null) {
        // Uma conta por estrear.
      } else {
        const recent = account.savedAt !== null
          && Date.now() - new Date(account.savedAt).getTime() < SETTLE_MS;
        return recent ? 'later' : 'missing';
      }
    } else if (remote.version !== account.version) {
      if (account.savedAt && remote.updatedAt < account.savedAt) return 'later';
      if (remote.data === null) return 'offline';
      const theirs = await open(remote.data, key);
      if (theirs.schemaVersion > APP.schemaVersion) return 'outdated';

      // Sem mudanças deste lado, fica o que o outro escreveu — apagados
      // incluídos. Comparar outra vez o texto apanha o que se mexeu entretanto.
      const clean = unchanged && packed(store) === before;
      apply(store, clean ? theirs : mergeSnapshots(store.snapshot, theirs));
      const after = packed(store);
      repos.settings.updateAccount({
        version: remote.version,
        savedAt: remote.updatedAt,
        hash: clean ? await fingerprint(after) : null,
      });
      if (clean) return 'ok';
    } else if (unchanged) {
      return 'ok';
    }

    const json = packed(store);
    const saved = await platform.account.save(
      credentials, accountOf(repos).version, await seal(json, key),
    );
    if (accountOf(repos).code !== code) return 'off';
    if (saved.state === 'failed') return 'offline';
    if (saved.state === 'conflict') continue;
    repos.settings.updateAccount({
      version: saved.version, savedAt: saved.updatedAt, hash: await fingerprint(json),
    });
    return 'ok';
  }
  return 'later';
}

/* --- Entrar e sair --------------------------------------------------------------------- */

const NONE: AccountSettings = { code: null, version: null, savedAt: null, hash: null };

/** Cria a conta com um código que a pessoa já viu e guardou. */
export async function createAccount(context: AccountContext, code: string): Promise<boolean> {
  await running;
  context.repos.settings.updateAccount({ ...NONE, code });
  if (await syncAccount(context) === 'ok') return true;
  leaveAccount(context.repos);
  return false;
}

export type JoinOutcome = 'ok' | 'invalid' | 'unknown' | 'offline' | 'outdated';

/** Entra numa conta que já existe. O que já houver neste telemóvel junta-se. */
export async function joinAccount(context: AccountContext, typed: string): Promise<JoinOutcome> {
  const { repos, store, platform } = context;
  const code = readCode(typed);
  if (!code) return 'invalid';

  await running;
  const { credentials, key } = await keysOf(code);
  const remote = await platform.account.read(credentials, null);
  if (remote.state === 'missing') return 'unknown';
  if (remote.state === 'failed' || remote.data === null) return 'offline';

  const theirs = await open(remote.data, key).catch(() => null);
  if (!theirs) return 'offline';
  if (theirs.schemaVersion > APP.schemaVersion) return 'outdated';

  apply(store, mergeSnapshots(store.snapshot, theirs, true));
  // Sem marca de igual: se se juntou alguma coisa, a próxima volta guarda-a.
  repos.settings.updateAccount({
    code, version: remote.version, savedAt: remote.updatedAt, hash: null,
  });
  setAccountCredentials(credentials);
  await store.flush();
  return 'ok';
}

/** Esquece a conta neste telemóvel. Os dados ficam, aqui e lá. */
export function leaveAccount(repos: Repositories): void {
  repos.settings.updateAccount(NONE);
  setAccountCredentials(null);
}

/** Apaga a conta no servidor. Neste telemóvel os dados ficam. */
export async function deleteAccount({ repos, platform }: AccountContext): Promise<boolean> {
  const { code } = accountOf(repos);
  if (!code) return true;
  await running;
  const { credentials } = await keysOf(code);
  if (!await platform.account.remove(credentials)) return false;
  leaveAccount(repos);
  return true;
}

/* --- Recuperar pelo email --------------------------------------------------------------- */

export async function linkedEmail({ repos, platform }: AccountContext): Promise<LinkedEmail> {
  const credentials = await credentialsOf(repos);
  return credentials ? platform.account.linkedEmail(credentials) : { state: 'failed' };
}

export async function askLink({ repos, platform }: AccountContext, email: string): Promise<MailCode> {
  const credentials = await credentialsOf(repos);
  return credentials ? platform.account.askLink(credentials, email) : { state: 'failed' };
}

/** É aqui, e só aqui, que o código da conta sai do telemóvel. */
export async function confirmLink({ repos, platform }: AccountContext, proof: MailProof): Promise<LinkAnswer> {
  const { code } = accountOf(repos);
  const credentials = await credentialsOf(repos);
  return code && credentials ? platform.account.confirmLink(credentials, proof, code) : { state: 'failed' };
}

export async function unlinkEmail({ repos, platform }: AccountContext): Promise<boolean> {
  const credentials = await credentialsOf(repos);
  return credentials !== null && platform.account.unlinkEmail(credentials);
}

/** Troca o código que veio por email pelo da conta, e entra nela. */
export async function recoverAccount(
  context: AccountContext, proof: MailProof,
): Promise<JoinOutcome | 'code' | 'limit'> {
  const answer = await context.platform.account.openRecovery(proof);
  if (answer.state === 'failed') return 'offline';
  if (answer.state !== 'ok') return answer.state;
  return joinAccount(context, answer.account);
}

/** Volta a guardar uma conta que foi apagada noutro telemóvel. */
export function reviveAccount(context: AccountContext): Promise<SyncOutcome> {
  context.repos.settings.updateAccount({ version: null, savedAt: null, hash: null });
  return syncAccount(context);
}
