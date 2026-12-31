/**
 * A Equipa PACE.
 *
 * Uma chama que é de todas as pessoas da equipa, e uma viagem que se faz com os
 * quilómetros de todas. Sem lista de melhores: aqui ninguém fica em último.
 */

import { useEffect, useState, type ReactElement } from 'react';
import { distance } from '../../core/utils/format';
import { shortDate } from '../../core/utils/date';
import {
  MAX_MEMBERS, NICK_MAX, showTeamCode, tripNews, type TeamMember, type TeamView, type TripNews,
} from '../../domain/team';
import { placeOn, tripById } from '../../domain/trips';
import type { TeamProblem } from '../../platform/types';
import {
  changeTrip, leaveTeam, removeMember, rename, seeTrip, syncTeam, touchesReachMe, touchMember,
} from '../../services/team';
import { setEnabled } from '../../services/notifications';
import {
  useApp, useFeedback, usePreferences, useStoreVersion,
} from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Screen } from '../../app/navigation/Screen';
import { flameVars, paletteFor } from '../../ui/art';
import { BrandIcon, streakIcon } from '../../ui/BrandIcon';
import { ProgressBar, Row, Rows } from '../../ui/data';
import { Field, Input } from '../../ui/form';
import { PageHeader } from '../../ui/page';
import { Button, Card, SectionHeader } from '../../ui/primitives';
import { Sheet } from '../../ui/Sheet';
import { CreateTeamSheet } from './CreateTeamSheet';
import { JoinTeamSheet } from './JoinTeamSheet';
import { Person } from './Person';
import { TeamMap } from './TeamMap';
import { TripPicker } from './TripPicker';
import { useInvite } from './useInvite';
import { useTeam } from './useTeam';
import {
  daysTogether, flameLine, memberState, PRIVACY, TEAM_PROBLEMS, touchesLine, tripLine,
} from './words';

export function TeamScreen(): ReactElement {
  const { team, view, problem } = useTeam();
  if (!team.code) return <TeamWelcome invite={team.invite} />;
  if (!view) return <TeamWaiting problem={problem} />;
  return <TeamHome view={view} problem={problem} invite={team.invite} seen={team.seen} />;
}

/* --- Sem equipa ------------------------------------------------------------------------- */

const POINTS = [
  { icon: 'sequencia', title: 'Uma chama em comum', body: 'Cresce nos dias em que toda a gente faz alguma coisa.' },
  { icon: 'lembretes', title: 'Um toque a quem falta', body: 'Um por dia. Dá vontade, sem chatear.' },
  { icon: 'corrida', title: 'Uma viagem no mapa', body: 'Os km de cada pessoa somam-se, de paragem em paragem.' },
] as const;

function TeamWelcome({ invite }: { invite: string | null }): ReactElement {
  const { platform } = useApp();
  const { toast } = useUi();
  const [sheet, setSheet] = useState<'create' | 'join' | null>(invite ? 'join' : null);
  const available = platform.team.available();

  return (
    <>
      <Screen>
        <PageHeader
          eyebrow="Equipa" title="Mais gente, mais longe" art="equipa"
          subtitle="Junta até 6 pessoas e mantenham a chama acesa."
        />
        <Card>
          <div className="stack stack-5">
            {POINTS.map((point) => (
              <div className="team-point" key={point.title}>
                <BrandIcon name={point.icon} size={44} />
                <span>
                  <span className="title">{point.title}</span>
                  <span className="sub">{point.body}</span>
                </span>
              </div>
            ))}
          </div>
        </Card>
        {available ? (
          <div className="stack stack-3">
            <Button variant="primary" block label="Criar equipa" onClick={() => setSheet('create')} />
            <Button variant="outline" block label="Tenho um código" onClick={() => setSheet('join')} />
          </div>
        ) : <p className="t-sm muted">{TEAM_PROBLEMS.unsupported}</p>}
        <p className="t-sm muted">{PRIVACY}</p>
      </Screen>
      {sheet === 'create' ? (
        <CreateTeamSheet
          onClose={() => setSheet(null)}
          onDone={() => { setSheet(null); toast('Equipa criada. Agora convida alguém.'); }}
        />
      ) : null}
      {sheet === 'join' ? (
        <JoinTeamSheet
          invite={invite} onClose={() => setSheet(null)}
          onDone={() => { setSheet(null); toast('Já fazes parte da equipa.'); }}
        />
      ) : null}
    </>
  );
}

