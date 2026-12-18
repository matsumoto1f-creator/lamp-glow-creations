/** Turns a rasterised word into a field of distances from the middle of each stroke.
 *  The renderer uses that field to draw a glass tube of constant diameter along every letter,
 *  whatever the size of the lettering.
 *
 *  Distance transform after Felzenszwalb & Huttenlocher, "Distance Transforms of Sampled
 *  Functions" (2012), with anti-aliased edges handled as sub-pixel offsets. */

const INF = 1e20;

/** One-dimensional squared distance transform, in place, over a row or a column. */
function edt1d(
  grid: Float32Array,
  offset: number,
  stride: number,
  length: number,
  f: Float32Array,
  v: Int32Array,
  z: Float32Array,
): void {
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  f[0] = grid[offset] as number;

  let k = 0;
  for (let q = 1; q < length; q += 1) {
    f[q] = grid[offset + q * stride] as number;
    const q2 = q * q;
    let s = 0;
    // Drop every parabola that the new one hides, then add the new one.
    for (;;) {
      const r = v[k] as number;
      s = ((f[q] as number) - (f[r] as number) + q2 - r * r) / (q - r) / 2;
      if (k > 0 && s <= (z[k] as number)) k -= 1;
      else break;
    }
    k += 1;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }

  for (let q = 0, k = 0; q < length; q += 1) {
    while ((z[k + 1] as number) < q) k += 1;
    const r = v[k] as number;
    const qr = q - r;
    grid[offset + q * stride] = (f[r] as number) + qr * qr;
  }
}

/** Two-dimensional squared distance transform, in place. */
export function edt2d(grid: Float32Array, width: number, height: number): void {
  const size = Math.max(width, height);
  const f = new Float32Array(size);
  const z = new Float32Array(size + 1);
  const v = new Int32Array(size);
  for (let x = 0; x < width; x += 1) edt1d(grid, x, width, height, f, v, z);
  for (let y = 0; y < height; y += 1) edt1d(grid, y * width, 1, width, f, v, z);
}

/** Signed distance to the outline of the shape in `alpha` (0..255), in pixels.
 *  Positive inside the shape, negative outside. */
export function signedDistance(
  alpha: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
): Float32Array {
  const n = width * height;
  const outer = new Float32Array(n);
  const inner = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const a = (alpha[i] as number) / 255;
    if (a >= 1) {
      outer[i] = 0;
      inner[i] = INF;
    } else if (a <= 0) {
      outer[i] = INF;
      inner[i] = 0;
    } else {
      const d = 0.5 - a;
      outer[i] = d > 0 ? d * d : 0;
      inner[i] = d < 0 ? d * d : 0;
    }
  }
  edt2d(outer, width, height);
  edt2d(inner, width, height);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    out[i] = Math.sqrt(inner[i] as number) - Math.sqrt(outer[i] as number);
  }
  return out;
}

/** Half the stroke width of a single-line typeface, read off the ridge of the distance field.
 *  A low percentile is used so that the thinnest strokes still reach the middle of the tube. */
export function ridgeHalfWidth(
  sd: Float32Array,
  width: number,
  height: number,
  percentile = 0.2,
): number {
  const ridge: number[] = [];
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const d = sd[i] as number;
      if (d < 1.2) continue;
      if (
        d >= (sd[i - 1] as number) &&
        d >= (sd[i + 1] as number) &&
        d >= (sd[i - width] as number) &&
        d >= (sd[i + width] as number) &&
        d >= (sd[i - width - 1] as number) &&
        d >= (sd[i - width + 1] as number) &&
        d >= (sd[i + width - 1] as number) &&
        d >= (sd[i + width + 1] as number)
      ) {
        ridge.push(d);
      }
    }
  }
  if (ridge.length === 0) return 1;
  ridge.sort((a, b) => a - b);
  return ridge[Math.min(ridge.length - 1, Math.floor(ridge.length * percentile))] as number;
}

export interface CenterlineField {
  /** Distance from the middle of the nearest stroke, in pixels (0 on the centreline). */
  dist: Float32Array;
  /** Half stroke width that was used, in pixels. */
  half: number;
}

export function centerlineField(
  alpha: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
): CenterlineField {
  const sd = signedDistance(alpha, width, height);
  const half = ridgeHalfWidth(sd, width, height);
  const n = width * height;

  // The middle of a stroke is where the distance field stops climbing: its slope, which is 1
  // everywhere else inside the shape, falls away. Mark that ridge, then measure from it.
  const grid = new Float32Array(n).fill(INF);
  // Only the full-width middle of a stroke counts: that prunes spurs into sharp corners.
  const minDepth = Math.max(1, half * 0.8);
  let found = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      if ((sd[i] as number) < minDepth) continue;
      const gx = ((sd[i + 1] as number) - (sd[i - 1] as number)) / 2;
      const gy = ((sd[i + width] as number) - (sd[i - width] as number)) / 2;
      if (gx * gx + gy * gy < 0.5) {
        grid[i] = 0;
        found += 1;
      }
    }
  }

  const dist = new Float32Array(n);
  if (found === 0) {
    for (let i = 0; i < n; i += 1) dist[i] = Math.max(0, half - (sd[i] as number));
    return { dist, half };
  }
  edt2d(grid, width, height);
  // The marked ridge is itself about a pixel and a half wide.
  for (let i = 0; i < n; i += 1) dist[i] = Math.max(0, Math.sqrt(grid[i] as number) - 0.7);
  return { dist, half };
}
