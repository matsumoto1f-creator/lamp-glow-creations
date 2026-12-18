/** Draws one frame: the sign's light, blurred copies of it, the wall and hardware lit by
 *  those, a bloom, and finally the lens. Throws if the device cannot do it, so the page can
 *  fall back to the plain-CSS sign. */

import type { Camera } from "../camera";
import {
  compile,
  createTarget,
  createTexture,
  destroyTarget,
  Program,
  type Target,
} from "./glutil";
import blurDownSrc from "./shaders/blur_down.frag?raw";
import blurUpSrc from "./shaders/blur_up.frag?raw";
import emissionSrc from "./shaders/emission.frag?raw";
import finalSrc from "./shaders/final.frag?raw";
import vertexSrc from "./shaders/fullscreen.vert?raw";
import sceneSrc from "./shaders/scene.frag?raw";

export type Rect = readonly [number, number, number, number];

/** Strength of the barrel distortion in the lens pass. Pointer maths must use the same value. */
export const LENS_DISTORT = 0.045;

export interface SignData {
  /** Two floats per pixel: distance from the tube's middle in metres, and the letter index. */
  data: Float32Array;
  width: number;
  height: number;
  /** left, top, width, height in metres. */
  rect: Rect;
  tubeR: number;
  texel: number;
}

export interface FrameInput {
  camera: Camera;
  gas: readonly [number, number, number];
  levels: Float32Array;
  exposure: number;
  chain: Float32Array;
  anchor: readonly [number, number];
  box: readonly [number, number];
  /** Two ends of the cable: x, y, x, y. */
  cable: Float32Array;
  dadoY: number;
  standoff: number;
  /** Size of one screen pixel on the wall, in metres. */
  pixel: number;
  /** Scale of the transformer, cable and chain. */
  hardware: number;
  lamp: number;
  grain: number;
  grainSeed: number;
  /** Redo the sign's light this frame (a letter changed brightness, or the sign changed). */
  emissionDirty: boolean;
}

const EMISSION_LEVELS = 9;
/** How much each ever-softer copy of the sign's light adds to the wall's wash. */
const WASH_WEIGHTS = [0, 0.16, 0.3, 0.52, 0.8, 1.0, 1.1, 1.15, 1.2];
const BLOOM_LEVELS = 6;

