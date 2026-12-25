/**
 * Shared IANA timezone utilities for Zuno (Phase C3.3).
 *
 * All stored timestamps remain UTC ISO strings.
 * Calendar day, week, and month boundaries are computed explicitly in the user's
 * validated IANA timezone (default: `Asia/Kolkata`) rather than the Node.js host timezone.
 */

export const DEFAULT_TIMEZONE = "Asia/Kolkata";

export const COMMON_TIMEZONES = [
  { id: "Asia/Kolkata", label: "India (IST · Asia/Kolkata)" },
  { id: "UTC", label: "UTC" },
  { id: "Asia/Dubai", label: "Dubai (GST · Asia/Dubai)" },
  { id: "Asia/Singapore", label: "Singapore (SGT · Asia/Singapore)" },
  { id: "Europe/London", label: "London (GMT/BST · Europe/London)" },
  { id: "America/New_York", label: "New York (EST/EDT · America/New_York)" },
  { id: "America/Los_Angeles", label: "Los Angeles (PST/PDT · America/Los_Angeles)" },
] as const;

export const DAY_MS = 86_400_000;

/** Validate an IANA timezone string using `Intl.DateTimeFormat`. */
export function isValidTimeZone(tz: string | null | undefined): tz is string {
  if (!tz || typeof tz !== "string" || !tz.trim()) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

/** Return the validated timezone or `DEFAULT_TIMEZONE` (`Asia/Kolkata`). */
export function resolveTimeZone(tz: string | null | undefined): string {
  return isValidTimeZone(tz) ? tz.trim() : DEFAULT_TIMEZONE;
}

export interface LocalDateParts {
  year: number;
  month: number; // 1–12
  day: number; // 1–31
  hour: number; // 0–23
  minute: number; // 0–59
  second: number; // 0–59
  weekday: number; // 0=Sun..6=Sat
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

/** Extract calendar parts of a UTC Date in the target IANA timezone. */
export function getLocalDateParts(date: Date, timeZone = DEFAULT_TIMEZONE): LocalDateParts {
  const tz = resolveTimeZone(timeZone);
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  });
  const parts = fmt.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour) % 24,
    minute: Number(map.minute),
    second: Number(map.second),
    weekday: WEEKDAY_MAP[map.weekday] ?? 0,
  };
}

/** Return `YYYY-MM-DD` for `date` in the target IANA timezone. */
export function formatDateKeyInTimeZone(date: Date, timeZone = DEFAULT_TIMEZONE): string {
  const p = getLocalDateParts(date, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/**
 * Compute the UTC `Date` instant corresponding to midnight (`00:00:00.000`) of `(year, month, day)`
 * in the specified IANA timezone. Handles DST transitions accurately via two-pass offset adjustment.
 */
export function zonedMidnightToUtc(year: number, month: number, day: number, timeZone = DEFAULT_TIMEZONE): Date {
  const tz = resolveTimeZone(timeZone);
  const targetAsUtc = Date.UTC(year, month - 1, day, 0, 0, 0, 0);

  // Pass 1: estimate offset at target UTC timestamp
  const p1 = getLocalDateParts(new Date(targetAsUtc), tz);
  const p1AsUtc = Date.UTC(p1.year, p1.month - 1, p1.day, p1.hour, p1.minute, p1.second, 0);
  const offset1 = p1AsUtc - targetAsUtc;
  const guess1 = targetAsUtc - offset1;

  // Pass 2: refine offset at guess1 to stay exact across DST spring-forward / fall-back boundaries
  const p2 = getLocalDateParts(new Date(guess1), tz);
  const p2AsUtc = Date.UTC(p2.year, p2.month - 1, p2.day, p2.hour, p2.minute, p2.second, 0);
  const offset2 = p2AsUtc - guess1;
  return new Date(targetAsUtc - offset2);
}

/** Add `deltaDays` calendar days to a `(year, month, day)` triple safely. */
export function addCalendarDays(year: number, month: number, day: number, deltaDays: number): { year: number; month: number; day: number } {
  const d = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/** Signed calendar-day difference `(target - base)` evaluated strictly in `timeZone`. */
export function calendarDaysBetweenInTimeZone(base: Date, target: Date, timeZone = DEFAULT_TIMEZONE): number {
  const b = getLocalDateParts(base, timeZone);
  const t = getLocalDateParts(target, timeZone);
  const bUtc = Date.UTC(b.year, b.month - 1, b.day);
  const tUtc = Date.UTC(t.year, t.month - 1, t.day);
  return Math.round((tUtc - bUtc) / DAY_MS);
}

/** Return the number of calendar days in `(year, month)` where month is 1–12. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Format a short label like "15 Jan" for a calendar triple. */
export function formatShortCalendarDate(year: number, month: number, day: number): string {
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}
