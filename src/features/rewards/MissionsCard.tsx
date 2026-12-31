/** O nível e as três missões da semana, num cartão só. */

import type { ReactElement } from 'react';
import * as format from '../../core/utils/format';
import type { Level, Mission, Rewards } from '../../domain/rewards';
import { BrandIcon } from '../../ui/BrandIcon';
import { ProgressBar } from '../../ui/data';
import { Icon } from '../../ui/Icon';
import { useCountUpInt } from '../../ui/useCountUp';
import { MISSION_ART } from './look';
import { t, tx } from '../../i18n';

export function LevelBar({ level }: { level: Level }): ReactElement {
  const into = useCountUpInt(level.into);
  return (
    <div className="level">
      <span className="level-badge" aria-hidden="true">{level.level}</span>
      <span className="grow">
        <span className="row row-between">
          <span className="title">{tx('Nível {0} · {1}', level.level, level.name)}</span>
          <span className="t-sm muted t-num">
            {format.number(into, 0)}/{format.number(level.span, 0)}
          </span>
        </span>
        <span
          className="level-bar"
          role="progressbar"
          aria-label={t('Caminho até ao nível {0}', level.level + 1)}
          aria-valuemin={0}
          aria-valuemax={level.span}
          aria-valuenow={level.into}
        >
          <i style={{ width: `${Math.max(3, level.ratio * 100)}%` }} />
        </span>
      </span>
    </div>
  );
}

export function MissionRow({ mission, explain = false }: {
  mission: Mission;
  /** Diz também como se cumpre. No Hoje não cabe; nas Conquistas é o sítio. */
  explain?: boolean;
}): ReactElement {
  return (
    <div className="mission" data-done={String(mission.done)}>
      <BrandIcon name={MISSION_ART[mission.id]} size={36} />
      <span className="grow">
        <span className="title">{mission.title}</span>
        {explain ? <span className="sub">{mission.how}</span> : null}
        <ProgressBar ratio={mission.value / mission.target} />
      </span>
      {mission.done ? (
        <span className="mission-check" aria-label={t('Cumprida')}><Icon name="check" /></span>
      ) : (
        <span className="t-num">{mission.value}/{mission.target}</span>
      )}
    </div>
  );
}

export function MissionsCard({ rewards, onOpen }: {
  rewards: Rewards;
  onOpen: () => void;
}): ReactElement {
  return (
    <button type="button" className="card card-tap missions-card" onClick={onOpen}>
      <LevelBar level={rewards.level} />
      {rewards.missions.map((mission) => <MissionRow key={mission.id} mission={mission} />)}
    </button>
  );
}
