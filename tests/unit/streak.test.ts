import { describe, expect, it } from 'vitest';
import { MAX_SAVERS, summarizeStreak } from '../../src/engine/streak';

const day = (date: string, minutes: number) => ({ localDate: date, activeDurationSeconds: minutes * 60 });
// Wednesday 12 March 2025, evening.
const NOW = new Date(2025, 2, 12, 21, 0);

describe('summarizeStreak', () => {
  it('counts consecutive goal days and keeps today pending', () => {
    const summary = summarizeStreak([day('2025-03-10', 10), day('2025-03-11', 12), day('2025-03-12', 3)], 10, NOW);
    expect(summary).toMatchObject({ current: 2, longest: 2, savers: 0, todayMet: false, todaySeconds: 180 });
    expect(summary.week.map((entry) => entry.status)).toEqual(['read', 'read', 'today', 'future', 'future', 'future', 'future']);
    expect(summary.week[0].weekday).toBe('Mon');
  });

  it('breaks the streak on a missed day without a saver', () => {
    const summary = summarizeStreak([day('2025-03-09', 10), day('2025-03-11', 10)], 10, NOW);
    expect(summary).toMatchObject({ current: 1, longest: 1 });
    expect(summary.week[0].status).toBe('missed');
  });

  it('earns a saver every seven days and spends it on a missed day', () => {
    const sessions = ['2025-03-01', '2025-03-02', '2025-03-03', '2025-03-04', '2025-03-05', '2025-03-06', '2025-03-07', '2025-03-09']
      .map((date) => day(date, 15));
    const summary = summarizeStreak(sessions, 15, NOW);
    // 8 March was saved, 10 and 11 March were missed with no saver left.
    expect(summary.current).toBe(0);
    expect(summary.longest).toBe(8);
    const saved = summarizeStreak([...sessions, day('2025-03-10', 15), day('2025-03-11', 15)], 15, NOW);
    expect(saved).toMatchObject({ current: 10, savers: 0 });
  });

  it('caps savers and ignores days below the goal', () => {
    const sessions = Array.from({ length: 40 }, (_, index) => {
      const date = new Date(2025, 1, 1 + index, 12);
      return day(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`, 20);
    });
    const summary = summarizeStreak([...sessions, day('2025-03-12', 5)], 10, NOW);
    expect(summary.savers).toBeLessThanOrEqual(MAX_SAVERS);
    expect(summary.current).toBe(40);
    expect(summarizeStreak([], 10, NOW)).toMatchObject({ current: 0, longest: 0, savers: 0 });
  });
});
