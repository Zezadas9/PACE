/**
 * The phone-shaped frame every route lives inside.
 *
 * Owns the app chrome (bottom navigation shown or hidden), the theme, the
 * hardware back button and the flush-on-background rule.
 */

import { useEffect, useLayoutEffect, type ReactElement } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ACTIVITY_SESSION_PATH, DEFAULT_PATH, DELETE_PATH, HELP_PATH, MONTH_PATH, ONBOARDING_PATH, POST_PATH, PRIVACY_PATH,
  SESSION_PATH, STARTER_PATH, SUBSCRIPTION_PATH, TEAM_PATH, TERMS_PATH,
} from '../core/constants';
import { MusicPlayer } from '../features/music/MusicPlayer';
import { useNowPlaying } from '../features/music/player';
import { DoneHost } from '../features/rewards/DoneSheet';
import { RewardWatcher } from '../features/rewards/RewardWatcher';
import { Tour } from '../features/tour/Tour';
import { FLAME_PALETTES, flameVars } from '../ui/art';
import { applyMotion } from '../ui/motion';
import { areaOf } from './area';
import { ErrorBoundary } from './ErrorBoundary';
import { TabBar } from './navigation/TabBar';
import { useHardwareBack } from './navigation/useHardwareBack';
import {
  useApp, useFeedback, usePreferences, useStoreVersion, useUser,
} from './providers/appContext';
import { useUi } from './providers/uiContext';
import { useAccountSync } from './useAccountSync';
import { useLicenceSync } from './useLicenceSync';
import { useReminderSync } from './useReminderSync';
import { useTeamSync } from './useTeamSync';
import { t } from '../i18n';

/** Ecrãs que ficam com o espaço todo, sem a barra de baixo. */
const BARE: readonly string[] = [
  ONBOARDING_PATH, SESSION_PATH, ACTIVITY_SESSION_PATH, STARTER_PATH, SUBSCRIPTION_PATH,
  HELP_PATH, PRIVACY_PATH, TERMS_PATH, DELETE_PATH,
];

export function AppFrame(): ReactElement {
  const location = useLocation();
  const navigate = useNavigate();
  /*
   * Onboarding and a running session both own the whole screen.
   *
   * A assinatura tambem: um pagamento nao se perde por um toque a mais nos
   * separadores. Sai-se pelo botao "Voltar".
   */
  const bare = BARE.includes(location.pathname)
    || location.pathname.startsWith(`${MONTH_PATH}/`)
    || location.pathname.startsWith(`${POST_PATH}/`)
    // Um convite, antes de haver perfil.
    || location.pathname.startsWith(`${TEAM_PATH}/`);

  const music = useNowPlaying() !== null;
  const { repos } = useApp();
  const user = useUser();
  const touring = user?.onboardingCompleted === true && !bare && repos.settings.get().celebration.tour;

  useHardwareBack();
  useNotificationTaps(bare);
  useTheme();
  useMotion();
  useAreaColor(location.pathname);
  useFlameColor();
  useAudioUnlock();
  useFlushOnBackground();
  useDegradedStorageWarning();
  useFeedbackPreferences();
  useReminderSync();
  useLicenceSync();
  useAccountSync();
  useTeamSync();

  return (
    <div
      className="app" data-chrome={bare ? 'bare' : 'full'} data-player={music ? 'on' : undefined}
      data-tour={touring ? '' : undefined}
    >
      {/* Durante o tutorial vê-se tudo e não se toca em nada: quem manda é o cartão. */}
      <main className="screens" inert={touring}>
        <ErrorBoundary
          resetKey={location.pathname}
          onHome={location.pathname === DEFAULT_PATH ? undefined : () => void navigate(DEFAULT_PATH)}
        >
          <Outlet />
        </ErrorBoundary>
      </main>
      <MusicPlayer />
      <TabBar inert={touring} />
      <DoneHost />
      <RewardWatcher paused={bare || touring} />
      {touring ? <Tour /> : null}
    </div>
  );
}

