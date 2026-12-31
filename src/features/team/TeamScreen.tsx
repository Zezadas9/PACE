/**
 * A Equipa PACE.
 *
 * Uma chama que é de todas as pessoas da equipa, e uma meta que se faz com os
 * quilómetros de todas: percorrer o país de ponta a ponta. Sem lista de melhores: aqui ninguém fica em último.
 */

import { useEffect, useState, type ReactElement } from 'react';
import { distance, longDistance } from '../../core/utils/format';
import {
  MAX_MEMBERS, NICK_MAX, goalNews, showTeamCode, type GoalNews, type TeamMember, type TeamView,
} from '../../domain/team';
import { countryName, crossing } from '../../domain/countries';
import type { TeamProblem } from '../../platform/types';
import {
  leaveTeam, removeMember, rename, seeGoal, syncTeam, touchesReachMe, touchMember,
} from '../../services/team';
import { setEnabled } from '../../services/notifications';
import { countryOf } from '../../services/profile';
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
import { CountryMap } from './CountryMap';
import { CountrySheet } from './CountrySheet';
import { CreateTeamSheet } from './CreateTeamSheet';
import { JoinTeamSheet } from './JoinTeamSheet';
import { Person } from './Person';
import { useInvite } from './useInvite';
import { useTeam } from './useTeam';
import {
  daysTogether, flameLine, goalLine, memberState, newsTitle, PRIVACY, TEAM_PROBLEMS, timesLine, touchesLine,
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
  { icon: 'corrida', title: 'Uma meta no mapa', body: 'Os km de cada pessoa somam-se. A meta é percorrer o teu país de ponta a ponta.' },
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
  const country = countryOf(usePreferences());
  const feedback = useFeedback();
  const { confirm, toast } = useUi();
  const share = useInvite();
  const [sheet, setSheet] = useState<'country' | 'nick' | null>(null);
  const [news, setNews] = useState<GoalNews | null>(null);
  const room = view.members.length < MAX_MEMBERS;

  // Ao abrir, a equipa pode ter mudado desde a última vez.
  useEffect(() => { void syncTeam(app); }, [app]);

  useEffect(() => {
    const fresh = goalNews(view, country, seen);
    if (fresh) {
      setNews(fresh);
      feedback.play('success');
    }
    // Sem marca, ou com a de outro país, começa-se a contar daqui.
    if (fresh || !seen?.startsWith(`${country}.`)) seeGoal(repos);
  }, [view, country, seen, repos, feedback]);

  const leave = async (): Promise<void> => {
    const ok = await confirm({
      title: 'Sair da equipa?',
      body: 'Os km que deste à equipa ficam lá. Para voltares a entrar precisas do código.',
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
        {news ? <News news={news} country={country} /> : null}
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
        <GoalCard view={view} country={country} onChange={() => { setNews(null); setSheet('country'); }} />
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
      {sheet === 'country' ? <CountrySheet current={country} onClose={() => setSheet(null)} /> : null}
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
      body: 'Não dá notícias há mais de duas semanas. Os km que deu à equipa ficam.',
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

/** O total primeiro, e depois a meta que se faz com ele. */
function GoalCard({ view, country, onChange }: {
  view: TeamView; country: string; onChange: () => void;
}): ReactElement | null {
  const unit = usePreferences().distanceUnit;
  const goal = crossing(country, view.metres);
  if (!goal) return null;

  return (
    <section>
      <SectionHeader title="Os km da equipa" actionLabel="Mudar de país" onAction={onChange} />
      <Card className="team-trip">
        <CountryMap country={country} goal={goal} />
        <div className="team-trip-body">
          <p className="team-total">{longDistance(view.metres, unit)}</p>
          <div>
            <p className="title">Meta: {countryName(country)} de ponta a ponta, {longDistance(goal.length, unit)}</p>
            <p className="t-sm muted">{goalLine(goal, unit)}</p>
          </div>
          <ProgressBar ratio={goal.ratio} />
          <p className="t-sm muted">Contam os km que registas na Atividade. O país mede-se em linha reta.</p>
        </div>
      </Card>
    </section>
  );
}

function News({ news, country }: { news: GoalNews; country: string }): ReactElement {
  return (
    <div className="team-news" role="status">
      <BrandIcon name={news.kind === 'finish' ? 'melhor-sequencia' : 'objetivos'} size={56} />
      <span>
        <span className="title">{newsTitle(news)}</span>
        <span className="sub">
          {news.kind === 'finish'
            ? `${countryName(country)} de ponta a ponta, ${timesLine(news.times)}, com os km de toda a gente.`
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
