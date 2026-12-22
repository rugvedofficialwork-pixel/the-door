/**
 * Courage in the field (26 Nov polish): "a small pocket of calm you're generating yourself, even as the wind keeps
 * moving past you".
 *
 * The wind is soft streams of pale light flowing across the picture, each a long thread with brighter gusts running
 * along it. Around you they part and bend away (flowing round the calm like water round a stone), and the pocket they
 * leave is a warm, golden glow with no hard edge: a soft ring of light where the wind meets it and a quiet warmth
 * inside, with a few embers drifting slowly. The wider your arms, the larger the calm, and the further the wind bends.
 */
import type { Effect, EffectInput } from './effects';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

interface Stream { y: number; speed: number; ph: number; w: number; gust: number; dir: 1 | -1 }
interface Ember { a: number; r: number; v: number; ph: number; s: number }

export class CourageField implements Effect {
  bloomed: number[] = [];
  private t = 0;
  private I = 0;
  private c = { x: 0.5, y: 0.55 };
  private streams: Stream[] = [];
  private embers: Ember[] = [];

  constructor(private motion = 1) {
    for (let i = 0; i < 30; i++) {
      this.streams.push({ y: (i + Math.random() * 0.8) / 30, speed: 0.08 + Math.random() * 0.1, ph: Math.random(), w: 0.6 + Math.random() * 1.2, gust: 0.15 + Math.random() * 0.25, dir: 1 });
    }
    for (let i = 0; i < 26; i++) this.embers.push({ a: Math.random() * Math.PI * 2, r: Math.sqrt(Math.random()) * 0.85, v: 0.04 + Math.random() * 0.08, ph: Math.random() * 6.28, s: 0.6 + Math.random() * 1.4 });
  }

  update(dt: number, inp: EffectInput, _vis: number, _w: number, _h: number): void {
    this.t += dt * this.motion;
    this.I += (clamp01(inp.intensity) - this.I) * (1 - Math.exp(-dt / 260)); // (26 Nov) follows your arms closely
    // the calm sits round you: between your chest and your hands, eased
    const tx = (inp.chest.x + (inp.hands.left.x + inp.hands.right.x) / 2) / 2 || 0.5;
    const ty = inp.chest.y || 0.55;
    const k = 1 - Math.exp(-dt / 700);
    this.c.x += (tx - this.c.x) * k; this.c.y += (ty - this.c.y) * k;
    for (const e of this.embers) e.a += (e.v * 0.3 * dt) / 1000; // very gently
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, vis: number): void {
    if (vis <= 0.01) return;
    const t = this.t / 1000, S = Math.min(w, h);
    const cx = this.c.x * w, cy = this.c.y * h;
    const R = S * (0.12 + 0.6 * this.I); // the calm's radius (26 Nov: grows big, to most of the screen, arms wide)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    // ---- the calm: a cool, whitish-blue glow inside (26 Nov: was warm gold), a soft ring of light where the wind meets it
    const inner = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.05);
    inner.addColorStop(0, `rgba(228,240,255,${0.2 * vis})`);
    inner.addColorStop(0.7, `rgba(185,212,255,${0.09 * vis})`);
    inner.addColorStop(1, 'rgba(185,212,255,0)');
    ctx.fillStyle = inner; ctx.beginPath(); ctx.arc(cx, cy, R * 1.05, 0, Math.PI * 2); ctx.fill();
    const breathe = 1 + 0.02 * Math.sin(t * 0.8);
    const ring = ctx.createRadialGradient(cx, cy, R * 0.82 * breathe, cx, cy, R * 1.28 * breathe);
    ring.addColorStop(0, 'rgba(225,238,255,0)');
    ring.addColorStop(0.45, `rgba(220,236,255,${0.24 * vis})`);
    ring.addColorStop(1, 'rgba(205,225,255,0)');
    ctx.fillStyle = ring; ctx.beginPath(); ctx.arc(cx, cy, R * 1.3 * breathe, 0, Math.PI * 2); ctx.fill();

    // ---- the wind: streams of light flowing across, parting round the calm
    const Rk = R * 1.2;
    const bend = (x: number, y: number): number => {
      // the streams part round the calm, keeping their order: one that would pass through it is lifted to just
      // outside (further out the further in it was), one that passes near is nudged out a little; all ease back
      const dx = (x - cx) / (R * 1.6), dy = y - cy, ady = Math.abs(dy), side = dy < 0 ? -1 : 1;
      const along = Math.exp(-dx * dx * 1.2);
      const push = ady < Rk ? Rk + 0.6 * ady - ady : 0.6 * Rk * Math.exp(-(ady - Rk) / R);
      return y + side * push * along;
    };
    const N = 48;
    for (const st of this.streams) {
      const y0 = st.y * h + Math.sin(t * 0.3 + st.ph * 6) * h * 0.01;
      const pts: [number, number][] = [];
      for (let j = 0; j <= N; j++) {
        const x = -0.05 * w + (j / N) * 1.1 * w;
        const yy = bend(x, y0 + Math.sin(x / w * 5 + t * 0.6 + st.ph * 9) * h * 0.006);
        pts.push([x, yy]);
      }
      const path = () => { ctx.beginPath(); pts.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); };
      // the faint thread itself
      ctx.strokeStyle = `rgba(190,215,255,${0.05 * vis})`; ctx.lineWidth = st.w; path(); ctx.stroke();
      // the gusts running along it: brighter lengths travelling across
      const head = ((t * st.speed + st.ph) % 1.3) - 0.15;
      const gx0 = (head - st.gust) * w, gx1 = head * w;
      const gr = ctx.createLinearGradient(gx0, 0, gx1, 0);
      gr.addColorStop(0, 'rgba(200,225,255,0)'); gr.addColorStop(0.8, `rgba(215,235,255,${0.32 * vis})`); gr.addColorStop(1, 'rgba(235,245,255,0)');
      ctx.strokeStyle = gr; ctx.lineWidth = st.w * 1.6;
      ctx.filter = 'blur(1.5px)'; path(); ctx.stroke(); ctx.filter = 'none';
    }

    // ---- motes of light drifting very gently in the calm (26 Nov: slower, and whitish blue)
    for (const e of this.embers) {
      const rr = e.r * R * 0.9, x = cx + Math.cos(e.a) * rr, y = cy + Math.sin(e.a) * rr * 0.9 - Math.sin(t * 0.2 + e.ph) * 2;
      const a = (0.35 + 0.3 * Math.sin(t * 0.45 + e.ph)) * vis * (0.4 + 0.6 * this.I);
      const g = ctx.createRadialGradient(x, y, 0, x, y, e.s * 4);
      g.addColorStop(0, `rgba(238,246,255,${a})`); g.addColorStop(1, 'rgba(190,215,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, e.s * 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}
