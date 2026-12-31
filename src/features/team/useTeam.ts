import { useMemo, useSyncExternalStore } from 'react';
import type { TeamSettings } from '../../core/types';
import type { TeamView } from '../../domain/team';
import type { TeamProblem } from '../../platform/types';
import { subscribeTeam, teamOf, teamState, viewOf } from '../../services/team';
import { useApp, useStoreVersion } from '../../app/providers/appContext';

export function useTeam(): { team: TeamSettings; view: TeamView | null; problem: TeamProblem | null } {
  const { repos } = useApp();
  const version = useStoreVersion();
  const state = useSyncExternalStore(subscribeTeam, teamState);
  const team = useMemo(() => teamOf(repos), [repos, version]);
  return { team, view: viewOf(team, state), problem: state.problem };
}
