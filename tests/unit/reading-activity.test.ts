import { describe, expect, it } from 'vitest';
import { readingDays } from '../../src/components/profile/ReadingActivity';

describe('reading activity calendar', () => {
  it('includes today, totals local sessions, and leaves unread days at zero', () => {
    const days = readingDays([
      { localDate: '2025-03-10', activeDurationSeconds: 90 },
      { localDate: '2025-03-10', activeDurationSeconds: 150 },
      { localDate: '2025-03-11', activeDurationSeconds: 900 },
    ], new Date(2025, 2, 10, 23, 55));
    expect(days).toHaveLength(365);
    expect(new Set(days.map((day) => day.key)).size).toBe(365);
    expect(days.at(-1)).toMatchObject({ key: '2025-03-10', weekday: 1, seconds: 240 });
    expect(days.at(-2)).toMatchObject({ key: '2025-03-09', weekday: 0, seconds: 0 });
  });
});
