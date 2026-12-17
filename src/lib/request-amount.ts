// The amount a merchant asks for, checked. Stevie's review of 2026-12-16: OTI's signed form printed
// "00000001" in the amount box and the notices said $1; Tactical's said $15. Pure functions only.
import { amount, usd0 } from "./real-estate.ts";

/** The smallest and largest amount a merchant can ask for. Anything outside is a typing slip
 * (a "1" or "15" meant as $15,000, or "00000001"), which lenders would see on the signed form. */
export const MIN_REQUEST = 5_000;
export const MAX_REQUEST = 10_000_000;

/** The amount asked for as a number, only when it is a real request; otherwise null. */
export function requestAmount(raw: unknown): number | null {
  const n = amount(raw);
  return n !== null && n >= MIN_REQUEST && n <= MAX_REQUEST ? n : null;
}

/** "150000", "$150k" and "150,000" print as "$150,000"; anything that is not a real request as "". */
export const requestText = (raw: unknown) => {
  const n = requestAmount(raw);
  return n === null ? "" : usd0(n);
};
