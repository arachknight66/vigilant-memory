import type { CSSProperties } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatLocalDateYYYYMMDD } from '../../engine/heartbeat';
import type { ReadingSessionRecord } from '../../types/domain';
import type { StreakStats } from '../../db/repositories/SessionRepository';

const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'short' });
const dateLabel = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' });

export function readingDays(sessions: Pick<ReadingSessionRecord, 'localDate' | 'activeDurationSeconds'>[], now = new Date()) {
  const totals = new Map<string, number>();
  for (const session of sessions) {
    totals.set(session.localDate, (totals.get(session.localDate) ?? 0) + session.activeDurationSeconds);
  }
  const date = new Date(now);
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - 364);
  return Array.from({ length: 365 }, () => {
    const key = formatLocalDateYYYYMMDD(date);
    const seconds = totals.get(key) ?? 0;
    const month = date.getDate() === 1 ? monthLabel.format(date) : '';
    const day = { key, label: dateLabel.format(date), weekday: date.getDay(), seconds, month };
    date.setDate(date.getDate() + 1);
    return day;
  });
}

export function ReadingActivity({ sessions, streak, goal }: {
  sessions: ReadingSessionRecord[];
  streak?: StreakStats;
  goal: number;
}) {
  const days = useMemo(() => readingDays(sessions), [sessions]);
  const firstWeekday = days[0].weekday;
  const weeks = Math.ceil((days.length + firstWeekday) / 7);
  const bandWeeks = Math.ceil(weeks / 2);
  const position = (index: number, row: number): CSSProperties => {
    const week = Math.floor((index + firstWeekday) / 7);
    const band = week % bandWeeks;
    const bandLength = week < bandWeeks ? bandWeeks : weeks - bandWeeks;
    return {
      '--label-align': week === 0 ? 'start' : week === weeks - 1 ? 'end' : 'center',
      '--band-label-align': band === 0 ? 'start' : band >= bandLength - 1 ? 'end' : 'center',
      '--week': week + 1,
      '--row': row,
      '--band-week': band + 1,
      '--band-row': row + (week >= bandWeeks ? 9 : 0),
    } as CSSProperties;
  };
  const [selected, setSelected] = useState(364);
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const day = days[selected];
  const describe = ({ label, seconds }: typeof day) => {
    const minutes = Math.floor(seconds / 60);
    const duration = minutes === 0 && seconds > 0 ? 'Less than a minute' :
      `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
    return `${label} · ${duration}`;
  };

  useEffect(() => {
    if (window.location.hash === '#reading-activity') {
      document.getElementById('reading-activity')?.scrollIntoView({ block: 'start' });
    }
  }, []);

  return (
    <section id="reading-activity" className="dogear-activity" aria-labelledby="reading-activity-title">
      <h2 id="reading-activity-title">Reading activity</h2>
      <p>Each square shows how much you read that day over the past year.</p>
      <div className="dogear-activity-layout">
        <div className="dogear-activity-calendar" role="group" aria-label="Daily reading, oldest to newest"
          style={{ '--weeks': weeks, '--band-weeks': bandWeeks } as CSSProperties}>
          {days.map((entry, index) => entry.month && (
            <span key={entry.key} className="dogear-activity-month" aria-hidden="true"
              style={position(index, 1)}>{entry.month}</span>
          ))}
          {days.map((entry, index) => {
            const level = entry.seconds <= 0 ? 0 : entry.seconds < 300 ? 1 : entry.seconds < 900 ? 2 : entry.seconds < 1800 ? 3 : 4;
            return <button type="button" key={entry.key} data-level={level}
              style={position(index, entry.weekday + 2)}
              ref={(element) => { buttons.current[index] = element; }}
              aria-label={describe(entry)} aria-pressed={index === selected} tabIndex={index === selected ? 0 : -1}
              onClick={() => setSelected(index)} onFocus={() => setSelected(index)}
              onKeyDown={(event) => {
                const offsets: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };
                if (!(event.key in offsets) && event.key !== 'Home' && event.key !== 'End') return;
                event.preventDefault();
                const next = event.key === 'Home' ? 0 : event.key === 'End' ? days.length - 1 :
                  Math.max(0, Math.min(days.length - 1, index + offsets[event.key]));
                buttons.current[next]?.focus();
              }} />;
          })}
        </div>
      </div>
      <div className="dogear-activity-date">
        <button type="button" className="dogear-text-action" aria-label="Previous reading day"
          disabled={selected === 0} onClick={() => setSelected(selected - 1)}>‹</button>
        <p role="status">{describe(day)}</p>
        <button type="button" className="dogear-text-action" aria-label="Next reading day"
          disabled={selected === days.length - 1} onClick={() => setSelected(selected + 1)}>›</button>
      </div>
      <dl>
        <div><dt>Current streak</dt><dd>{streak?.currentStreak ?? '—'} days</dd></div>
        <div><dt>Longest streak</dt><dd>{streak?.longestStreak ?? '—'} days</dd></div>
      </dl>
      <p>Read at least {goal} minutes in a day to keep your streak going.</p>
    </section>
  );
}
