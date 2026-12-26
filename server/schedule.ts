/**
 * Weekly Monday morning release schedule helpers (UTC).
 * Editions are released and stacked in DuckDB strictly once per Monday slot (08:00 UTC).
 */

export const WEEKLY_RELEASE_HOUR_UTC = 8;
export const WEEKLY_RELEASE_LABEL = 'Mondays at 08:00 UTC';

export interface MondaySlot {
  /** ISO date of that slot's Monday, e.g. "2026-12-21" */
  weekKey: string;
  /** Exact UTC timestamp when this week's edition becomes due */
  releaseAt: Date;
  /** Exact UTC timestamp of the next upcoming Monday 08:00 UTC release */
  nextReleaseAt: Date;
  /** Human-readable release schedule label */
  label: string;
}

function toUtcDateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMondaySlot(now: Date = new Date()): MondaySlot {
  const utcDay = now.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const daysSinceMonday = (utcDay + 6) % 7;

  const thisMonday = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() - daysSinceMonday,
      WEEKLY_RELEASE_HOUR_UTC,
      0,
      0,
      0
    )
  );

  // Before Monday 08:00 UTC, the active release slot is still the previous Monday.
  const releaseAt =
    now.getTime() < thisMonday.getTime()
      ? new Date(thisMonday.getTime() - 7 * 24 * 60 * 60 * 1000)
      : thisMonday;

  const nextReleaseAt = new Date(releaseAt.getTime() + 7 * 24 * 60 * 60 * 1000);

  return {
    weekKey: toUtcDateKey(releaseAt),
    releaseAt,
    nextReleaseAt,
    label: WEEKLY_RELEASE_LABEL,
  };
}

/** Maximum number of recent weekly editions surfaced in the active browsing window. */
export const ACTIVE_WEEKLY_WINDOW = 12;

export function getEditionYearQuarter(rawDate?: string): {
  year: number;
  quarter: 1 | 2 | 3 | 4;
  quarterKey: string;
  yearKey: string;
} {
  let d = rawDate ? new Date(rawDate) : new Date();
  if (Number.isNaN(d.getTime())) {
    d = new Date();
  }
  const year = d.getUTCFullYear();
  const quarter = (Math.floor(d.getUTCMonth() / 3) + 1) as 1 | 2 | 3 | 4;
  return {
    year,
    quarter,
    quarterKey: `${year}-Q${quarter}`,
    yearKey: `${year}`,
  };
}

export function isQuarterClosed(year: number, quarter: 1 | 2 | 3 | 4, now: Date = new Date()): boolean {
  const nextQuarterStartMonth = quarter * 3; // Q1->3(Apr), Q2->6(Jul), Q3->9(Oct), Q4->12(next Jan)
  const boundary = Date.UTC(year, nextQuarterStartMonth, 1, 0, 0, 0, 0);
  return now.getTime() >= boundary;
}

export function isYearClosed(year: number, now: Date = new Date()): boolean {
  const boundary = Date.UTC(year + 1, 0, 1, 0, 0, 0, 0);
  return now.getTime() >= boundary;
}
