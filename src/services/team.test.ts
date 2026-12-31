import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createActivitySession } from '../core/factories';
import { addDaysToKey, todayKey } from '../core/utils/date';
import { mergeSnapshots } from '../data/merge';
import { createRepositories } from '../data/repositories';
import { normalize } from '../data/snapshot';
import { Store } from '../data/store';
import type { TeamView } from '../domain/team';
import type { Platform, TeamAnswer, TeamPort, TeamProblem } from '../platform/types';
import { MemoryStoragePort } from '../platform/web/storage';
import { exportBackup, restoreBackup } from './backup';
import {
  createTeam, forgetTeamSession, joinTeam, keepInvite, leaveTeam, loadTeam, rename, resetTeam, syncTeam,
  teamOf, teamState, touchMember, viewOf, type TeamContext,
} from './team';

const VIEW: TeamView = {
  code: 'ABCD2345', name: 'Passo a passo', flame: { days: 1, best: 1, rest: 0, today: false },
  members: [], metres: 0, touches: [],
};

function fakePort() {
  let answer: TeamAnswer = { ok: true, view: VIEW };
  const reply = async (): Promise<TeamAnswer> => answer;
  return {
    say: (problem: TeamProblem | null) => { answer = problem ? { ok: false, problem } : { ok: true, view: VIEW }; },
    available: () => true,
    create: vi.fn<TeamPort['create']>(reply),
    join: vi.fn<TeamPort['join']>(reply),
    report: vi.fn<TeamPort['report']>(reply),
    touch: vi.fn<TeamPort['touch']>(reply),
    removeMember: vi.fn<TeamPort['removeMember']>(reply),
    leave: vi.fn<TeamPort['leave']>(async () => (answer.ok ? null : answer.problem)),
    remember: vi.fn<TeamPort['remember']>(async () => {}),
  };
}

let port: ReturnType<typeof fakePort>;
let context: TeamContext;
let account: { read: ReturnType<typeof vi.fn> };

async function phone(): Promise<TeamContext> {
  const store = new Store(new MemoryStoragePort());
  await store.load();
  account = { read: vi.fn(async () => ({ state: 'failed' })) };
  return {
    store, repos: createRepositories(store),
    platform: {
      team: port, storage: new MemoryStoragePort(), account, push: { touches: true },
    } as unknown as Platform,
  };
}

beforeEach(async () => {
  forgetTeamSession();
  port = fakePort();
  context = await phone();
});

const team = () => teamOf(context.repos);
/** Como se a equipa já fosse antiga, para o servidor ter tido tempo. */
const settle = (): void => {
  context.repos.settings.updateTeam({ at: new Date(Date.now() - 3 * 86_400_000).toISOString() });
};

describe('entrar e sair de uma equipa', () => {
  it('cria, guarda quem se é, e deixa a senha ao service worker', async () => {
    expect(await createTeam(context, { name: ' Passo a passo ', nick: ' Zé ' })).toBeNull();
    const [who, sent] = port.create.mock.calls[0]!;
    expect(who.member).toMatch(/^[0-9a-f]{16}$/);
    expect(who.token).toMatch(/^[0-9a-f]{64}$/);
    expect(sent).toMatchObject({ name: 'Passo a passo', nick: 'Zé', push: null });
    expect(team()).toMatchObject({ code: 'ABCD2345', nick: 'Zé', member: who.member, token: who.token });
    expect(viewOf(team(), teamState())).toEqual(VIEW);
    expect(port.remember).toHaveBeenLastCalledWith({ code: 'ABCD2345', ...who });
  });

  it('se a resposta se perder, tentar outra vez é a mesma pessoa', async () => {
    port.say('offline');
    expect(await joinTeam(context, { code: 'abcd-2345', nick: 'Zé' })).toBe('offline');
    expect(team().code).toBeNull();
    port.say(null);
    expect(await joinTeam(context, { code: 'abcd-2345', nick: 'Zé' })).toBeNull();
    expect(port.join.mock.calls[1]![0]).toEqual(port.join.mock.calls[0]![0]);
  });

  it('um código que não o é nem chega a sair', async () => {
    expect(await joinTeam(context, { code: 'olá', nick: 'Zé' })).toBe('invalid');
    expect(port.join).not.toHaveBeenCalled();
  });

  it('o convite espera, e desaparece quando se entra', async () => {
    expect(keepInvite(context.repos, 'ABCD-2345')).toBe('ABCD2345');
    expect(team().invite).toBe('ABCD2345');
    await joinTeam(context, { code: 'ABCD2345', nick: 'Zé' });
    expect(team().invite).toBeNull();
  });

  it('só se sai depois de o servidor o saber', async () => {
    await createTeam(context, { name: 'A', nick: 'Zé' });
    port.say('offline');
    expect(await leaveTeam(context)).toBe('offline');
    expect(team().code).toBe('ABCD2345');
    port.say(null);
    expect(await leaveTeam(context)).toBeNull();
    expect(team()).toMatchObject({ code: null, token: null });
    expect(teamState().kept).toBeNull();
    expect(port.remember).toHaveBeenLastCalledWith(null);
  });

  it('repor a aplicação sai da equipa, a não ser que a conta a guarde', async () => {
    await createTeam(context, { name: 'A', nick: 'Zé' });
    context.repos.settings.updateAccount({ code: 'PACE-X' });
    await resetTeam(context);
    expect(port.leave).not.toHaveBeenCalled();

    context.repos.settings.updateAccount({ code: null });
    await createTeam(context, { name: 'A', nick: 'Zé' });
    await resetTeam(context);
    expect(port.leave).toHaveBeenCalledTimes(1);
  });
});

