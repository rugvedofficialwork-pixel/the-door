/**
 * A small WebGL canvas that draws one fragment shader over its whole area, for the branches' visuals (the flame, the
 * portal above). It is drawn onto the 2D overlay with drawImage. Throws if WebGL or the shader is not available, so
 * the caller can fall back to plain drawing.
 */
const VERT = `attribute vec2 a; varying vec2 uv; void main(){ uv = a * 0.5 + 0.5; gl_Position = vec4(a, 0.0, 1.0); }`;

/** Shared value noise and fbm for the shaders (prepend to a fragment shader). */
export const NOISE = `
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
`;

export class ShaderCanvas {
  readonly canvas = document.createElement('canvas');
  private gl: WebGLRenderingContext;
  private u = new Map<string, WebGLUniformLocation | null>();
  private prog: WebGLProgram;
  private tex: WebGLTexture | null = null;

  constructor(frag: string, width: number, height: number) {
    this.canvas.width = width; this.canvas.height = height;
    const gl = this.canvas.getContext('webgl', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
    if (!gl) throw new Error('no webgl');
    this.gl = gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
    gl.useProgram(prog);
    this.prog = prog;
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, width, height);
  }

  /**
   * Hand the shader a picture as the sampler `tex` (the camera's video, for the lake's reflection). Uploaded each
   * call; false if the picture is not ready (the shader then sees black).
   */
  texture(src: HTMLVideoElement | HTMLCanvasElement): boolean {
    const gl = this.gl;
    if (src instanceof HTMLVideoElement && src.readyState < 2) return false;
    if (!this.tex) {
      this.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src); } catch { return false; }
    return true;
  }

  /** Draw with these uniforms (floats, or float arrays for uniform arrays); returns the canvas to drawImage. */
  render(uniforms: Record<string, number | Float32Array>): HTMLCanvasElement {
    const gl = this.gl;
    for (const [k, v] of Object.entries(uniforms)) {
      if (!this.u.has(k)) this.u.set(k, gl.getUniformLocation(this.prog, k) ?? gl.getUniformLocation(this.prog, `${k}[0]`)); // a single vec3 or an array of them
      const loc = this.u.get(k)!;
      if (typeof v === 'number') gl.uniform1f(loc, v); else gl.uniform3fv(loc, v);
    }
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return this.canvas;
  }
}

/** Make one lazily, or null if WebGL is not there (then the caller draws plainly). */
export function lazyShader(frag: string, width: number, height: number): () => ShaderCanvas | null {
  let s: ShaderCanvas | null | undefined;
  return () => {
    if (s === undefined) { try { s = new ShaderCanvas(frag, width, height); } catch (e) { console.warn('shader', e); s = null; } }
    return s;
  };
}
