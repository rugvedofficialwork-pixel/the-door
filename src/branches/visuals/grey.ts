/**
 * The grey shape in the Portals' trial, for the people watching: a dark, slowly churning cloud of smoke at chest
 * height, with a faint cool edge so it reads against a dark picture. It walks in from one side to stand in front of
 * you, follows your hand while you hold it, settles at your side when you let it go there (a little smaller, out of
 * the way), drifts back in front if moved too fast, and fades at the end. A WebGL shader; a plain soft cloud without it.
 */
import { lazyShader, NOISE, type ShaderCanvas } from './shader';

const SMOKE = `precision mediump float;
varying vec2 uv;
uniform float t; uniform float seed; uniform float life;
${NOISE}
void main(){
  vec2 p = (uv - 0.5) * 2.0;
  vec2 q = p * 1.5 + vec2(seed, -t * 0.1);
  float n = fbm(q + vec2(fbm(q * 1.3 + t * 0.07 + seed), fbm(q * 1.1 - t * 0.05)));
  float r = length(p * vec2(1.0, 0.85));
  float dens = smoothstep(0.95, 0.25, r + (n - 0.5) * 0.8) * life;
  // dark at the heart, a faint cool grey where it thins at the edge
  float rim = smoothstep(0.05, 0.4, dens) * (1.0 - smoothstep(0.4, 0.85, dens));
  vec3 col = mix(vec3(0.07, 0.075, 0.09), vec3(0.62, 0.66, 0.72), rim * 0.6 + (n - 0.5) * 0.2);
  float a = dens * 0.85;
  gl_FragColor = vec4(col * a, a);
}`;
const smokeGL = lazyShader(SMOKE, 160, 200);

export class GreyShape {
  /** Where it is (0 to 1 of the screen across) and where it is going. */
  x: number;
  private tx = 0.5;
  private ease = 2500; // ms: it walks slowly
  private k = 1; // its size: smaller once it is at your side
  private tk = 1;
  private life = 0;
  private born = performance.now();
  private goneAt: number | null = null;
  private lastT = performance.now();
  private seed = Math.random() * 10;

  /** It comes in from one side (-1 your left, 1 your right) to stand in front of you. */
  constructor(from: -1 | 1 = -1) { this.x = from < 0 ? 0.08 : 0.92; }
  /** Held: it follows the hand. */
  follow(x: number): void { this.tx = x; this.ease = 250; }
  /** Let go at a side: it settles there, out of the way. */
  toSide(side: -1 | 0 | 1): void { this.tx = 0.5 + (side || -1) * 0.3; this.ease = 1200; this.tk = 0.78; }
  /** Moved too fast: it drifts back in front. */
  toFront(sec = 2): void { this.tx = 0.5; this.ease = sec * 500; this.tk = 1; }
  /** The end: it fades away. */
  fadeOut(): void { this.goneAt ??= performance.now(); }
  get done(): boolean { return this.goneAt !== null && performance.now() - this.goneAt > 4000; }

  draw(g: CanvasRenderingContext2D, w: number, h: number, now: number): void {
    const dt = Math.min(80, now - this.lastT); this.lastT = now;
    this.x += (this.tx - this.x) * (1 - Math.exp(-dt / this.ease));
    this.k += (this.tk - this.k) * (1 - Math.exp(-dt / 1200));
    this.life = Math.min(1, (now - this.born) / 2500) * (this.goneAt === null ? 1 : Math.max(0, 1 - (now - this.goneAt) / 4000));
    if (this.life <= 0.01) return;
    const H = h * 0.62 * this.k, W = H * 0.8;
    const cx = this.x * w, cy = h * 0.55;
    const sh: ShaderCanvas | null = smokeGL();
    g.save();
    if (sh) g.drawImage(sh.render({ t: now / 1000, seed: this.seed, life: this.life }), cx - W / 2, cy - H / 2, W, H);
    else {
      const rg = g.createRadialGradient(cx, cy, 0, cx, cy, W / 2);
      rg.addColorStop(0, `rgba(18,19,24,${0.7 * this.life})`); rg.addColorStop(0.7, `rgba(60,64,72,${0.3 * this.life})`); rg.addColorStop(1, 'rgba(60,64,72,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(cx, cy, W / 2, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
}