/** Há equipa, mas este telemóvel ainda não sabe como ela está. */
function TeamWaiting({ problem }: { problem: TeamProblem | null }): ReactElement {
  const app = useApp();
  return (
    <Screen>
      <PageHeader eyebrow="Equipa" title="A tua equipa" art="equipa" />
      <Card>
        <div className="stack stack-4">
          <p>{problem ? TEAM_PROBLEMS[problem] : 'A chamar a equipa…'}</p>
          {problem ? (
            <Button variant="outline" label="Tentar outra vez" onClick={() => void syncTeam(app)} />
          ) : null}
        </div>
      </Card>
    </Screen>
  );
}

/* --- A equipa ------------------------------------------------------------------------------ */

function TeamHome({ view, problem, invite, seen }: {
  view: TeamView; problem: TeamProblem | null; invite: string | null; seen: string | null;
}): ReactElement {
  const app = useApp();
  const { repos } = app;
  const feedback = useFeedback();
  const { confirm, toast } = useUi();
  const share = useInvite();
  const [sheet, setSheet] = useState<'trip' | 'nick' | null>(null);
  const [news, setNews] = useState<TripNews | null>(null);
  const room = view.members.length < MAX_MEMBERS;

  // Ao abrir, a equipa pode ter mudado desde a última vez.
  useEffect(() => { void syncTeam(app); }, [app]);

  useEffect(() => {
    const fresh = tripNews(view, seen);
    if (fresh) {
      setNews(fresh);
      feedback.play('success');
    }
    if (fresh || !seen) seeTrip(repos);
  }, [view, seen, repos, feedback]);

  const leave = async (): Promise<void> => {
    const ok = await confirm({
      title: 'Sair da equipa?',
      body: 'Os km que deste à viagem ficam lá. Para voltares a entrar precisas do código.',
      confirmLabel: 'Sair', danger: true,
    });
    if (!ok) return;
    const failed = await leaveTeam(app);
    toast(failed ? TEAM_PROBLEMS[failed] : 'Saíste da equipa.');
  };

  return (
    <>
      <Screen>
        <PageHeader eyebrow="Equipa" title={view.name} art="equipa" />
        {invite && invite !== view.code ? <OtherInvite code={invite} /> : null}
        {news ? <News news={news} /> : null}
        <FlameCard view={view} />
        {room && view.members.length < 2 ? (
          <Card>
            <div className="stack stack-4">
              <div>
                <p className="t-h2">Falta gente</p>
                <p className="t-sm muted">Envia o convite a quem queres na equipa. O código é este:</p>
              </div>
              <p className="team-code">{showTeamCode(view.code)}</p>
              <Button variant="primary" block icon="upload" label="Enviar convite" onClick={() => share(view.code)} />
            </div>
          </Card>
        ) : null}
        <Members view={view} />
        <TripCard view={view} onChange={() => setSheet('trip')} />
        <Finished view={view} />
        <TouchNotices />
        <section>
          <SectionHeader title="A tua equipa" />
          <Card variant="flush">
            <Rows>
              {room ? (
                <Row
                  brand="equipa" title="Convidar" sub={`Código ${showTeamCode(view.code)}`} chevron
                  onClick={() => share(view.code)}
                />
              ) : null}
              <Row
                icon="edit" title="Mudar a alcunha" sub={view.members.find((member) => member.me)?.nick}
                onClick={() => setSheet('nick')}
              />
              <Row icon="close" title="Sair da equipa" onClick={() => void leave()} />
            </Rows>
          </Card>
        </section>
        <p className="t-sm muted">
          {problem ? `${TEAM_PROBLEMS[problem]} ` : ''}{PRIVACY}
        </p>
      </Screen>
      {sheet === 'trip' ? <TripSheet current={view.trip.id} onClose={() => setSheet(null)} /> : null}
      {sheet === 'nick' ? <NickSheet onClose={() => setSheet(null)} /> : null}
    </>
  );
}

