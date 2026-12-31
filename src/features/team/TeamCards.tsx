/** Por onde se chega à equipa: o cartão do Hoje e a linha do Perfil. */

import type { ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { TEAM_PATH } from '../../core/constants';
import { distance } from '../../core/utils/format';
import { MAX_MEMBERS, tripNews } from '../../domain/team';
import { placeOn, tripById } from '../../domain/trips';
import { useApp, usePreferences } from '../../app/providers/appContext';
import { flameVars, paletteFor } from '../../ui/art';
import { BrandIcon, streakIcon } from '../../ui/BrandIcon';
import { Row, Rows } from '../../ui/data';
import { Button, Card, SectionHeader } from '../../ui/primitives';
import { Person } from './Person';
import { useTeam } from './useTeam';
import { daysTogether, flameLine, touchesLine } from './words';

/** A equipa no Hoje, ou um convite por responder. Sem nenhum dos dois, nada. */
export function TeamToday(): ReactElement | null {
  const { platform } = useApp();
  const navigate = useNavigate();
  const { flame, distanceUnit } = usePreferences();
  const { team, view } = useTeam();
  const open = (): void => { void navigate(TEAM_PATH); };

  if (!team.code) {
    if (!team.invite || !platform.team.available()) return null;
    return (
      <button type="button" className="team-card" onClick={open}>
        <BrandIcon name="equipa" size={60} />
        <span className="grow">
          <span className="title">Tens um convite para uma equipa</span>
          <span className="sub">Uma chama em comum e uma viagem no mapa.</span>
        </span>
        <span className="today-cta">Ver</span>
      </button>
    );
  }
  if (!view) return null;

  const trip = tripById(view.trip.id);
  const news = tripNews(view, team.seen);
  const mine = view.members.find((member) => member.me);
  const line = view.touches.length > 0 && !mine?.done
    ? `${touchesLine(view.touches.map((touch) => touch.nick))}.`
    : news ? (news.kind === 'finish' ? 'Viagem feita! Vem ver.' : `Chegámos a ${news.stop.name}!`)
      : flameLine(view);
  const next = trip ? placeOn(trip, view.trip.metres) : null;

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
          {next?.next ? <span className="sub">{next.next.name} a {distance(next.toNext, distanceUnit)}</span> : null}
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
          <p className="t-h2">Faz equipa com alguém</p>
          <p className="t-sm muted" style={{ marginTop: '0.2rem' }}>
            Uma chama em comum e uma viagem no mapa, com os km de cada pessoa.
          </p>
        </div>
      </div>
      <div className="grid-2" style={{ marginTop: 'var(--s-4)' }}>
        <Button
          variant="ghost" block label="Agora não"
          onClick={() => repos.settings.updateTeam({ hidden: true })}
        />
        <Button variant="primary" block label="Ver" onClick={() => void navigate(TEAM_PATH)} />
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
      <SectionHeader title="Equipa" />
      <Card variant="flush">
        <Rows>
          <Row
            brand="equipa" chevron onClick={() => void navigate(TEAM_PATH)}
            title={view?.name ?? (team.code ? 'A tua equipa' : 'Fazer equipa')}
            sub={view
              ? `${view.flame.days > 0 ? `Chama de ${daysTogether(view.flame.days)}` : 'Chama por acender'}, ${
                view.members.length} de ${MAX_MEMBERS} pessoas`
              : team.code ? 'Ver a chama e a viagem' : `Uma chama em comum, até ${MAX_MEMBERS} pessoas`}
          />
        </Rows>
      </Card>
    </section>
  );
}
