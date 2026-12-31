/**
 * Record factories.
 *
 * Every record is born here, so a required field can never be missing and a
 * record written by an older build still gains defaults for new fields.
 */

import { APP } from './constants';
import type {
  ActivityGoal, ActivitySession, AppSettings, CalendarEvent, CoachMessage, Entity,
  Exercise, Food, Goal, Habit, HabitEntry, Meal, MealPlan, NutritionGoal, RunPlan,
  Streak, Task, User, WaterEntry, Workout, WorkoutSession,
  BodyEntry, SleepEntry, Playlist,
} from './types';
import { noRecurrence } from './scheduling';
import { createId } from './utils/id';
import { todayKey } from './utils/date';

const now = (): string => new Date().toISOString();

function base(): Entity {
  const timestamp = now();
  return { id: createId(), createdAt: timestamp, updatedAt: timestamp };
}

export function createUser(partial: Partial<User> = {}): User {
  return {
    ...base(),
    name: '',
    avatar: { kind: 'initials', presetId: null, photo: null },
    birthDate: null,
    gender: 'undisclosed',
    body: { heightCm: null, weightKg: null, measuredAt: null },
    preferences: {
      weightUnit: 'kg',
      distanceUnit: 'km',
      heightUnit: 'cm',
      locale: APP.locale,
      theme: 'dark',
      timezone: null,
    },
    goalIds: [],
    onboardingCompleted: false,
    onboardingCompletedAt: null,
    ...partial,
  };
}

export function createGoal(partial: Partial<Goal> = {}): Goal {
  return {
    ...base(),
    type: 'other',
    label: '',
    note: null,
    targetValue: null,
    targetUnit: null,
    targetDate: null,
    active: true,
    ...partial,
  };
}

export function createHabit(partial: Partial<Habit> = {}): Habit {
  return {
    ...base(),
    title: '',
    description: null,
    kind: 'check',
    frequency: 'daily',
    weekdays: [],
    target: 1,
    unit: null,
    timeOfDay: null,
    durationMin: null,
    intervalDays: 2,
    startDate: todayKey(),
    reminder: null,
    essential: false,
    goalId: null,
    colorToken: null,
    proof: null,
    archived: false,
    ...partial,
  };
}

export function createHabitEntry(partial: Partial<HabitEntry> = {}): HabitEntry {
  return {
    id: createId(),
    habitId: '',
    date: todayKey(),
    completed: false,
    value: 0,
    completedAt: null,
    ...partial,
  };
}

export function createTask(partial: Partial<Task> = {}): Task {
  return {
    ...base(),
    title: '',
    notes: null,
    date: null,
    time: null,
    durationMin: null,
    priority: 'normal',
    category: 'general',
    status: 'open',
    reminder: null,
    essential: false,
    goalId: null,
    proof: null,
    tags: [],
    ...partial,
  };
}

export function createExercise(partial: Partial<Exercise> = {}): Exercise {
  return {
    ...base(),
    name: '',
    muscleGroups: [],
    equipment: null,
    isBodyweight: false,
    instructions: null,
    ...partial,
  };
}

export function createWorkout(partial: Partial<Workout> = {}): Workout {
  return {
    ...base(),
    title: '',
    type: 'strength',
    weekdays: [],
    timeOfDay: null,
    estimatedMin: null,
    blocks: [],
    goalId: null,
    tags: [],
    archived: false,
    ...partial,
  };
}

export function createWorkoutSession(partial: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    ...base(),
    workoutId: null,
    date: todayKey(),
    startedAt: null,
    endedAt: null,
    durationSec: null,
    logs: {},
    perceivedEffort: null,
    difficulty: null,
    notes: null,
    essential: false,
    completed: false,
    ...partial,
  };
}

export function createActivitySession(partial: Partial<ActivitySession> = {}): ActivitySession {
  return {
    ...base(),
    type: 'run',
    date: todayKey(),
    startedAt: null,
    endedAt: null,
    pausedAt: null,
    pausedTotalSec: 0,
    track: [],
    durationSec: null,
    distanceM: null,
    elevationGainM: null,
    avgHeartRate: null,
    maxHeartRate: null,
    minHeartRate: null,
    steps: null,
    calories: null,
    caloriesSource: null,
    avgPaceSecPerKm: null,
    perceivedEffort: null,
    difficulty: null,
    discomfort: null,
    planSessionId: null,
    essential: false,
    source: 'manual',
    externalId: null,
    notes: null,
    ...partial,
  };
}

export function createFood(partial: Partial<Food> = {}): Food {
  return {
    ...base(),
    name: '',
    brand: null,
    // Unknown, not zero: nothing here is claimed until someone enters it.
    kcalPer100g: null,
    proteinPer100g: null,
    carbsPer100g: null,
    fatPer100g: null,
    fiberPer100g: null,
    gramsPerMl: null,
    gramsPerUnit: null,
    barcode: null,
    source: 'manual',
    ...partial,
  };
}

