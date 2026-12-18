/** Sets the name in the sign's typeface, hands the picture to the worker, and comes back
 *  with everything the renderer needs to draw it as glass tubing. */

import { TUBE_R } from "./framing";
import type { SignData } from "./gl/renderer";
import { type FitBox, layoutSign, type Measure, type SignLayout } from "./layout";
import type { SdfReply, SdfRequest } from "./sdf.worker";

const FACE = '"Tilt Neon", system-ui, sans-serif';
/** Extra space between letters, in ems: glass needs room to bend. */
const TRACKING = 0.035;
const MARGIN = 0.07;

export interface BuiltSign extends SignData {
  layout: SignLayout;
  /** Share of the sign's own rectangle that is covered by glass, roughly 0.05 to 0.3. */
  density: number;
}

export class SignBuilder {
  private readonly canvas = document.createElement("canvas");
  private readonly ctx: CanvasRenderingContext2D;
  private readonly worker: Worker;
  private readonly waiting = new Map<number, (r: SdfReply) => void>();
  private seq = 0;
  readonly capHeight: number;

  constructor() {
    const ctx = this.canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("no 2D canvas");
    this.ctx = ctx;
    this.worker = new Worker(new URL("./sdf.worker.ts", import.meta.url), { type: "module" });
    this.worker.onmessage = (e: MessageEvent<SdfReply>) => {
      const done = this.waiting.get(e.data.id);
      this.waiting.delete(e.data.id);
      done?.(e.data);
    };
    this.capHeight = this.measure("H").ascent || 0.7;
  }

  private setFont(px: number): void {
    this.ctx.font = `400 ${px}px ${FACE}`;
    this.ctx.letterSpacing = `${TRACKING * px}px`;
    this.ctx.textBaseline = "alphabetic";
  }

  readonly measure: Measure = (text) => {
    this.setFont(200);
    const m = this.ctx.measureText(text);
    return {
      width: m.width / 200,
      ascent: m.actualBoundingBoxAscent / 200,
      descent: Math.max(0, m.actualBoundingBoxDescent) / 200,
    };
  };

  /** How a name should be fitted into a space of the given size. */
  fit(maxWidth: number, maxHeight: number): FitBox {
    return {
      maxWidth,
      maxHeight,
      maxEm: 0.42 / this.capHeight,
      lineAdvance: this.capHeight + 0.36,
      maxLines: 3,
    };
  }

  /** Resolves to null when a newer request has overtaken this one. */
  async build(text: string, fit: FitBox, maxTexture: number): Promise<BuiltSign | null> {
    this.seq += 1;
    const id = this.seq;
    const layout = layoutSign(text, this.measure, fit);
    const rectW = layout.width + 2 * MARGIN;
    const rectH = layout.height + 2 * MARGIN;
    const left = -rectW / 2;
    const top = rectH / 2;
    const ppm = Math.min(maxTexture / rectW, maxTexture / rectH, 1500);
    const width = Math.max(8, Math.ceil(rectW * ppm));
    const height = Math.max(8, Math.ceil(rectH * ppm));

    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx.clearRect(0, 0, width, height);
    this.setFont(layout.em * ppm);
    this.ctx.fillStyle = "#fff";
    for (const line of layout.lines) {
      this.ctx.fillText(line.text, (line.x - left) * ppm, (top - line.baseline) * ppm);
    }
    const rgba = this.ctx.getImageData(0, 0, width, height).data;
    const alpha = new Uint8Array(width * height);
    let ink = 0;
    for (let i = 0; i < alpha.length; i += 1) {
      alpha[i] = rgba[i * 4 + 3] as number;
      if ((alpha[i] as number) > 127) ink += 1;
    }

    // A row belongs to the next line once it is past the midpoint between two lines.
    const cap = this.capHeight * layout.em;
    const splits: number[] = [];
    for (let i = 0; i < layout.lines.length - 1; i += 1) {
      const above = (layout.lines[i] as SignLayout["lines"][number]).baseline;
      const below = (layout.lines[i + 1] as SignLayout["lines"][number]).baseline + cap;
      splits.push((top - (above + below) / 2) * ppm);
    }
    const request: SdfRequest = {
      id,
      width,
      height,
      alpha,
      ppm,
      splits,
      bands: layout.lines.map((l) => l.bands.map((x) => (x - left) * ppm)),
      firsts: layout.lines.map((l) => l.first),
    };
    const reply = await new Promise<SdfReply>((resolve) => {
      this.waiting.set(id, resolve);
      this.worker.postMessage(request, [alpha.buffer]);
    });
    if (id !== this.seq) return null;

    const tubeR = Math.min(TUBE_R, reply.half * 0.94);
    const inkArea = ink / (ppm * ppm);
    const density =
      (inkArea * (tubeR / Math.max(reply.half, 1e-6))) / (layout.width * layout.height);
    return {
      layout,
      density,
      data: reply.data,
      width,
      height,
      rect: [left, top, rectW, rectH],
      // The glass can never be fatter than the stroke it follows.
      tubeR,
      texel: 1 / ppm,
    };
  }

  dispose(): void {
    this.worker.terminate();
  }
}
