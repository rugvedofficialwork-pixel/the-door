/**
 * The field route's picture (courage, kindness). The field itself is only imagined: nothing is painted over you.
 * You stay in the camera picture, and over it go only the soft, abstract traces of what your gestures do:
 *
 *   wind      faint streaks drifting across the picture; they part round your raised hands
 *   still     a warm, steady ring round you that widens as your arms open (courage)
 *   pathLit   a line of light rising from below you and running on, further with your arms and each breath out
 *   bloom     small luminous flowers opening along the bottom of the picture, spreading out from you (kindness)
 *   clocks    dandelion clocks among them; blown, their seeds lift and drift away
 *   motes     light (or seeds) gathered at your fingertips, then taken in at the chest with a warm flash
 *   day       a faint warmth that settles over the picture when you reach the top
 *
 * With your eyes closed none of it is shown (the screen is dark, as in the cave).
 */
import type { Pt } from '../gestures/kit';

// ---------------------------------------------------------------- the near things, in 2D
const PETALS: [number, number, number][] = [[255, 190, 205], [255, 232, 150], [250, 248, 255], [205, 185, 255], [255, 170, 140]];
interface Flower { x: number; y: number; d: number; size: number; col: [number, number, number]; n: number; rot: number; openAt: number | null; ph: number }
interface Clock { x: number; y: number; size: number; seeds: number; ph: number }
interface Seed { x: number; y: number; z: number; vx: number; vy: number; ph: number; born: number; home?: Pt; settled?: boolean }
interface Streak { x: number; y: number; len: number; sp: number; a: number }
interface Mote { x: number; y: number; vx: number; vy: number; to: Pt | null; born: number }

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const ease = (k: number) => k * k * (3 - 2 * k);

export class FieldArt {
  vis = 0; private visTo = 0;
  day = 0.15; dayTo = 0.15;
  wind = 0.4; windTo = 0.4;
  still = 0; stillTo = 0;
  /** The centre of you (about chest height) for the steady ring; follows the hands when they are seen. */
  stillAt: Pt = { x: 0.5, y: 0.6 };
  pathLit = 0; pathTo = 0;
  bloom = 0; bloomTo = 0;
  view = 0; viewTo = 0;
  /** Streak direction: 1 across from left to right; tail: they run away from you into the distance. */
  tail = 0; tailTo = 0;
  /** Where your hands are (0 to 1 of the screen), for the wind parting and the glows. Empty: not seen. */
  hands: Pt[] = [];
  /** A warm glow at the hands (courage while they hold the wind; the pinch). */
  handGlow = 0; handGlowTo = 0;
  /** The light gathered at your fingertips, then taken in at the chest. */
  private motes: Mote[] = [];
  private chestFlash = 0;
  private chestAt: Pt = { x: 0.5, y: 0.62 };
  private flowers: Flower[] = [];
  private clocks: Clock[] = [];
  private seeds: Seed[] = [];
  private streaks: Streak[] = [];
  private lastT = performance.now();
  /** Called when a flower opens (for its chime): where it is, 0 to 1 across, and how far (0 near .. 1 far). */
  onBloom: ((x: number, d: number) => void) | null = null;
  done = false;

  constructor() {
    // flowers over the near hilltop: denser and smaller towards its ridge; d = how far from you
    for (let i = 0; i < 170; i++) {
      const yTop = rnd(0.84, 1.02); // screen y from the top: along the bottom of the picture
      const x = rnd(0.02, 0.98);
      const d = Math.min(1, Math.abs(x - 0.5) * 1.9 + rnd(0, 0.08));
      this.flowers.push({ x, y: yTop, d, size: 7 + (yTop - 0.84) * 50, col: PETALS[Math.floor(Math.random() * PETALS.length)], n: 5 + Math.floor(Math.random() * 3), rot: rnd(0, 6.28), openAt: null, ph: rnd(0, 6.28) });
    }
    this.flowers.sort((a, b) => a.y - b.y);
    for (let i = 0; i < 9; i++) {
      const side = i % 2 ? 1 : -1;
      this.clocks.push({ x: 0.5 + side * rnd(0.12, 0.44), y: rnd(0.9, 1.0), size: rnd(14, 22), seeds: 1, ph: rnd(0, 6.28) });
    }
    for (let i = 0; i < 46; i++) this.streaks.push(this.newStreak(true));
  }

