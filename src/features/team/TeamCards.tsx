/** Por onde se chega à equipa: o cartão do Hoje e a linha do Perfil. */

import { useEffect, type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { TEAM_PATH } from '../../core/constants';
import { longDistance } from '../../core/utils/format';
import { MAX_MEMBERS, goalNews } from '../../domain/team';
import { loadPosts } from '../../services/posts';
import { countryOf } from '../../services/profile';
import { useApp, usePreferences } from '../../app/providers/appContext';
import { flameVars, paletteFor } from '../../ui/art';
import { BrandIcon, streakIcon } from '../../ui/BrandIcon';
import { Row, Rows } from '../../ui/data';
import { Button, Card, SectionHeader } from '../../ui/primitives';
import { usePosts } from '../post/usePosts';
import { Person } from './Person';
import { useTeam } from './useTeam';
import { daysTogether, flameLine, newsTitle, touchesLine } from './words';
import { t } from '../../i18n';

/** De quanto em quanto tempo o Hoje pergunta se há publicações novas. */
const POSTS_MAX_AGE_MS = 10 * 60_000;

/** A equipa no Hoje, ou um convite por responder. Sem nenhum dos dois, nada. */
export function TeamToday(): ReactElement | null {
  const app = useApp();
  const { platform } = app;
  const navigate = useNavigate();
  const preferences = usePreferences();
  const { flame, distanceUnit } = preferences;
  const { team, view } = useTeam();
  const { fresh } = usePosts(team.code);
  const open = (): void => { void navigate(TEAM_PATH); };

  useEffect(() => { void loadPosts(app, POSTS_MAX_AGE_MS); }, [app, team.code]);

  if (!team.code) {
    if (!team.invite || !platform.team.available()) return null;
    return (
      <button type="button" className="team-card" onClick={open}>
        <BrandIcon name="equipa" size={60} />
        <span className="grow">
          <span className="title">{t('Tens um convite para uma equipa')}</span>
          <span className="sub">{t('Uma chama em comum e os km de toda a gente a somar.')}</span>
        </span>
        <span className="today-cta">{t('Ver')}</span>
      </button>
    );
  }
  if (!view) return null;

  const news = goalNews(view, countryOf(preferences), team.seen);
  const mine = view.members.find((member) => member.me);
  const line = view.touches.length > 0 && !mine?.done
    ? `${touchesLine(view.touches.map((touch) => touch.nick))}.`
    : news ? newsTitle(news)
      : fresh ? t('{0} publicou {1}', fresh.by.nick, fresh.post.title) : flameLine(view);

  return (
    <button
      type="button" className="team-card" data-lit={String(view.flame.days > 0)}
      style={flameVars(paletteFor(flame, view.flame.days))} onClick={open}
    >
      <BrandIcon name={streakIcon(view.flame.days)} size={56} className="team-flame-art" />
      <span className="grow">
        <span className="title">{view.name}{view.flame.days > 0 ? ` · ${daysTogether(view.flame.days)}` : ''}</span>
        <span className="sub">{line}</span>
        <span className="team-card-foot">
          <span className="people">
            {view.members.map((member, index) => <Person key={member.id} member={member} index={index} />)}
          </span>
          {view.metres > 0 ? <span className="sub">{longDistance(view.metres, distanceUnit)}</span> : null}
        </span>
      </span>
    </button>
  );
}

/** A ideia, a quem ainda não tem equipa. "Agora não" cala-a de vez. */
export function TeamPrompt(): ReactElement | null {
  const { repos, platform } = useApp();
  const navigate = useNavigate();
  const { team } = useTeam();
  if (team.code || team.invite || team.hidden || !platform.team.available()) return null;

  return (
    <Card>
      <div className="row">
        <BrandIcon name="equipa" size={52} />
        <div className="grow">
          <p className="t-h2">{t('Faz equipa com alguém')}</p>
          <p className="t-sm muted" style={{ marginTop: '0.2rem' }}>
            {t('Uma chama em comum e os km de cada pessoa a somar.')}
          </p>
        </div>
      </div>
      <div className="grid-2" style={{ marginTop: 'var(--s-4)' }}>
        <Button
          variant="ghost" block label={t('Agora não')}
          onClick={() => repos.settings.updateTeam({ hidden: true })}
        />
        <Button variant="primary" block label={t('Ver')} onClick={() => void navigate(TEAM_PATH)} />
      </div>
    </Card>
  );
}

/** A linha do Perfil: está sempre lá, mesmo depois do "agora não". */
export function TeamSection(): ReactElement | null {
  const { platform } = useApp();
  const navigate = useNavigate();
  const { team, view } = useTeam();
  if (!platform.team.available()) return null;
  return (
    <section>
      <SectionHeader title={t('Equipa')} />
      <Card variant="flush">
        <Rows>
          <Row
            brand="equipa" chevron onClick={() => void navigate(TEAM_PATH)}
            title={view?.name ?? (team.code ? t('A tua equipa') : t('Fazer equipa'))}
            sub={view
              ? t('{0}, {1} de {2} pessoas', view.flame.days > 0 ? t('Chama de {0}', daysTogether(view.flame.days)) : t('Chama por acender'), view.members.length, MAX_MEMBERS)
              : team.code ? t('Ver a chama e os km') : t('Uma chama em comum, até {0} pessoas', MAX_MEMBERS)}
          />
        </Rows>
      </Card>
    </section>
  );
}
