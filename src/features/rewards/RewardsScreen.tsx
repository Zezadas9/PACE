/**
 * Conquistas — tudo o que já se ganhou, e o que está mais perto.
 */

import { useMemo, useState, type ReactElement } from 'react';
import * as format from '../../core/utils/format';
import { POINTS, type Badge } from '../../domain/rewards';
import { DAYS_PER_REST, MAX_REST_DAYS } from '../../domain/streak';
import { rewardsOf, streakOf } from '../../services/dashboard';
import { useApp, usePreferences, useStoreVersion } from '../../app/providers/appContext';
import { Screen } from '../../app/navigation/Screen';
import { BrandIcon, type BrandIconName } from '../../ui/BrandIcon';
import { ProgressBar } from '../../ui/data';
import { PageHeader } from '../../ui/page';
import { Button, Card, SectionHeader } from '../../ui/primitives';
import { badgeCard, levelCard, streakCard, type ShareCard } from '../share/card';
import { ShareSheet } from '../share/ShareSheet';
import { MonthsSection } from '../month/MonthCards';
import { MilestoneTrack, StreakStats } from '../today/StreakCard';
import { FlamePicker } from './FlamePicker';
import { LevelBar, MissionRow } from './MissionsCard';
import { badgeArt } from './look';
import { t, tx } from '../../i18n';

const WORTH: ReadonlyArray<{ icon: BrandIconName; label: string; points: number }> = [
  { icon: 'objetivos', label: t('Missão da semana'), points: POINTS.mission },
  { icon: 'treinos', label: t('Treino ou atividade'), points: POINTS.movement },
  { icon: 'dias-perfeitos', label: t('Dia perfeito'), points: POINTS.perfect },
  { icon: 'consistencia', label: t('Hábito'), points: POINTS.habit },
  { icon: 'planos', label: t('Tarefa'), points: POINTS.task },
  { icon: 'alimentacao', label: t('Refeição, água ou sono'), points: POINTS.meal },
];

export function RewardsScreen(): ReactElement {
  const { repos } = useApp();
  const preferences = usePreferences();
  const version = useStoreVersion();
  const [share, setShare] = useState<ShareCard | null>(null);

  const { model, streak } = useMemo(
    () => ({ model: rewardsOf(repos), streak: streakOf(repos) }),
    [repos, version],
  );
  const won = model.badges.filter((badge) => badge.unlocked).length;

  return (
    <>
      <Screen>
        <PageHeader eyebrow={t('{0} pontos', format.number(model.points, 0))} title={t('Conquistas')} art="melhor-sequencia" />

        <Card>
          <LevelBar level={model.level} />
          <div className="level-foot">
            <p className="t-sm muted">
              {tx('Faltam {0} pontos para o nível {1}.', format.number(model.level.span - model.level.into, 0), model.level.level + 1)}
            </p>
            <Button
              variant="outline" icon="upload" label={t('Partilhar')}
              onClick={() => setShare(levelCard(model.level, model.points))}
            />
          </div>
        </Card>

        <section>
          <SectionHeader title={t('Missões da semana')} actionLabel={t('até domingo')} />
          <Card className="missions-card">
            {model.missions.map((mission) => <MissionRow key={mission.id} mission={mission} explain />)}
          </Card>
        </section>

        <section>
          <SectionHeader
            title={t('Sequência')}
            actionLabel={streak.current > 0 ? t('Partilhar') : undefined}
            onAction={streak.current > 0
              ? () => setShare(streakCard(streak, preferences.flame)) : undefined}
          />
          <Card className="stack stack-5">
            <MilestoneTrack stats={streak} />
            <StreakStats stats={streak} />
            <p className="t-sm muted">
              {tx('Um dia conta quando fazes pelo menos uma coisa. A cada {0} dias ganhas uma folga, até {1} guardadas: se falhares um dia, ela cobre-o sozinha. {2}', DAYS_PER_REST, MAX_REST_DAYS, streak.restDays === 0
                ? t('Agora não tens nenhuma.')
                : streak.restDays === 1 ? t('Agora tens 1.') : t('Agora tens {0}.', streak.restDays))}
            </p>
          </Card>
        </section>

        <MonthsSection />

        <section>
          <SectionHeader title={t('Cor da chama')} />
          <Card><FlamePicker /></Card>
        </section>

        <section>
          <SectionHeader title={t('Medalhas')} actionLabel={`${won}/${model.badges.length}`} />
          <div className="badge-grid">
            {model.badges.map((badge) => (
              <BadgeTile key={badge.id} badge={badge} onShare={() => setShare(badgeCard(badge))} />
            ))}
          </div>
        </section>

        <section>
          <SectionHeader title={t('Quanto vale cada coisa')} />
          <Card className="worth">
            {WORTH.map((row) => (
              <div className="mission" key={row.label}>
                <BrandIcon name={row.icon} size={28} />
                <span className="grow title">{row.label}</span>
                <span className="t-num">+{row.points}</span>
              </div>
            ))}
          </Card>
        </section>
      </Screen>
      {share ? <ShareSheet card={share} onClose={() => setShare(null)} /> : null}
    </>
  );
}

function BadgeTile({ badge, onShare }: { badge: Badge; onShare: () => void }): ReactElement {
  const content = (
    <>
      <BrandIcon name={badgeArt(badge)} size={46} className="own-flame" />
      <span className="title">{badge.title}</span>
      <span className="sub">{badge.body}</span>
      {badge.unlocked ? null : (
        <span className="badge-progress">
          <ProgressBar ratio={badge.value / badge.goal} />
        </span>
      )}
    </>
  );
  return badge.unlocked ? (
    <button type="button" className="badge-tile" data-won="true" onClick={onShare}
      aria-label={t('{0}. {1}. Partilhar.', badge.title, badge.body)}>
      {content}
    </button>
  ) : (
    <div className="badge-tile" data-won="false">{content}</div>
  );
}
