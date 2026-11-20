import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import { SessionRepository, type StreakStats } from '../../db/repositories/SessionRepository';
import { PreferenceRepository } from '../../db/repositories/PreferenceRepository';
import { formatLocalDateYYYYMMDD } from '../../engine/heartbeat';
import { StreakBanner } from './StreakBanner';
import { GoalConfigModal } from './GoalConfigModal';
import { Clock, BookCheck, Gauge, Flame, Calendar, BookOpen } from 'lucide-react';

interface AnalyticsViewProps {
  userId?: string;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ userId = 'local' }) => {
  const sessions = useLiveQuery(() => SessionRepository.getSessionsForUser(userId), [userId]) || [];
  const preferences = useLiveQuery(() => PreferenceRepository.getPreferences(userId), [userId]);
  const books = useLiveQuery(() => db.books.where('userId').equals(userId).toArray(), [userId]) || [];

  const [stats, setStats] = useState<StreakStats>({
    currentStreak: 0,
    longestStreak: 0,
    totalReadingSeconds: 0,
    totalWordsRead: 0,
    daysMetGoal: 0,
  });
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);

  const dailyGoal = preferences?.dailyGoalMinutes || 10;
  const todayStr = formatLocalDateYYYYMMDD();

  // Compute today's minutes
  const todaySeconds = sessions
    .filter((s) => s.localDate === todayStr)
    .reduce((acc, s) => acc + s.activeDurationSeconds, 0);
  const todayMinutes = Math.round(todaySeconds / 60);

  useEffect(() => {
    SessionRepository.calculateStreak(userId, dailyGoal).then(setStats);
  }, [userId, sessions, dailyGoal]);

  // Overall metric totals
  const totalHours = (stats.totalReadingSeconds / 3600).toFixed(1);
  const totalWords = stats.totalWordsRead.toLocaleString();
  const completedBooksCount = books.filter((b) => b.readingStatus === 'completed' && !b.deletedAt).length;

  const averageWpm =
    stats.totalReadingSeconds > 60
      ? Math.round((stats.totalWordsRead / (stats.totalReadingSeconds / 60)))
      : 220;

  // Last 14 days chart data
  const last14Days: { dateStr: string; dayLabel: string; minutes: number }[] = [];
  const now = new Date();
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(now.getDate() - i);
    const dateStr = formatLocalDateYYYYMMDD(d);
    const dayLabel = d.toLocaleDateString(undefined, { weekday: 'narrow' });
    const daySec = sessions
      .filter((s) => s.localDate === dateStr)
      .reduce((acc, s) => acc + s.activeDurationSeconds, 0);

    last14Days.push({
      dateStr,
      dayLabel,
      minutes: Math.round(daySec / 60),
    });
  }

  const maxChartMinutes = Math.max(dailyGoal * 1.5, ...last14Days.map((d) => d.minutes), 30);

  // Map bookId -> title
  const bookTitleMap = new Map<string, string>();
  for (const b of books) {
    bookTitleMap.set(b.id, b.metadataOverrides.title || b.title);
  }

  return (
    <div className="min-h-full pb-20 sm:pb-8 max-w-7xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 dark:text-stone-100 tracking-tight">
          Reading Analytics
        </h1>
        <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
          Track your reading velocity, consistency, and daily habits
        </p>
      </div>

      {/* Streak & Daily Goal Banner */}
      <StreakBanner
        stats={stats}
        todayMinutes={todayMinutes}
        dailyGoalMinutes={dailyGoal}
        onEditGoal={() => setIsGoalModalOpen(true)}
      />

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-stone-100/50 dark:bg-stone-800/40 border border-stone-200/80 dark:border-stone-800 rounded-2xl space-y-2">
          <div className="flex items-center gap-2 text-stone-500 dark:text-stone-400 text-xs">
            <Clock className="w-4 h-4 text-amber-600" />
            <span>Total Time</span>
          </div>
          <p className="text-2xl font-serif font-bold text-stone-900 dark:text-stone-100">
            {totalHours} <span className="text-xs font-sans font-normal text-stone-500">hours</span>
          </p>
        </div>

        <div className="p-4 bg-stone-100/50 dark:bg-stone-800/40 border border-stone-200/80 dark:border-stone-800 rounded-2xl space-y-2">
          <div className="flex items-center gap-2 text-stone-500 dark:text-stone-400 text-xs">
            <BookCheck className="w-4 h-4 text-emerald-600" />
            <span>Books Finished</span>
          </div>
          <p className="text-2xl font-serif font-bold text-stone-900 dark:text-stone-100">
            {completedBooksCount}
          </p>
        </div>

        <div className="p-4 bg-stone-100/50 dark:bg-stone-800/40 border border-stone-200/80 dark:border-stone-800 rounded-2xl space-y-2">
          <div className="flex items-center gap-2 text-stone-500 dark:text-stone-400 text-xs">
            <Gauge className="w-4 h-4 text-sky-600" />
            <span>Reading Speed</span>
          </div>
          <p className="text-2xl font-serif font-bold text-stone-900 dark:text-stone-100">
            {averageWpm} <span className="text-xs font-sans font-normal text-stone-500">WPM</span>
          </p>
        </div>

        <div className="p-4 bg-stone-100/50 dark:bg-stone-800/40 border border-stone-200/80 dark:border-stone-800 rounded-2xl space-y-2">
          <div className="flex items-center gap-2 text-stone-500 dark:text-stone-400 text-xs">
            <Flame className="w-4 h-4 text-amber-500" />
            <span>Words Read</span>
          </div>
          <p className="text-2xl font-serif font-bold text-stone-900 dark:text-stone-100">
            {totalWords}
          </p>
        </div>
      </div>

      {/* 14-Day Activity Bar Chart */}
      <div className="bg-stone-100/50 dark:bg-stone-800/40 border border-stone-200/80 dark:border-stone-800 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-amber-600" />
            <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">
              14-Day Reading Activity
            </h3>
          </div>
          <span className="text-xs text-stone-500 font-mono">Goal: {dailyGoal}m</span>
        </div>

        <div className="h-40 flex items-end justify-between gap-1 sm:gap-2 pt-6">
          {last14Days.map((day, idx) => {
            const heightPercent = Math.min(100, Math.round((day.minutes / maxChartMinutes) * 100));
            const metGoal = day.minutes >= dailyGoal;
            const isToday = day.dateStr === todayStr;

            return (
              <div key={idx} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group">
                <div className="relative w-full flex items-end justify-center h-full">
                  {/* Tooltip on hover */}
                  <div className="absolute -top-7 hidden group-hover:flex px-1.5 py-0.5 bg-stone-900 text-stone-100 rounded text-[10px] whitespace-nowrap z-10 font-mono">
                    {day.minutes} min ({day.dateStr})
                  </div>

                  {/* Bar */}
                  <div
                    style={{ height: `${Math.max(4, heightPercent)}%` }}
                    className={`w-full max-w-[28px] rounded-t-lg transition-all duration-300 ${
                      day.minutes === 0
                        ? 'bg-stone-200 dark:bg-stone-800'
                        : metGoal
                          ? 'bg-amber-500 dark:bg-amber-400'
                          : 'bg-amber-300 dark:bg-amber-600/70'
                    } ${isToday ? 'ring-2 ring-amber-600/60' : ''}`}
                  />
                </div>

                <span
                  className={`text-[10px] font-mono ${
                    isToday ? 'font-bold text-amber-600 dark:text-amber-400' : 'text-stone-400'
                  }`}
                >
                  {day.dayLabel}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Sessions List */}
      <div className="bg-stone-100/50 dark:bg-stone-800/40 border border-stone-200/80 dark:border-stone-800 rounded-3xl p-5 sm:p-6 space-y-4">
        <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">Recent Sessions</h3>

        {sessions.length === 0 ? (
          <p className="text-xs text-stone-400 text-center py-6">
            No reading sessions logged yet. Open any book to start reading!
          </p>
        ) : (
          <div className="space-y-2">
            {sessions.slice(0, 10).map((s) => {
              const bookTitle = bookTitleMap.get(s.bookId) || 'Reading Session';
              const durationMin = Math.round(s.activeDurationSeconds / 60);
              const wpm =
                s.activeDurationSeconds > 30
                  ? Math.round(s.wordsRead / (s.activeDurationSeconds / 60))
                  : 0;

              return (
                <div
                  key={s.id}
                  className="p-3 bg-stone-100/60 dark:bg-stone-900/60 rounded-xl border border-stone-200 dark:border-stone-800/80 flex items-center justify-between text-xs text-stone-800 dark:text-stone-200"
                >
                  <div className="flex items-center gap-2.5 truncate max-w-[60%]">
                    <BookOpen className="w-4 h-4 text-amber-600 shrink-0" />
                    <div className="truncate">
                      <p className="font-medium text-stone-900 dark:text-stone-100 truncate">
                        {bookTitle}
                      </p>
                      <p className="text-[11px] text-stone-400">
                        {new Date(s.startedAt).toLocaleString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-right shrink-0 text-[11px] text-stone-500 dark:text-stone-400">
                    <div>
                      <span className="font-semibold text-stone-800 dark:text-stone-200">
                        {durationMin}m
                      </span>
                      <p className="text-[10px]">{s.pagesTurned} pages</p>
                    </div>
                    {wpm > 0 && (
                      <div className="hidden sm:block">
                        <span className="font-mono text-stone-800 dark:text-stone-200">{wpm}</span>
                        <p className="text-[10px]">WPM</p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Goal Config Modal */}
      {isGoalModalOpen && (
        <GoalConfigModal
          isOpen={true}
          userId={userId}
          currentGoalMinutes={dailyGoal}
          onClose={() => setIsGoalModalOpen(false)}
          onSaved={() => {}}
        />
      )}
    </div>
  );
};