  show(on: boolean, sec = 3): void { this.visTo = on ? 1 : 0; this.fadeSec = sec; }
  /** Dim, for the people watching while your eyes are closed. */
  dim(): void { this.visTo = 0; this.fadeSec = 2; }
  private fadeSec = 3;
  get dandelionsShown(): boolean { return this.bloom > 0.05; }

  /** Blow the dandelions: every clock lets go of its seeds, which rise and drift off over the hills. */
  blow(): void {
    const now = performance.now();
    for (const c of this.clocks) {
      if (c.seeds <= 0) continue;
      for (let k = 0; k < 38; k++) {
        const a = rnd(0, Math.PI * 2);
        this.seeds.push({ x: c.x + Math.cos(a) * 0.012, y: c.y - 0.05 + Math.sin(a) * 0.02, z: 1, vx: rnd(0.015, 0.07), vy: -rnd(0.03, 0.09), ph: rnd(0, 6.28), born: now + rnd(0, 900) });
      }
      c.seeds = 0;
    }
  }
  /** A few seeds drift back and settle at these points (the pinch). */
  settleSeeds(at: Pt[]): void {
    const now = performance.now();
    for (let k = 0; k < 14; k++) {
      const home = at[k % at.length];
      this.seeds.push({ x: rnd(0.1, 0.9), y: rnd(0.05, 0.4), z: 1.6, vx: 0, vy: 0, ph: rnd(0, 6.28), born: now + k * 120, home: { x: home.x + rnd(-0.012, 0.012), y: home.y + rnd(-0.012, 0.012) } });
    }
  }
  /** The path's light (courage) drawn in to these points. */
  gatherLight(at: Pt[]): void {
    const now = performance.now();
    for (let k = 0; k < 60; k++) {
      const to = at[k % at.length];
      this.motes.push({ x: rnd(0.3, 0.7), y: rnd(0.45, 0.75), vx: 0, vy: 0, to: { x: to.x + rnd(-0.01, 0.01), y: to.y + rnd(-0.01, 0.01) }, born: now + k * 40 });
    }
  }
  /** Fingertips at the chest: what was gathered goes in, with a warm flash. */
  takeIn(chest: Pt): void {
    this.chestAt = chest;
    for (const m of this.motes) m.to = { x: chest.x + rnd(-0.01, 0.01), y: chest.y + rnd(-0.01, 0.01) };
    for (const s of this.seeds) if (s.home) s.home = { x: chest.x + rnd(-0.01, 0.01), y: chest.y + rnd(-0.01, 0.01) };
    setTimeout(() => { this.chestFlash = 1; this.motes = []; this.seeds = this.seeds.filter((s) => !s.home); }, 1600);
  }

  private newStreak(anywhere = false): Streak {
    return { x: anywhere ? Math.random() : -0.2, y: rnd(0.05, 0.95), len: rnd(0.05, 0.16), sp: rnd(0.12, 0.3), a: rnd(0.3, 1) };
  }

