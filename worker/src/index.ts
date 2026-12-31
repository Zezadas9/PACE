/**
 * PACE — o backend do assistente.
 *
 * Um endpoint, `POST /api/coach`. É o único sítio de todo o projeto que conhece
 * a chave da Anthropic: o frontend fala com isto, isto fala com o modelo, e a
 * chave nunca sai de `env.ANTHROPIC_API_KEY`.
 *
 * O que este ficheiro garante, por ordem de importância:
 *
 * 1. **A chave não viaja.** Não está no bundle, não está em `VITE_*`, não está
 *    em nenhum ficheiro versionado.
 * 2. **O pedido é validado antes de custar dinheiro.** Tamanho, forma, origem e
 *    frequência — tudo verificado antes de chamar o modelo.
 * 3. **A resposta é validada antes de chegar ao ecrã.** Um modelo que devolva
 *    algo fora do formato não passa, e o cliente diz que falhou.
 * 4. **Nada do conteúdo é registado.** Nem mensagens, nem perfil, nem contexto,
 *    nem a chave. Os logs guardam códigos, não pessoas.
 */

import { askClaude, DEFAULT_MODEL, SIMPLE_MODEL } from './anthropic';
import {
  clientIp, corsHeaders, fail, json, rateLimited, type Env,
} from './http';
import { foodByBarcode, searchFoods } from './foods';
import { MAX_BODY_BYTES, requestSchema } from './schema';
import { handlePush, pushConfigured, runDailyPush } from './push';
import { checkAccount, handleConta, readCredentials } from './conta';
import { handleEquipa } from './equipa';
import { handlePublicacoes } from './publicacoes';
import { handleMensagem } from './mensagens';
import { handleRecuperar, recoveryConfigured } from './recuperar';
import { languageOf } from './linguas';
import { respondWhenReady } from './slow';
import { openLinks, type OpenedLink } from './links';
import {
  AI_PER_ACCOUNT, AI_PER_NETWORK, overDailyLimit, returnQuestion, takeQuestion,
  type Questions, type Quota,
} from './uso';
import {
  handleCheckout, handleLicenca, handleManage, licenceOf, paymentsConfigured, questionQuotas,
  returnPage, summaryQuotas,
} from './licenca';

