/**
 * Centralized thresholds and timezone-aware date helpers for Zuno Phase C3.2
 * Smart Restock Intelligence (updated in C3.3 to use explicit IANA timezones).
 */

import { calendarDaysBetweenInTimeZone, DAY_MS, DEFAULT_TIMEZONE } from "../timezone";

export { DAY_MS };

export const RESTOCK_CONFIG = {
  minIntervalDays: 1,
  maxIntervalDays: 180,
  dueSoonThresholdDays: 3,
  mediumConfidenceMinIntervals: 2,
  highConfidenceMinIntervals: 3,
  highConfidenceMaxRelativeSpread: 0.3,
  mediumConfidenceMaxRelativeSpread: 0.6,
  predictionVersion: "median_variant_v1",
} as const;

/** Signed calendar-day difference `(target - base)` evaluated in `timeZone` (`Asia/Kolkata` by default). */
export function localDaysBetween(base: Date, target: Date, timeZone = DEFAULT_TIMEZONE): number {
  return calendarDaysBetweenInTimeZone(base, target, timeZone);
}

/** Compute the statistical median of a non-empty array of numbers. */
export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