  draw(g: CanvasRenderingContext2D, w: number, h: number, now: number): void {
    const dt = Math.min(80, now - this.lastT) / 1000; this.lastT = now;
    const ap = (v: number, to: number, sec: number) => v + (to - v) * (1 - Math.exp(-dt / Math.max(0.05, sec)));
    this.vis = ap(this.vis, this.visTo, this.fadeSec / 2.5);
    this.day = ap(this.day, this.dayTo, 3);
    this.wind = ap(this.wind, this.windTo, 2);
    this.still = ap(this.still, this.stillTo, 0.8);
    this.pathLit = ap(this.pathLit, this.pathTo, 1.2);
    this.bloom = ap(this.bloom, this.bloomTo, 1.0);
    this.view = ap(this.view, this.viewTo, 1.6);
    this.tail = ap(this.tail, this.tailTo, 2.5);
    this.handGlow = ap(this.handGlow, this.handGlowTo, 0.6);
    if (this.vis < 0.004) return;

    // a faint warmth from above, once you are at the top
    if (this.day > 0.2) {
      const wash = g.createLinearGradient(0, 0, 0, h);
      wash.addColorStop(0, `rgba(255,214,150,${0.16 * this.day * this.vis})`);
      wash.addColorStop(0.6, 'rgba(255,214,150,0)');
      g.fillStyle = wash; g.fillRect(0, 0, w, h);
    }
    g.save();
    g.globalAlpha = Math.min(1, this.vis);
    this.drawStreaks(g, w, h, dt);
    this.drawStill(g, w, h, now);
    this.drawPath(g, w, h, now);
    if (this.view < 0.5) { this.drawFlowers(g, w, h, now); this.drawClocks(g, w, h, now); }
    this.drawSeeds(g, w, h, now, dt);
    this.drawHands(g, w, h, now);
    this.drawMotes(g, w, h, now, dt);
    g.restore();
  }

  /** Courage: a steady ring round you, widening as your arms open; the streaks bend round it. */
  private drawStill(g: CanvasRenderingContext2D, w: number, h: number, now: number): void {
    if (this.still < 0.02) return;
    const cx = this.stillAt.x * w, cy = Math.min(this.stillAt.y, 0.8) * h - 0.15 * h;
    const r = (0.12 + 0.45 * this.still) * h * (1 + 0.02 * Math.sin(now / 900));
    const gl = g.createRadialGradient(cx, cy, r * 0.55, cx, cy, r * 1.15);
    gl.addColorStop(0, 'rgba(255,220,160,0)');
    gl.addColorStop(0.75, `rgba(255,220,160,${0.1 * this.still})`);
    gl.addColorStop(1, 'rgba(255,220,160,0)');
    g.fillStyle = gl; g.beginPath(); g.arc(cx, cy, r * 1.15, 0, Math.PI * 2); g.fill();
    g.strokeStyle = `rgba(255,232,190,${0.22 * this.still})`; g.lineWidth = 1.2;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
  }

