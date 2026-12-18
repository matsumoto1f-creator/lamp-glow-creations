/** The camera stands in front of the wall and looks at a point on it. The same maths runs in
 *  the shader (to cast a ray for each pixel) and here (to find what the pointer is over). */

export type Vec3 = [number, number, number];

export interface Camera {
  pos: Vec3;
  right: Vec3;
  up: Vec3;
  fwd: Vec3;
  /** Tangent of half the horizontal and vertical field of view. */
  tanX: number;
  tanY: number;
}

function normalize(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function lookAt(pos: Vec3, target: Vec3, aspect: number, fovY: number): Camera {
  const fwd = normalize([target[0] - pos[0], target[1] - pos[1], target[2] - pos[2]]);
  const right = normalize(cross(fwd, [0, 1, 0]));
  const up = cross(right, fwd);
  const tanY = Math.tan(fovY / 2);
  return { pos, right, up, fwd, tanX: tanY * aspect, tanY };
}

/** Where the ray through screen point (nx, ny), each in -1..1, meets the plane at depth z. */
export function rayAtPlane(
  cam: Camera,
  nx: number,
  ny: number,
  z: number,
): [number, number] | null {
  const dx = cam.fwd[0] + cam.right[0] * nx * cam.tanX + cam.up[0] * ny * cam.tanY;
  const dy = cam.fwd[1] + cam.right[1] * nx * cam.tanX + cam.up[1] * ny * cam.tanY;
  const dz = cam.fwd[2] + cam.right[2] * nx * cam.tanX + cam.up[2] * ny * cam.tanY;
  if (dz > -1e-6) return null;
  const t = (z - cam.pos[2]) / dz;
  return [cam.pos[0] + dx * t, cam.pos[1] + dy * t];
}

/** Screen position (-1..1) of a point in the world. */
export function project(cam: Camera, p: Vec3): [number, number] {
  const rel: Vec3 = [p[0] - cam.pos[0], p[1] - cam.pos[1], p[2] - cam.pos[2]];
  const depth = dot(rel, cam.fwd);
  return [dot(rel, cam.right) / (depth * cam.tanX), dot(rel, cam.up) / (depth * cam.tanY)];
}
