/** Decides how much wall the window shows and where things hang on it. World units are
 *  metres; the sign's centre is the origin, and the camera is aimed so that the sign and its
 *  hardware sit in the clear band between the lettering at the top and the controls below. */

import { type Camera, lookAt } from "./camera";
import type { SignLayout } from "./layout";

export const FOV_Y = (30 * Math.PI) / 180;
/** Tube radius, how far the tubes stand off the wall, and how far the hardware does. */
export const TUBE_R = 0.0085;
export const STANDOFF = 0.06;
export const HW_Z = 0.05;
/** Length of one chain link at hardware scale 1. */
export const LINK = 0.036;

export interface Framing {
  aspect: number;
  portrait: boolean;
  /** Width and height of wall visible at the wall's depth. */
  viewW: number;
  viewH: number;
  dist: number;
  /** Top and bottom of the clear band, in metres above the middle of the screen. */
  zoneTop: number;
  zoneBottom: number;
  /** Largest sign that fits comfortably. */
  maxWidth: number;
  maxHeight: number;
  /** Scale of the transformer and chain. */
  hardware: number;
  chainPoints: number;
}

/** Height taken by the transformer, the chain and its pull when they hang under the sign. */
function blockHeight(k: number, points: number): number {
  return (0.144 + (points - 1) * LINK + 0.06 + 0.05) * k;
}

export function frameFor(
  cssWidth: number,
  cssHeight: number,
  insetTop = 0,
  insetBottom = 0,
): Framing {
  const height = Math.max(1, cssHeight);
  const aspect = Math.max(0.3, cssWidth / height);
  const portrait = aspect < 0.85;
  // A phone held upright shows about 1.25 m of wall; a wide screen about 3 m.
  const t = (aspect - 0.46) / (1.78 - 0.46);
  const viewW = Math.min(3.5, Math.max(1.2, 1.25 + t * (3.0 - 1.25)));
  const viewH = viewW / aspect;
  const dist = viewH / (2 * Math.tan(FOV_Y / 2));
  const zoneTop = (0.5 - Math.min(insetTop, height * 0.4) / height) * viewH;
  const zoneBottom = (Math.min(insetBottom, height * 0.5) / height - 0.5) * viewH;
  const zoneH = zoneTop - zoneBottom;
  // The transformer keeps its true size everywhere; a bigger one rivals the name on a phone.
  const hardware = 1;
  const chainPoints = portrait ? 6 : 9;
  const maxWidth = (portrait ? 0.86 : 0.6) * viewW;
  const maxHeight = portrait
    ? Math.max(0.18, Math.min(0.36 * viewH, zoneH - blockHeight(hardware, chainPoints) - 0.16))
    : Math.max(0.18, Math.min(0.4 * viewH, zoneH * 0.62));
  return {
    aspect,
    portrait,
    viewW,
    viewH,
    dist,
    zoneTop,
    zoneBottom,
    maxWidth,
    maxHeight,
    hardware,
    chainPoints,
  };
}

export interface Stage {
  /** Height on the wall that the camera looks at. */
  targetY: number;
  /** Top of the dado, the darker band of tiles along the bottom. */
  dadoY: number;
  box: [number, number];
  anchor: [number, number];
  /** The two ends of the cable from the transformer to the sign: x, y, x, y. */
  cable: [number, number, number, number];
}

/** Where everything goes for a given sign. The transformer hangs beside the sign when the
 *  wall is wide enough, so its chain is in the light; under the sign otherwise. */
export function stageFor(layout: SignLayout, f: Framing): Stage {
  const k = f.hardware;
  const right = layout.width / 2;
  const bottom = -layout.height / 2;
  const chain = (f.chainPoints - 1) * LINK * k;
  const beside = right + 0.5 * k < f.viewW / 2;

  if (beside) {
    const centre = (f.zoneTop + f.zoneBottom) / 2 + 0.025 * f.viewH;
    const targetY = -centre;
    const floor = targetY + f.zoneBottom;
    const x = right + 0.29 * k;
    // Low enough to look hung from the sign, high enough that the pull clears the controls.
    const y = Math.max(Math.min(bottom + 0.12, 0.03), floor + chain + 0.18 * k);
    return {
      targetY,
      dadoY: Math.min(targetY - 0.275 * f.viewH, bottom - 0.14),
      box: [x, y],
      anchor: [x, y - 0.072 * k],
      cable: [x - 0.135 * k, y, right + 0.045, y],
    };
  }

  const block = blockHeight(k, f.chainPoints);
  const group = layout.height + 0.09 + block;
  const free = f.zoneTop - f.zoneBottom - group;
  const groupTop = f.zoneTop - Math.max(0.02 * f.viewH, free * 0.56);
  const targetY = -(groupTop - layout.height / 2);
  const x = Math.max(0, Math.min(right - 0.135 * k, f.viewW / 2 - 0.135 * k - 0.05));
  const y = bottom - 0.09 - 0.072 * k;
  return {
    targetY,
    dadoY: Math.min(targetY + f.zoneBottom + 0.035 * f.viewH, y - 0.072 * k - 0.04),
    box: [x, y],
    anchor: [x - 0.06 * k, y - 0.072 * k],
    cable: [x + 0.07 * k, y + 0.072 * k, x + 0.07 * k, bottom - 0.04],
  };
}

/** The camera for a pointer position in -1..1. It always looks at the same spot on the wall. */
export function cameraFor(f: Framing, targetY: number, px: number, py: number): Camera {
  return lookAt(
    [px * 0.14 * f.viewW, targetY + py * 0.05 * f.viewH, f.dist],
    [0, targetY, 0],
    f.aspect,
    FOV_Y,
  );
}
