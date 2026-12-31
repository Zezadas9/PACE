/**
 * A sequência.
 *
 * É a peça que faz voltar amanhã, por isso é a única do ecrã com direito a
 * protagonismo: a chama cresce e muda de cor com os dias, os últimos sete estão
 * à vista, e a frase diz sempre a coisa mais útil que há para dizer.
 *
 * E tem de dar gosto. A chama arde e solta faúlhas, mais quanto mais quente
 * está a sequência; o número salta com um "+1" no momento em que sobe; e os
 * dias seguidos ficam presos por uma corrente. A escada dos marcos e as contas
 * vivem nas Conquistas, a um toque daqui.
 *
 * O que ela não faz: pressão. Sem contagens decrescentes, sem vermelho, sem
 * "vais perder tudo". Basta um registo por dia, seja ele qual for, e há folgas para
 * os dias maus.
 *
 * Enquanto o de hoje não existe, a chama está à espera e os botões para a acender
 * estão ali mesmo. Acesa, vão-se embora.
 */

import {
  useEffect, useRef, useState, type CSSProperties, type ReactElement,
} from 'react';
import { WEEKDAYS_SHORT } from '../../core/utils/date';
import { percent } from '../../core/utils/format';
import {
  milestoneProgress, streakHeat, type StreakDetail,
} from '../../domain/streak';
import { usePreferences } from '../../app/providers/appContext';
import { flameVars, paletteFor } from '../../ui/art';
import { BrandIcon, STREAK_STEPS, streakIcon } from '../../ui/BrandIcon';
import { Icon } from '../../ui/Icon';
import { useCountUpInt } from '../../ui/useCountUp';
import { t, tx } from '../../i18n';
import { QuickActions, type QuickAction } from './QuickActions';

/** A frase por baixo do número. Uma só, a mais útil das que se aplicam. */
export function streakLine(stats: StreakDetail): string {
  if (stats.current === 0) {
    return stats.best > 1
      ? t('Regista uma coisa, qualquer uma, e recomeça. O teu recorde é de {0} dias.', stats.best)
      : t('Regista uma coisa, qualquer uma, e a chama acende.');
  }
  if (!stats.keptToday) {
    return t('Um registo hoje, qualquer um, e chegas aos {0} dias.', stats.current + 1);
  }
  if (stats.toRecord != null) {
    return stats.toRecord === 1
      ? t('Hoje já conta. Mais 1 dia e bates o teu recorde.')
      : t('Hoje já conta. Faltam {0} dias para o recorde.', stats.toRecord);
  }
  if (stats.nextMilestone) {
    const left = stats.nextMilestone - stats.current;
    return left === 1
      ? t('Hoje já conta. Amanhã chegas aos {0}.', stats.nextMilestone)
      : t('Hoje já conta. Faltam {0} dias para os {1}.', left, stats.nextMilestone);
  }
  return t('Hoje já conta.');
}

/**
 * As faúlhas que sobem da chama. Posições fixas, e não aleatórias: um número
 * sorteado a cada render fazia-as saltar de sítio sempre que o ecrã mudava.
 */
const EMBERS: ReadonlyArray<{ dx: number; delay: number; duration: number; size: number }> = [
  { dx: -10, delay: 0, duration: 2.4, size: 4 },
  { dx: 9, delay: 0.7, duration: 2.8, size: 3 },
  { dx: -3, delay: 1.3, duration: 2.2, size: 3 },
  { dx: 13, delay: 1.9, duration: 3.0, size: 4 },
  { dx: -15, delay: 2.4, duration: 2.6, size: 2 },
  { dx: 4, delay: 0.4, duration: 3.2, size: 2 },
];

/**
 * Um contador que avança quando o valor sobe.
 *
 * Serve de `key` às animações do "+1": uma chave nova recomeça-as. Na primeira
 * montagem não conta — abrir a aplicação com sete dias não é subir para sete.
 */