export class Renderer {
  readonly gl: WebGL2RenderingContext;
  private readonly vertex: WebGLShader;
  private readonly pEmission: Program;
  private readonly pDown: Program;
  private readonly pUp: Program;
  private readonly pScene: Program;
  private readonly pFinal: Program;
  private readonly vao: WebGLVertexArrayObject;
  private readonly sdfTex: WebGLTexture;
  private readonly plateTex: WebGLTexture;
  private emission: Target[] = [];
  private glow: Target[] = [];
  private scene: Target | null = null;
  private down: Target[] = [];
  private up: Target[] = [];
  private sign: { rect: Rect; tubeR: number; texel: number } | null = null;
  private emRect: Rect = [0, 0, 1, 1];
  private grainSize = 1.5;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    });
    if (!gl) throw new Error("WebGL2 is not available");
    if (
      !gl.getExtension("EXT_color_buffer_float") &&
      !gl.getExtension("EXT_color_buffer_half_float")
    ) {
      throw new Error("this device cannot draw into float textures");
    }
    this.gl = gl;
    this.vertex = compile(gl, gl.VERTEX_SHADER, vertexSrc);
    this.pEmission = new Program(gl, this.vertex, emissionSrc);
    this.pDown = new Program(gl, this.vertex, blurDownSrc);
    this.pUp = new Program(gl, this.vertex, blurUpSrc);
    this.pScene = new Program(gl, this.vertex, sceneSrc);
    this.pFinal = new Program(gl, this.vertex, finalSrc);
    const vao = gl.createVertexArray();
    if (!vao) throw new Error("could not create a vertex array");
    this.vao = vao;
    this.sdfTex = createTexture(gl);
    this.plateTex = createTexture(gl);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
  }

  /** Sets the drawing size in device pixels. */
  resize(width: number, height: number, dpr: number): void {
    const gl = this.gl;
    const w = Math.max(2, Math.round(width));
    const h = Math.max(2, Math.round(height));
    if (this.scene && this.scene.width === w && this.scene.height === h) return;
    this.canvas.width = w;
    this.canvas.height = h;
    this.grainSize = Math.max(1, dpr * 0.62);
    for (const t of [...this.down, ...this.up]) destroyTarget(gl, t);
    if (this.scene) destroyTarget(gl, this.scene);
    this.scene = createTarget(gl, w, h);
    this.down = [];
    this.up = [];
    let lw = w;
    let lh = h;
    for (let i = 0; i < BLOOM_LEVELS; i += 1) {
      lw = Math.max(2, lw >> 1);
      lh = Math.max(2, lh >> 1);
      this.down.push(createTarget(gl, lw, lh));
      if (i < BLOOM_LEVELS - 1) this.up.push(createTarget(gl, lw, lh));
    }
  }

  /** The lettering on the transformer's rating plate: white on black, any size. */
  setPlate(source: TexImageSource): void {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.plateTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  /** Loads a new sign and the area around it that its light can reach. */
  setSign(sign: SignData, emRect: Rect, emissionSize: number): void {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.sdfTex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RG16F,
      sign.width,
      sign.height,
      0,
      gl.RG,
      gl.FLOAT,
      sign.data,
    );
    this.sign = { rect: sign.rect, tubeR: sign.tubeR, texel: sign.texel };
    this.emRect = emRect;

    const aspect = emRect[2] / emRect[3];
    let w = aspect >= 1 ? emissionSize : Math.round(emissionSize * aspect);
    let h = aspect >= 1 ? Math.round(emissionSize / aspect) : emissionSize;
    const first = this.emission[0];
    if (first && first.width === w && first.height === h) return;
    for (const t of [...this.emission, ...this.glow]) destroyTarget(gl, t);
    this.emission = [];
    this.glow = [];
    for (let i = 0; i < EMISSION_LEVELS; i += 1) {
      this.emission.push(createTarget(gl, Math.max(2, w), Math.max(2, h), true));
      // glow[i - 1] is the built-up wash at the size of emission level i, for i = 1 .. n - 2.
      if (i >= 1 && i <= EMISSION_LEVELS - 2) {
        this.glow.push(createTarget(gl, Math.max(2, w), Math.max(2, h), true));
      }
      w >>= 1;
      h >>= 1;
    }
  }

  private draw(target: Target | null): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
    gl.viewport(
      0,
      0,
      target ? target.width : this.canvas.width,
      target ? target.height : this.canvas.height,
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private blurDown(src: Target, dst: Target, threshold: number): void {
    this.pDown.use();
    this.pDown.tex("uTex", 0, src.tex);
    this.pDown.v2("uTexel", 1 / src.width, 1 / src.height);
    this.pDown.f("uThreshold", threshold);
    this.draw(dst);
  }

  render(f: FrameInput): void {
    const gl = this.gl;
    const sign = this.sign;
    const scene = this.scene;
    if (!sign || !scene || this.emission.length === 0 || this.glow.length === 0) return;
    gl.bindVertexArray(this.vao);
    const em = this.emission as [Target, ...Target[]];

    if (f.emissionDirty) {
      this.pEmission.use();
      this.pEmission.tex("uSdf", 0, this.sdfTex);
      this.pEmission.v4("uSdfRect", sign.rect);
      this.pEmission.v4("uEmRect", this.emRect);
      this.pEmission.f("uTubeR", sign.tubeR);
      this.pEmission.f("uSoft", (this.emRect[2] / em[0].width) * 0.6);
      gl.uniform1fv(this.pEmission.loc("uLevels[0]"), f.levels);
      this.draw(em[0]);
      for (let i = 1; i < em.length; i += 1) this.blurDown(em[i - 1] as Target, em[i] as Target, 0);
      // Build the wash back up from the softest copy, adding each sharper one on the way.
      this.pUp.use();
      const lastLevel = em.length - 1;
      for (let i = lastLevel - 1; i >= 1; i -= 1) {
        const deepest = i === lastLevel - 1;
        const src = deepest ? (em[lastLevel] as Target) : (this.glow[i] as Target);
        this.pUp.tex("uTex", 0, src.tex);
        this.pUp.tex("uAdd", 1, (em[i] as Target).tex);
        this.pUp.v2("uTexel", 1 / src.width, 1 / src.height);
        this.pUp.f("uTexGain", deepest ? (WASH_WEIGHTS[lastLevel] as number) : 1);
        this.pUp.f("uAddGain", WASH_WEIGHTS[i] as number);
        this.draw(this.glow[i - 1] as Target);
      }
    }

    const p = this.pScene;
    p.use();
    p.v3("uCamPos", f.camera.pos);
    p.v3("uCamRight", f.camera.right);
    p.v3("uCamUp", f.camera.up);
    p.v3("uCamFwd", f.camera.fwd);
    p.v2("uTan", f.camera.tanX, f.camera.tanY);
    p.tex("uSdf", 0, this.sdfTex);
    p.v4("uSdfRect", sign.rect);
    p.f("uSdfTexel", sign.texel);
    p.tex("uE0", 1, em[0].tex);
    p.tex("uE1", 2, (em[1] as Target).tex);
    p.tex("uGlow", 3, (this.glow[0] as Target).tex);
    p.v4("uEmRect", this.emRect);
    p.v3("uGas", f.gas);
    gl.uniform1fv(p.loc("uLevels[0]"), f.levels);
    p.f("uTubeR", sign.tubeR);
    p.f("uStandoff", f.standoff);
    p.f("uDadoY", f.dadoY);
    p.v2("uBox", f.box[0], f.box[1]);
    p.v2("uAnchor", f.anchor[0], f.anchor[1]);
    gl.uniform2fv(p.loc("uChain[0]"), f.chain);
    gl.uniform2fv(p.loc("uCable[0]"), f.cable);
    p.f("uLamp", f.lamp);
    p.f("uPixel", f.pixel);
    p.f("uRange", 1);
    p.f("uHw", f.hardware);
    p.tex("uPlate", 4, this.plateTex);
    this.draw(scene);

    // Bloom: keep what is brighter than white, shrink it step by step, then build it back up.
    const down = this.down;
    const up = this.up;
    this.blurDown(scene, down[0] as Target, 1.0);
    for (let i = 1; i < down.length; i += 1)
      this.blurDown(down[i - 1] as Target, down[i] as Target, 0);
    this.pUp.use();
    for (let i = up.length - 1; i >= 0; i -= 1) {
      const src = i === up.length - 1 ? (down[i + 1] as Target) : (up[i + 1] as Target);
      this.pUp.tex("uTex", 0, src.tex);
      this.pUp.tex("uAdd", 1, (down[i] as Target).tex);
      this.pUp.v2("uTexel", 1 / src.width, 1 / src.height);
      this.pUp.f("uTexGain", 1);
      this.pUp.f("uAddGain", 1);
      this.draw(up[i] as Target);
    }

    const q = this.pFinal;
    q.use();
    q.tex("uScene", 0, scene.tex);
    q.tex("uBloom", 1, (up[0] as Target).tex);
    q.tex("uWide", 2, (up[Math.min(3, up.length - 1)] as Target).tex);
    q.v2("uRes", this.canvas.width, this.canvas.height);
    q.f("uExposure", f.exposure);
    q.f("uBloomGain", 0.06);
    q.f("uHalation", 0.09);
    q.f("uGrain", f.grain);
    q.f("uGrainSeed", f.grainSeed);
    q.f("uGrainSize", this.grainSize);
    q.f("uRange", 1);
    q.f("uDistort", LENS_DISTORT);
    this.draw(null);
  }

  dispose(): void {
    const gl = this.gl;
    for (const t of [...this.emission, ...this.glow, ...this.down, ...this.up])
      destroyTarget(gl, t);
    if (this.scene) destroyTarget(gl, this.scene);
    gl.deleteTexture(this.sdfTex);
    gl.deleteTexture(this.plateTex);
    gl.deleteVertexArray(this.vao);
    for (const p of [this.pEmission, this.pDown, this.pUp, this.pScene, this.pFinal]) p.dispose();
    gl.deleteShader(this.vertex);
  }
}