function FlameCard({ view }: { view: TeamView }): ReactElement {
  const flame = usePreferences().flame;
  const { days, best, rest } = view.flame;
  const touches = view.members.some((member) => member.me && !member.done)
    ? view.touches.map((touch) => touch.nick) : [];

  return (
    <div className="team-flame" data-lit={String(days > 0)} style={flameVars(paletteFor(flame, days))}>
      <div className="team-flame-head">
        <BrandIcon name={streakIcon(days)} size={76} className="team-flame-art" />
        <span className="grow">
          <span className="team-flame-days">{daysTogether(days)}</span>
          <span className="team-flame-line">{flameLine(view)}</span>
        </span>
      </div>
      {touches.length > 0 ? (
        <p className="team-touched">{touchesLine(touches)}. Basta uma coisa hoje.</p>
      ) : null}
      {best > 0 || rest > 0 ? (
        <p className="t-sm muted">
          {[
            best > 0 ? `Recorde: ${daysTogether(best)}` : null,
            rest > 0 ? (rest === 1 ? '1 folga guardada' : `${rest} folgas guardadas`) : null,
          ].filter(Boolean).join(' · ')}
        </p>
      ) : null}
    </div>
  );
}

function Members({ view }: { view: TeamView }): ReactElement {
  const app = useApp();
  const unit = usePreferences().distanceUnit;
  const feedback = useFeedback();
  const { confirm, toast } = useUi();
  const [busy, setBusy] = useState<string | null>(null);

  const touch = (member: TeamMember): void => {
    void (async () => {
      setBusy(member.id);
      feedback.touch('medium');
      const failed = await touchMember(app, member.id);
      setBusy(null);
      toast(failed ? TEAM_PROBLEMS[failed] : `Toque enviado a ${member.nick}.`);
    })();
  };

  const remove = async (member: TeamMember): Promise<void> => {
    const ok = await confirm({
      title: `Tirar ${member.nick} da equipa?`,
      body: 'Não dá notícias há mais de duas semanas. Os km que deu à viagem ficam.',
      confirmLabel: 'Tirar', danger: true,
    });
    if (!ok) return;
    const failed = await removeMember(app, member.id);
    if (failed) toast(TEAM_PROBLEMS[failed]);
  };

  return (
    <section>
      <SectionHeader title="Hoje" actionLabel={`${view.members.filter((member) => member.done).length}/${view.members.length}`} />
      <Card className="team-members">
        {view.members.map((member, index) => (
          <div className="team-member" key={member.id}>
            <Person member={member} index={index} />
            <span className="grow">
              <span className="title">{member.nick}{member.me ? ' (tu)' : ''}</span>
              <span className="sub">{memberState(member)} · {distance(member.metres, unit)}</span>
            </span>
            {member.removable ? (
              <button type="button" className="team-touch" data-quiet="true" onClick={() => void remove(member)}>
                Tirar
              </button>
            ) : null}
            {!member.me && !member.done && !member.removable ? (
              <button
                type="button" className="team-touch" disabled={member.touched || busy !== null}
                aria-label={member.touched ? `Já deste um toque a ${member.nick}` : `Dar um toque a ${member.nick}`}
                onClick={() => touch(member)}
              >
                {member.touched ? 'Enviado' : 'Dar toque'}
              </button>
            ) : null}
          </div>
        ))}
      </Card>
    </section>
  );
}

function TripCard({ view, onChange }: { view: TeamView; onChange: () => void }): ReactElement | null {
  const unit = usePreferences().distanceUnit;
  const trip = tripById(view.trip.id);
  // Uma viagem que esta versão ainda não conhece: o resto da equipa continua.
  if (!trip) return null;
  const place = placeOn(trip, view.trip.metres);

  return (
    <section>
      <SectionHeader title="A viagem" actionLabel="Mudar" onAction={onChange} />
      <Card className="team-trip">
        <TeamMap trip={trip} metres={view.trip.metres} />
        <div className="team-trip-body">
          <p className="t-h2">{trip.name}</p>
          <ProgressBar ratio={place.ratio} />
          <p className="t-sm">
            <strong>{distance(view.trip.metres, unit)}</strong> de {distance(trip.metres, unit)}. {tripLine(place, unit)}
          </p>
          <p className="t-sm muted">Contam as caminhadas, corridas e voltas de bicicleta. Distâncias em linha reta.</p>
        </div>
      </Card>
    </section>
  );
}

