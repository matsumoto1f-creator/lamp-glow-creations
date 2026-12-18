/** The bead pull chain under the transformer. A short rope of points that hangs, swings and
 *  can be tugged. Drawing it down pulls the switch plunger out of the box; past 60% of the
 *  plunger's travel the switch fires once, and it must spring most of the way back before it
 *  can fire again. */

export class PullChain {
  readonly count: number;
  readonly segment: number;
  /** How far the plunger can be drawn out of the box, in metres. */
  readonly travel = 0.035;
  /** Positions as x, y pairs, from the top bead (index 0) to the handle (last). */
  readonly pos: Float32Array;
  private readonly prev: Float32Array;
  private grabbed = false;
  private targetX = 0;
  private targetY = 0;
  private armed = true;
  private carry = 0;
  private plunger = 0;
  /** Time into a scripted tug (used by the button and the keyboard), or -1. */
  private scriptT = -1;
  onPull: () => void = () => {};

  constructor(
    public anchorX: number,
    public anchorY: number,
    count = 10,
    segment = 0.02,
  ) {
    this.count = count;
    this.segment = segment;
    this.pos = new Float32Array(count * 2);
    this.prev = new Float32Array(count * 2);
    this.reset(anchorX, anchorY);
  }

  get length(): number {
    return (this.count - 1) * this.segment;
  }

  get handleX(): number {
    return this.pos[this.count * 2 - 2] as number;
  }

  get handleY(): number {
    return this.pos[this.count * 2 - 1] as number;
  }

  get isGrabbed(): boolean {
    return this.grabbed;
  }

  /** How far the plunger is currently drawn out, in metres. */
  get extension(): number {
    return this.plunger;
  }

  /** Moves the anchor and hangs the chain straight down from it, at rest. */
  reset(anchorX: number, anchorY: number): void {
    this.anchorX = anchorX;
    this.anchorY = anchorY;
    for (let i = 0; i < this.count; i += 1) {
      this.pos[i * 2] = anchorX;
      this.pos[i * 2 + 1] = anchorY - i * this.segment;
      this.prev[i * 2] = anchorX;
      this.prev[i * 2 + 1] = anchorY - i * this.segment;
    }
    this.grabbed = false;
    this.scriptT = -1;
    this.plunger = 0;
    this.armed = true;
  }

  /** Moves the whole chain with its anchor, keeping whatever swing it has. */
  shift(anchorX: number, anchorY: number): void {
    const dx = anchorX - this.anchorX;
    const dy = anchorY - this.anchorY;
    for (let i = 0; i < this.count; i += 1) {
      this.pos[i * 2] = (this.pos[i * 2] as number) + dx;
      this.pos[i * 2 + 1] = (this.pos[i * 2 + 1] as number) + dy;
      this.prev[i * 2] = (this.prev[i * 2] as number) + dx;
      this.prev[i * 2 + 1] = (this.prev[i * 2 + 1] as number) + dy;
    }
    this.anchorX = anchorX;
    this.anchorY = anchorY;
    this.targetX += dx;
    this.targetY += dy;
  }

  grab(x: number, y: number): void {
    this.grabbed = true;
    this.scriptT = -1;
    this.drag(x, y);
  }

  drag(x: number, y: number): void {
    // The hand cannot take the handle further than the chain plus the plunger allows.
    const dx = x - this.anchorX;
    const dy = y - this.anchorY;
    const d = Math.hypot(dx, dy) || 1e-9;
    const max = this.length + this.travel;
    const k = d > max ? max / d : 1;
    this.targetX = this.anchorX + dx * k;
    this.targetY = this.anchorY + dy * k;
  }

  release(): void {
    this.grabbed = false;
  }

  /** A quick tug with no hand on the chain: down, hold, let go. */
  pull(): void {
    if (this.grabbed || this.scriptT >= 0) return;
    this.scriptT = 0;
  }