export default {
  async fetch(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
    const origin = request.headers.get('origin');
    const cors = corsHeaders(origin, env);
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      // Sem cabeçalhos de CORS, o browser recusa por si: uma origem
      // desconhecida nem chega a poder perguntar.
      return new Response(null, { status: Object.keys(cors).length > 0 ? 204 : 403, headers: cors });
    }

    if (url.pathname === '/health') {
      return json({
        ok: true,
        configured: Boolean(env.ANTHROPIC_API_KEY),
        push: pushConfigured(env),
        payments: paymentsConfigured(env),
        recovery: recoveryConfigured(env),
      }, 200, cors);
    }

    /*
     * A procura de alimentos passa por aqui, e nao pelo browser.
     *
     * O endpoint do Open Food Facts que sabe procurar texto livre nao devolve
     * cabecalhos de CORS, e o que os devolve responde 503 a pesquisa: do
     * browser nao ha maneira de la chegar. E assim o Open Food Facts nunca ve
     * o IP de quem procura.
     */
    if (url.pathname === '/api/foods') {
      if (request.method !== 'GET') return fail('method_not_allowed', 405, cors);
      if (origin && Object.keys(cors).length === 0) return fail('forbidden_origin', 403, cors);
      if (rateLimited(clientIp(request))) return fail('rate_limited', 429, cors);

      const barcode = url.searchParams.get('barcode');
      const query = url.searchParams.get('q');
      const language = languageOf(url.searchParams.get('lang'));
      if (!barcode && !query) return fail('invalid_request', 400, cors);

      const result = barcode
        ? await foodByBarcode(barcode, language)
        : await searchFoods(query ?? '', language);

      if (!result.ok) return fail(result.failure, 502, cors);
      // Uma hora de cache: um rotulo nao muda de dia para dia, e a pesquisa
      // seguinte do mesmo termo nao devia voltar a sair daqui.
      return json({ foods: result.foods }, 200, { ...cors, 'cache-control': 'public, max-age=3600' });
    }

    // Pagamentos e licencas. Ver src/licenca.ts. As duas paginas sao para onde o
    // Stripe devolve quem pagou com a aplicacao instalada: nao dizem nada de ninguem.
    if (url.pathname === '/api/pagamento/pago') return returnPage(true, env, languageOf(url.searchParams.get('l')));
    if (url.pathname === '/api/pagamento/cancelado') return returnPage(false, env, languageOf(url.searchParams.get('l')));

    if (url.pathname.startsWith('/api/licenca') || url.pathname.startsWith('/api/pagamento/')) {
      if (origin && Object.keys(cors).length === 0) return fail('forbidden_origin', 403, cors);
      if (rateLimited(clientIp(request))) return fail('rate_limited', 429, cors);
      if (url.pathname === '/api/pagamento/checkout') return handleCheckout(request, url, env, cors);
      if (url.pathname === '/api/pagamento/gerir') return handleManage(request, env, cors);
      return handleLicenca(request, url, env, cors);
    }

    /*
     * A conta. Ver src/conta.ts.
     *
     * Sem licenca, como tudo o que nao e a IA: os dados sao de quem os
     * escreveu, pague ou nao pague.
     */
    if (url.pathname.startsWith('/api/conta/')) {
      if (origin && Object.keys(cors).length === 0) return fail('forbidden_origin', 403, cors);
      if (rateLimited(clientIp(request))) return fail('rate_limited', 429, cors);
      // Recuperá-la pelo email. Ver src/recuperar.ts.
      if (/^\/api\/conta\/(email|recuperar)\//.test(url.pathname)) {
        return handleRecuperar(request, url, env, cors, (work) => ctx?.waitUntil(work));
      }
      return handleConta(request, url, env, cors);
    }

    // Uma mensagem ou um problema, de quem usa a aplicação. Ver src/mensagens.ts.
    if (url.pathname === '/api/mensagem') {
      if (origin && Object.keys(cors).length === 0) return fail('forbidden_origin', 403, cors);
      if (rateLimited(clientIp(request))) return fail('rate_limited', 429, cors);
      return handleMensagem(request, env, cors);
    }

    // A equipa. Ver src/equipa.ts. Sem licenca: um convite que pedisse cartao a
    // quem o recebe nao era um convite.
    if (url.pathname.startsWith('/api/equipa/')) {
      if (origin && Object.keys(cors).length === 0) return fail('forbidden_origin', 403, cors);
      if (rateLimited(clientIp(request))) return fail('rate_limited', 429, cors);
      return handleEquipa(request, url, env, cors);
    }

    // O que se publica na equipa. Ver src/publicacoes.ts. As fotografias sao um
    // pedido cada uma, e por isso contam a parte, e com mais folga.
    if (url.pathname.startsWith('/api/publicacoes/')) {
      if (origin && Object.keys(cors).length === 0) return fail('forbidden_origin', 403, cors);
      const files = url.pathname.endsWith('/ficheiro');
      if (files ? rateLimited(`ficheiros:${clientIp(request)}`, Date.now(), 120) : rateLimited(clientIp(request))) {
        return fail('rate_limited', 429, cors);
      }
      return handlePublicacoes(request, url, env, cors);
    }

    // O lembrete da sequencia. Ver src/push.ts.
    if (url.pathname.startsWith('/api/push/')) {
      if (origin && Object.keys(cors).length === 0) return fail('forbidden_origin', 403, cors);
      if (rateLimited(clientIp(request))) return fail('rate_limited', 429, cors);
      return handlePush(request, url, env, cors);
    }

    if (url.pathname !== '/api/coach') return fail('not_found', 404, cors);
    if (request.method !== 'POST') return fail('method_not_allowed', 405, cors);

    // Uma origem fora da lista não passa daqui, mesmo que o browser tenha
    // deixado o pedido sair (curl, por exemplo, ignora CORS).
    if (origin && Object.keys(cors).length === 0) return fail('forbidden_origin', 403, cors);

    // A IA e a premium: cada pergunta custa dinheiro. O que esta guardado no
    // telemovel muda-se num instante, e por isso quem decide e o cartao assinado.
    const selling = paymentsConfigured(env);
    const licence = selling ? await licenceOf(request, env) : null;
    if (selling && !licence) return fail('licence_required', 402, cors);

    if (!env.ANTHROPIC_API_KEY) return fail('not_configured', 503, cors);

    const contentType = request.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      return fail('unsupported_media_type', 415, cors);
    }

    const declared = Number(request.headers.get('content-length') ?? '0');
    if (declared > MAX_BODY_BYTES) return fail('payload_too_large', 413, cors);

    if (rateLimited(clientIp(request))) return fail('rate_limited', 429, cors);

    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return fail('payload_too_large', 413, cors);

    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return fail('invalid_json', 400, cors);
    }

    const parsed = requestSchema.safeParse(body);
    // O detalhe do erro fica de fora de propósito: descreveria os dados que
    // vieram no pedido.
    if (!parsed.success) return fail('invalid_request', 400, cors);

    let quota: Quota | null = null;
    let questions: Questions | null = null;
    if (env.LICENCAS && licence) {
      // Uma experiencia nova custa so apagar os dados do browser: por rede
      // continua a haver um teto diario.
      if (licence.kind === 'trial' && env.PUSH
        && await overDailyLimit(env.PUSH, `rede:${clientIp(request)}`, AI_PER_NETWORK)) {
        return fail('daily_limit', 429, cors);
      }
      const summing = parsed.data.week !== null;
      const quotas = summing ? await summaryQuotas(licence, env) : await questionQuotas(licence, env);
      if (!quotas) return fail('max_required', 402, cors);
      const taken = await takeQuestion(env.LICENCAS, quotas);
      if (!taken) return fail(summing ? 'summary_limit' : 'question_limit', 429, cors);
      quota = taken.quota;
      // O resumo da semana nao mexe nas perguntas: nao ha contagem nova a dizer.
      if (!summing) questions = taken.questions;
    } else if (env.PUSH) {
      const account = readCredentials(parsed.data.account);
      const known = account !== null && await checkAccount(env.PUSH, account) === 'ok';
      const limited = known
        ? await overDailyLimit(env.PUSH, `conta:${account.id}`, AI_PER_ACCOUNT)
        : await overDailyLimit(env.PUSH, `rede:${clientIp(request)}`, AI_PER_NETWORK);
      if (limited) return fail('daily_limit', 429, cors);
    }

    // Abrem-se só agora, com o pedido já aceite: abrir uma página também custa.
    let pages: OpenedLink[] = [];
    // Um espaço ou uma quebra de linha colados a mais na chave dão 401 e
    // parecem uma chave errada. Cortam-se aqui.
    const apiKey = env.ANTHROPIC_API_KEY.trim();
    const pending = openLinks(parsed.data.links).then((opened) => {
      pages = opened;
      return askClaude(
        parsed.data,
        apiKey,
        quota?.simple
          ? env.ANTHROPIC_MODEL_SIMPLE?.trim() || SIMPLE_MODEL
          : env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL,
        env.DEBUG_UPSTREAM === '1',
        env.ANTHROPIC_WORKSPACE_ID?.trim() || undefined,
        pages,
      );
    });

    return respondWhenReady(
      pending.then(async (result) => {
        // A aplicação diz que links não abriram. Sem `links`, está a falar com um
        // servidor que ainda não os sabe abrir.
        const links = pages.map((page) => ({ url: page.url, failure: page.failure ?? null }));
        if (result.ok) return { status: 200, body: { turn: result.turn, questions, links } };
        if (quota && env.LICENCAS) await returnQuestion(env.LICENCAS, quota);
        return {
          status: result.failure === 'rate_limited' ? 429 : 502,
          body: {
            error: result.failure,
            upstreamStatus: result.upstreamStatus,
            upstreamMessage: result.upstreamMessage,
          },
        };
      }),
      cors,
    );
  },

  /**
   * De quinze em quinze minutos: quem esta na hora do lembrete e ainda nao
   * fechou o dia recebe-o. Sem KV nem chaves configuradas, nao faz nada.
   */
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runDailyPush(env).then(() => undefined));
  },
};
