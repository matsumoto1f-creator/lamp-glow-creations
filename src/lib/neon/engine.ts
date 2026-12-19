/** Runs the real sign: builds it from a name, keeps the chain swinging and the light
 *  flickering, follows the pointer, and draws frames only as often as they are needed. */

import { type Camera, project, rayAtPlane } from "./camera";
import { PullChain } from "./chain";
import {
  cameraFor,
  type Framing,
  frameFor,
  HW_Z,
  LINK,
  STANDOFF,
  type Stage,
  stageFor,
} from "./framing";
import { LENS_DISTORT, type Rect, Renderer } from "./gl/renderer";
import { AdaptiveDpr, initialDpr } from "./quality";
import { type BuiltSign, SignBuilder } from "./sign";
import { Discharge, MAX_LETTERS } from "./strike";

/** The camera opens up in the dark and stops down when the sign is lit. */
const EXPOSURE_OFF = 2.2;
const EXPOSURE_ON = 0.6;
/** How far beyond the sign its light is tracked, in metres. */
const LIGHT_REACH = 1.6;
const GRAIN = 0.04;

export interface EngineOptions {
  canvas: HTMLCanvasElement;
  /** Reduced motion: no flicker, no drift, no moving grain. */
  calm: boolean;
  /** The chain was pulled. */
  onPull: () => void;
  /** The graphics context went away. */
  onLost: () => void;
}

export interface Shot {
  /** Seconds at which the sign is switched on and, optionally, off again. */
  on?: number;
  off?: number;
  /** Pointer position, each -1..1. */
  px?: number;
  py?: number;
}

function hashString(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 16777619);
  return h >>> 0;
}

export class Engine {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: Renderer;
  private readonly builder = new SignBuilder();
  private chain = new PullChain(0, 0, 10, 0.026);
  private readonly levels = new Float32Array(MAX_LETTERS);
  private readonly drawn = new Float32Array(MAX_LETTERS).fill(-1);
  private readonly adaptive: AdaptiveDpr;
  private readonly abort = new AbortController();
  private discharge: Discharge;
  private framing: Framing;
  private stage: Stage = {
    targetY: 0,
    dadoY: -0.6,
    box: [0.8, -0.4],
    anchor: [0.75, -0.46],
    cable: [0.69, -0.4, 0.6, -0.4],
  };
  private readonly cable = new Float32Array(4);
  private readonly chainOut = new Float32Array(20);
  private insets = { top: 0, bottom: 0 };
  /** How much to stop down for this sign: more glass in the frame, less exposure. */
  private stopDown = 1;
  private built: BuiltSign | null = null;
  private camera: Camera;
  private name = "";
  private gas: [number, number, number] = [1, 0.1, 0.03];
  private gasTarget: [number, number, number] = [1, 0.1, 0.03];
  private exposure = EXPOSURE_OFF;
  private pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  private clock = 0;
  private last = 0;
  private owed = 0;
  private idle = 0;
  private raf = 0;
  private dpr: number;
  private signDirty = true;
  private frozen = false;
  /** Set while the sign's panel is off screen (the home deck), so it draws nothing. */
  offstage = false;
  private grab: { id: number; x: number; y: number; at: number; pulled: boolean } | null = null;
  private touchLook: number | null = null;
  private frames = 0;

  constructor(private readonly opts: EngineOptions) {
    this.canvas = opts.canvas;
    this.renderer = new Renderer(opts.canvas);
    this.renderer.setPlate(Engine.plateLettering());
    const { width, height } = this.size();
    this.framing = frameFor(width, height);
    this.camera = cameraFor(this.framing, 0, 0, 0);
    this.dpr = initialDpr(window.devicePixelRatio || 1, width, height);
    this.adaptive = new AdaptiveDpr(this.dpr);
    this.renderer.resize(width * this.dpr, height * this.dpr, this.dpr);
    this.discharge = new Discharge(4, 1, opts.calm);
    this.hangChain();
    this.listen();
  }

  /** A chain to suit the current hardware scale, hanging at rest from the box. */
  private hangChain(): void {
    const f = this.framing;
    this.chain = new PullChain(
      this.stage.anchor[0],
      this.stage.anchor[1],
      f.chainPoints,
      LINK * f.hardware,
    );
    this.chain.onPull = () => {
      if (this.grab) this.grab.pulled = true;
      this.opts.onPull();
    };
  }

