/**
 * O momento a seguir a um treino.
 *
 * Antes, terminar um treino era um aviso de dois segundos e um ecrã igual ao
 * que estava. É aqui que se vê o que o treino fez: a chama, a missão da semana,
 * e daqui se publica.
 *
 * Abre por estado de navegação (`navigate(caminho, { state: { done } })`), para
 * que uma sessão ao vivo, uma corrida e um registo rápido acabem no mesmo sítio.
 */

import { useMemo, type ReactElement } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { POST_PATH } from '../../core/constants';
import * as format from '../../core/utils/format';
import type { SportId } from '../../domain/sport';
import { rewardsOf, streakOf } from '../../services/dashboard';
import type { DoneRef } from '../../services/quickLog';
import { useApp, usePreferences, useStoreVersion } from '../../app/providers/appContext';
import { BrandIcon, streakIcon } from '../../ui/BrandIcon';
import { ProgressBar } from '../../ui/data';
import { Button } from '../../ui/primitives';
import { Sheet } from '../../ui/Sheet';
import { GlyphMark, glyphOfSport } from '../../ui/sportGlyph';
import { timeText } from '../share/card';
import { MISSION_ART } from './look';
import { t, tx } from '../../i18n';

export interface DoneInfo {
  title: string;
  sport: SportId;
  minutes: number | null;
  distanceM?: number | null;
  paceSecPerKm?: number | null;
  /** O que se publica. */
  ref: DoneRef;
}

function isDone(value: unknown): value is DoneInfo {
  return typeof value === 'object' && value !== null
    && typeof (value as DoneInfo).title === 'string'
    && typeof (value as DoneInfo).sport === 'string'
    && typeof (value as DoneInfo).ref?.id === 'string';
}

export function DoneHost(): ReactElement | null {
  const location = useLocation();
  const navigate = useNavigate();
  const done = (location.state as { done?: unknown } | null)?.done;
  if (!isDone(done)) return null;
  return (
    <DoneSheet
      done={done}
      onClose={() => navigate(location.pathname, { replace: true, state: null })}
    />
  );
}

function DoneSheet({ done, onClose }: { done: DoneInfo; onClose: () => void }): ReactElement {
  const { repos } = useApp();
  const preferences = usePreferences();
  const version = useStoreVersion();
  const navigate = useNavigate();

  const { streak, missions } = useMemo(
    () => ({ streak: streakOf(repos), missions: rewardsOf(repos).missions }),
    [repos, version],
  );
  const distance = done.distanceM
    ? format.distance(done.distanceM, preferences.distanceUnit) : null;
  const pace = distance && done.paceSecPerKm
    ? format.pace(done.paceSecPerKm, preferences.distanceUnit) : null;
  const shown = missions.filter((mission) => mission.id === 'move' || mission.id === 'minutes');

  const publish = (): void => {
    onClose();
    void navigate(`${POST_PATH}/${done.ref.kind}/${done.ref.id}`);
  };

  return (
    <Sheet
      title={t('Está feito')}
      onClose={onClose}
      footer={(
        <>
          <Button variant="outline" label={t('Fechar')} onClick={onClose} />
          <Button variant="primary" icon="upload" label={t('Publicar')} onClick={publish} />
        </>
      )}
    >
      <div className="done">
        <div className="done-art"><GlyphMark glyph={glyphOfSport(done.sport)} size={104} /></div>
        <p className="t-h1">{done.title}</p>
        <p className="t-sm muted">
          {[done.minutes ? timeText(done.minutes) : null, distance, pace]
            .filter(Boolean).join(' · ')}
        </p>
        <div className="done-lines">
          <div className="mission">
            <BrandIcon name={streakIcon(streak.current)} size={34} />
            <span className="grow">
              <span className="title">
                {tx('{0} {1} de sequência', streak.current, streak.current === 1 ? t('dia') : t('dias'))}
              </span>
              <span className="sub">{streak.keptToday ? t('Hoje já conta.') : t('Falta uma coisa hoje.')}</span>
            </span>
          </div>
          {shown.map((mission) => (
            <div className="mission" key={mission.id} data-done={String(mission.done)}>
              <BrandIcon name={MISSION_ART[mission.id]} size={34} />
              <span className="grow">
                <span className="title">{mission.title}</span>
                <ProgressBar ratio={mission.value / mission.target} />
              </span>
              <span className="t-num">{mission.value}/{mission.target}</span>
            </div>
          ))}
        </div>
      </div>
    </Sheet>
  );
}
