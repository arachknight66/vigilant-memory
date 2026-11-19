import { describe, expect, it } from 'vitest';
import { ReadingHeartbeatTracker } from '../../src/engine/heartbeat';
import { SessionRepository } from '../../src/db/repositories/SessionRepository';

describe('Reading Heartbeat Tracker & Streak Engine (ADR-011)', () => {
  it('caps single page dwell at 120 seconds', () => {
    const tracker = new ReadingHeartbeatTracker(new Date(), 0);

    // Simulate staying on a page for 300 seconds (5 minutes)
    tracker.onPageSettled(1000, 300000);

    expect(tracker.activeDurationSeconds).toBe(120);
    expect(tracker.pagesTurned).toBe(1);
    expect(tracker.charactersRead).toBe(0); // previous page had 0 chars
  });

  it('pauses dwell accumulation when tab visibility is hidden', () => {
    const tracker = new ReadingHeartbeatTracker(new Date(), 0);

    // Read for 10 seconds
    tracker.onVisibilityChanged(true, 10000);
    expect(tracker.activeDurationSeconds).toBe(10);

    // 2 minutes pass while tab is hidden
    tracker.onVisibilityChanged(false, 130000);

    // Tab is active for 5 seconds more
    tracker.onPageSettled(500, 135000);
    expect(tracker.activeDurationSeconds).toBe(15);
  });

  it('skim guard: only credits characters read if page dwell >= 5 seconds', () => {
    const tracker = new ReadingHeartbeatTracker(new Date(), 0);

    // First page with 800 chars, dwelt for only 2 seconds (skim)
    tracker.onPageSettled(800, 0);
    tracker.onPageSettled(800, 2000);
    expect(tracker.charactersRead).toBe(0);

    // Second page with 800 chars, dwelt for 10 seconds (read)
    tracker.onPageSettled(800, 12000);
    expect(tracker.charactersRead).toBe(800);
  });

  it('discards micro-sessions under 15 seconds', () => {
    const tracker = new ReadingHeartbeatTracker(new Date(), 0);

    // Dwell for 10 seconds and close
    const session = tracker.finalizeSession('local', 'book-1', 'dev-1', 1, 1, 10000);
    expect(session).toBeNull();
  });

  it('computes streaks deterministically by grouping active seconds per localDate', async () => {
    const userId = 'streak-user';

    // 3 consecutive days meeting 10-minute daily goal (600s)
    await SessionRepository.recordSession({
      id: crypto.randomUUID(),
      userId,
      bookId: 'b1',
      deviceId: 'd1',
      startedAt: '2026-11-15T10:00:00Z',
      endedAt: '2026-11-15T10:15:00Z',
      localDate: '2026-11-15',
      timezone: 'Asia/Kolkata',
      activeDurationSeconds: 900,
      pagesTurned: 15,
      charactersRead: 15000,
      wordsRead: 3000,
      startGlobalLocation: 1,
      endGlobalLocation: 10,
    });

    await SessionRepository.recordSession({
      id: crypto.randomUUID(),
      userId,
      bookId: 'b1',
      deviceId: 'd1',
      startedAt: '2026-11-16T10:00:00Z',
      endedAt: '2026-11-16T10:12:00Z',
      localDate: '2026-11-16',
      timezone: 'Asia/Kolkata',
      activeDurationSeconds: 720,
      pagesTurned: 12,
      charactersRead: 12000,
      wordsRead: 2400,
      startGlobalLocation: 10,
      endGlobalLocation: 18,
    });

    const stats = await SessionRepository.calculateStreak(userId, 10);
    expect(stats.daysMetGoal).toBe(2);
    expect(stats.longestStreak).toBe(2);
    expect(stats.totalReadingSeconds).toBe(1620);
    expect(stats.totalWordsRead).toBe(5400);
  });
});
