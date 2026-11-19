import { db } from '../database';
import { formatLocalDateYYYYMMDD } from '../../engine/heartbeat';
import type { ReadingSessionRecord } from '../../types/domain';
import { OutboxRepository } from './OutboxRepository';
import { getDefaultHlc } from '../../sync/hlc';

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  totalReadingSeconds: number;
  totalWordsRead: number;
  daysMetGoal: number;
}

export class SessionRepository {
  public static async recordSession(session: ReadingSessionRecord): Promise<void> {
    await db.transaction('rw', [db.reading_sessions, db.sync_outbox], async () => {
      await db.reading_sessions.put(session);

      if (session.userId !== 'local') {
        const hlc = getDefaultHlc().now();
        await OutboxRepository.enqueue('reading_sessions', session.id, hlc);
      }
    });
  }

  public static async getSessionsForUser(userId: string = 'local'): Promise<ReadingSessionRecord[]> {
    return db.reading_sessions
      .where('userId')
      .equals(userId)
      .reverse()
      .sortBy('startedAt');
  }

  public static async calculateStreak(
    userId: string = 'local',
    dailyGoalMinutes: number = 10,
  ): Promise<StreakStats> {
    const sessions = await db.reading_sessions.where('userId').equals(userId).toArray();
    const goalSeconds = dailyGoalMinutes * 60;

    const dailySecondsMap = new Map<string, number>();
    let totalReadingSeconds = 0;
    let totalWordsRead = 0;

    for (const s of sessions) {
      totalReadingSeconds += s.activeDurationSeconds;
      totalWordsRead += s.wordsRead;
      const current = dailySecondsMap.get(s.localDate) || 0;
      dailySecondsMap.set(s.localDate, current + s.activeDurationSeconds);
    }

    const qualifyingDates = new Set<string>();
    for (const [dateStr, sec] of dailySecondsMap.entries()) {
      if (sec >= goalSeconds) {
        qualifyingDates.add(dateStr);
      }
    }

    // Sort qualifying dates chronologically
    const sortedDates = Array.from(qualifyingDates).sort();

    // Compute longest streak
    let longestStreak = 0;
    let currentRun = 0;
    let prevDate: Date | null = null;

    for (const dStr of sortedDates) {
      const d = new Date(`${dStr}T00:00:00`);
      if (prevDate) {
        const diffDays = Math.round((d.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays === 1) {
          currentRun++;
        } else {
          currentRun = 1;
        }
      } else {
        currentRun = 1;
      }
      prevDate = d;
      if (currentRun > longestStreak) {
        longestStreak = currentRun;
      }
    }

    // Compute current active streak
    const todayStr = formatLocalDateYYYYMMDD(new Date());
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    let currentStreak = 0;
    let checkDate = qualifyingDates.has(todayStr) ? new Date() : yesterday;
    let checkDateStr = formatLocalDateYYYYMMDD(checkDate);

    while (qualifyingDates.has(checkDateStr)) {
      currentStreak++;
      checkDate.setDate(checkDate.getDate() - 1);
      checkDateStr = formatLocalDateYYYYMMDD(checkDate);
    }

    return {
      currentStreak,
      longestStreak,
      totalReadingSeconds,
      totalWordsRead,
      daysMetGoal: qualifyingDates.size,
    };
  }
}
