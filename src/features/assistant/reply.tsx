/**
 * O que qualquer ecrã que fala com a IA precisa: a espera, e o que dizer quando
 * a resposta não vem.
 */

import { useEffect, useState, type ReactElement } from 'react';
import type { LicenceSettings } from '../../core/types';
import { screen } from '../../domain/coach/safety';
import { AssistantFailure, type FailureReason } from '../../platform/web/remoteAssistant';
import { PREMIUM_QUESTIONS } from '../../services/subscription';
import { BrandIcon } from '../../ui/BrandIcon';
import { t } from '../../i18n';

/**
 * O que dizer quando a IA não respondeu.
 *
 * Cada motivo diz o que se pode fazer, ou que não há nada a fazer. Não vai
 * resposta nenhuma no lugar da que faltou.
 *
 * A exceção é uma pergunta com sinais de urgência: aí o 112 não pode esperar
 * que haja rede.
 */
export function failureText(error: unknown, question: string, licence: LicenceSettings): string {
  const safety = screen(question);
  if (safety.level === 'emergency') return safety.message;

  switch (error instanceof AssistantFailure ? error.reason : null) {
    case 'sem-rede':
      return t('Sem ligação à internet. A IA precisa dela para responder.');
    case 'demorou':
      return t('A IA demorou de mais. A segunda tentativa costuma ser mais rápida.');
    case 'recusado':
      return error instanceof AssistantFailure && error.status === 429
        ? t('Foram muitos pedidos seguidos. Espera um minuto e tenta outra vez.')
        : t('O servidor da IA está com problemas. Não é do teu telemóvel.');
    case 'limite':
      return t('Chegaste ao limite de perguntas de hoje. Amanhã há mais.');
    case 'premium':
      return t('Esta pergunta não seguiu, porque já não tens a premium.');
    case 'sem-perguntas':
      if (licence.state === 'trial') {
        return t('Já usaste as perguntas da experiência. Com a premium tens {0} por mês.', PREMIUM_QUESTIONS);
      }
      return licence.questions?.simple
        ? t('Já usaste as perguntas de hoje. Amanhã há mais.')
        : t('Já usaste as perguntas deste mês. No dia 1 há mais.');
    case 'max':
      return t('O resumo da semana faz parte da PACE Max.');
    case 'resumos-feitos':
      return t('Já fizeste o resumo desta semana. Segunda-feira há outro.');
    case 'formato':
      return t('A resposta da IA chegou estragada.');
    case 'sem-configuracao':
      return t('Esta cópia da aplicação não tem a IA ligada.');
    default:
      return t('Não consegui falar com a IA.');
  }
}

/** Quando tentar outra vez dá o mesmo. */
const FINAL: readonly FailureReason[] = ['premium', 'sem-perguntas', 'max', 'resumos-feitos'];

/** Vale a pena tentar outra vez? */
export function canRetry(error: unknown): boolean {
  return !(error instanceof AssistantFailure) || !FINAL.includes(error.reason);
}

/**
 * O que se diz enquanto se espera.
 *
 * Um plano de dez semanas demora perto de um minuto a escrever, e três pontos a
 * piscar durante um minuto parecem uma aplicação parada. Não se finge saber em
 * que passo vai: diz-se só que demora, e que é normal.
 */
const WAITING: ReadonlyArray<{ after: number; text: string }> = [
  { after: 5, text: t('A pensar na resposta…') },
  { after: 15, text: t('Ainda a escrever. Treinos e planos demoram mais.') },
  { after: 40, text: t('Um plano grande pode levar até dois minutos. Deixa este ecrã aberto.') },
];

export function Waiting({ size = 34 }: { size?: number }): ReactElement {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  const text = WAITING.filter((step) => seconds >= step.after).pop()?.text;
  return (
    <div className="coach-waiting" role="status">
      <BrandIcon name="ia" size={size} />
      <div className="coach-typing"><span /><span /><span /></div>
      {text ? <p className="t-sm muted">{text}</p> : null}
    </div>
  );
}
