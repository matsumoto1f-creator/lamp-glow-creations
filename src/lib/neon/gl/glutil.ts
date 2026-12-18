/** Small helpers around WebGL2: compile, link, and make textures we can draw into. */

export function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("could not create a shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? "unknown error";
    gl.deleteShader(shader);
    throw new Error(`shader did not compile: ${log}`);
  }
  return shader;
}

export class Program {
  readonly handle: WebGLProgram;
  private readonly locations = new Map<string, WebGLUniformLocation | null>();

  constructor(
    private readonly gl: WebGL2RenderingContext,
    vertex: WebGLShader,
    fragmentSource: string,
  ) {
    const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
    const handle = gl.createProgram();
    if (!handle) throw new Error("could not create a program");
    gl.attachShader(handle, vertex);
    gl.attachShader(handle, fragment);
    gl.linkProgram(handle);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(handle) ?? "unknown error";
      gl.deleteProgram(handle);
      throw new Error(`program did not link: ${log}`);
    }
    this.handle = handle;
  }

  use(): void {
    this.gl.useProgram(this.handle);
  }

  loc(name: string): WebGLUniformLocation | null {
    let l = this.locations.get(name);
    if (l === undefined) {
      l = this.gl.getUniformLocation(this.handle, name);
      this.locations.set(name, l);
    }
    return l;
  }

  f(name: string, x: number): void {
    this.gl.uniform1f(this.loc(name), x);
  }

  v2(name: string, x: number, y: number): void {
    this.gl.uniform2f(this.loc(name), x, y);
  }

  v3(name: string, v: readonly [number, number, number]): void {
    this.gl.uniform3f(this.loc(name), v[0], v[1], v[2]);
  }

  v4(name: string, v: readonly [number, number, number, number]): void {
    this.gl.uniform4f(this.loc(name), v[0], v[1], v[2], v[3]);
  }

  /** Binds a texture to a unit and points the sampler at it. */
  tex(name: string, unit: number, texture: WebGLTexture): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(this.loc(name), unit);
  }

  dispose(): void {
    this.gl.deleteProgram(this.handle);
  }
}

export interface Target {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  width: number;
  height: number;
}

export function createTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const tex = gl.createTexture();
  if (!tex) throw new Error("could not create a texture");
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

/** A half-float texture with a framebuffer around it. `single` keeps one channel only. */
export function createTarget(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  single = false,
): Target {
  const tex = createTexture(gl);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    single ? gl.R16F : gl.RGBA16F,
    width,
    height,
    0,
    single ? gl.RED : gl.RGBA,
    gl.HALF_FLOAT,
    null,
  );
  const fbo = gl.createFramebuffer();
  if (!fbo) throw new Error("could not create a framebuffer");
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(tex);
    throw new Error("this device cannot draw into float textures");
  }
  return { fbo, tex, width, height };
}

export function destroyTarget(gl: WebGL2RenderingContext, t: Target): void {
  gl.deleteFramebuffer(t.fbo);
  gl.deleteTexture(t.tex);
}
