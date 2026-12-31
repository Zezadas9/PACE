/**
 * Os lembretes, agendados no próprio telemóvel: chegam com a app fechada, e sem
 * servidor nenhum.
 *
 * O sistema guarda-os por número. Os da sequência têm uma gama só deles, para a
 * agenda poder ser refeita sem os apagar. Ver streak.ts.
 */

import { Capacitor } from '@capacitor/core';
import {
  LocalNotifications, type LocalNotificationSchema,
} from '@capacitor/local-notifications';
import { t } from '../../i18n';
import type { NotificationsPort, PermissionState, ScheduledNotification } from '../types';
import { until } from './device';

const STREAK_IDS = { first: 2_000_000_000, count: 100 };
const CHANNELS = { agenda: 'lembretes', streak: 'sequencia' } as const;

export const streakId = (index: number): number => STREAK_IDS.first + index;
const isStreak = (id: number): boolean => id >= STREAK_IDS.first && id < STREAK_IDS.first + STREAK_IDS.count;

export async function permission(): Promise<PermissionState> {
  const { display } = await LocalNotifications.checkPermissions();
  return display === 'granted' || display === 'denied' ? display : 'prompt';
}

/**
 * Se os avisos podem chegar ao minuto.
 *
 * No Android é uma autorização à parte, que vem desligada. Sem ela o sistema
 * junta-os a outros e pode atrasá-los uns minutos, para poupar bateria.
 */
async function punctual(): Promise<boolean> {
  if (Capacitor.getPlatform() !== 'android') return true;
  const { exact_alarm: exact } = await LocalNotifications.checkExactNotificationSetting();
  return exact === 'granted';
}

let channels: Promise<unknown> | null = null;

/** No Android, a pessoa pode calar cada grupo de avisos em separado. */
function createChannels(): Promise<unknown> {
  if (Capacitor.getPlatform() !== 'android') return Promise.resolve();
  channels ??= Promise.all([
    LocalNotifications.createChannel({ id: CHANNELS.agenda, name: t('Lembretes'), importance: 4, vibration: true }),
    LocalNotifications.createChannel({ id: CHANNELS.streak, name: t('Não perder a sequência'), importance: 4, vibration: true }),
  ]).catch(() => { channels = null; });
  return channels;
}

/** Menos do que isto é já: um alarme do sistema podia demorar mais a disparar. */
const NOW_MS = 2_000;

export async function schedule(
  kind: keyof typeof CHANNELS, notifications: ScheduledNotification[], exact?: boolean,
): Promise<void> {
  if (notifications.length === 0) return;
  await createChannels();
  // Pedir ao minuto sem autorização abria as definições do telemóvel sozinhas.
  const isExact = exact ?? await punctual();
  await LocalNotifications.schedule({
    notifications: notifications.map(({ id, title, body, at, route }): LocalNotificationSchema => ({
      id,
      title,
      body,
      channelId: CHANNELS[kind],
      isExactNotification: isExact,
      extra: { route: route ?? null },
      ...(at.getTime() - Date.now() > NOW_MS ? { schedule: { at, allowWhileIdle: true } } : {}),
    })),
  });
}

export class CapacitorNotificationsPort implements NotificationsPort {
  /** O iPhone guarda 64 no máximo, e os da sequência também contam. */
  readonly reach = { days: 7, most: 50 };
  private planned: string | null = null;
  private turn: Promise<void> = Promise.resolve();

  async isAvailable(): Promise<boolean> {
    return true;
  }

  checkPermission(): Promise<PermissionState> {
    return permission();
  }

  async requestPermission(): Promise<PermissionState> {
    const { display } = await LocalNotifications.requestPermissions();
    return display === 'granted' || display === 'denied' ? display : 'prompt';
  }

  punctual(): Promise<boolean> {
    return punctual();
  }

  async askPunctual(): Promise<boolean> {
    const { exact_alarm: exact } = await LocalNotifications.changeExactNotificationSetting();
    this.planned = null;
    return exact === 'granted';
  }

  async schedule(notification: ScheduledNotification): Promise<void> {
    await schedule('agenda', [notification]);
  }

  /** Uma troca de cada vez: duas ao mesmo tempo deixavam lá avisos das duas. */
  replaceAll(notifications: ScheduledNotification[]): Promise<void> {
    const done = this.turn.then(() => this.swap(notifications));
    this.turn = done.catch(() => {});
    return done;
  }

  /** Sem alterações não se faz nada: isto corre a cada hábito marcado. */
  private async swap(notifications: ScheduledNotification[]): Promise<void> {
    const exact = await punctual();
    const plan = JSON.stringify([exact, notifications]);
    if (plan === this.planned) return;
    await this.cancelAll();
    await schedule('agenda', notifications, exact);
    this.planned = plan;
  }

  async cancel(id: number): Promise<void> {
    await LocalNotifications.cancel({ notifications: [{ id }] });
  }

  async cancelAll(): Promise<void> {
    this.planned = null;
    const { notifications } = await LocalNotifications.getPending();
    const mine = notifications.filter(({ id }) => !isStreak(id)).map(({ id }) => ({ id }));
    if (mine.length > 0) await LocalNotifications.cancel({ notifications: mine });
  }

  async listPending(): Promise<ScheduledNotification[]> {
    const { notifications } = await LocalNotifications.getPending();
    return notifications.filter(({ id }) => !isStreak(id)).map(({ id, title, body, schedule: when, extra }) => ({
      id, title, body, at: new Date(when?.at ?? Date.now()), route: (extra as { route?: string } | null)?.route ?? null,
    }));
  }

  onTapped(handler: (route: string | null) => void): () => void {
    return until(LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
      handler((notification.extra as { route?: string } | null)?.route ?? null);
    }));
  }
}
