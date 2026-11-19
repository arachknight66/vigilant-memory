import React from 'react';
import type { DeviceReadingStateRecord } from '../../types/domain';
import { Smartphone, Laptop, ArrowRight, X } from 'lucide-react';

interface WhispersyncBannerProps {
  remoteState: DeviceReadingStateRecord;
  onJump: () => void;
  onDismiss: () => void;
}

export const WhispersyncBanner: React.FC<WhispersyncBannerProps> = ({ remoteState, onJump, onDismiss }) => {
  const isMobile = /iphone|android|mobile/i.test(remoteState.deviceName);
  const DeviceIcon = isMobile ? Smartphone : Laptop;

  return (
    <div className="mx-4 my-2 p-3 bg-amber-50 dark:bg-stone-900 border border-amber-300 dark:border-amber-700/50 rounded-xl shadow-lg flex items-center justify-between gap-3 text-sm z-30 animate-popover">
      <div className="flex items-center gap-2.5 overflow-hidden">
        <div className="p-2 bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 rounded-lg shrink-0">
          <DeviceIcon className="w-5 h-5" />
        </div>
        <div className="truncate">
          <p className="font-semibold text-stone-900 dark:text-stone-100 truncate">
            Continue from {remoteState.deviceName}?
          </p>
          <p className="text-xs text-stone-600 dark:text-stone-400 truncate">
            Location {remoteState.globalLocation} ({remoteState.progressPercentage}%) — {remoteState.chapterTitle || 'Reading position'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={onJump}
          className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs rounded-lg flex items-center gap-1 shadow-sm transition press-feedback"
        >
          Jump <ArrowRight className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={onDismiss}
          aria-label="Dismiss"
          className="p-1.5 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 rounded-lg hover:bg-stone-200/50 dark:hover:bg-stone-800 transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
