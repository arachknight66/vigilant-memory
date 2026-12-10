import { useEffect, useState } from 'react';
import { Download, Share2, Snowflake, Check } from 'lucide-react';
import { STREAK_MILESTONES, type StreakSummary } from '../../engine/streak';
import { SHARE_SIZES, downloadBlob, renderStreakImage, type ShareFormat } from './share-image';

export const GOAL_CHOICES = [5, 10, 15, 30, 60] as const;

function Flame({ size = 120, muted = false }: { size?: number; muted?: boolean }) {
  return (
    <svg className={muted ? undefined : 'inglenook-flame'} width={size} height={size * 7 / 6} viewBox="0 0 120 140" aria-hidden="true">
      <path d="M60 6c8 26 46 38 46 78a46 46 0 0 1-92 0c0-20 12-30 20-42 4 12 12 17 20 17-8-20-6-38 6-53z" fill={muted ? '#cdd5e4' : '#ff8a3d'} />
      {!muted && <path d="M60 58c5 14 26 20 26 42a26 26 0 0 1-52 0c0-11 7-17 11-23 3 7 7 9 11 9-4-11-3-20 4-28z" fill="#ffc23d" />}
      {!muted && <path d="M60 96c3 7 12 10 12 20a12 12 0 0 1-24 0c0-6 5-10 12-20z" fill="#fff1cf" />}
    </svg>
  );
}

const STATUS_LABEL = {
  read: 'goal met', saved: 'kept by a streak saver', missed: 'no reading', today: 'tonight, still to read', future: 'still to come',
} as const;

