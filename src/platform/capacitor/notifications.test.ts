import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScheduledNotification } from '../types';
import { CapacitorNotificationsPort, streakId } from './notifications';

interface Item { id: number; isExactNotification?: boolean; schedule?: { at: Date } }
const phone = vi.hoisted(() => ({ pending: new Map<number, unknown>(), writes: 0, exact: 'denied' }));

vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'android' } }));
vi.mock('./device', () => ({ until: () => () => {} }));
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    checkExactNotificationSetting: async () => ({ exact_alarm: phone.exact }),
    createChannel: async () => {},
    getPending: async () => ({ notifications: [...phone.pending.values()] }),
    schedule: async ({ notifications }: { notifications: Item[] }) => {
      phone.writes += 1;
      await Promise.resolve();
      for (const item of notifications) phone.pending.set(item.id, item);
    },
    cancel: async ({ notifications }: { notifications: Item[] }) => {
      for (const { id } of notifications) phone.pending.delete(id);
    },
  },
}));

const later = new Date(Date.now() + 3_600_000);
const reminder = (id: number): ScheduledNotification => ({ id, title: 'PACE', body: 'x', at: later, route: '/hoje' });
const ids = (): number[] => [...phone.pending.keys()].sort((a, b) => a - b);

beforeEach(() => {
  phone.pending.clear();
  phone.writes = 0;
  phone.exact = 'denied';
});

describe('os lembretes no telemóvel', () => {
  it('trocar a agenda não apaga o lembrete da sequência', async () => {
    phone.pending.set(streakId(0), { id: streakId(0) });
    const port = new CapacitorNotificationsPort();
    await port.replaceAll([reminder(1), reminder(2)]);
    await port.replaceAll([reminder(3)]);
    expect(ids()).toEqual([3, streakId(0)]);
  });

  it('duas trocas ao mesmo tempo acabam na última', async () => {
    const port = new CapacitorNotificationsPort();
    await Promise.all([port.replaceAll([reminder(1), reminder(2)]), port.replaceAll([reminder(2), reminder(3)])]);
    expect(ids()).toEqual([2, 3]);
  });

  it('com a mesma agenda não mexe em nada', async () => {
    const port = new CapacitorNotificationsPort();
    await port.replaceAll([reminder(1)]);
    await port.replaceAll([reminder(1)]);
    expect(phone.writes).toBe(1);
  });

  it('só pede a hora certa depois de autorizada: sem isso, o Android abria as definições', async () => {
    const port = new CapacitorNotificationsPort();
    await port.replaceAll([reminder(1)]);
    expect(phone.pending.get(1)).toMatchObject({ isExactNotification: false, schedule: { at: later } });
    phone.exact = 'granted';
    await port.replaceAll([reminder(1)]);
    expect(phone.pending.get(1)).toMatchObject({ isExactNotification: true });
  });
});
