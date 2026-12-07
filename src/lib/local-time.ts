// A lead's own clock, from its state, so reps call people while they're open (Asad, 2026-12-07:
// "I need to know what states I'm calling because none of the ones showing up here are open at
// this time on the east coast"). A state that spans two zones uses the zone most of its people
// live in, so a lead near the line can be an hour off; the label says the zone it used.

const ET = "America/New_York";
const CT = "America/Chicago";
const MT = "America/Denver";
const PT = "America/Los_Angeles";

export const STATE_ZONE: Record<string, string> = {
  CT: ET,
  DE: ET,
  DC: ET,
  FL: ET,
  GA: ET,
  IN: "America/Indiana/Indianapolis",
  KY: ET,
  ME: ET,
  MD: ET,
  MA: ET,
  MI: "America/Detroit",
  NH: ET,
  NJ: ET,
  NY: ET,
  NC: ET,
  OH: ET,
  PA: ET,
  RI: ET,
  SC: ET,
  VT: ET,
  VA: ET,
  WV: ET,
  AL: CT,
  AR: CT,
  IL: CT,
  IA: CT,
  KS: CT,
  LA: CT,
  MN: CT,
  MS: CT,
  MO: CT,
  NE: CT,
  ND: CT,
  OK: CT,
  SD: CT,
  TN: CT,
  TX: CT,
  WI: CT,
  AZ: "America/Phoenix",
  CO: MT,
  ID: "America/Boise",
  MT: MT,
  NM: MT,
  UT: MT,
  WY: MT,
  CA: PT,
  NV: PT,
  OR: PT,
  WA: PT,
  AK: "America/Anchorage",
  HI: "Pacific/Honolulu",
  PR: "America/Puerto_Rico",
};

/** Calling hours on the lead's own clock: weekdays, 9 in the morning to 5 in the evening. */
export const OPEN_FROM = 9;
export const OPEN_UNTIL = 17;

export type LocalTime = {
  /** "7:52 AM CST" */
  label: string;
  /** Inside calling hours right now. */
  open: boolean;
  /** Minutes until calling hours start (0 when open; null on a weekend or after hours). */
  opensIn: number | null;
};

export function zoneOf(state: string | null | undefined): string | null {
  const s = (state ?? "").trim().toUpperCase();
  return STATE_ZONE[s] ?? null;
}

/** The lead's local time and whether they're open, or null when the state isn't known. */
export function localTime(state: string | null | undefined, now = new Date()): LocalTime | null {
  const zone = zoneOf(state);
  if (!zone) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h23",
    timeZoneName: "short",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  const weekday = get("weekday");
  const weekend = weekday === "Sat" || weekday === "Sun";
  const mins = hour * 60 + minute;
  const open = !weekend && mins >= OPEN_FROM * 60 && mins < OPEN_UNTIL * 60;
  const opensIn = open ? 0 : !weekend && mins < OPEN_FROM * 60 ? OPEN_FROM * 60 - mins : null;
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const label = `${weekend ? `${weekday} ` : ""}${h12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"} ${get("timeZoneName")}`;
  return { label, open, opensIn };
}

/** "Open", "Opens in 1 h 8 m", or "Closed": the word next to the time. */
export function openWord(t: LocalTime): string {
  if (t.open) return "Open";
  if (t.opensIn === null) return "Closed";
  const h = Math.floor(t.opensIn / 60);
  const m = t.opensIn % 60;
  return `Opens in ${h ? `${h} h ` : ""}${m} m`;
}
