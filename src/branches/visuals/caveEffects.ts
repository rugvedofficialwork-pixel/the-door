/**
 * The two cave words' effects (Part F, at the underground lake). Same interface as the field's word effects
 * (src/visuals/effects.ts): intensity is the arm spread, vis the overall visibility.
 *
 *   Kindness: the cave starts glowing. Small warm lights wake across the roof of the cave like glow-worms, from
 *   above your hands outwards: the wider the arms, the further they spread, until the whole dark is lit. Some hang
 *   short threads with beads of light. The lake beneath reflects them.
 *
 *   Acceptance: the water is disturbed at first, everything that fell into it today still rippling and crossing.
 *   Held open and still, it settles: the rings grow wider and fainter until the surface is still enough to hold an
 *   image, and it reflects you (the camera's picture of you, upside down in the water). Moving a lot stirs it again.
 */
import type { Effect, EffectInput } from '../../visuals/effects';
import { theLake } from './lake';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

interface Worm { x: number; y: number; size: number; phase: number; born: number; warm: number; thread: number }

export class CaveGlow implements Effect {
  bloomed: number[] = [];
  private worms: Worm[] = [];
  private spawnAcc = 0;
  private t = 0;
  constructor(private motion = 1) {}

  update(dt: number, inp: EffectInput, vis: number, _w: number, _h: number): void {
    this.t += dt;
    const I = clamp01(inp.intensity);
    // they wake at a rate set by the spread, until the roof is full
    const target = Math.round(30 + 150 * I);
    if (this.worms.length < target && vis > 0.05) {
      this.spawnAcc += dt * (0.004 + 0.02 * I) * vis * this.motion;
      while (this.spawnAcc >= 1 && this.worms.length < target) {
        this.spawnAcc -= 1;
        const reach = 0.12 + 0.5 * I; // how far out from the middle they may wake
        const cx = (inp.hands.left.x + inp.hands.right.x) / 2 || 0.5;
        const x = clamp01(cx + (Math.random() - 0.5) * 2 * reach);
        const y = 0.03 + Math.pow(Math.random(), 1.4) * (theLake.horizon - 0.2);
        this.worms.push({ x, y, size: 0.6 + Math.random() * 1.2, phase: Math.random() * 6.28, born: this.t, warm: Math.random() < 0.75 ? 1 : 0, thread: Math.random() < 0.3 ? 0.02 + Math.random() * 0.06 : 0 });
        if (Math.random() < 0.18) this.bloomed.push(x);
      }
    }
    // the lake reflects a spread sample of them
    const step = Math.max(1, Math.floor(this.worms.length / 24));
    theLake.lights = this.worms.filter((_, i) => i % step === 0).slice(0, 24).map((wm) => ({ x: wm.x, y: wm.y, a: 0.5 * vis * clamp01((this.t - wm.born) / 1500) }));
    theLake.churn = 0.05;
    theLake.reflect = 0.25;
  }

  draw(g: CanvasRenderingContext2D, w: number, h: number, vis: number): void {
    if (vis <= 0.01) return;
    const S = Math.min(w, h) / 900;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const wm of this.worms) {
      const age = clamp01((this.t - wm.born) / 1500);
      const tw = 0.7 + 0.3 * Math.sin(this.t / 900 + wm.phase) * Math.sin(this.t / 1700 + wm.phase * 2);
      const a = age * tw * vis;
      const x = wm.x * w, y = wm.y * h, r = (3 + 5 * wm.size) * S;
      const col = wm.warm ? '255,200,120' : '170,235,225';
      const gr = g.createRadialGradient(x, y, 0, x, y, r * 3);
      gr.addColorStop(0, `rgba(${col},${0.5 * a})`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 3, 0, Math.PI * 2); g.fill();
      g.fillStyle = `rgba(255,250,230,${0.85 * a})`; g.beginPath(); g.arc(x, y, r * 0.35, 0, Math.PI * 2); g.fill();
      // a hanging thread with beads of light
      if (wm.thread) {
        const len = wm.thread * h;
        g.strokeStyle = `rgba(${col},${0.18 * a})`; g.lineWidth = 1;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + len); g.stroke();
        for (let k = 1; k <= 3; k++) { g.fillStyle = `rgba(${col},${0.5 * a / k})`; g.beginPath(); g.arc(x, y + (len * k) / 3, 1.3 * S + 0.6, 0, Math.PI * 2); g.fill(); }
      }
    }
    g.restore();
  }
}

export class LakeStill implements Effect {
  bloomed: number[] = [];
  /** 0 churning .. 1 still (read by the effect layer for the water's sound). */
  settle = 0;
  get churn(): number { return theLake.churn; }
  private prev: { l: { x: number; y: number }; r: { x: number; y: number } } | null = null;
  private speed = 0;
  private t = 0;
  constructor(private motion = 1) {}

  update(dt: number, inp: EffectInput, vis: number): void {
    this.t += dt;
    const l = inp.hands.left, r = inp.hands.right;
    if (this.prev) {
      const v = (Math.hypot(l.x - this.prev.l.x, l.y - this.prev.l.y) + Math.hypot(r.x - this.prev.r.x, r.y - this.prev.r.y)) / Math.max(1, dt) * 1000;
      this.speed += (v - this.speed) * (1 - Math.exp(-dt / 400));
    }
    this.prev = { l: { ...l }, r: { ...r } };
    const open = clamp01((inp.intensity - 0.15) / 0.35); // arms open, palms forward
    const still = this.speed < 0.25; // screen widths per second
    // it settles while you are open and still (about 14 s); a lot of movement stirs it again
    if (still) this.settle += (dt / 14000) * (0.35 + 0.65 * open) * this.motion;
    else if (this.speed > 0.6) this.settle -= dt / 5000;
    this.settle = clamp01(this.settle);
    const s = this.settle;
    theLake.churn = Math.max(0.04, Math.pow(1 - s, 1.3)) * (vis > 0.02 ? 1 : 0.3);
    theLake.reflect = 0.12 + 0.88 * Math.pow(s, 1.4);
    theLake.lights = [];
    // while it churns, drops keep landing (what fell into it today)
    if (Math.random() < (dt / 1000) * 3 * (1 - s) * vis) theLake.drop();
  }

  draw(g: CanvasRenderingContext2D, w: number, h: number, vis: number): void {
    // (26 Nov: the lake covers the whole screen now, so there is no waterline to light)
    void g; void w; void h; void vis;
  }
}
