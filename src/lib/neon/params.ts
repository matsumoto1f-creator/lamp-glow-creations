/** What the page remembers about a sign: its text and its gas. Both live in the URL fragment,
 *  which browsers never send to a server. */

export interface Gas {
  id: string;
  label: string;
  /** Linear-light colour of the glowing gas, used by the renderer. */
  rgb: readonly [number, number, number];
  /** The same colour for the plain-CSS sign and for interface accents. */
  css: string;
}

export const GASES: readonly Gas[] = [
  // Each gas gives off about the same amount of light, so no colour floods the camera.
  { id: "neon", label: "Neon red", rgb: [1.0, 0.1, 0.028], css: "#ff4a26" },
  { id: "rose", label: "Rose", rgb: [1.0, 0.05, 0.3], css: "#ff3d8f" },
  { id: "argon", label: "Argon blue", rgb: [0.03, 0.2, 1.0], css: "#4b93ff" },
  { id: "jade", label: "Jade", rgb: [0.02, 0.36, 0.12], css: "#35f28f" },
  { id: "white", label: "Warm white", rgb: [0.5, 0.29, 0.13], css: "#ffd2a1" },
];

export const DEFAULT_NAME = "OPEN";
export const DEFAULT_GAS = "neon";
export const MAX_NAME = 22;

export interface SignState {
  name: string;
  gas: string;
}

const ASCII_OK = /^[A-Za-z0-9 &'.,!?+\-/@#:]$/;

/** Keeps what the sign's typeface can draw: Latin letters with accents, digits and a little
 *  punctuation. Collapses runs of spaces and caps the length. */
export function sanitizeName(raw: string, keepTrailingSpace = false): string {
  let out = "";
  let lastWasSpace = true;
  // Read a little past the limit, so a name that is too long can be cut at a word.
  for (const ch of raw.normalize("NFC").slice(0, 200)) {
    let c = ch;
    const cp = c.codePointAt(0) ?? 0;
    if (cp === 0x2018 || cp === 0x2019 || cp === 0x60) c = "'";
    else if (cp === 0x2013 || cp === 0x2014) c = "-";
    else if (/\s/.test(c)) c = " ";
    const accented = cp >= 0xc0 && cp <= 0x17f && cp !== 0xd7 && cp !== 0xf7;
    if (!accented && !ASCII_OK.test(c)) continue;
    if (c === " ") {
      if (lastWasSpace) continue;
      lastWasSpace = true;
    } else {
      lastWasSpace = false;
    }
    out += c;
  }
  const chars = Array.from(out);
  if (chars.length > MAX_NAME) {
    let cut = chars.slice(0, MAX_NAME).join("");
    const lastSpace = cut.lastIndexOf(" ");
    // Mid-word? Step back to the last whole word, unless that would leave almost nothing.
    if (chars[MAX_NAME] !== " " && lastSpace >= 8) cut = cut.slice(0, lastSpace);
    out = cut;
  }
  return keepTrailingSpace ? out : out.trimEnd();
}

export function gasById(id: string): Gas {
  return GASES.find((g) => g.id === id) ?? (GASES[0] as Gas);
}

export function parseHash(hash: string): SignState {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const name = sanitizeName(params.get("n") ?? "") || DEFAULT_NAME;
  const wanted = params.get("g") ?? "";
  const gas = GASES.some((g) => g.id === wanted) ? wanted : DEFAULT_GAS;
  return { name, gas };
}

export function formatHash(state: SignState): string {
  const params = new URLSearchParams();
  if (state.name !== DEFAULT_NAME) params.set("n", state.name);
  if (state.gas !== DEFAULT_GAS) params.set("g", state.gas);
  const query = params.toString();
  return query ? `#${query}` : "";
}