function Finished({ view }: { view: TeamView }): ReactElement | null {
  const done = view.finished.flatMap(({ id, on }) => {
    const trip = tripById(id);
    return trip ? [{ trip, on }] : [];
  });
  if (done.length === 0) return null;
  return (
    <section>
      <SectionHeader title="Viagens feitas" />
      <div className="badge-grid">
        {done.map(({ trip, on }, index) => (
          <div className="badge-tile" data-won="true" key={`${trip.id}-${index}`}>
            <BrandIcon name="melhor-sequencia" size={46} />
            <span className="title">{trip.name}</span>
            <span className="sub">{shortDate(on)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function News({ news }: { news: TripNews }): ReactElement {
  return (
    <div className="team-news" role="status">
      <BrandIcon name={news.kind === 'finish' ? 'melhor-sequencia' : 'objetivos'} size={56} />
      <span>
        <span className="title">
          {news.kind === 'finish' ? 'Viagem feita!' : `Chegámos a ${news.stop.name}!`}
        </span>
        <span className="sub">
          {news.kind === 'finish'
            ? `${news.trip.name} está feito. A viagem seguinte já começou.`
            : 'Foi com os km de toda a gente.'}
        </span>
      </span>
    </div>
  );
}

/** Um convite para outra equipa, quando já se tem uma. */
function OtherInvite({ code }: { code: string }): ReactElement {
  const { repos } = useApp();
  return (
    <Card>
      <div className="stack stack-4">
        <div>
          <p className="t-h2">Tens um convite para outra equipa</p>
          <p className="t-sm muted">
            Só dá para estar numa de cada vez. Para entrares com o código {showTeamCode(code)}, sai primeiro desta.
          </p>
        </div>
        <Button variant="ghost" label="Ignorar o convite" onClick={() => repos.settings.updateTeam({ invite: null })} />
      </div>
    </Card>
  );
}

/** Sem avisos ligados, um toque só se vê ao abrir a PACE. */
function TouchNotices(): ReactElement | null {
  const { repos, platform } = useApp();
  const { toast } = useUi();
  useStoreVersion();
  if (touchesReachMe(repos) && platform.push.supported()) return null;

  const turnOn = async (): Promise<void> => {
    const permission = await setEnabled(repos, platform, true);
    if (permission !== 'granted') {
      toast('Sem permissão para avisos. Dá-a nas definições do telemóvel.', 3600);
      return;
    }
    repos.settings.update({ streakReminder: true });
    toast('Avisos ligados. Também recebes o lembrete da tua chama.');
  };

  return (
    <Card>
      <div className="stack stack-4">
        <div className="team-point">
          <BrandIcon name="lembretes" size={44} />
          <span>
            <span className="title">Recebe os toques na hora</span>
            <span className="sub">
              {platform.push.supported()
                ? 'Sem os avisos ligados, só vês os toques quando abres a PACE.'
                : 'No iPhone, os avisos só chegam com a PACE no ecrã principal.'}
            </span>
          </span>
        </div>
        {platform.push.supported() ? (
          <Button variant="outline" block label="Ligar os avisos" onClick={() => void turnOn()} />
        ) : null}
      </div>
    </Card>
  );
}

function TripSheet({ current, onClose }: { current: string; onClose: () => void }): ReactElement {
  const app = useApp();
  const { toast } = useUi();
  const [trip, setTrip] = useState(current);
  const [busy, setBusy] = useState(false);

  const save = (): void => {
    void (async () => {
      setBusy(true);
      const failed = await changeTrip(app, trip);
      setBusy(false);
      if (failed) { toast(TEAM_PROBLEMS[failed]); return; }
      onClose();
    })();
  };

  return (
    <Sheet
      title="Mudar de viagem" subtitle="Muda para toda a equipa. Os km que já têm contam na nova." onClose={onClose}
      footer={(
        <Button
          variant="primary" block disabled={busy || trip === current}
          label={busy ? 'A mudar…' : 'Mudar'} onClick={save}
        />
      )}
    >
      <TripPicker value={trip} onChange={setTrip} />
    </Sheet>
  );
}

function NickSheet({ onClose }: { onClose: () => void }): ReactElement {
  const app = useApp();
  const [nick, setNick] = useState(app.repos.settings.get().team.nick ?? '');
  return (
    <Sheet
      title="A tua alcunha" subtitle="É o nome que a equipa vê" onClose={onClose}
      footer={(
        <Button
          variant="primary" block disabled={!nick.trim()} label="Guardar"
          onClick={() => { void rename(app, nick); onClose(); }}
        />
      )}
    >
      <Field label="Alcunha"><Input value={nick} maxLength={NICK_MAX} onChange={setNick} /></Field>
    </Sheet>
  );
}
