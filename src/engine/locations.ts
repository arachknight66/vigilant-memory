import { CHARS_PER_LOCATION, type SpineLocationEntry } from '../types/domain';

/**
 * Calculates a global location index from a character offset within a spine item.
 */
export function offsetToGlobalLocation(
  spineIndex: number,
  charOffset: number,
  locationMap: SpineLocationEntry[],
): { globalLocation: number; progressPercentage: number } {
  const entry = locationMap.find((e) => e.spineIndex === spineIndex);
  if (!entry) {
    return { globalLocation: 1, progressPercentage: 0 };
  }

  const globalChar = entry.cumulativeStartChar + Math.min(Math.max(0, charOffset), entry.charLength);
  const globalLocation = Math.floor(globalChar / CHARS_PER_LOCATION) + 1;

  const totalChars = locationMap.reduce((acc, e) => acc + e.charLength, 0);
  const progressPercentage =
    totalChars > 0 ? Math.min(100, Math.round((globalChar / totalChars) * 10000) / 100) : 0;

  return { globalLocation, progressPercentage };
}
