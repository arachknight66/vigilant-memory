import type { ReadingSessionRecord } from '../types/domain';

export function formatLocalDateYYYYMMDD(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = (d.getMonth() + 1).toString().padStart(2, '0');
  const day = d.getDate().toString().padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export class ReadingHeartbeatTracker {
  public static readonly MAX_PAGE_DWELL_SECONDS = 120;
  public static readonly MIN_PAGE_DWELL_FOR_CHARS_SECONDS = 5;
  public static readonly MIN_SESSION_DURATION_SECONDS = 15;

  public readonly sessionId: string = crypto.randomUUID();
  public readonly startedAtIso: string;
  public readonly localDate: string;
  public readonly timezone: string;

  private lastPageEnterMs: number;
  private currentPageCharCount: number = 0;
  private isPaused: boolean = false;

  public activeDurationSeconds: number = 0;
  public pagesTurned: number = 0;
  public charactersRead: number = 0;

  constructor(now: Date = new Date(), nowMs: number = performance.now()) {
    this.startedAtIso = now.toISOString();
    this.localDate = formatLocalDateYYYYMMDD(now);
    this.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    this.lastPageEnterMs = nowMs;
  }

  public onPageSettled(newPageVisibleChars: number, nowMs: number = performance.now()): void {
    this.flushCurrentPageDwell(nowMs, true);
    this.currentPageCharCount = newPageVisibleChars;
    this.lastPageEnterMs = nowMs;
  }

  public onVisibilityChanged(isHidden: boolean, nowMs: number = performance.now()): void {
    if (isHidden && !this.isPaused) {
      this.flushCurrentPageDwell(nowMs, false);
      this.isPaused = true;
    } else if (!isHidden && this.isPaused) {
      this.isPaused = false;
      this.lastPageEnterMs = nowMs;
    }
  }

  private flushCurrentPageDwell(nowMs: number, countAsPageTurn: boolean): void {
    if (this.isPaused) return;
    const rawElapsedSec = Math.max(0, (nowMs - this.lastPageEnterMs) / 1000);
    const creditedSec = Math.min(rawElapsedSec, ReadingHeartbeatTracker.MAX_PAGE_DWELL_SECONDS);

    this.activeDurationSeconds += Math.round(creditedSec);
    if (countAsPageTurn) {
      this.pagesTurned += 1;
    }
    if (rawElapsedSec >= ReadingHeartbeatTracker.MIN_PAGE_DWELL_FOR_CHARS_SECONDS) {
      this.charactersRead += this.currentPageCharCount;
    }
  }

  public finalizeSession(
    userId: string,
    bookId: string,
    deviceId: string,
    startGlobalLocation: number,
    endGlobalLocation: number,
    nowMs: number = performance.now(),
  ): ReadingSessionRecord | null {
    this.flushCurrentPageDwell(nowMs, false);

    // Discard transient micro-sessions (< 15 seconds) (ADR-011)
    if (this.activeDurationSeconds < ReadingHeartbeatTracker.MIN_SESSION_DURATION_SECONDS) {
      return null;
    }

    return {
      id: this.sessionId,
      userId,
      bookId,
      deviceId,
      startedAt: this.startedAtIso,
      endedAt: new Date().toISOString(),
      localDate: this.localDate,
      timezone: this.timezone,
      activeDurationSeconds: this.activeDurationSeconds,
      pagesTurned: this.pagesTurned,
      charactersRead: this.charactersRead,
      wordsRead: Math.round(this.charactersRead / 5),
      startGlobalLocation,
      endGlobalLocation,
    };
  }
}
