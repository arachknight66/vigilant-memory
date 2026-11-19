import React from 'react';
import { Flame, Target, Trophy, ChevronRight } from 'lucide-react';
import type { StreakStats } from '../../db/repositories/SessionRepository';

interface StreakBannerProps {
  stats: StreakStats;
  todayMinutes: number;
  dailyGoalMinutes: number;
  onEditGoal: () => void;
}

export const StreakBanner: React.FC<StreakBannerProps> = ({
  stats,
  todayMinutes,
  dailyGoalMinutes,
  onEditGoal,
}) => {
  const goalProgress = Math.min(100, Math.round((todayMinutes / Math.max(1, dailyGoalMinutes)) * 100));

  return (
    <div className="bg-linear-to-br from-amber-500/10 via-amber-600/5 to-transparent dark:from-amber-950/40 dark:via-stone-900 border border-amber-200 dark:border-amber-800/60 rounded-3xl p-5 sm:p-6 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Streak Stats */}
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 shadow-inner">
            <Flame className="w-8 h-8 fill-amber-500 text-amber-600 animate-pulse" />
          </div>

          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 dark:text-stone-100">
                {stats.currentStreak}
              </span>
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                {stats.currentStreak === 1 ? 'Day Streak' : 'Days Streak'}
              </span>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1.5 mt-0.5">
              <Trophy className="w-3.5 h-3.5 text-amber-500" />
              <span>Personal best: {stats.longestStreak} days</span>
            </p>
          </div>
        </div>

        {/* Daily Goal Gauge */}
        <div
          onClick={onEditGoal}
          className="cursor-pointer group sm:w-64 bg-stone-100/60 dark:bg-stone-800/60 hover:bg-stone-200/60 dark:hover:bg-stone-800 border border-stone-200 dark:border-stone-700/80 rounded-2xl p-3 transition space-y-1.5"
        >
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-1 text-stone-700 dark:text-stone-300 font-medium">
              <Target className="w-3.5 h-3.5 text-amber-600" />
              <span>Today: {todayMinutes}/{dailyGoalMinutes} min</span>
            </div>
            <div className="flex items-center text-[10px] text-stone-400 group-hover:text-amber-600 transition">
              <span>{goalProgress}%</span>
              <ChevronRight className="w-3 h-3" />
            </div>
          </div>

          <div className="w-full bg-stone-200 dark:bg-stone-700 h-2 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                goalProgress >= 100 ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
              style={{ width: `${goalProgress}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