  /** Courage: the path of light, rising from below you and running on, narrowing as it goes far. */
  private pathPt(u: number): Pt {
    return { x: 0.5 + 0.07 * Math.sin(u * 6.5) * (1 - u) + 0.04 * u, y: 1.02 - 0.8 * (1 - Math.pow(1 - u, 1.5)) };
  }
  private pulseAt = -1;
  /** A breath out: a bright pulse runs along the light to its end. */
  pulse(): void { this.pulseAt = performance.now(); }
  private drawPath(g: CanvasRenderingContext2D, w: number, h: number, now: number): void {
    const L = this.pathLit;
    if (L < 0.005) return;
    g.save();
    g.lineCap = 'round';
    const N = 90;
    for (const [lw, a] of [[16, 0.05], [7, 0.12], [2.2, 0.55]] as const) {
      g.beginPath();
      for (let i = 0; i <= N; i++) {
        const u = (i / N) * L;
        const p = this.pathPt(u);
        if (i === 0) g.moveTo(p.x * w, p.y * h); else g.lineTo(p.x * w, p.y * h);
      }
      const grad = g.createLinearGradient(0, h, 0, this.pathPt(L).y * h);
      grad.addColorStop(0, `rgba(255,214,140,${a})`);
      grad.addColorStop(1, `rgba(255,240,200,${a * 0.35})`);
      g.strokeStyle = grad; g.lineWidth = lw; g.stroke();
    }
    // sparkles drifting up along it
    const t = now / 1000;
    for (let k = 0; k < 26; k++) {
      const u = ((t * 0.07 + k / 26) % 1) * L;
      const p = this.pathPt(u);
      const a = 0.5 * Math.sin(Math.PI * (u / Math.max(0.01, L)));
      const gl = g.createRadialGradient(p.x * w, p.y * h, 0, p.x * w, p.y * h, 6);
      gl.addColorStop(0, `rgba(255,240,200,${a})`); gl.addColorStop(1, 'rgba(255,240,200,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(p.x * w, p.y * h, 6, 0, Math.PI * 2); g.fill();
    }
    // the end of the light, and a breath's pulse running out to it
    const e = this.pathPt(L);
    const eg = g.createRadialGradient(e.x * w, e.y * h, 0, e.x * w, e.y * h, 26);
    eg.addColorStop(0, 'rgba(255,240,205,0.5)'); eg.addColorStop(1, 'rgba(255,240,205,0)');
    g.fillStyle = eg; g.beginPath(); g.arc(e.x * w, e.y * h, 26, 0, Math.PI * 2); g.fill();
    if (this.pulseAt > 0) {
      const k = (now - this.pulseAt) / 2200;
      if (k < 1) {
        const p = this.pathPt(k * L);
        const pg = g.createRadialGradient(p.x * w, p.y * h, 0, p.x * w, p.y * h, 34);
        pg.addColorStop(0, `rgba(255,245,215,${0.7 * (1 - k * 0.5)})`); pg.addColorStop(1, 'rgba(255,245,215,0)');
        g.fillStyle = pg; g.beginPath(); g.arc(p.x * w, p.y * h, 34, 0, Math.PI * 2); g.fill();
      }
    }
    g.restore();
  }

  private drawStreaks(g: CanvasRenderingContext2D, w: number, h: number, dt: number): void {
    const a0 = 0.04 + 0.12 * this.wind;
    if (a0 < 0.02) return;
    g.lineCap = 'round';
    const holdR = this.still * 0.9;
    for (const s of this.streaks) {
      const tail = this.tail;
      // across (left to right), or away into the distance towards the sun (tailwind)
      const vx = s.sp * (0.4 + this.wind) * (1 - tail);
      s.x += vx * dt;
      let y = s.y;
      if (tail > 0.01) {
        const vpx = 0.62, vpy = 0.36;
        s.x += (vpx - s.x) * dt * 0.35 * tail;
        s.y += (vpy - s.y) * dt * 0.35 * tail;
        y = s.y;
        if (Math.hypot(s.x - vpx, s.y - vpy) < 0.03) Object.assign(s, { x: rnd(0, 1), y: rnd(0.6, 1) });
      }
      if (s.x > 1.2) Object.assign(s, this.newStreak());
      // the wind parting round your hands
      for (const hd of this.hands) {
        const dx = (s.x - hd.x) * (w / h), dy = y - hd.y, dd = Math.hypot(dx, dy);
        const R = 0.08 + holdR * 0.35;
        if (dd < R * 2) y += (dy >= 0 ? 1 : -1) * (R * 2 - dd) * 0.5 * this.handGlow;
      }
      const x1 = s.x * w, y1 = y * h, len = s.len * w * (1 - 0.6 * tail);
      const dirx = 1 - tail, diry = 0;
      const gr = g.createLinearGradient(x1 - len * dirx, y1, x1, y1);
      gr.addColorStop(0, 'rgba(255,250,235,0)'); gr.addColorStop(1, `rgba(255,250,235,${a0 * s.a})`);
      g.strokeStyle = gr; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x1 - len * dirx, y1 - len * diry + Math.sin(s.x * 9) * 3); g.lineTo(x1, y1); g.stroke();
    }
  }