describe('manter a equipa a par', () => {
  beforeEach(async () => { await createTeam(context, { name: 'A', nick: 'Zé' }); });

  it('leva só alcunha, dias e metros', async () => {
    context.repos.activitySessions.insert(createActivitySession({
      type: 'run', date: todayKey(), distanceM: 4200, endedAt: new Date().toISOString(), notes: 'pela praia', calories: 300,
    }));
    await syncTeam(context);
    const [, sent] = port.report.mock.calls[0]!;
    expect(sent).toEqual({
      code: 'ABCD2345', nick: 'Zé', today: todayKey(), days: { [todayKey()]: 4200 }, push: null,
    });
  });

  it('não repete o que já disse, e diz quando muda', async () => {
    await syncTeam(context, true);
    await syncTeam(context, true);
    expect(port.report).toHaveBeenCalledTimes(1);
    await rename(context, 'Zeca');
    expect(port.report).toHaveBeenCalledTimes(2);
    expect(port.report.mock.calls[1]![1].nick).toBe('Zeca');
  });

  it('manda o endereço dos avisos só com os avisos ligados', async () => {
    context.repos.settings.update({ enabled: true, streakReminder: true, pushId: 'x'.repeat(24) });
    await syncTeam(context);
    expect(port.report.mock.calls[0]![1].push).toBe('x'.repeat(24));
    context.repos.settings.update({ streakReminder: false });
    await syncTeam(context);
    expect(port.report.mock.calls[1]![1].push).toBeNull();
  });

  it('nas apps, onde os toques ainda não chegam sozinhos, não manda endereço nenhum', async () => {
    context.repos.settings.update({ enabled: true, streakReminder: true, pushId: 'x'.repeat(24) });
    await syncTeam({ ...context, platform: { ...context.platform, push: { touches: false } } as unknown as Platform });
    expect(port.report.mock.calls[0]![1].push).toBeNull();
  });

  it('com conta, espera por ela: os dias do outro telemóvel não se apagam', async () => {
    context.repos.settings.updateAccount({ code: 'PACE-00000-00000-00000-00000' });
    await syncTeam(context);
    expect(port.report).not.toHaveBeenCalled();
    expect(teamState().problem).toBe('offline');
  });

  it('acabada de criar, um "não encontro" é só o servidor a acordar', async () => {
    port.say('no_member');
    await syncTeam(context);
    expect(team().code).toBe('ABCD2345');
    settle();
    await syncTeam(context);
    expect(team().code).toBeNull();
  });

  it('sem rede fica o que se sabia, e o cartão não abre vazio', async () => {
    port.say('offline');
    await syncTeam(context);
    expect(teamState()).toMatchObject({ problem: 'offline', kept: { view: VIEW } });

    forgetTeamSession();
    await loadTeam(context);
    expect(viewOf(team(), teamState())).toEqual(VIEW);
    expect(viewOf(team(), teamState(), addDaysToKey(todayKey(), 1))?.flame.today).toBe(false);
  });

  it('um toque responde com a equipa como ficou', async () => {
    expect(await touchMember(context, 'b')).toBeNull();
    expect(port.touch.mock.calls[0]![1]).toMatchObject({ code: 'ABCD2345', to: 'b' });
    port.say('no_member');
    expect(await touchMember(context, 'b')).toBe('no_member');
  });
});

describe('a equipa e os outros dados', () => {
  it('entre dois telemóveis vale o que mexeu por último', async () => {
    await createTeam(context, { name: 'A', nick: 'Zé' });
    const withTeam = context.store.snapshot;
    const without = normalize(null);
    expect(mergeSnapshots(without, withTeam).settings.team.code).toBe('ABCD2345');
    expect(mergeSnapshots(withTeam, without).settings.team.code).toBe('ABCD2345');
    expect(mergeSnapshots(withTeam, without, true).settings.team.code).toBe('ABCD2345');

    const left = normalize(null);
    left.settings.team = { ...left.settings.team, at: '2999-01-01T00:00:00.000Z' };
    expect(mergeSnapshots(withTeam, left).settings.team.code).toBeNull();
  });

  it('quem entra na conta com um convite na mão não o perde', () => {
    const mine = normalize(null);
    mine.settings.team.invite = 'ABCD2345';
    const theirs = normalize(null);
    theirs.settings.team.at = '2026-01-01T00:00:00.000Z';
    expect(mergeSnapshots(mine, theirs, true).settings.team.invite).toBe('ABCD2345');
  });

  it('a senha não vai na cópia, e restaurar não tira da equipa', async () => {
    await createTeam(context, { name: 'A', nick: 'Zé' });
    const { token } = team();
    const { json } = exportBackup(context.store);
    expect(json).not.toContain(token);
    await restoreBackup(context.store, json);
    expect(team().token).toBe(token);
  });
});
