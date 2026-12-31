/**
 * O que salta quando se ganha alguma coisa.
 *
 * Olha para os pontos a cada mudança e diz a diferença: "+50". Um nível novo ou
 * uma conquista merecem mais do que isso, e param o ecrã um instante.
 *
 * Só festeja o que é novo. O que já foi mostrado fica escrito nas definições, e
 * na primeira vez que isto corre numa conta antiga regista tudo em silêncio.
 */

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import type { Badge, Level } from '../../domain/rewards';
import { rewardsOf } from '../../services/dashboard';
import { useApp, useFeedback, useStoreVersion, useUser } from '../../app/providers/appContext';
import { BrandIcon } from '../../ui/BrandIcon';
import { Button } from '../../ui/primitives';
import { badgeCard, levelCard, type ShareCard } from '../share/card';
import { ShareSheet } from '../share/ShareSheet';
import { badgeArt } from './look';
import { t, tx } from '../../i18n';

/** Acima disto não foi uma coisa feita: foi uma cópia de segurança restaurada. */
const MAX_GAIN = 600;
const GAIN_MS = 1700;

interface Celebration { level: Level | null; badges: Badge[]; points: number }

export function RewardWatcher({ paused }: {
  /** Durante um treino ao vivo não se interrompe nada, nem se fazem contas. */
  paused: boolean;
}): ReactElement | null {
  const { repos } = useApp();
  const feedback = useFeedback();
  const user = useUser();
  const version = useStoreVersion();
  const active = !paused && user?.onboardingCompleted === true;

  const model = useMemo(() => (active ? rewardsOf(repos) : null), [repos, version, active]);
  const last = useRef<number | null>(null);
  const [gain, setGain] = useState<{ id: number; points: number } | null>(null);
  const [party, setParty] = useState<Celebration | null>(null);
  const [share, setShare] = useState<ShareCard | null>(null);

  useEffect(() => {
    if (!model) return;
    const before = last.current;
    last.current = model.points;
    const won = before === null ? 0 : model.points - before;
    if (won > 0 && won <= MAX_GAIN) setGain({ id: Date.now(), points: won });

    const seen = repos.settings.get().celebration;
    const unlocked = model.badges.filter((badge) => badge.unlocked);
    const ids = unlocked.map((badge) => badge.id);
    if (seen.level == null) {
      repos.settings.updateCelebration({ level: model.level.level, badges: ids });
      return;
    }
    const levelUp = model.level.level > seen.level;
    const fresh = unlocked.filter((badge) => !seen.badges.includes(badge.id));
    if (!levelUp && fresh.length === 0) return;
    repos.settings.updateCelebration({
      level: Math.max(seen.level, model.level.level),
      badges: [...seen.badges, ...fresh.map((badge) => badge.id)],
    });
    setParty({ level: levelUp ? model.level : null, badges: fresh, points: model.points });
    feedback.play('goal');
  }, [model, repos, feedback]);

  useEffect(() => {
    if (!gain) return;
    const id = window.setTimeout(() => setGain(null), GAIN_MS);
    return () => window.clearTimeout(id);
  }, [gain]);

  return (
    <>
      {gain ? (
        <div className="gain" key={gain.id} role="status">{tx('+{0} pontos', gain.points)}</div>
      ) : null}
      {party && !share ? (
        <Party
          party={party}
          onClose={() => setParty(null)}
          onShare={() => {
            const badge = party.badges[0];
            setShare(party.level ? levelCard(party.level, party.points)
              : badge ? badgeCard(badge) : null);
          }}
        />
      ) : null}
      {share ? <ShareSheet card={share} onClose={() => { setShare(null); setParty(null); }} /> : null}
    </>
  );
}

const CONFETTI = Array.from({ length: 18 }, (_, index) => index);

function Party({ party, onClose, onShare }: {
  party: Celebration;
  onClose: () => void;
  onShare: () => void;
}): ReactElement {
  const { level, badges } = party;
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    panel.current?.focus();
    const onKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') close.current(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const first = badges[0];
  const title = level ? t('Nível {0}', level.level) : first?.title ?? '';
  const body = level ? level.name : first?.body ?? '';
  const others = level ? badges : badges.slice(1);

  return (
    <div className="party" onClick={onClose}>
      <div
        className="party-panel" role="dialog" aria-modal="true" aria-labelledby="party-title"
        tabIndex={-1} ref={panel} onClick={(event) => event.stopPropagation()}
      >
        <span className="confetti" aria-hidden="true">
          {CONFETTI.map((index) => <i key={index} style={{ '--i': index } as CSSProperties} />)}
        </span>
        <div className="party-art">
          <BrandIcon
            name={level || !first ? 'melhor-sequencia' : badgeArt(first)} size={120}
            className="own-flame"
          />
        </div>
        <p className="t-eyebrow">{level ? t('Subiste de nível') : t('Nova conquista')}</p>
        <h2 className="t-title" id="party-title">{title}</h2>
        <p className="muted">{body}</p>
        {others.length > 0 ? (
          <ul className="party-badges">
            {others.map((badge) => (
              <li key={badge.id}>
                <BrandIcon name={badgeArt(badge)} size={34} className="own-flame" />
                <span>{badge.title}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="party-actions">
          <Button variant="outline" icon="upload" label={t('Partilhar')} onClick={onShare} />
          <Button variant="primary" label={t('Continuar')} onClick={onClose} />
        </div>
      </div>
    </div>
  );
}
