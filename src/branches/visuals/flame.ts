/**
 * The Cave's lantern flame, for the people watching: a realistic flame rather than a glow. A small WebGL shader
 * (drawn to its own little canvas, then onto the overlay) makes a round bright bulb that sits in the hand and rises
 * into a tall tongue of fire made of many rising strands, whose tip bends and curls in a slow S. Around it there is a
 * warm halo, and sparks drift up and away. It follows the hand that holds it (eased), and can gutter: it shrinks,
 * shivers, goes out, and leaves a thin wisp of smoke. Without WebGL it falls back to a simpler drawn flame.
 */
import { lazyShader, NOISE } from './shader';

/** The fingers (and thumb) as chains of the hand model's points, knuckle to tip. */
const FINGERS = [[2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];

const FRAG = `precision mediump float;
varying vec2 uv;
uniform float t;     // seconds
uniform float life;  // 0 to 1
uniform float sway;  // the air moving the tip, -1 to 1
uniform float seed;
${NOISE}
void main(){
  float y = uv.y;                 // 0 at the bottom of the box, 1 at the top
  float x = (uv.x - 0.5) * 2.0;   // -1 to 1
  float h = y / max(0.25, life);  // a guttering flame is shorter
  // the column bends in a slow S that grows with height, and the tip curls over
  float bend = (sin(h * 4.6 - t * 1.1 + seed) * 0.2 * h + sin(h * 7.0 - t * 2.0) * 0.04 + sway * 0.25) * smoothstep(0.15, 1.0, h);
  float xb = x - bend;
  // rising turbulence pulls the edges about (more the higher it goes)
  vec2 q = vec2(xb * 1.7, h * 2.3 - t * 1.15);
  float warp = fbm(q + vec2(fbm(q * 1.4 + t * 0.25 + seed), 0.0));
  xb += (warp - 0.5) * 0.35 * h;
  // the shape: a round bulb low down (where it sits in the hand) tapering to a thin tip
  float taper = pow(1.0 - smoothstep(0.2, 1.0, h), 1.6);
  float bulb = sqrt(max(0.0, 1.0 - pow(max(0.0, 0.2 - h) / 0.17, 2.0)));
  float width = 0.56 * taper * (h < 0.18 ? bulb : 1.0) + 0.02; // slender, like a flame on a fingertip
  float d = 1.0 - abs(xb) / width;
  // tearing at the edges and holes high up, moving upward fast
  float tear = fbm(vec2(xb * 3.2, h * 5.0 - t * 3.0));
  d -= (tear - 0.32) * 0.6 * smoothstep(0.1, 0.85, h);
  // fine rising strands: thin ridges stretched upward, like the lines in a painted flame
  float n1 = noise(vec2(xb * 8.0 + seed, h * 1.3 - t * 1.6));
  float n2 = noise(vec2(xb * 14.0 - 3.0, h * 2.0 - t * 2.2));
  float strands = pow(1.0 - abs(2.0 * n1 - 1.0), 4.0) * 0.6 + pow(1.0 - abs(2.0 * n2 - 1.0), 6.0) * 0.4;
  d += (strands - 0.25) * 0.38 * smoothstep(0.0, 0.25, d + 0.15);
  // the heart of it: the bulb is hottest
  float core = exp(-pow(xb / 0.22, 2.0) - pow((h - 0.22) / 0.16, 2.0));
  d = d * 0.8 + core * 0.4;
  if (h < 0.26) d *= smoothstep(0.0, 0.35, bulb);
  d *= smoothstep(0.0, 0.1, y) * (1.0 - smoothstep(0.72, 0.97, abs(x))) * (1.0 - smoothstep(0.9, 0.99, y)) * (0.35 + 0.65 * life);
  if (d <= 0.0) { gl_FragColor = vec4(0.0); return; }
  // deep red at the edges, through orange and gold, to white-yellow at the heart
  vec3 col = vec3(0.75, 0.12, 0.02) * smoothstep(0.0, 0.18, d)
           + vec3(0.25, 0.30, 0.03) * smoothstep(0.12, 0.42, d)
           + vec3(0.00, 0.33, 0.10) * smoothstep(0.4, 0.85, d)
           + vec3(0.00, 0.15, 0.40) * smoothstep(0.85, 1.3, d);
  // the base, where it touches the finger, burns violet-blue (26 Nov, after the author's reference)
  float blueK = (1.0 - smoothstep(0.03, 0.17, h)) * smoothstep(0.0, 0.5, d);
  col = mix(col, vec3(0.42, 0.45, 1.0) * (0.6 + 0.6 * d), blueK * 0.85);
  // and the heart is white-hot
  col = mix(col, vec3(1.0, 0.98, 0.93), smoothstep(0.55, 1.0, d) * (1.0 - blueK) * 0.95);
  float a = smoothstep(0.0, 0.22, d);
  gl_FragColor = vec4(col * a, a);
}`;

/** The shader, shared (there is only one lantern at a time). */
const flameGL = lazyShader(FRAG, 150, 260);
/**
 * (28 Nov) Build the flame's shader ahead of time (and draw it once, invisibly): building it is a stall of a few
 * hundred ms, which came right at the snap (the lag, and the voice cracking after it). Called while you walk in.
 */
export function warmFlame(): void {
  try {
    const s = flameGL();
    if (!s) return;
    const c = s.render({ t: 0, life: 0, sway: 0, seed: 0 });
    const tiny = document.createElement('canvas'); tiny.width = tiny.height = 1;
    tiny.getContext('2d')?.drawImage(c, 0, 0, 1, 1);
  } catch { /* the plain flame is drawn instead */ }
}
/** The wisp of smoke above the burning flame. */
const WISP = false;

export class Flame {
  /** Where it is now and where it is going (0 to 1 of the screen); the point is where it sits in the hand. */
  x = 0.5; y = 0.78;
  tx = 0.5; ty = 0.78;
  /** 0 to 1: its size (the gutter takes it to 0). */
  life = 0;
  private born = performance.now();
  private outAt: number | null = null;
  private seed = Math.random() * 10;
  private embers: { x: number; y: number; vx: number; vy: number; age: number; max: number; r: number }[] = [];
  private smoke: { x: number; y: number; age: number; max: number; drift: number }[] = [];
  private lastT = performance.now();
  /** The holding hand's 21 points (0 to 1 of the mirrored camera image), when the hand model sees it. */
  private fingers: { x: number; y: number }[] | null = null;
  private fingersAt = 0;
  /** The palm's size (wrist to middle knuckle, in camera-image heights): the flame is sized to the hand. */
  private size = 0.1;
  private layer = document.createElement('canvas');

  /** (28 Nov) Put it at a point at once (where it is lit), with no glide from the middle of the screen. */
  place(x: number, y: number): void { this.x = this.tx = x; this.y = this.ty = y; }
  /** Move it towards a point (0 to 1 of the mirrored camera image), eased; no fingers in front of it. */
  moveTo(x: number, y: number): void { this.tx = x; this.ty = y; this.fingers = null; }
  /** Sit it in the palm: at the palm's centre, sized to the hand, with the fingers in front of it (when seen). */
  hold(at: { x: number; y: number }, size: number, fingers: { x: number; y: number }[] | null): void {
    this.tx = at.x; this.ty = at.y; this.size = size;
    this.fingers = fingers; this.fingersAt = performance.now();
  }
  /** The lantern goes out. */
  gutter(): void { this.outAt ??= performance.now(); }
  /** Finished: gone out and the smoke has cleared. */
  get done(): boolean { return this.outAt !== null && performance.now() - this.outAt > 6000; }

  draw(g: CanvasRenderingContext2D, w: number, h: number, now: number): void {
    const dt = Math.min(80, now - this.lastT); this.lastT = now;
    const x0 = this.x;
    const tracked = this.fingers !== null && now - this.fingersAt < 400;
    const ease = 1 - Math.exp(-dt / (tracked ? 60 : 220)); // in the palm it keeps up with the hand
    this.x += (this.tx - this.x) * ease;
    this.y += (this.ty - this.y) * ease;
    const t = now / 1000;
    // life: grows in over 1.2 s; on the gutter, shivers smaller for 1.4 s, then is gone
    if (this.outAt === null) this.life = Math.min(1, (now - this.born) / 1200);
    else {
      const k = (now - this.outAt) / 1400;
      this.life = k >= 1 ? 0 : (1 - k) * (0.55 + 0.45 * Math.abs(Math.sin(now / 45)));
      if (k > 0.85 && this.smoke.length < 1) for (let i = 0; i < 14; i++) this.smoke.push({ x: 0, y: -i * 4, age: -i * 90, max: 4200, drift: Math.random() * 2 - 1 });
    }
    const s = Math.min(w, h) / 900; // scale with the screen
    // where the camera image sits on screen (the video is object-fit: cover; the points are already mirrored)
    const v = document.getElementById('video') as HTMLVideoElement | null;
    const vw = v?.videoWidth || 640, vh = v?.videoHeight || 480;
    const sc = Math.max(w / vw, h / vh), dw = vw * sc, dh = vh * sc, ox = (w - dw) / 2, oy = (h - dh) / 2;
    const P = (p: { x: number; y: number }) => ({ x: ox + p.x * dw, y: oy + p.y * dh });
    const px = ox + this.x * dw, py = oy + this.y * dh;
    const palm = Math.max(22 * s, this.size * dh); // the palm in pixels (smaller floor: a fingertip flame, 26 Nov)
    // moving the hand leans the flame the other way, as air would
    const lean = Math.max(-1, Math.min(1, ((x0 - this.x) * dw) / Math.max(1, dt) * 0.6));
    const sway = Math.sin(t * 0.7) * 0.18 + Math.sin(t * 1.7 + 1.3) * 0.07 + lean * 0.6; // gentle (26 Nov)
    g.save();
    g.globalCompositeOperation = 'lighter';
    if (this.life > 0.01) {
      const L = this.life;
      const BW = palm * 1.8, BH = palm * 4.4; // the flame's box: slender, its base on the point it sits on (the fingertip)
      const bx = px - BW / 2, by = py - BH * 0.95;
      // the warm halo around it, lighting the air (and the hand)
      // its warm light falling on the finger, and a faint violet at the base
      const hy = py - BH * 0.12, hr = palm * 3.2 * L;
      const halo = g.createRadialGradient(px, hy, 0, px, hy, hr);
      halo.addColorStop(0, `rgba(255,170,95,${0.3 * L})`);
      halo.addColorStop(0.35, `rgba(255,120,50,${0.12 * L})`);
      halo.addColorStop(1, 'rgba(255,80,20,0)');
      g.fillStyle = halo; g.beginPath(); g.arc(px, hy, hr, 0, Math.PI * 2); g.fill();
      const vb = g.createRadialGradient(px, py - palm * 0.1, 0, px, py - palm * 0.1, palm * 0.7);
      vb.addColorStop(0, `rgba(150,150,255,${0.35 * L})`); vb.addColorStop(1, 'rgba(120,120,255,0)');
      g.fillStyle = vb; g.beginPath(); g.arc(px, py - palm * 0.1, palm * 0.7, 0, Math.PI * 2); g.fill();
      // a thin wisp of smoke curling up from its tip (off: 26 Nov, "leave the smoke"; set WISP to true to bring it back)
      if (WISP && this.outAt === null) {
        g.save();
        g.globalCompositeOperation = 'source-over';
        g.filter = 'blur(1.5px)';
        g.lineCap = 'round';
        const tipY = py - BH * 0.85;
        for (let k = 0; k < 2; k++) {
          const N = 26;
          let prev: [number, number] | null = null;
          for (let j = 0; j <= N; j++) {
            const u = j / N, yy = tipY - u * palm * 6.5;
            const xx = px + (Math.sin(u * 5 + t * 0.9 + k * 2.1 + this.seed) * (0.15 + 1.2 * u) + Math.sin(u * 11 - t * 1.4 + k) * 0.25 * u) * palm * 0.6;
            if (prev) {
              g.strokeStyle = `rgba(220,215,210,${0.32 * L * (1 - u) * (k ? 0.6 : 1)})`;
              g.lineWidth = (1 + 3 * u) * s;
              g.beginPath(); g.moveTo(prev[0], prev[1]); g.lineTo(xx, yy); g.stroke();
            }
            prev = [xx, yy];
          }
        }
        g.restore();
        g.globalCompositeOperation = 'lighter';
      }
      const gl = flameGL();
      if (gl) {
        const lw = Math.max(1, Math.ceil(BW)), lh = Math.max(1, Math.ceil(BH));
        if (this.layer.width !== lw || this.layer.height !== lh) { this.layer.width = lw; this.layer.height = lh; }
        const lg = this.layer.getContext('2d')!;
        lg.globalCompositeOperation = 'source-over'; lg.globalAlpha = 1;
        lg.clearRect(0, 0, lw, lh);
        lg.drawImage(gl.render({ t: t * 0.7, life: L, sway, seed: this.seed }), 0, 0, lw, lh); // a slower, calmer flicker
        // a second, softer pass a little larger: the glow of the fire itself
        lg.globalAlpha = 0.25;
        lg.drawImage(gl.canvas, -lw * 0.08, -lh * 0.04, lw * 1.16, lh * 1.06);
        // the fingers are in front of it: the flame shows between them, not over them
        if (tracked) {
          const f = this.fingers!.map((p) => { const q = P(p); return { x: q.x - bx, y: q.y - by }; });
          lg.globalCompositeOperation = 'destination-out';
          lg.lineCap = 'round'; lg.lineJoin = 'round';
          const fw = palm * 0.21;
          for (const [a, wd] of [[0.5, 1.45], [1, 0.95]] as const) {
            lg.globalAlpha = a; lg.lineWidth = fw * wd; lg.strokeStyle = '#000';
            for (const chain of FINGERS) {
              lg.beginPath(); lg.moveTo(f[chain[0]].x, f[chain[0]].y);
              for (const i of chain.slice(1)) lg.lineTo(f[i].x, f[i].y);
              lg.stroke();
            }
          }
        }
        // a soft bloom of the flame round itself, then the flame
        g.filter = 'blur(9px)'; g.globalAlpha = 0.85; g.drawImage(this.layer, bx, by); g.filter = 'none'; g.globalAlpha = 1;
        g.drawImage(this.layer, bx, by);
        // and the fire lights the fingers a little
        if (tracked) {
          g.strokeStyle = `rgba(255,140,60,${0.12 * L})`; g.lineWidth = palm * 0.24; g.lineCap = 'round'; g.lineJoin = 'round';
          for (const chain of FINGERS) {
            const q0 = P(this.fingers![chain[0]]);
            g.beginPath(); g.moveTo(q0.x, q0.y);
            for (const i of chain.slice(1)) { const q = P(this.fingers![i]); g.lineTo(q.x, q.y); }
            g.stroke();
          }
        }
      } else {
        this.simple(g, px, py + palm * 0.4, palm / 90, L, t, sway * 7 * s);
      }
      // sparks lifting off the flame and drifting away
      if (this.outAt === null && Math.random() < dt / 600) {
        const fy = py - BH * (0.15 + Math.random() * 0.55);
        this.embers.push({
          x: px + (Math.random() - 0.5) * BW * 0.6, y: fy,
          vx: (Math.random() - 0.5) * 50 * s, vy: -(40 + Math.random() * 70) * s,
          age: 0, max: 900 + Math.random() * 1400, r: 0.6 + Math.random() * 1.2,
        });
      }
    }
    for (const e of this.embers) {
      e.age += dt; e.x += (e.vx * dt) / 1000 + Math.sin((e.age + e.max) / 160) * 0.35; e.y += (e.vy * dt) / 1000;
      const a = Math.max(0, 1 - e.age / e.max);
      g.fillStyle = `rgba(255,${120 + 90 * a},${50 * a},${0.85 * a})`;
      g.beginPath(); g.arc(e.x, e.y, (0.8 + e.r * a) * s * 1.6, 0, Math.PI * 2); g.fill();
    }
    this.embers = this.embers.filter((e) => e.age < e.max);
    g.restore();
    // the smoke after it goes out: a thin grey wisp curling up
    if (this.smoke.length) {
      g.save();
      for (const p of this.smoke) {
        p.age += dt;
        if (p.age < 0) continue;
        const k = p.age / p.max;
        const sx = px + Math.sin(k * 6 + p.drift) * 10 * s * (1 + 3 * k), sy = py - 30 * s - k * 240 * s;
        g.fillStyle = `rgba(190,190,200,${0.16 * (1 - k)})`;
        g.beginPath(); g.arc(sx, sy, (3 + 14 * k) * s, 0, Math.PI * 2); g.fill();
      }
      this.smoke = this.smoke.filter((p) => p.age < p.max);
      g.restore();
    }
  }

  /** Without WebGL: layered drawn tongues. */
  private simple(g: CanvasRenderingContext2D, px: number, py: number, s: number, L: number, t: number, sway: number): void {
    const stretch = 1 + 0.08 * Math.sin(t * 5.2) + 0.05 * Math.sin(t * 11.7 + 2);
    const H = 200 * s * L * stretch, W = 45 * s * L;
    const layers: [number, number, string, string][] = [
      [1.0, 1.0, 'rgba(255,96,24,0.55)', 'rgba(255,60,10,0)'],
      [0.78, 0.82, 'rgba(255,170,60,0.75)', 'rgba(255,120,30,0)'],
      [0.52, 0.6, 'rgba(255,236,170,0.95)', 'rgba(255,200,110,0)'],
      [0.28, 0.32, 'rgba(255,255,240,1)', 'rgba(255,240,200,0)'],
    ];
    for (const [kw, kh, inner, outer] of layers) {
      const hh = H * kh, ww = W * kw, tipX = px + sway * kh;
      const grad = g.createLinearGradient(px, py, px, py - hh);
      grad.addColorStop(0, inner); grad.addColorStop(0.65, inner); grad.addColorStop(1, outer);
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(px, py + ww * 0.35);
      g.bezierCurveTo(px - ww * 1.15, py, px - ww * 0.75, py - hh * 0.55, tipX, py - hh);
      g.bezierCurveTo(px + ww * 0.75, py - hh * 0.55, px + ww * 1.15, py, px, py + ww * 0.35);
      g.fill();
    }
  }
}