  private drawFlowers(g: CanvasRenderingContext2D, w: number, h: number, now: number): void {
    const t = now / 1000;
    for (const f of this.flowers) {
      if (f.openAt === null && this.bloom > 0.01 && f.d < this.bloom * 1.15) { f.openAt = now; this.onBloom?.(f.x, f.d); }
      if (f.openAt === null) continue;
      const k = ease(Math.min(1, (now - f.openAt) / 1400));
      const sway = Math.sin(t * (0.9 + this.wind) + f.ph) * (2 + 6 * this.wind) * (f.size / 20);
      const x = f.x * w + sway, y = f.y * h - f.size * 1.6 * k;
      // stem
      g.strokeStyle = `rgba(70,110,50,${0.8 * k})`; g.lineWidth = Math.max(1, f.size / 9);
      g.beginPath(); g.moveTo(f.x * w, f.y * h); g.quadraticCurveTo(f.x * w + sway * 0.3, f.y * h - f.size, x, y); g.stroke();
      // petals opening
      const [r, gg, b] = f.col;
      const pr = f.size * 0.55 * k;
      g.fillStyle = `rgba(${r},${gg},${b},${0.8 * k})`;
      for (let i = 0; i < f.n; i++) {
        const a = f.rot + (i / f.n) * Math.PI * 2 + Math.sin(t * 0.6 + f.ph) * 0.05;
        g.beginPath();
        g.ellipse(x + Math.cos(a) * pr * 0.55, y + Math.sin(a) * pr * 0.45, pr * 0.55, pr * 0.28, a, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = `rgba(255,200,90,${k})`;
      g.beginPath(); g.arc(x, y, Math.max(1, pr * 0.22), 0, Math.PI * 2); g.fill();
      // a soft glow as it opens
      if (k < 1) {
        const gl = g.createRadialGradient(x, y, 0, x, y, f.size * 2);
        gl.addColorStop(0, `rgba(255,240,200,${0.35 * (1 - k)})`); gl.addColorStop(1, 'rgba(255,240,200,0)');
        g.fillStyle = gl; g.beginPath(); g.arc(x, y, f.size * 2, 0, Math.PI * 2); g.fill();
      }
    }
  }

  private drawClocks(g: CanvasRenderingContext2D, w: number, h: number, now: number): void {
    const show = Math.min(1, Math.max(0, (this.bloom - 0.35) * 3));
    if (show <= 0) return;
    const t = now / 1000;
    for (const c of this.clocks) {
      const sway = Math.sin(t * 0.8 + c.ph) * 4 * (0.5 + this.wind);
      const bx = c.x * w, by = c.y * h, top = by - c.size * 3.2;
      g.strokeStyle = `rgba(110,140,80,${0.85 * show})`; g.lineWidth = 2;
      g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + sway * 0.4, (by + top) / 2, bx + sway, top); g.stroke();
      const cx = bx + sway, cy = top;
      if (c.seeds > 0) {
        // the clock: a sphere of fine white threads, with a soft halo
        const gl = g.createRadialGradient(cx, cy, 0, cx, cy, c.size * 1.3);
        gl.addColorStop(0, `rgba(255,255,255,${0.35 * show})`); gl.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gl; g.beginPath(); g.arc(cx, cy, c.size * 1.3, 0, Math.PI * 2); g.fill();
        g.strokeStyle = `rgba(255,255,255,${0.55 * show})`; g.lineWidth = 0.7;
        g.beginPath();
        for (let i = 0; i < 48; i++) {
          const a = (i / 48) * Math.PI * 2 + c.ph;
          const rr = c.size * (0.85 + 0.15 * Math.sin(i * 7.3));
          g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.95);
        }
        g.stroke();
      }
      g.fillStyle = `rgba(180,160,110,${show})`;
      g.beginPath(); g.arc(cx, cy, 2.2, 0, Math.PI * 2); g.fill();
    }
  }

