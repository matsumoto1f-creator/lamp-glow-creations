/** How bright each letter is at any moment: two short false starts, then steady light, with
 *  the odd tired letter dipping now and then. Pure functions of time, so a frame can be drawn
 *  for any instant.
 *
 *  Safety: a letter never flashes more than twice in a second, and never more than one letter
 *  dips at a time once lit. That stays inside WCAG 2.3.1 (three flashes or below threshold). */

export const MAX_LETTERS = 24;

/** Small seeded generator, so a sign strikes the same way for the same seed. */
export function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** 1 between t0 and t1, with soft edges so a 60 Hz display never catches a hard step. */
function pulse(x: number, t0: number, t1: number): number {
  return smoothstep(t0, t0 + 0.008, x) * (1 - smoothstep(t1, t1 + 0.012, x));
}

interface LetterPlan {
  delay: number;
  a: number;
  aLevel: number;
  g1: number;
  b: number;
  bLevel: number;
  g2: number;
}

/** When the idle dips may begin, in seconds after the switch. */
const IDLE_START = 2.5;
const IDLE_BUCKET = 7;

export class Discharge {
  private plans: LetterPlan[] = [];
  private readonly offLevels = new Float32Array(MAX_LETTERS);
  private onAt = Number.NEGATIVE_INFINITY;
  private offAt = Number.NEGATIVE_INFINITY;
  private lit = false;
  private strikes = 0;
  private letters: number;

  constructor(
    letters: number,
    private readonly seed: number,
    /** Reduced motion: no false starts and no dips, just a short fade. */
    public calm = false,
  ) {
    this.letters = Math.max(1, Math.min(MAX_LETTERS, letters));
    this.plan();
  }

  get isOn(): boolean {
    return this.lit;
  }

  setLetters(n: number): void {
    this.letters = Math.max(1, Math.min(MAX_LETTERS, n));
    this.plan();
  }

  private plan(): void {
    const rnd = mulberry32(this.seed + this.strikes * 7919);
    const span = Math.max(1, this.letters - 1);
    this.plans = [];
    for (let i = 0; i < MAX_LETTERS; i += 1) {
      const a = 0.05 + rnd() * 0.03;
      const g1 = 0.2 + rnd() * 0.07;
      const b = 0.07 + rnd() * 0.04;
      this.plans.push({
        // The strike travels along the tube: later letters start a touch later.
        delay: (Math.min(i, span) / span) * 0.07 + rnd() * 0.03,
        a,
        aLevel: 0.35 + rnd() * 0.2,
        g1,
        b,
        bLevel: 0.6 + rnd() * 0.2,
        g2: g1 + b + 0.09 + rnd() * 0.07,
      });
    }
  }

  switchOn(t: number): void {
    if (this.lit) return;
    this.lit = true;
    this.strikes += 1;
    this.plan();
    this.onAt = t;
  }

  switchOff(t: number): void {
    if (!this.lit) return;
    this.sample(t, this.offLevels);
    this.lit = false;
    this.offAt = t;
  }

  /** True while brightness is still moving quickly (a strike or a fade in progress). */
  active(t: number): boolean {
    return this.lit ? t - this.onAt < IDLE_START : t - this.offAt < 1.2;
  }

  private strikeLevel(tau: number, p: LetterPlan): number {
    if (tau < 0) return 0;
    const flashA = pulse(tau, 0, p.a) * p.aLevel;
    const flashB = pulse(tau, p.g1, p.g1 + p.b) * p.bLevel;
    let steady = 0;
    if (tau >= p.g2) {
      const s = tau - p.g2;
      // Quick attack, then a slow warm-up to full brightness.
      steady = (1 - Math.exp(-s / 0.025)) * (1 - 0.2 * Math.exp(-s / 1.1));
    }
    const afterglow = tau < p.g2 ? 0.02 : 0;
    return Math.max(flashA, flashB, steady, afterglow);
  }

  /** At most one letter dips per seven-second window, once or twice, 0.42 s apart. */
  private idleFactor(u: number, letter: number): number {
    if (u < IDLE_START) return 1;
    const bucket = Math.floor((u - IDLE_START) / IDLE_BUCKET);
    const rnd = mulberry32(this.seed * 31 + this.strikes * 101 + bucket * 2654435);
    if (rnd() > 0.55) return 1;
    const which = Math.floor(rnd() * this.letters);
    const start = IDLE_START + bucket * IDLE_BUCKET + 1 + rnd() * 4;
    const dips = rnd() < 0.5 ? 1 : 2;
    if (which !== letter) return 1;
    let dip = 0;
    for (let k = 0; k < dips; k += 1) {
      const d0 = start + k * 0.42;
      dip = Math.max(dip, pulse(u, d0, d0 + 0.075));
    }
    return 1 - 0.5 * dip;
  }

  /** Writes each letter's brightness into `out` and returns the mean over the lit letters. */
  sample(t: number, out: Float32Array): number {
    let sum = 0;
    for (let i = 0; i < MAX_LETTERS; i += 1) {
      let level: number;
      if (this.lit) {
        const u = t - this.onAt;
        if (this.calm) {
          level = smoothstep(0, 0.3, u);
        } else {
          const p = this.plans[i] as LetterPlan;
          level = this.strikeLevel(u - p.delay, p) * this.idleFactor(u, i);
        }
      } else {
        const u = Math.max(0, t - this.offAt);
        const from = this.offLevels[i] as number;
        // The gas goes out at once; a phosphor coating lingers for a moment.
        level = from * Math.exp(-u / 0.05) * 0.93 + Math.min(from, 1) * 0.07 * Math.exp(-u / 0.3);
      }
      out[i] = level;
      if (i < this.letters) sum += level;
    }
    return sum / this.letters;
  }
}