export function createMeal(partial: Partial<Meal> = {}): Meal {
  return {
    ...base(),
    date: todayKey(),
    type: 'snack',
    time: null,
    items: [],
    notes: null,
    planEntryId: null,
    ...partial,
  };
}

export function createStreak(partial: Partial<Streak> = {}): Streak {
  return {
    ...base(),
    kind: 'daily_completion',
    refId: null,
    current: 0,
    longest: 0,
    lastDate: null,
    ...partial,
  };
}

export function createCalendarEvent(partial: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    ...base(),
    title: '',
    description: null,
    category: 'personal',
    date: todayKey(),
    startTime: '09:00',
    endTime: '10:00',
    allDay: false,
    recurrence: noRecurrence(),
    reminder: null,
    location: null,
    ...partial,
  };
}

export function createActivityGoal(partial: Partial<ActivityGoal> = {}): ActivityGoal {
  return {
    ...base(),
    title: '',
    activityType: null,
    metric: 'distance',
    target: 20000,
    period: 'week',
    active: true,
    ...partial,
  };
}

export function createMealPlan(partial: Partial<MealPlan> = {}): MealPlan {
  return { ...base(), title: '', entries: [], active: true, ...partial };
}

export function createNutritionGoal(partial: Partial<NutritionGoal> = {}): NutritionGoal {
  return {
    ...base(),
    title: '',
    metric: 'calories',
    target: 2000,
    unit: null,
    period: 'day',
    active: true,
    ...partial,
  };
}

export function createBodyEntry(partial: Partial<BodyEntry> = {}): BodyEntry {
  return { ...base(), date: todayKey(), weightKg: 0, ...partial };
}

export function createSleepEntry(partial: Partial<SleepEntry> = {}): SleepEntry {
  return {
    ...base(),
    date: todayKey(),
    bedtime: null,
    wakeTime: null,
    durationMin: null,
    quality: null,
    awakenings: null,
    notes: null,
    source: 'manual',
    ...partial,
  };
}

export function createWaterEntry(partial: Partial<WaterEntry> = {}): WaterEntry {
  return {
    id: createId(),
    date: todayKey(),
    ml: 250,
    at: now(),
    ...partial,
  };
}

/** Defaults chosen to be quiet: notifications are opt-in, never opt-out. */
export function createSettings(partial: Partial<AppSettings> = {}): AppSettings {
  return {
    notifications: {
      enabled: false,
      startTime: '08:00',
      endTime: '22:00',
      permissionRequested: false,
      highVolumeAccepted: false,
      // Ligado por omissao: foi pedido. So passa a valer quando as
      // notificacoes estiverem ligadas, e isso continua a ser uma escolha.
      streakReminder: true,
      streakReminderTime: '20:00',
      pushId: null,
    },
    feedback: { sound: true, haptics: true, voice: true },
    music: { app: 'spotify', runPlaylistId: null },
    licence: {
      device: null,
      card: null,
      state: null,
      plan: null,
      validUntil: null,
      endsAt: null,
      renewsAt: null,
      canManage: false,
      checkoutAt: null,
      canBuy: false,
      canBuyMax: false,
      questions: null,
      checkedAt: null,
    },
    celebration: {
      perfectDay: null, streak: 0, goalsComplete: 0, level: null, badges: [], month: null, tour: false,
    },
    // O assistente nasce desligado e sem acesso a nada: a autorização é do
    // utilizador, categoria a categoria, e não uma caixa já assinalada.
    ai: {
      enabled: false,
      categories: {
        profile: false, goals: false, training: false, activity: false,
        nutrition: false, habits: false, sleep: false, feedback: false,
      },
      acceptedAt: null,
      lastWeek: null,
    },
    backup: { lastExportAt: null, snoozedUntil: null },
    account: { code: null, version: null, savedAt: null, hash: null },
    team: {
      code: null, member: null, token: null, nick: null, at: null, invite: null, hidden: false, seen: null,
    },
    ...partial,
  };
}

export function createPlaylist(partial: Partial<Playlist> = {}): Playlist {
  return {
    ...base(),
    title: '',
    url: null,
    tracks: [],
    source: 'manual',
    note: null,
    playsHere: null,
    ...partial,
  };
}

export function createRunPlan(partial: Partial<RunPlan> = {}): RunPlan {
  return {
    ...base(),
    title: '',
    goalDistanceM: 10000,
    startDate: todayKey(),
    weekdays: [2, 4, 0],
    sessions: [],
    active: true,
    adjustments: [],
    ...partial,
  };
}

export function createCoachMessage(partial: Partial<CoachMessage> = {}): CoachMessage {
  return { ...base(), role: 'coach', text: '', turn: null, ...partial };
}

/** Stamp updatedAt on any mutation that goes through a repository. */
export function touch<T extends { updatedAt: string }>(record: T): T {
  record.updatedAt = now();
  return record;
}