  private drawSeed(g: CanvasRenderingContext2D, x: number, y: number, s: number, a: number, rot: number): void {
    g.save(); g.translate(x, y); g.rotate(rot);
    g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = Math.max(0.5, s * 0.08);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, s);
    for (let i = -3; i <= 3; i++) { g.moveTo(0, 0); g.lineTo(i * s * 0.22, -s * 0.35 + Math.abs(i) * s * 0.06); }
    g.stroke();
    g.restore();
  }

  private drawSeeds(g: CanvasRenderingContext2D, w: number, h: number, now: number, dt: number): void {
    const t = now / 1000;
    this.seeds = this.seeds.filter((s) => s.z < 14 && s.y > -0.2);
    for (const s of this.seeds) {
      if (now < s.born) continue;
      if (s.home) {
        // drifting back down to settle at the fingertips
        s.x += (s.home.x - s.x) * Math.min(1, dt * 0.9);
        s.y += (s.home.y - s.y) * Math.min(1, dt * 0.9) + Math.sin(t * 2 + s.ph) * 0.0006;
        s.z += (1 - s.z) * dt;
      } else {
        // up and away over the hills: rising, then carried off into the distance
        s.vx += dt * 0.004; s.vy += dt * 0.006;
        s.x += (s.vx + Math.sin(t * 1.3 + s.ph) * 0.01) * dt / s.z;
        s.y += (s.vy + Math.cos(t * 1.7 + s.ph) * 0.008) * dt / s.z;
        s.z += dt * 0.35;
      }
      const sz = 9 / s.z;
      const a = Math.min(1, (now - s.born) / 400) * Math.min(1, (14 - s.z) / 4) * 0.9;
      this.drawSeed(g, s.x * w, s.y * h, sz, a, Math.sin(t + s.ph) * 0.4);
      if (s.home) {
        const gl = g.createRadialGradient(s.x * w, s.y * h, 0, s.x * w, s.y * h, 14);
        gl.addColorStop(0, 'rgba(255,245,215,0.35)'); gl.addColorStop(1, 'rgba(255,245,215,0)');
        g.fillStyle = gl; g.beginPath(); g.arc(s.x * w, s.y * h, 14, 0, Math.PI * 2); g.fill();
      }
    }
  }

  private drawHands(g: CanvasRenderingContext2D, w: number, h: number, now: number): void {
    if (this.handGlow < 0.01) return;
    const pulse = 0.85 + 0.15 * Math.sin(now / 500);
    for (const hd of this.hands) {
      const r = (50 + 90 * this.still) * pulse;
      const gl = g.createRadialGradient(hd.x * w, hd.y * h, 0, hd.x * w, hd.y * h, r);
      gl.addColorStop(0, `rgba(255,225,160,${0.32 * this.handGlow})`);
      gl.addColorStop(0.5, `rgba(255,225,160,${0.1 * this.handGlow})`);
      gl.addColorStop(1, 'rgba(255,225,160,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(hd.x * w, hd.y * h, r, 0, Math.PI * 2); g.fill();
    }
  }

  private drawMotes(g: CanvasRenderingContext2D, w: number, h: number, now: number, dt: number): void {
    for (const m of this.motes) {
      if (now < m.born || !m.to) continue;
      const k = Math.min(1, dt * 1.6);
      m.x += (m.to.x - m.x) * k + Math.sin(now / 300 + m.born) * 0.0007;
      m.y += (m.to.y - m.y) * k + Math.cos(now / 340 + m.born) * 0.0007;
      const gl = g.createRadialGradient(m.x * w, m.y * h, 0, m.x * w, m.y * h, 9);
      gl.addColorStop(0, 'rgba(255,230,170,0.85)'); gl.addColorStop(1, 'rgba(255,210,140,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(m.x * w, m.y * h, 9, 0, Math.PI * 2); g.fill();
    }
    if (this.chestFlash > 0.01) {
      const r = 60 + 240 * (1 - this.chestFlash);
      const cx = this.chestAt.x * w, cy = this.chestAt.y * h;
      const gl = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      gl.addColorStop(0, `rgba(255,225,170,${0.55 * this.chestFlash})`); gl.addColorStop(1, 'rgba(255,225,170,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
      this.chestFlash *= Math.exp(-dt / 1.2);
    }
  }
}
