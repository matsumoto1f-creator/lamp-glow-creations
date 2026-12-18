/** Chooses how many pixels to draw, and backs off when frames run slow. */

/** Most pixels the scene shader should be asked to fill per frame. */
const PIXEL_BUDGET = 4_200_000;

export function initialDpr(deviceDpr: number, cssWidth: number, cssHeight: number): number {
  const cap = Math.min(deviceDpr, 2);
  const fit = Math.sqrt(PIXEL_BUDGET / Math.max(1, cssWidth * cssHeight));
  return Math.max(0.75, Math.min(cap, Math.round(fit * 4) / 4));
}

/** Watches frame times in one-second windows and steps the resolution a quarter at a time. */
export class AdaptiveDpr {
  private frames: number[] = [];
  private elapsed = 0;
  private calmWindows = 0;
  private cooldown = 0;
  current: number;

  constructor(
    private readonly max: number,
    private readonly min = 0.75,
  ) {
    this.current = max;
  }

  /** Feed one frame time in milliseconds. Returns the new ratio when it changes, else null. */
  sample(frameMs: number): number | null {
    // A long gap is a hidden tab or a stalled page, not a slow frame.
    if (frameMs > 250 || frameMs <= 0) return null;
    this.frames.push(frameMs);
    this.elapsed += frameMs;
    if (this.elapsed < 1000) return null;

    const sorted = [...this.frames].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] as number;
    this.frames = [];
    this.elapsed = 0;
    if (this.cooldown > 0) {
      this.cooldown -= 1;
      return null;
    }

    if (median > 22 && this.current > this.min) {
      this.current = Math.max(this.min, this.current - 0.25);
      this.calmWindows = 0;
      this.cooldown = 1;
      return this.current;
    }
    if (median < 12 && this.current < this.max) {
      this.calmWindows += 1;
      if (this.calmWindows >= 3) {
        this.current = Math.min(this.max, this.current + 0.25);
        this.calmWindows = 0;
        this.cooldown = 2;
        return this.current;
      }
    } else {
      this.calmWindows = 0;
    }
    return null;
  }
}