export function ReadingActivity({ summary, goal, onGoalChange }: {
  summary?: StreakSummary;
  goal: number;
  onGoalChange: (minutes: number) => void;
}) {
  const [sharing, setSharing] = useState(false);
  const [format, setFormat] = useState<ShareFormat>('story');
  const [shareState, setShareState] = useState<'idle' | 'working' | 'saved' | 'failed'>('idle');

  useEffect(() => {
    if (window.location.hash === '#reading-activity') {
      document.getElementById('reading-activity')?.scrollIntoView({ block: 'start' });
    }
  }, []);

  const streak = summary?.current ?? 0;
  const minutes = Math.floor((summary?.todaySeconds ?? 0) / 60);
  const left = Math.max(0, goal - minutes);
  const earned = [...STREAK_MILESTONES].reverse().find((milestone) => (summary?.longest ?? 0) >= milestone.days);
  const nextMilestone = STREAK_MILESTONES.find((milestone) => streak < milestone.days);
  const radius = 76;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.min(1, minutes / Math.max(1, goal));

  const download = async () => {
    if (!summary) return;
    setShareState('working');
    try {
      const blob = await renderStreakImage({
        streak, format,
        badge: earned ? `${earned.name} badge earned` : 'Reading by the fire',
        week: summary.week.map((day) => day.status),
      });
      downloadBlob(blob, `inglenook-streak-${streak}-days.png`);
      setShareState('saved');
    } catch {
      setShareState('failed');
    }
  };

  return (
    <>
      <div className="inglenook-profile-row">
        <section id="reading-activity" className="inglenook-streak" aria-labelledby="reading-activity-title">
          <div className="inglenook-streak-head">
            <Flame />
            <div>
              <h2 id="reading-activity-title">Reading activity</h2>
              <p className="inglenook-streak-count"><strong>{summary ? streak : '—'}</strong> day streak</p>
              <p className="inglenook-streak-line">
                {!summary ? 'Counting your evenings…'
                  : summary.todayMet ? 'The fire is lit for tonight. See you tomorrow evening.'
                  : `Read ${left} more ${left === 1 ? 'minute' : 'minutes'} tonight to keep your fire going.`}
              </p>
            </div>
          </div>
          <ol className="inglenook-week" aria-label="This week">
            {summary?.week.map((day) => (
              <li key={day.key}>
                <span aria-hidden="true">{day.weekday}</span>
                <span className="inglenook-week-dot" data-status={day.status} role="img"
                  aria-label={`${day.weekday}: ${STATUS_LABEL[day.status]}`}>
                  {day.status === 'read' && <Check size={22} strokeWidth={3} aria-hidden="true" />}
                  {day.status === 'saved' && <Snowflake size={22} aria-hidden="true" />}
                </span>
              </li>
            ))}
          </ol>
          <div className="inglenook-streak-actions">
            <button type="button" className="inglenook-share-toggle" aria-expanded={sharing}
              aria-controls="inglenook-share" onClick={() => { setSharing(!sharing); setShareState('idle'); }}>
              <Share2 size={20} aria-hidden="true" /> Share streak
            </button>
            <div className="inglenook-savers">
              <Snowflake size={26} aria-hidden="true" />
              <div>
                <strong>{summary?.savers ?? 0} streak {summary?.savers === 1 ? 'saver' : 'savers'} ready</strong>
                <span>Every 7 days earns one. Miss a night and a saver keeps the fire lit.</span>
              </div>
            </div>
          </div>
        </section>

        <section className="inglenook-goal" aria-labelledby="inglenook-goal-title">
          <h2 id="inglenook-goal-title">Tonight's goal</h2>
          <div className="inglenook-ring">
            <svg width="180" height="180" viewBox="0 0 180 180" aria-hidden="true">
              <circle cx="90" cy="90" r={radius} fill="none" stroke="#e6eaf2" strokeWidth="18" />
              <circle cx="90" cy="90" r={radius} fill="none" stroke="#ff8a3d" strokeWidth="18" strokeLinecap="round"
                strokeDasharray={`${(circumference * progress).toFixed(1)} ${circumference.toFixed(1)}`} transform="rotate(-90 90 90)" />
            </svg>
            <p><strong>{minutes}</strong><span>of {goal} min</span></p>
          </div>
          <div className="inglenook-pills" role="group" aria-label="Daily goal">
            {GOAL_CHOICES.map((choice) => (
              <button key={choice} type="button" aria-pressed={choice === goal} onClick={() => onGoalChange(choice)}>
                {choice} min
              </button>
            ))}
          </div>
          <p className="inglenook-muted">{summary?.todayMet ? 'Goal met. Lovely evening.' : `${left} ${left === 1 ? 'minute' : 'minutes'} left. A chapter or so.`}</p>
        </section>
      </div>

      {sharing && summary && (
        <section id="inglenook-share" className="inglenook-share" aria-labelledby="inglenook-share-title">
          <div className="inglenook-share-preview" aria-hidden="true">
            <span>Inglenook</span>
            <Flame size={92} />
            <p><strong>{streak}</strong>day reading streak</p>
            <small>{earned ? `${earned.name} badge earned` : 'Reading by the fire'}</small>
          </div>
          <div className="inglenook-share-copy">
            <h2 id="inglenook-share-title">Share your streak</h2>
            <p>Save a picture of your streak and post it anywhere. It shows only your streak and badge, never your books or notes.</p>
            <div className="inglenook-pills" role="group" aria-label="Image size">
              {(Object.keys(SHARE_SIZES) as ShareFormat[]).map((key) => (
                <button key={key} type="button" aria-pressed={key === format}
                  onClick={() => { setFormat(key); setShareState('idle'); }}>{SHARE_SIZES[key].label}</button>
              ))}
            </div>
            <div className="inglenook-share-actions">
              <button type="button" className="inglenook-download" disabled={shareState === 'working'} onClick={() => void download()}>
                <Download size={20} aria-hidden="true" /> {shareState === 'working' ? 'Making image…' : 'Download image'}
              </button>
              <button type="button" className="inglenook-secondary" onClick={() => setSharing(false)}>Close</button>
            </div>
            <p role="status" className="inglenook-muted">
              {shareState === 'saved' ? 'Image saved to your downloads.' : shareState === 'failed' ? 'The image could not be made. Try again.' : ''}
            </p>
          </div>
        </section>
      )}

      <section className="inglenook-milestones" aria-labelledby="inglenook-milestones-title">
        <h2 id="inglenook-milestones-title">Streak milestones</h2>
        <ol>
          {STREAK_MILESTONES.map((milestone) => {
            const got = (summary?.longest ?? 0) >= milestone.days;
            const next = !got && milestone === nextMilestone;
            return (
              <li key={milestone.days} data-state={got ? 'earned' : next ? 'next' : 'locked'}>
                <Flame size={40} muted={!got} />
                <strong>{milestone.days} days</strong>
                <span>{milestone.name}</span>
                <small>{got ? 'Earned' : next ? `${milestone.days - streak} days to go` : 'Locked'}</small>
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}
