/** Off the main thread: turn the rasterised name into the tube field the renderer needs. */

import { centerlineField } from "./edt";

export interface SdfRequest {
  id: number;
  width: number;
  height: number;
  alpha: Uint8Array;
  /** Pixels per metre of the raster. */
  ppm: number;
  /** Row at which each next line of text begins (ascending). */
  splits: number[];
  /** For each line, the x pixel of every letter boundary. */
  bands: number[][];
  /** For each line, the index of its first letter. */
  firsts: number[];
}

export interface SdfReply {
  id: number;
  width: number;
  height: number;
  /** distance (m), letter index, distance, letter index, ... */
  data: Float32Array;
  /** Half the stroke width of the typeface at this size, in metres. */
  half: number;
}

interface WorkerScope {
  onmessage: ((e: MessageEvent<SdfRequest>) => void) | null;
  postMessage(message: SdfReply, transfer: Transferable[]): void;
}

const scope = self as unknown as WorkerScope;

scope.onmessage = (e) => {
  const { id, width, height, alpha, ppm, splits, bands, firsts } = e.data;
  const { dist, half } = centerlineField(alpha, width, height);
  const data = new Float32Array(width * height * 2);
  let line = 0;
  for (let y = 0; y < height; y += 1) {
    while (line < splits.length && y >= (splits[line] as number)) line += 1;
    const edges = bands[line] ?? [0, width];
    const first = firsts[line] ?? 0;
    const last = edges.length - 2;
    let k = 0;
    for (let x = 0; x < width; x += 1) {
      while (k < last && x >= (edges[k + 1] as number)) k += 1;
      const i = y * width + x;
      data[i * 2] = (dist[i] as number) / ppm;
      data[i * 2 + 1] = first + k;
    }
  }
  scope.postMessage({ id, width, height, data, half: half / ppm }, [data.buffer]);
};