function useRise(value: number): number {
  const previous = useRef(value);
  const [rises, setRises] = useState(0);
  useEffect(() => {
    if (value > previous.current) setRises((count) => count + 1);
    previous.current = value;
  }, [value]);
  return rises;
}

export function StreakCard({ stats, light, onOpen, onShare }: {
  stats: StreakDetail;
  /** O que se pode registar já, para acender a chama de hoje. */
  light: QuickAction[];
  onOpen: () => void;
  onShare: () => void;
}): ReactElement {
  const flame = usePreferences().flame;
  const current = useCountUpInt(stats.current);
  const rises = useRise(stats.current);
  const heat = streakHeat(stats.current);
  const hot = stats.current > 0;
  // Mais quente, mais faúlhas: duas ao primeiro dia, seis ao fim de um mês.
  const embers = EMBERS.slice(0, Math.round(2 + heat * 4));

  return (
    <div
      className="streak"
      style={{ '--heat': heat, ...flameVars(paletteFor(flame, stats.current)) } as CSSProperties}
    >
      <button type="button" className="streak-head" onClick={onOpen}>
        <span className="streak-hero" data-hot={String(hot)} data-lit={String(stats.keptToday)}>
          <span className="streak-glow" aria-hidden="true" />
          <BrandIcon
            name={streakIcon(stats.current)}
            size={76}
            className="streak-flame"
            key={`${streakIcon(stats.current)}-${stats.keptToday}`}
          />
          {hot && stats.keptToday ? (
            <span className="streak-embers" aria-hidden="true">
              {embers.map((ember, index) => (
                <i
                  key={index}
                  style={{
                    '--dx': `${ember.dx}px`,
                    '--size': `${ember.size}px`,
                    animationDelay: `${ember.delay}s`,
                    animationDuration: `${ember.duration}s`,
                  } as CSSProperties}
                />
              ))}
            </span>
          ) : null}
        </span>
        <span className="grow">
          <span className="streak-count-wrap">
            <span className={rises > 0 ? 'streak-count is-rising' : 'streak-count'} key={rises}>
              {current}
              <span>{stats.current === 1 ? t(' dia') : t(' dias')}</span>
            </span>
            {rises > 0 ? (
              <span className="streak-plus" key={`mais-${rises}`} aria-hidden="true">+1</span>
            ) : null}
          </span>
          <span className="streak-line">{streakLine(stats)}</span>
        </span>
      </button>

      {stats.keptToday ? null : (
        <div className="streak-light"><QuickActions actions={light} /></div>
      )}

      <WeekStrip stats={stats} />

      {stats.restDays > 0 ? (
        <span className="t-sm muted">
          {stats.restDays === 1 ? t('1 folga guardada') : t('{0} folgas guardadas', stats.restDays)}
        </span>
      ) : null}
      {hot ? (
        <button type="button" className="streak-share-icon" aria-label={t('Partilhar a sequência')} onClick={onShare}>
          <Icon name="upload" />
        </button>
      ) : null}
    </div>
  );
}

/** O melhor, os perfeitos e a consistência. */
export function StreakStats({ stats }: { stats: StreakDetail }): ReactElement {
  return (
    <div className="streak-stats">
      <Stat icon="melhor-sequencia" label={t('Melhor')} value={String(stats.best)} />
      <Stat icon="dias-perfeitos" label={t('Perfeitos')} value={String(stats.perfectDays)} />
      <Stat
        icon="consistencia"
        label={t('Consistência')}
        value={stats.qualifyingDays === 0 ? '—' : percent(stats.consistency)}
      />
    </div>
  );
}

/**
 * O próximo marco, e a escada de todos.
 *
 * A escada conta com o recorde e não com a sequência atual: uma chama que já
 * se ganhou não se perde por um dia falhado. A de agora distingue-se das
 * outras por estar maior.
 */
