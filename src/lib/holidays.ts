// Days outreach stays quiet (Asad's 7-touch standard, 2026-12-08): US federal holidays as observed
// (a Saturday holiday on the Friday before, a Sunday one on the Monday after), plus Dec 24 and
// Dec 31, when the office closes around Christmas and New Year's Day. Weekends are off too.
// Lamp's email engine (outreach/emailkit/outbox.py) keeps the same list, so an email and the calls
// around it land on the same business days.

import { isWeekend } from "./calendar.ts";

const iso = (y: number, m: number, d: number) =>
  new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
const dow = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();

/** The n-th weekday wd (0 Sunday to 6 Saturday) of a month; n = -1 is the last one. */
function nth(y: number, m: number, wd: number, n: number): string {
  if (n > 0) return iso(y, m, 1 + ((wd - dow(y, m, 1) + 7) % 7) + 7 * (n - 1));
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return iso(y, m, last - ((dow(y, m, last) - wd + 7) % 7));
}

/** A fixed-date holiday on the weekday it is observed. */
function observed(y: number, m: number, d: number): string {
  const w = dow(y, m, d);
  return iso(y, m, d + (w === 6 ? -1 : w === 0 ? 1 : 0));
}

const byYear = new Map<number, ReadonlySet<string>>();

/** Every day off in a year, as YYYY-MM-DD (a New Year's Day observed on Dec 31 is in the year before's list too). */
export function holidays(y: number): ReadonlySet<string> {
  const have = byYear.get(y);
  if (have) return have;
  const days = new Set([
    observed(y, 1, 1), // New Year's Day
    nth(y, 1, 1, 3), // Martin Luther King Jr. Day
    nth(y, 2, 1, 3), // Presidents' Day
    nth(y, 5, 1, -1), // Memorial Day
    observed(y, 6, 19), // Juneteenth
    observed(y, 7, 4), // Independence Day
    nth(y, 9, 1, 1), // Labor Day
    nth(y, 10, 1, 2), // Columbus Day
    observed(y, 11, 11), // Veterans Day
    nth(y, 11, 4, 4), // Thanksgiving
    iso(y, 12, 24), // the office is closed
    observed(y, 12, 25), // Christmas
    iso(y, 12, 31), // the office is closed
  ]);
  byYear.set(y, days);
  return days;
}

export const isHoliday = (day: string) => holidays(Number(day.slice(0, 4))).has(day);

/** A day no outreach touch lands on: a weekend or a holiday. */
export const isOffDay = (day: string) => isWeekend(day) || isHoliday(day);
