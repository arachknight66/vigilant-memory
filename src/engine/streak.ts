import { formatLocalDateYYYYMMDD } from './heartbeat';

/** Days a streak must run before it earns a saver, and how many savers can be held. */
export const SAVER_EVERY_DAYS = 7;
export const MAX_SAVERS = 2;

export const STREAK_MILESTONES = [
  { days: 7, name: 'A cosy week' },
  { days: 30, name: 'A month of evenings' },
  { days: 100, name: 'Hearth keeper' },
  { days: 365, name: 'A year by the fire' },
] as const;

export type StreakDayStatus = 'read' | 'saved' | 'missed' | 'today' | 'future';

export interface StreakDay {
  key: string;
  weekday: string;
  status: StreakDayStatus;
}

export interface StreakSummary {
  current: number;
  longest: number;
  savers: number;
  todaySeconds: number;
  todayMet: boolean;
  /** Monday to Sunday of the current week. */
  week: StreakDay[];
}

const weekdayLabel = new Intl.DateTimeFormat('en', { weekday: 'short' });

function noon(date: Date) {
  const copy = new Date(date);
  copy.setHours(12, 0, 0, 0);
  return copy;
}

/**
 * Duolingo-style streak: each day that meets the goal adds one. Every SAVER_EVERY_DAYS
 * days of streak earn a saver (up to MAX_SAVERS); a missed day spends one instead of
 * breaking the streak. Today never breaks the streak: it is pending until it ends.
 */
export function summarizeStreak(
  sessions: ReadonlyArray<{ localDate: string; activeDurationSeconds: number }>,
  goalMinutes: number,
  now = new Date(),
): StreakSummary {
  const totals = new Map<string, number>();
  for (const session of sessions) {
    totals.set(session.localDate, (totals.get(session.localDate) ?? 0) + session.activeDurationSeconds);
  }
  const goalSeconds = Math.max(1, goalMinutes) * 60;
  const met = (key: string) => (totals.get(key) ?? 0) >= goalSeconds;
  const today = noon(now);
  const todayKey = formatLocalDateYYYYMMDD(today);
  const statuses = new Map<string, StreakDayStatus>();

  let current = 0;
  let longest = 0;
  let savers = 0;
  const first = [...totals.keys()].filter(met).sort()[0];
  if (first) {
    const day = noon(new Date(`${first}T12:00:00`));
    while (day <= today) {
      const key = formatLocalDateYYYYMMDD(day);
      if (met(key)) {
        current++;
        longest = Math.max(longest, current);
        statuses.set(key, 'read');
        if (current % SAVER_EVERY_DAYS === 0 && savers < MAX_SAVERS) savers++;
      } else if (key === todayKey) {
        statuses.set(key, 'today');
      } else if (current > 0 && savers > 0) {
        savers--;
        statuses.set(key, 'saved');
      } else {
        current = 0;
        statuses.set(key, 'missed');
      }
      day.setDate(day.getDate() + 1);
    }
  }

  const monday = noon(today);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    const key = formatLocalDateYYYYMMDD(date);
    const status: StreakDayStatus = date > today ? 'future'
      : statuses.get(key) ?? (key === todayKey ? 'today' : 'missed');
    return { key, weekday: weekdayLabel.format(date), status };
  });

  const todaySeconds = totals.get(todayKey) ?? 0;
  return { current, longest, savers, todaySeconds, todayMet: todaySeconds >= goalSeconds, week };
}
