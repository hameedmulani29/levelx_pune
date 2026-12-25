/**
 * Safe integer-paise currency helpers for Zuno financial analytics.
 *
 * All monetary aggregations happen in integer paise (₹1 = 100 paise) to prevent
 * IEEE-754 floating-point drift (e.g. 0.1 + 0.2 = 0.30000000000000004).
 */

export type Paise = number;

/** Convert a rupee amount (number) safely to integer paise. Returns 0 for non-finite values. */
export function toPaise(rupees: number): Paise {
  if (!Number.isFinite(rupees)) return 0;
  return Math.round(rupees * 100);
}

/** Convert integer paise back to exact rupee number (max 2 decimal places). */
export function fromPaise(paise: Paise): number {
  if (!Number.isFinite(paise)) return 0;
  return Math.round(paise) / 100;
}

/** Multiply a rupee unit price by an integer quantity in paise. */
export function lineTotalPaise(unitPriceRupees: number, qty: number): Paise {
  if (!Number.isFinite(unitPriceRupees) || !Number.isFinite(qty) || qty <= 0) return 0;
  return Math.round(toPaise(unitPriceRupees) * Math.trunc(qty));
}

/** Compute an integer percentage (0..999) safely from paise values. */
export function percentOfPaise(numeratorPaise: Paise, denominatorPaise: Paise): number {
  if (!Number.isFinite(denominatorPaise) || denominatorPaise <= 0) return 0;
  return Math.min(999, Math.round((numeratorPaise / denominatorPaise) * 100));
}

/** Format integer paise as an Indian-locale rupee string (e.g. "₹1,250" or "₹1,250.50"). */
export function formatPaise(paise: Paise): string {
  const rupees = fromPaise(paise);
  const abs = Math.abs(rupees);
  const hasDecimals = Math.abs(paise) % 100 !== 0;
  const formatted = abs.toLocaleString("en-IN", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  });
  return paise < 0 ? `-₹${formatted}` : `₹${formatted}`;
}