export function MilestoneTrack({ stats }: { stats: StreakDetail }): ReactElement {
  const progress = milestoneProgress(stats.current, stats.nextMilestone);
  const currentIcon = stats.current > 0 ? streakIcon(stats.current) : null;

  return (
    <div className="streak-track">
      {progress ? (
        <div className="streak-next">
          <div className="row row-between">
            <span className="t-sm">
              {t('Próximo marco:')}{' '}<strong>{tx('{0} dias', progress.to)}</strong>
            </span>
            <span className="t-sm muted">
              {progress.left === 1 ? t('falta 1') : t('faltam {0}', progress.left)}
            </span>
          </div>
          <div
            className="streak-next-bar"
            role="progressbar"
            aria-label={t('Caminho até ao próximo marco')}
            aria-valuemin={progress.from}
            aria-valuemax={progress.to}
            aria-valuenow={stats.current}
          >
            <span style={{ width: `${Math.max(4, progress.ratio * 100)}%` }} />
          </div>
        </div>
      ) : null}

      <ol className="streak-ladder own-flame" aria-label={t('Marcos da sequência')}>
        {STREAK_STEPS.map((step, index) => {
          const reached = stats.best >= step.days;
          return (
            <li
              key={step.days}
              className="streak-rung"
              data-reached={String(reached)}
              data-current={String(step.icon === currentIcon)}
              style={{ '--i': index } as CSSProperties}
              aria-label={`${step.days} ${step.days === 1 ? t('dia') : t('dias')}${
                reached ? t(', alcançado') : ''
              }`}
            >
              <span className="rung-art" aria-hidden="true">
                <BrandIcon name={step.icon} size={26} />
              </span>
              <span className="rung-days" aria-hidden="true">{step.days}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/**
 * Os últimos sete dias.
 *
 * Aceso é um dia que contou; com uma estrela, um dia perfeito; a meia-luz, um
 * dia falhado que uma folga cobriu. Um dia sem nada marcado fica com um traço:
 * não foi falhado, simplesmente não contava.
 */
function WeekStrip({ stats }: { stats: StreakDetail }): ReactElement {
  return (
    <div className="streak-week" role="list">
      {stats.recent.map((day, index) => {
        const lit = day.kept || day.rested;
        const before = stats.recent[index - 1];
        const linked = lit && before != null && (before.kept || before.rested);
        const state = day.perfect ? 'perfect' : day.kept ? 'kept' : day.rested ? 'rested'
          : day.neutral ? 'neutral' : 'open';
        return (
          <div
            key={day.date}
            role="listitem"
            className="streak-day"
            data-state={state}
            data-today={String(day.isToday)}
            style={{ '--i': index } as CSSProperties}
            aria-label={`${WEEKDAYS_SHORT[day.weekday]}: ${DAY_WORDS[state]}`}
          >
            <span className="mark-slot">
              {linked ? <i className="streak-chain" aria-hidden="true" /> : null}
              <span className="mark" aria-hidden="true">
                {lit
                  ? <BrandIcon name="sequencia" size={22} />
                  : <i className={day.neutral ? 'dash' : 'ring'} />}
              </span>
              {day.perfect ? <i className="day-star" aria-hidden="true"><Icon name="star" /></i> : null}
            </span>
            <span className="weekday">{WEEKDAYS_SHORT[day.weekday]}</span>
          </div>
        );
      })}
    </div>
  );
}

const DAY_WORDS = {
  perfect: t('dia perfeito'),
  kept: t('contou'),
  rested: t('coberto por uma folga'),
  neutral: t('sem nada marcado'),
  open: t('por fechar'),
} as const;

function Stat({
  icon, label, value,
}: {
  icon: 'melhor-sequencia' | 'dias-perfeitos' | 'consistencia';
  label: string;
  value: string;
}): ReactElement {
  return (
    <div className="streak-stat">
      <BrandIcon name={icon} size={22} />
      <span>
        <span className="value">{value}</span>
        <span className="label">{label}</span>
      </span>
    </div>
  );
}
