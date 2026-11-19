import React, { useState } from 'react';
import { Target, X, Check } from 'lucide-react';
import { db } from '../../db/database';
import { getDefaultHlc } from '../../sync/hlc';

interface GoalConfigModalProps {
  isOpen: boolean;
  currentGoalMinutes: number;
  userId?: string;
  onClose: () => void;
  onSaved: (newGoal: number) => void;
}

export const GoalConfigModal: React.FC<GoalConfigModalProps> = ({
  isOpen,
  currentGoalMinutes,
  userId = 'local',
  onClose,
  onSaved,
}) => {
  const [goal, setGoal] = useState(currentGoalMinutes);
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      const hlc = getDefaultHlc().now();
      const now = new Date().toISOString();
      await db.user_preferences.update(userId, {
        dailyGoalMinutes: goal,
        updatedAt: now,
        hlc,
      });
      onSaved(goal);
      onClose();
    } catch (err) {
      console.error('Failed to update daily goal:', err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-stone-900/50 backdrop-blur-xs animate-backdrop"
      />

      <div className="relative w-full max-w-sm bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl shadow-2xl p-6 z-10 space-y-4 animate-modal text-stone-900 dark:text-stone-100">
        <div className="flex items-center justify-between pb-2 border-b border-stone-200 dark:border-stone-800">
          <div className="flex items-center gap-2">
            <Target className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <h3 className="font-bold text-sm">Daily Reading Goal</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="text-center py-4 space-y-3">
          <div className="text-4xl font-serif font-bold text-amber-600 dark:text-amber-400">
            {goal} <span className="text-sm font-sans font-normal text-stone-400">min/day</span>
          </div>

          <p className="text-xs text-stone-500 dark:text-stone-400 max-w-xs mx-auto">
            Reading even 10–15 minutes a day builds lasting reading habits.
          </p>

          <div className="pt-2">
            <input
              type="range"
              min={5}
              max={120}
              step={5}
              value={goal}
              onChange={(e) => setGoal(parseInt(e.target.value, 10))}
              className="w-full accent-amber-600 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-stone-400 font-mono mt-1">
              <span>5 min</span>
              <span>30 min</span>
              <span>60 min</span>
              <span>120 min</span>
            </div>
          </div>
        </div>

        <div className="pt-2 flex items-center justify-end gap-2 border-t border-stone-200 dark:border-stone-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 rounded-xl text-xs transition"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-medium rounded-xl text-xs flex items-center gap-1.5 shadow-xs transition"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Save Goal</span>
          </button>
        </div>
      </div>
    </div>
  );
};