  /** What is stamped on the transformer's brass plate. */
  private static plateLettering(): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    canvas.width = 448;
    canvas.height = 176;
    const ctx = canvas.getContext("2d");
    if (!ctx) return canvas;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, 448, 176);
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '800 52px "Overpass", sans-serif';
    ctx.fillText("LAMP", 224, 50);
    ctx.font = '650 27px "Overpass", sans-serif';
    ctx.fillText("GREEN LIGHT", 224, 102);
    ctx.fillText("6 kV   30 mA   60 Hz", 224, 142);
    return canvas;
  }

  get frameCount(): number {
    return this.frames;
  }

  private size(): { width: number; height: number } {
    // Lamp: the sign fills its own panel, not the whole window.
    return {
      width: Math.max(1, this.canvas.clientWidth),
      height: Math.max(1, this.canvas.clientHeight),
    };
  }

  /** Builds the sign for a name. Resolves once it is on the wall. */
  async setName(name: string): Promise<void> {
    this.name = name;
    const { width, height } = this.size();
    const big = Math.min(width, height) * this.dpr >= 900;
    const fit = this.builder.fit(this.framing.maxWidth, this.framing.maxHeight);
    const built = await this.builder.build(name, fit, big ? 2048 : 1024);
    if (!built) return;
    this.built = built;
    const { layout } = built;
    const emRect: Rect = [
      -layout.width / 2 - LIGHT_REACH,
      -layout.height / 2 - LIGHT_REACH,
      layout.width + 2 * LIGHT_REACH,
      layout.height + 2 * LIGHT_REACH,
    ];
    this.renderer.setSign(built, emRect, big ? 768 : 512);
    const wasOn = this.discharge.isOn;
    const seed = hashString(name);
    this.discharge = new Discharge(layout.letters, seed, this.opts.calm);
    // A sign that was already lit stays lit while its name changes.
    if (wasOn) this.discharge.switchOn(this.clock - 30);
    this.stopDown = Math.min(1.15, Math.max(0.55, Math.sqrt(0.15 / Math.max(built.density, 0.02))));
    this.stage = stageFor(layout, this.framing);
    const stale =
      this.frames === 0 ||
      this.chain.count !== this.framing.chainPoints ||
      Math.abs(this.chain.segment - LINK * this.framing.hardware) > 1e-6;
    if (stale) this.hangChain();
    else this.chain.shift(this.stage.anchor[0], this.stage.anchor[1]);
    this.signDirty = true;
  }

  setGas(rgb: readonly [number, number, number], immediate = false): void {
    this.gasTarget = [rgb[0], rgb[1], rgb[2]];
    if (immediate) this.gas = [rgb[0], rgb[1], rgb[2]];
  }

  setLit(lit: boolean): void {
    if (lit) this.discharge.switchOn(this.clock);
    else this.discharge.switchOff(this.clock);
  }

  /** The button's way of pulling the chain. */
  tug(): void {
    this.chain.pull();
  }

  /** How much of the window the lettering at the top and the controls at the bottom cover. */
  setInsets(top: number, bottom: number): void {
    if (Math.abs(top - this.insets.top) < 2 && Math.abs(bottom - this.insets.bottom) < 2) return;
    this.insets = { top, bottom };
    this.resize();
  }

  resize(): void {
    const { width, height } = this.size();
    const before = this.framing;
    this.framing = frameFor(width, height, this.insets.top, this.insets.bottom);
    this.renderer.resize(width * this.dpr, height * this.dpr, this.dpr);
    if (
      Math.abs(before.maxWidth - this.framing.maxWidth) > 1e-3 ||
      Math.abs(before.maxHeight - this.framing.maxHeight) > 1e-3
    ) {
      if (this.name) void this.setName(this.name);
    } else if (this.built) {
      this.stage = stageFor(this.built.layout, this.framing);
      this.chain.shift(this.stage.anchor[0], this.stage.anchor[1]);
    }
    this.signDirty = true;
  }

  start(): void {
    this.last = performance.now();
    const tick = (now: number): void => {
      this.raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      if (this.frozen || this.offstage || document.hidden || !this.built) return;
      this.owed += dt;

      const busy = this.busy();
      if (!busy) {
        // Nothing is moving: a still sign needs no new frames in calm mode, and only a
        // film-like 24 a second otherwise, to keep the grain alive.
        if (this.opts.calm && !this.signDirty) {
          this.owed = 0;
          return;
        }
        this.idle += dt;
        if (this.idle < 1 / 24 && !this.signDirty) return;
        this.idle = 0;
      } else {
        const next = this.adaptive.sample(dt * 1000);
        if (next !== null) {
          this.dpr = next;
          const { width, height } = this.size();
          this.renderer.resize(width * next, height * next, next);
        }
      }
      this.advance(this.owed);
      this.owed = 0;
      this.draw(this.camera, this.levels, this.exposure, this.opts.calm ? 0 : this.clock);
    };
    this.raf = requestAnimationFrame(tick);
  }

  private busy(): boolean {
    const p = this.pointer;
    const moving = Math.abs(p.tx - p.x) + Math.abs(p.ty - p.y) > 0.002;
    const tinting =
      Math.abs(this.gasTarget[0] - this.gas[0]) +
        Math.abs(this.gasTarget[1] - this.gas[1]) +
        Math.abs(this.gasTarget[2] - this.gas[2]) >
      0.004;
    const target = this.discharge.isOn ? EXPOSURE_ON * this.stopDown : EXPOSURE_OFF;
    const adapting = Math.abs(target - this.exposure) > 0.01;
    return (
      moving || tinting || adapting || this.discharge.active(this.clock) || !this.chain.resting
    );
  }

  private advance(dt: number): void {
    this.clock += dt;
    const p = this.pointer;
    const ease = 1 - Math.exp(-dt * 5.5);
    p.x += (p.tx - p.x) * ease;
    p.y += (p.ty - p.y) * ease;
    const tint = 1 - Math.exp(-dt / 0.12);
    for (let i = 0; i < 3; i += 1) {
      this.gas[i] =
        (this.gas[i] as number) + ((this.gasTarget[i] as number) - (this.gas[i] as number)) * tint;
    }
    this.chain.step(dt);
    const mean = this.discharge.sample(this.clock, this.levels);
    this.exposure = this.adapt(this.exposure, mean, dt);
    // A slow sway, as if the camera were hand-held.
    const sway = this.opts.calm ? 0 : 1;
    this.camera = cameraFor(
      this.framing,
      this.stage.targetY,
      p.x + sway * 0.05 * Math.sin(this.clock * 0.23),
      p.y + sway * 0.04 * Math.sin(this.clock * 0.17 + 1.3),
    );
  }

  private adapt(exposure: number, mean: number, dt: number): number {
    const lit = Math.min(1, Math.max(0, mean));
    const target = EXPOSURE_OFF + (EXPOSURE_ON * this.stopDown - EXPOSURE_OFF) * lit;
    // Eyes and cameras shut down faster than they open up.
    const tau = target < exposure ? 0.4 : 0.9;
    return exposure + (target - exposure) * (1 - Math.exp(-dt / tau));
  }

  private draw(camera: Camera, levels: Float32Array, exposure: number, grainSeed: number): void {
    this.cable.set(this.stage.cable);
    // The shader always reads ten chain points; a shorter chain repeats its last one.
    const n = this.chain.count;
    for (let i = 0; i < 10; i += 1) {
      const j = Math.min(i, n - 1) * 2;
      this.chainOut[i * 2] = this.chain.pos[j] as number;
      this.chainOut[i * 2 + 1] = this.chain.pos[j + 1] as number;
    }
    let changed = this.signDirty;
    for (let i = 0; i < MAX_LETTERS && !changed; i += 1) {
      changed = Math.abs((levels[i] as number) - (this.drawn[i] as number)) > 2e-4;
    }
    if (changed) this.drawn.set(levels);
    this.renderer.render({
      camera,
      gas: this.gas,
      levels,
      exposure,
      chain: this.chainOut,
      anchor: [this.chain.anchorX, this.chain.anchorY],
      box: this.stage.box,
      cable: this.cable,
      dadoY: this.stage.dadoY,
      standoff: STANDOFF,
      pixel: this.framing.viewW / this.canvas.width,
      hardware: this.framing.hardware,
      lamp: 1,
      grain: GRAIN,
      grainSeed: Math.floor(grainSeed * 24),
      emissionDirty: changed,
    });
    this.signDirty = false;
    this.frames += 1;
  }

  /** Draws the frame for one instant of a scripted take, for stills, tests and video. */
  drawAt(t: number, shot: Shot = {}): void {
    if (!this.built) return;
    this.frozen = true;
    const discharge = new Discharge(
      this.built.layout.letters,
      hashString(this.name),
      this.opts.calm,
    );
    const levels = new Float32Array(MAX_LETTERS);
    let exposure = EXPOSURE_OFF;
    const on = shot.on ?? Number.POSITIVE_INFINITY;
    const off = shot.off ?? Number.POSITIVE_INFINITY;
    const step = 1 / 120;
    for (let u = 0; u <= t + 1e-9; u += step) {
      if (u >= on && !discharge.isOn && u < off) discharge.switchOn(on);
      if (u >= off && discharge.isOn) discharge.switchOff(off);
      exposure = this.adapt(exposure, discharge.sample(u, levels), step);
    }
    discharge.sample(t, levels);
    this.gas = [...this.gasTarget];
    this.chain.reset(this.stage.anchor[0], this.stage.anchor[1]);
    this.signDirty = true;
    const camera = cameraFor(this.framing, this.stage.targetY, shot.px ?? 0, shot.py ?? 0);
    this.camera = camera;
    this.draw(camera, levels, exposure, t);
  }

  /** Where the pull at the end of the chain is in the window, in CSS pixels. */
  pullPoint(): [number, number] {
    const { width, height } = this.size();
    const [nx, ny] = project(this.camera, [this.chain.handleX, this.chain.handleY, HW_Z]);
    // Undo the lens: find the screen point whose distorted position is (nx, ny).
    const tx = nx / 2;
    const ty = ny / 2;
    let cx = tx;
    let cy = ty;
    for (let i = 0; i < 5; i += 1) {
      const k = (1 + (cx * cx + cy * cy) * LENS_DISTORT) / (1 + 0.5 * LENS_DISTORT);
      cx = tx / k;
      cy = ty / k;
    }
    return [(cx + 0.5) * width, (0.5 - cy) * height];
  }

  // ---------------------------------------------------------------- pointer

  /** Where a point of the window lands on a plane in front of the wall, lens included. */
  private toWorld(clientX: number, clientY: number, z: number): [number, number] | null {
    const { width, height } = this.size();
    const box = this.canvas.getBoundingClientRect(); // Lamp: the panel, not the window
    const cx = (clientX - box.left) / width - 0.5;
    const cy = 0.5 - (clientY - box.top) / height;
    const r2 = cx * cx + cy * cy;
    const k = (1 + r2 * LENS_DISTORT) / (1 + 0.5 * LENS_DISTORT);
    return rayAtPlane(this.camera, cx * k * 2, cy * k * 2, z);
  }

  private nearHandle(clientX: number, clientY: number, reach: number): boolean {
    const w = this.toWorld(clientX, clientY, HW_Z);
    if (!w) return false;
    return Math.hypot(w[0] - this.chain.handleX, w[1] - this.chain.handleY) < reach;
  }

  private listen(): void {
    const { signal } = this.abort;
    const canvas = this.canvas;

    window.addEventListener(
      "pointermove",
      (e) => {
        const { width, height } = this.size();
        if (this.grab && e.pointerId === this.grab.id) {
          const w = this.toWorld(e.clientX, e.clientY, HW_Z);
          if (w) this.chain.drag(w[0], w[1]);
          return;
        }
        if (e.pointerType === "mouse" || e.pointerId === this.touchLook) {
          const box = canvas.getBoundingClientRect(); // Lamp: the panel, not the window
          this.pointer.tx = Math.max(-1, Math.min(1, ((e.clientX - box.left) / width) * 2 - 1));
          this.pointer.ty = Math.max(-1, Math.min(1, 1 - ((e.clientY - box.top) / height) * 2));
        }
        if (e.pointerType === "mouse") {
          canvas.style.cursor = this.nearHandle(e.clientX, e.clientY, 0.05) ? "grab" : "";
        }
      },
      { signal, passive: true },
    );

    canvas.addEventListener(
      "pointerdown",
      (e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        const reach = e.pointerType === "mouse" ? 0.05 : 0.085;
        if (this.nearHandle(e.clientX, e.clientY, reach)) {
          const w = this.toWorld(e.clientX, e.clientY, HW_Z);
          if (!w) return;
          this.grab = {
            id: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            at: performance.now(),
            pulled: false,
          };
          this.chain.grab(this.chain.handleX, this.chain.handleY);
          canvas.setPointerCapture(e.pointerId);
          canvas.style.cursor = "grabbing";
        } else if (e.pointerType !== "mouse") {
          this.touchLook = e.pointerId;
        }
      },
      { signal },
    );

    const end = (e: PointerEvent): void => {
      if (this.grab && e.pointerId === this.grab.id) {
        const g = this.grab;
        this.grab = null;
        this.chain.release();
        canvas.style.cursor = "";
        const moved = Math.hypot(e.clientX - g.x, e.clientY - g.y);
        // A tap on the pull, with no drag, tugs it for you.
        if (!g.pulled && moved < 8 && performance.now() - g.at < 400) this.chain.pull();
      }
      if (e.pointerId === this.touchLook) {
        this.touchLook = null;
        this.pointer.tx = 0;
        this.pointer.ty = 0;
      }
    };
    window.addEventListener("pointerup", end, { signal });
    window.addEventListener("pointercancel", end, { signal });
    document.addEventListener(
      "pointerleave",
      () => {
        this.pointer.tx = 0;
        this.pointer.ty = 0;
      },
      { signal },
    );

    canvas.addEventListener(
      "webglcontextlost",
      (e) => {
        e.preventDefault();
        cancelAnimationFrame(this.raf);
        this.opts.onLost();
      },
      { signal },
    );
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.abort.abort();
    this.builder.dispose();
    this.renderer.dispose();
  }
}
