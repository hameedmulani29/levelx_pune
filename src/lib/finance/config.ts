/**
 * Centralized thresholds, projection guards, and timezone-aware period boundary helpers
 * for Zuno Phase C2 Budget Intelligence & Financial Insights (updated in C3.3 to use
 * explicit IANA timezones, defaulting to `Asia/Kolkata`).
 */

import {
  addCalendarDays,
  daysInMonth,
  DEFAULT_TIMEZONE,
  formatDateKeyInTimeZone,
  formatShortCalendarDate,
  getLocalDateParts,
  resolveTimeZone,
  zonedMidnightToUtc,
} from "../timezone";

export type BudgetPeriod = "weekly" | "monthly";

export const FINANCE_THRESHOLDS = {
  cautionUtilizationPct: 70,
  highUtilizationPct: 90,
  exceededUtilizationPct: 100,
  highCategorySharePct: 35,
  minSpendForShareInsightPaise: 20_000, // ₹200
  minRisingDeltaPaise: 10_000, // ₹100
  minRisingDeltaPct: 20,
  minDaysElapsedForProjection: 2,
  minOrdersForProjection: 1,
  minRepeatPurchaseCount: 2,
} as const;

export interface PeriodBounds {
  period: BudgetPeriod;
  timeZone: string;
  start: Date;
  end: Date;
  prevStart: Date;
  prevEquivalentEnd: Date;
  prevFullEnd: Date;
  daysTotal: number;
  daysElapsed: number;
  daysRemaining: number;
  isPartialPeriod: boolean;
  label: string;
  previousEquivalentLabel: string;
}

/** Return `YYYY-MM-DD` in the user's IANA timezone (default `Asia/Kolkata`). */
export function localDateKey(d: Date, timeZone = DEFAULT_TIMEZONE): string {
  return formatDateKeyInTimeZone(d, timeZone);
}

/**
 * Compute exact period boundaries and equivalent previous-period window in the
 * specified IANA timezone (`Asia/Kolkata` by default), handling Monday-start weeks,
 * variable month lengths (28–31 days), and DST transitions accurately.
 */
export function computePeriodBounds(
  period: BudgetPeriod,
  nowInput = new Date(),
  timeZoneInput: string = DEFAULT_TIMEZONE,
): PeriodBounds {
  const timeZone = resolveTimeZone(timeZoneInput);
  const today = getLocalDateParts(nowInput, timeZone);

  if (period === "weekly") {
    const diffToMonday = today.weekday === 0 ? 6 : today.weekday - 1;
    const startCal = addCalendarDays(today.year, today.month, today.day, -diffToMonday);
    const endCal = addCalendarDays(startCal.year, startCal.month, startCal.day, 7);
    const lastIncCal = addCalendarDays(startCal.year, startCal.month, startCal.day, 6);
    const prevStartCal = addCalendarDays(startCal.year, startCal.month, startCal.day, -7);

    const daysTotal = 7;
    const daysElapsed = Math.max(1, Math.min(daysTotal, diffToMonday + 1));
    const daysRemaining = Math.max(0, daysTotal - daysElapsed);

    const prevEqEndCal = addCalendarDays(prevStartCal.year, prevStartCal.month, prevStartCal.day, daysElapsed);
    const prevEqLastIncCal = addCalendarDays(prevStartCal.year, prevStartCal.month, prevStartCal.day, daysElapsed - 1);

    const start = zonedMidnightToUtc(startCal.year, startCal.month, startCal.day, timeZone);
    const end = zonedMidnightToUtc(endCal.year, endCal.month, endCal.day, timeZone);
    const prevStart = zonedMidnightToUtc(prevStartCal.year, prevStartCal.month, prevStartCal.day, timeZone);
    const prevEquivalentEnd = zonedMidnightToUtc(prevEqEndCal.year, prevEqEndCal.month, prevEqEndCal.day, timeZone);

    return {
      period,
      timeZone,
      start,
      end,
      prevStart,
      prevEquivalentEnd,
      prevFullEnd: new Date(start.getTime()),
      daysTotal,
      daysElapsed,
      daysRemaining,
      isPartialPeriod: daysElapsed < daysTotal,
      label: `${formatShortCalendarDate(startCal.year, startCal.month, startCal.day)} – ${formatShortCalendarDate(lastIncCal.year, lastIncCal.month, lastIncCal.day)}`,
      previousEquivalentLabel:
        daysElapsed === 1
          ? formatShortCalendarDate(prevStartCal.year, prevStartCal.month, prevStartCal.day)
          : `${formatShortCalendarDate(prevStartCal.year, prevStartCal.month, prevStartCal.day)} – ${formatShortCalendarDate(prevEqLastIncCal.year, prevEqLastIncCal.month, prevEqLastIncCal.day)}`,
    };
  }

  // Monthly period
  const startYear = today.year;
  const startMonth = today.month; // 1–12
  const nextYear = startMonth === 12 ? startYear + 1 : startYear;
  const nextMonth = startMonth === 12 ? 1 : startMonth + 1;
  const prevYear = startMonth === 1 ? startYear - 1 : startYear;
  const prevMonth = startMonth === 1 ? 12 : startMonth - 1;

  const totalDays = daysInMonth(startYear, startMonth);
  const prevTotalDays = daysInMonth(prevYear, prevMonth);
  const daysElapsed = Math.max(1, Math.min(totalDays, today.day));
  const daysRemaining = Math.max(0, totalDays - daysElapsed);

  const prevElapsedDays = Math.min(daysElapsed, prevTotalDays);
  const prevEqEndCal = addCalendarDays(prevYear, prevMonth, 1, prevElapsedDays);
  const prevEqLastIncCal = addCalendarDays(prevYear, prevMonth, 1, prevElapsedDays - 1);

  const start = zonedMidnightToUtc(startYear, startMonth, 1, timeZone);
  const end = zonedMidnightToUtc(nextYear, nextMonth, 1, timeZone);
  const prevStart = zonedMidnightToUtc(prevYear, prevMonth, 1, timeZone);
  const prevEquivalentEnd = zonedMidnightToUtc(prevEqEndCal.year, prevEqEndCal.month, prevEqEndCal.day, timeZone);

  const monthLabel = new Date(Date.UTC(startYear, startMonth - 1, 15)).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return {
    period,
    timeZone,
    start,
    end,
    prevStart,
    prevEquivalentEnd,
    prevFullEnd: new Date(start.getTime()),
    daysTotal: totalDays,
    daysElapsed,
    daysRemaining,
    isPartialPeriod: daysElapsed < totalDays,
    label: monthLabel,
    previousEquivalentLabel: `${formatShortCalendarDate(prevYear, prevMonth, 1)} – ${formatShortCalendarDate(prevEqLastIncCal.year, prevEqLastIncCal.month, prevEqLastIncCal.day)}`,
  };
}