/** Tocar num aviso abre o ecrã de que ele fala. A meio de uma sessão, não a tira da frente. */
function useNotificationTaps(busy: boolean): void {
  const { notifications } = useApp().platform;
  const navigate = useNavigate();

  useEffect(() => notifications.onTapped((route) => {
    if (route && !busy) void navigate(route);
  }), [notifications, navigate, busy]);
}

/**
 * Prepara o áudio no primeiro toque.
 *
 * Os browsers só deixam iniciar áudio dentro de um gesto do utilizador. Sem
 * isto, o primeiro som da aplicação — que é justamente o do dia perfeito, que
 * aparece sozinho — sairia mudo. Corre uma vez e desliga-se.
 */
function useAudioUnlock(): void {
  const feedback = useFeedback();

  useEffect(() => {
    const unlock = (): void => {
      feedback.unlock();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [feedback]);
}

/** Applies the theme preference and keeps the native status bar in step. */
function useTheme(): void {
  const { platform } = useApp();
  const preferences = usePreferences();

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', preferences.theme);
    // Uma classe de transição só durante a troca: mudar o tema deve ser um
    // fundido, não um estalo — mas animar cores o tempo todo custa quadros.
    root.classList.add('theme-switching');
    const timer = window.setTimeout(() => root.classList.remove('theme-switching'), 320);

    void platform.device.setStatusBarStyle(preferences.theme === 'dark' ? 'dark' : 'light');
    return () => window.clearTimeout(timer);
  }, [platform, preferences.theme]);
}

/** Quanto se mexe tudo isto: o que o telemóvel pede, ou o que se escolheu no Perfil. */
function useMotion(): void {
  const { motion } = usePreferences();
  useLayoutEffect(() => applyMotion(motion), [motion]);
}

/** A cor da área, na raiz: as folhas que sobem de baixo vivem fora da moldura. */
function useAreaColor(pathname: string): void {
  const area = areaOf(pathname);
  useLayoutEffect(() => { document.documentElement.setAttribute('data-area', area); }, [area]);
}

/**
 * A cor da chama, quando foi escolhida uma, vale em toda a aplicação.
 * Em automático não se escreve nada: cada chama tem a cor do seu marco.
 */
function useFlameColor(): void {
  const flame = usePreferences().flame;

  useEffect(() => {
    if (!flame || flame === 'auto') return;
    const root = document.documentElement;
    const vars = Object.entries(flameVars(FLAME_PALETTES[flame]));
    for (const [name, value] of vars) root.style.setProperty(name, value);
    return () => { for (const [name] of vars) root.style.removeProperty(name); };
  }, [flame]);
}

/**
 * A phone can suspend the app without warning. The debounced write must be
 * forced out before that happens, or the last edit is lost.
 */
function useFlushOnBackground(): void {
  const { platform, store } = useApp();

  useEffect(() => {
    return platform.device.onAppStateChange((state) => {
      if (state === 'background') void store.flush();
    });
  }, [platform, store]);
}

/** Keeps the feedback service in step with the settings, and quiet in the background. */
function useFeedbackPreferences(): void {
  const { repos, feedback, platform } = useApp();
  const version = useStoreVersion();

  useEffect(() => {
    const prefs = repos.settings.get().feedback;
    feedback.setPreferences(prefs.sound, prefs.haptics);
  }, [repos, feedback, version]);

  useEffect(() => {
    return platform.device.onAppStateChange((state) => {
      if (state === 'background') feedback.suspend();
    });
  }, [platform, feedback]);
}

/** Say it once, plainly, rather than losing data quietly. */
function useDegradedStorageWarning(): void {
  const { store } = useApp();
  const { toast } = useUi();

  useEffect(() => {
    if (!store.degraded) return;
    const id = window.setTimeout(() => {
      toast(t('Armazenamento indisponível: os dados não vão persistir.'), 4200);
    }, 800);
    return () => window.clearTimeout(id);
  }, [store, toast]);
}
