/**
 * O lembrete diário da sequência, agendado no telemóvel.
 *
 * No site quem o envia é o servidor, porque uma página fechada não acorda. Aqui
 * basta deixar marcados os próximos dias, e refazê-los sempre que o dia fecha.
 *
 * Os toques da equipa são outra coisa: vêm de fora, e precisam do serviço de
 * avisos da Apple e do da Google. Enquanto não existir, `touches` di-lo.
 */

import { LocalNotifications } from '@capacitor/local-notifications';
import type { ClockTime, DayKey } from '../../core/types';
import { streakAlerts } from '../../domain/streakReminder';
import { PUSH_TEXTS } from '../../services/pushTexts';
import type { PushPort, PushState } from '../types';
import { permission, schedule, streakId } from './notifications';

/** Quem não abre a PACE há uma semana já não quer ser lembrado. */
const DAYS = 7;

export class LocalStreakPort implements PushPort {
  readonly touches = false;
  private time: ClockTime | null = null;
  private streak = 0;

  supported(): boolean {
    return true;
  }

  async rememberStreak(days: number): Promise<void> {
    this.streak = days;
  }

  async enable({ time }: { time: string }): Promise<PushState> {
    if (await permission() !== 'granted') return 'denied';
    this.time = time as ClockTime;
    return 'ok';
  }

  async reportDay({ date, closed }: { date: string; closed: boolean }): Promise<boolean> {
    if (!this.time) return false;
    await this.disable();
    const alerts = streakAlerts({
      today: date as DayKey, closed, time: this.time, streak: this.streak, days: DAYS, now: new Date(),
    });
    await schedule('streak', alerts.map(({ at, reaches }, index) => ({
      id: streakId(index),
      title: PUSH_TEXTS.streakTitle!,
      body: reaches === null ? PUSH_TEXTS.streakStart! : PUSH_TEXTS.streakBody!.replace('{0}', String(reaches)),
      at,
      route: '/hoje',
    })));
    return true;
  }

  async disable(): Promise<void> {
    await LocalNotifications.cancel({
      notifications: Array.from({ length: DAYS }, (_, index) => ({ id: streakId(index) })),
    });
  }
}