  /** True once the chain has stopped moving and nothing is holding it. */
  get resting(): boolean {
    if (this.grabbed || this.scriptT >= 0 || this.plunger > 1e-4) return false;
    let speed = 0;
    for (let i = 0; i < this.pos.length; i += 1) {
      speed = Math.max(speed, Math.abs((this.pos[i] as number) - (this.prev[i] as number)));
    }
    return speed < 2e-6;
  }

  step(dt: number): void {
    const h = 1 / 240;
    this.carry = Math.min(this.carry + dt, 0.1);
    while (this.carry >= h) {
      this.substep(h);
      this.carry -= h;
    }
  }

  private substep(h: number): void {
    let holdX = this.targetX;
    let holdY = this.targetY;
    let held = this.grabbed;

    if (this.scriptT >= 0) {
      this.scriptT += h;
      const down = 0.11;
      const hold = 0.04;
      if (this.scriptT < down + hold) {
        const t = Math.min(1, this.scriptT / down);
        const ease = 1 - (1 - t) * (1 - t);
        holdX = this.anchorX;
        holdY = this.anchorY - this.length - this.travel * ease;
        held = true;
      } else {
        this.scriptT = -1;
      }
    }

    const n = this.count;
    const last = (n - 1) * 2;

    // The plunger follows the hand; let go, and its spring takes it back in a few frames.
    if (held) {
      const d = Math.hypot(holdX - this.anchorX, holdY - this.anchorY);
      this.plunger = Math.min(this.travel, Math.max(0, d - this.length));
    } else {
      this.plunger *= Math.exp(-h / 0.035);
    }
    const towardX = (held ? holdX : (this.pos[last] as number)) - this.anchorX;
    const towardY = (held ? holdY : (this.pos[last + 1] as number)) - this.anchorY;
    const toward = Math.hypot(towardX, towardY) || 1e-9;
    const topX = this.anchorX + (towardX / toward) * this.plunger;
    const topY = this.anchorY + (towardY / toward) * this.plunger;

    const damping = 0.992;
    const gravity = -9.81 * h * h;
    for (let i = 1; i < n; i += 1) {
      const ix = i * 2;
      const iy = ix + 1;
      const x = this.pos[ix] as number;
      const y = this.pos[iy] as number;
      const vx = (x - (this.prev[ix] as number)) * damping;
      const vy = (y - (this.prev[iy] as number)) * damping;
      this.prev[ix] = x;
      this.prev[iy] = y;
      this.pos[ix] = x + vx;
      this.pos[iy] = y + vy + gravity;
    }

    for (let pass = 0; pass < 16; pass += 1) {
      this.pos[0] = topX;
      this.pos[1] = topY;
      if (held) {
        this.pos[last] = holdX;
        this.pos[last + 1] = holdY;
      }
      for (let i = 0; i < n - 1; i += 1) {
        const a = i * 2;
        const b = a + 2;
        const dx = (this.pos[b] as number) - (this.pos[a] as number);
        const dy = (this.pos[b + 1] as number) - (this.pos[a + 1] as number);
        const d = Math.hypot(dx, dy) || 1e-9;
        const diff = (d - this.segment) / d;
        const fixedA = i === 0;
        const fixedB = held && i === n - 2;
        const wa = fixedA ? 0 : fixedB ? 1 : 0.5;
        const wb = fixedB ? 0 : fixedA ? 1 : 0.5;
        this.pos[a] = (this.pos[a] as number) + dx * diff * wa;
        this.pos[a + 1] = (this.pos[a + 1] as number) + dy * diff * wa;
        this.pos[b] = (this.pos[b] as number) - dx * diff * wb;
        this.pos[b + 1] = (this.pos[b + 1] as number) - dy * diff * wb;
      }
    }
    this.pos[0] = topX;
    this.pos[1] = topY;
    this.prev[0] = topX;
    this.prev[1] = topY;
    if (held) {
      this.pos[last] = holdX;
      this.pos[last + 1] = holdY;
    }

    if (this.armed && this.plunger > this.travel * 0.6) {
      this.armed = false;
      this.onPull();
    } else if (!this.armed && this.plunger < this.travel * 0.2) {
      this.armed = true;
    }
  }
}
