/**
 * Route table.
 *
 * Hash routing on purpose: it needs no server rewrite rules and it behaves
 * identically under capacitor://localhost, https://localhost and file://, which
 * is the set of origins this bundle has to survive.
 */

import { type ReactElement, type ReactNode } from 'react';
import { HashRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import {
  BODY_PATH, DEFAULT_PATH, DELETE_PATH, HELP_PATH, MONTH_PATH, ONBOARDING_PATH, POST_PATH, PRIVACY_PATH, STARTER_PATH,
  SUBSCRIPTION_PATH, TEAM_PATH, TERMS_PATH,
} from '../core/constants';
import { AppFrame } from './AppFrame';
import { useUser } from './providers/appContext';
import { SubscriptionScreen } from '../features/subscription/SubscriptionScreen';
import { OnboardingScreen } from '../features/onboarding/OnboardingScreen';
import { TodayScreen } from '../features/today/TodayScreen';
import { AgendaScreen } from '../features/agenda/AgendaScreen';
import { WorkoutScreen } from '../features/workout/WorkoutScreen';
import { SessionScreen } from '../features/workout/SessionScreen';
import { ActivitySessionScreen } from '../features/activity/ActivitySessionScreen';
import { ActivityScreen } from '../features/activity/ActivityScreen';
import { ActivityPrepareScreen } from '../features/activity/ActivityPrepareScreen';
import { ActivityDetailScreen } from '../features/activity/ActivityDetailScreen';
import { ActivityHistoryScreen } from '../features/activity/ActivityHistoryScreen';
import { SleepScreen } from '../features/sleep/SleepScreen';
import { NutritionScreen } from '../features/nutrition/NutritionScreen';
import { BodyScreen } from '../features/body/BodyScreen';
import { MonthScreen } from '../features/month/MonthScreen';
import { PostScreen } from '../features/post/PostScreen';
import { StarterScreen } from '../features/starter/StarterScreen';
import { InviteScreen } from '../features/team/InviteScreen';
import { TeamScreen } from '../features/team/TeamScreen';
import { RewardsScreen } from '../features/rewards/RewardsScreen';
import { ProfileScreen } from '../features/profile/ProfileScreen';
import { AssistantScreen } from '../features/assistant/AssistantScreen';
import { ConsentScreen } from '../features/assistant/ConsentScreen';
import { RunPlanScreen } from '../features/assistant/RunPlanScreen';
import { HelpScreen } from '../features/help/HelpScreen';
import { LegalScreen } from '../features/help/LegalScreen';

/** Nobody reaches the app before the profile exists. */
function RequireOnboarding({ children }: { children: ReactNode }): ReactElement {
  const user = useUser();
  if (!user?.onboardingCompleted) return <Navigate to={ONBOARDING_PATH} replace />;
  return <>{children}</>;
}

/** And nobody goes back to onboarding once it is done. */
function RequireNoProfile({ children }: { children: ReactNode }): ReactElement {
  const user = useUser();
  if (user?.onboardingCompleted) return <Navigate to={DEFAULT_PATH} replace />;
  return <>{children}</>;
}

export function AppRoutes(): ReactElement {
  return (
    <HashRouter>
      <Routes>
        <Route element={<AppFrame />}>
          <Route
            path={ONBOARDING_PATH}
            element={
              <RequireNoProfile>
                <OnboardingScreen />
              </RequireNoProfile>
            }
          />
          {/* Um convite chega a quem ainda não tem perfil: é o ecrã que decide. */}
          <Route path={`${TEAM_PATH}/:code`} element={<InviteScreen />} />
          {/* Leem-se antes de haver perfil, e por quem já não consegue entrar. */}
          <Route path={HELP_PATH} element={<HelpScreen />} />
          <Route path={PRIVACY_PATH} element={<LegalScreen key="privacidade" id="privacidade" />} />
          <Route path={TERMS_PATH} element={<LegalScreen key="termos" id="termos" />} />
          <Route path={DELETE_PATH} element={<LegalScreen key="apagar" id="apagar" />} />
          <Route
            element={
              <RequireOnboarding>
                <Outlet />
              </RequireOnboarding>
            }
          >
            <Route path={SUBSCRIPTION_PATH} element={<SubscriptionScreen />} />
            <Route path="/hoje" element={<TodayScreen />} />
            <Route path="/agenda" element={<AgendaScreen />} />
            <Route path="/treino" element={<WorkoutScreen />} />
            {/* Full-screen: mid-set is the worst moment to tap a tab by accident. */}
            <Route path="/treino/sessao" element={<SessionScreen />} />
            <Route path="/atividade" element={<ActivityScreen />} />
            {/* Full-screen: a live activity should not lose a tap to the tab bar. */}
            <Route path="/atividade/sessao" element={<ActivitySessionScreen />} />
            <Route path="/atividade/preparar/:type" element={<ActivityPrepareScreen />} />
            <Route path="/atividade/detalhe/:id" element={<ActivityDetailScreen />} />
            <Route path="/atividade/historico" element={<ActivityHistoryScreen />} />
            <Route path="/alimentacao" element={<NutritionScreen />} />
            {/* O sono nao tem separador proprio: chega-se la pelo cartao do Hoje. */}
            <Route path="/sono" element={<SleepScreen />} />
            {/* Tambem sem separador: chega-se pela sequencia e pelas missoes do Hoje. */}
            <Route path="/conquistas" element={<RewardsScreen />} />
            <Route path={BODY_PATH} element={<BodyScreen />} />
            {/* Ecra inteiro, como uma story. */}
            <Route path={`${MONTH_PATH}/:month`} element={<MonthScreen />} />
            <Route path={`${POST_PATH}/:kind/:id`} element={<PostScreen />} />
            <Route path={STARTER_PATH} element={<StarterScreen />} />
            <Route path={TEAM_PATH} element={<TeamScreen />} />
            <Route path="/ia" element={<AssistantScreen />} />
            <Route path="/ia/dados" element={<ConsentScreen />} />
            {/* O plano corre-se na Atividade. O endereco antigo continua a
                funcionar: ha conversas guardadas e respostas do modelo que
                apontam para ele. */}
            <Route path="/atividade/plano" element={<RunPlanScreen />} />
            <Route path="/ia/corrida" element={<Navigate to="/atividade/plano" replace />} />
            <Route path="/perfil" element={<ProfileScreen />} />
          </Route>
          <Route path="*" element={<Navigate to={DEFAULT_PATH} replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
