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
import { TeamFeed } from '../post/TeamFeed';
import { Person } from './Person';
import { useInvite } from './useInvite';
import { useTeam } from './useTeam';
import {
  daysTogether, flameLine, goalLine, memberState, newsTitle, PRIVACY, TEAM_PROBLEMS, timesLine, touchesLine,
} from './words';
import { t, tx } from '../../i18n';

export function TeamScreen(): ReactElement {
  const { team, view, problem } = useTeam();
  if (!team.code) return <TeamWelcome invite={team.invite} />;
  if (!view) return <TeamWaiting problem={problem} />;
  return <TeamHome view={view} problem={problem} invite={team.invite} seen={team.seen} />;
}

/* --- Sem equipa ------------------------------------------------------------------------- */

const POINTS = [
  { icon: 'sequencia', title: t('Uma chama em comum'), body: t('Cresce nos dias em que toda a gente faz alguma coisa.') },
  { icon: 'lembretes', title: t('Um toque a quem falta'), body: t('Um por dia. Dá vontade, sem chatear.') },
  { icon: 'corrida', title: t('Uma meta no mapa'), body: t('Os km de cada pessoa somam-se. A meta é percorrer o teu país de ponta a ponta.') },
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
          eyebrow={t('Equipa')} title={t('Mais gente, mais longe')} art="equipa"
          subtitle={t('Junta até 6 pessoas e mantenham a chama acesa.')}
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
            <Button variant="primary" block label={t('Criar equipa')} onClick={() => setSheet('create')} />
            <Button variant="outline" block label={t('Tenho um código')} onClick={() => setSheet('join')} />
          </div>
        ) : <p className="t-sm muted">{TEAM_PROBLEMS.unsupported}</p>}
        <p className="t-sm muted">{PRIVACY}</p>
      </Screen>
      {sheet === 'create' ? (
        <CreateTeamSheet
          onClose={() => setSheet(null)}
          onDone={() => { setSheet(null); toast(t('Equipa criada. Agora convida alguém.')); }}
        />
      ) : null}
      {sheet === 'join' ? (
        <JoinTeamSheet
          invite={invite} onClose={() => setSheet(null)}
          onDone={() => { setSheet(null); toast(t('Já fazes parte da equipa.')); }}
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
      <PageHeader eyebrow={t('Equipa')} title={t('A tua equipa')} art="equipa" />
      <Card>
        <div className="stack stack-4">
          <p>{problem ? TEAM_PROBLEMS[problem] : t('A chamar a equipa…')}</p>
          {problem ? (
            <Button variant="outline" label={t('Tentar outra vez')} onClick={() => void syncTeam(app)} />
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
      title: t('Sair da equipa?'),
      body: t('Os km que deste à equipa ficam lá. Para voltares a entrar precisas do código.'),
      confirmLabel: t('Sair'), danger: true,
    });
    if (!ok) return;
    const failed = await leaveTeam(app);
    toast(failed ? TEAM_PROBLEMS[failed] : t('Saíste da equipa.'));
  };

  return (
    <>
      <Screen>
        <PageHeader eyebrow={t('Equipa')} title={view.name} art="equipa" />
        {invite && invite !== view.code ? <OtherInvite code={invite} /> : null}
        {news ? <News news={news} country={country} /> : null}
        <FlameCard view={view} />
        {room && view.members.length < 2 ? (
          <Card>
            <div className="stack stack-4">
              <div>
                <p className="t-h2">{t('Falta gente')}</p>
                <p className="t-sm muted">{t('Envia o convite a quem queres na equipa. O código é este:')}</p>
              </div>
              <p className="team-code">{showTeamCode(view.code)}</p>
              <Button variant="primary" block icon="upload" label={t('Enviar convite')} onClick={() => share(view.code)} />
            </div>
          </Card>
        ) : null}
        <Members view={view} />
        <TeamFeed view={view} />
        <GoalCard view={view} country={country} onChange={() => { setNews(null); setSheet('country'); }} />
        <TouchNotices />
        <section>
          <SectionHeader title={t('A tua equipa')} />
          <Card variant="flush">
            <Rows>
              {room ? (
                <Row
                  brand="equipa" title={t('Convidar')} sub={t('Código {0}', showTeamCode(view.code))} chevron
                  onClick={() => share(view.code)}
                />
              ) : null}
              <Row
                icon="edit" title={t('Mudar a alcunha')} sub={view.members.find((member) => member.me)?.nick}
                onClick={() => setSheet('nick')}
              />
              <Row icon="close" title={t('Sair da equipa')} onClick={() => void leave()} />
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
        <p className="team-touched">{tx('{0}. Basta uma coisa hoje.', touchesLine(touches))}</p>
      ) : null}
      {best > 0 || rest > 0 ? (
        <p className="t-sm muted">
          {[
            best > 0 ? t('Recorde: {0}', daysTogether(best)) : null,
            rest > 0 ? (rest === 1 ? t('1 folga guardada') : t('{0} folgas guardadas', rest)) : null,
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
      toast(failed ? TEAM_PROBLEMS[failed] : t('Toque enviado a {0}.', member.nick));
    })();
  };

  const remove = async (member: TeamMember): Promise<void> => {
    const ok = await confirm({
      title: t('Tirar {0} da equipa?', member.nick),
      body: t('Não dá notícias há mais de duas semanas. Os km que deu à equipa ficam.'),
      confirmLabel: t('Tirar'), danger: true,
    });
    if (!ok) return;
    const failed = await removeMember(app, member.id);
    if (failed) toast(TEAM_PROBLEMS[failed]);
  };

  return (
    <section>
      <SectionHeader title={t('Hoje')} actionLabel={`${view.members.filter((member) => member.done).length}/${view.members.length}`} />
      <Card className="team-members">
        {view.members.map((member, index) => (
          <div className="team-member" key={member.id}>
            <Person member={member} index={index} />
            <span className="grow">
              <span className="title">{member.nick}{member.me ? t(' (tu)') : ''}</span>
              <span className="sub">{memberState(member)} · {distance(member.metres, unit)}</span>
            </span>
            {member.removable ? (
              <button type="button" className="team-touch" data-quiet="true" onClick={() => void remove(member)}>
                {t('Tirar')}
              </button>
            ) : null}
            {!member.me && !member.done && !member.removable ? (
              <button
                type="button" className="team-touch" disabled={member.touched || busy !== null}
                aria-label={member.touched ? t('Já deste um toque a {0}', member.nick) : t('Dar um toque a {0}', member.nick)}
                onClick={() => touch(member)}
              >
                {member.touched ? t('Enviado') : t('Dar toque')}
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
      <SectionHeader title={t('Os km da equipa')} actionLabel={t('Mudar de país')} onAction={onChange} />
      <Card className="team-trip">
        <CountryMap country={country} goal={goal} />
        <div className="team-trip-body">
          <p className="team-total">{longDistance(view.metres, unit)}</p>
          <div>
            <p className="title">{tx('Meta: {0} de ponta a ponta, {1}', countryName(country), longDistance(goal.length, unit))}</p>
            <p className="t-sm muted">{goalLine(goal, unit)}</p>
          </div>
          <ProgressBar ratio={goal.ratio} />
          <p className="t-sm muted">{t('Contam os km que registas na Atividade. O país mede-se em linha reta.')}</p>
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
            ? t('{0} de ponta a ponta, {1}, com os km de toda a gente.', countryName(country), timesLine(news.times))
            : t('Foi com os km de toda a gente.')}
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
          <p className="t-h2">{t('Tens um convite para outra equipa')}</p>
          <p className="t-sm muted">
            {tx('Só dá para estar numa de cada vez. Para entrares com o código {0}, sai primeiro desta.', showTeamCode(code))}
          </p>
        </div>
        <Button variant="ghost" label={t('Ignorar o convite')} onClick={() => repos.settings.updateTeam({ invite: null })} />
      </div>
    </Card>
  );
}

/** Sem avisos ligados, um toque só se vê ao abrir a PACE. */
function TouchNotices(): ReactElement | null {
  const { repos, platform } = useApp();
  const { toast } = useUi();
  useStoreVersion();
  // Nas apps ainda não chegam com a PACE fechada, e não há nada que se possa ligar.
  if (!platform.push.touches || (touchesReachMe({ repos, platform }) && platform.push.supported())) return null;

  const turnOn = async (): Promise<void> => {
    const permission = await setEnabled(repos, platform, true);
    if (permission !== 'granted') {
      toast(t('Sem permissão para avisos. Dá-a nas definições do telemóvel.'), 3600);
      return;
    }
    repos.settings.update({ streakReminder: true });
    toast(t('Avisos ligados. Também recebes o lembrete da tua chama.'));
  };

  return (
    <Card>
      <div className="stack stack-4">
        <div className="team-point">
          <BrandIcon name="lembretes" size={44} />
          <span>
            <span className="title">{t('Recebe os toques na hora')}</span>
            <span className="sub">
              {platform.push.supported()
                ? t('Sem os avisos ligados, só vês os toques quando abres a PACE.')
                : t('No iPhone, os avisos só chegam com a PACE no ecrã principal.')}
            </span>
          </span>
        </div>
        {platform.push.supported() ? (
          <Button variant="outline" block label={t('Ligar os avisos')} onClick={() => void turnOn()} />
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
      title={t('A tua alcunha')} subtitle={t('É o nome que a equipa vê')} onClose={onClose}
      footer={(
        <Button
          variant="primary" block disabled={!nick.trim()} label={t('Guardar')}
          onClick={() => { void rename(app, nick); onClose(); }}
        />
      )}
    >
      <Field label={t('Alcunha')}><Input value={nick} maxLength={NICK_MAX} onChange={setNick} /></Field>
    </Sheet>
  );
}
