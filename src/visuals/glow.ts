import { state } from '../state';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => t * t * (3 - 2 * t);

/** The closing light's colour: the word you carried (26 Nov). */
const TINT: Record<string, [number, number, number]> = {
  courage: [244, 248, 255], kindness: [255, 170, 205], // (26 Nov) courage white acceptance: [140, 232, 220], calm: [184, 190, 255],
};

/**
 * Stage 4's single soft light. In 'follow' mode its brightness follows the breath (the head lifting, as in Stage 1).
 *
 * 26 Nov polish: no hard edge any more. A borderless orb of light in the colour of your word: a white-hot heart
 * fading through its colour into a wide bloom, a few faint rays turning very slowly, and motes drifting round it.
 */
export class Glow {
  private beamCtx: CanvasRenderingContext2D | null = null;
  mode: 'steady' | 'follow' = 'steady';
  /** Returns 0-1 in follow mode (hand height, or the breath timer when there is no camera). */
  follow: () => number = () => 0;
  /** 0 = visible, 1 = faded to dark. */
  fadeAmt = 0;
  brightness = 0;

  private visible = false;
  private appear = 0;
  private last = 0;
  private t = 0;
  private fadeStart: number | null = null;
  private fadeMs = 5000;
  // (26 Nov) more of them, floating further out; breathing in draws them into the light
  private motes = Array.from({ length: 40 }, () => ({ a: Math.random() * Math.PI * 2, r: 1.4 + Math.random() * 3.2, v: (Math.random() < 0.5 ? -1 : 1) * (0.03 + Math.random() * 0.06), ph: Math.random() * 6.28, s: 0.6 + Math.random() * 1.4, lag: 0.6 + Math.random() * 0.8 }));
  private pull = 0;

  reset(): void {
    this.mode = 'steady'; this.visible = false; this.appear = 0; this.fadeAmt = 0;
    this.brightness = 0; this.fadeStart = null;
  }

  show(): void { this.visible = true; }

  fadeOut(ms: number, now: number): void { this.fadeStart = now; this.fadeMs = ms; }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, now: number): void {
    if (!this.visible) return;
    const dt = this.last ? Math.min(100, now - this.last) : 16;
    this.last = now;
    this.t += dt / 1000;
    this.appear = Math.min(1, this.appear + dt / 2600);
    if (this.fadeStart !== null) this.fadeAmt = ease(clamp01((now - this.fadeStart) / this.fadeMs));

    const target = this.mode === 'steady' ? 0.42 : 0.1 + 0.9 * clamp01(this.follow());
    const tau = this.mode === 'follow' ? 140 : 900;
    this.brightness += (target - this.brightness) * (1 - Math.exp(-dt / tau));

    const a = ease(this.appear) * (1 - this.fadeAmt);
    if (a <= 0.002) return;
    const md = Math.min(w, h), b = this.brightness;
    const cx = w / 2, cy = h / 2;
    const r = md * (0.08 + 0.06 * b) * (1 + 0.015 * Math.sin(this.t * 0.9));
    const [cr, cg, cb] = TINT[state.word] ?? [206, 226, 255];
    const col = (al: number) => `rgba(${cr},${cg},${cb},${Math.max(0, al)})`;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // the wide bloom
    const bloomR = r * (3.2 + 2 * b);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, bloomR);
    g.addColorStop(0, col((0.16 + 0.32 * b) * a));
    g.addColorStop(0.35, col((0.06 + 0.12 * b) * a));
    g.addColorStop(1, col(0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, bloomR, 0, Math.PI * 2); ctx.fill();
    // faint rays, turning very slowly
    // (27 Nov) the beams are drawn at a sixth of the size, blurred there, and stretched back: a full-size blur every
    // frame (growing with the orb) made the breathing stutter
    const BS = 6, bw = Math.ceil(ctx.canvas.width / BS), bh = Math.ceil(ctx.canvas.height / BS);
    const bc = (this.beamCtx ??= document.createElement('canvas').getContext('2d')!);
    if (bc.canvas.width !== bw || bc.canvas.height !== bh) { bc.canvas.width = bw; bc.canvas.height = bh; }
    bc.setTransform(1, 0, 0, 1, 0, 0); bc.filter = 'none'; bc.clearRect(0, 0, bw, bh);
    const tr = ctx.getTransform();
    bc.setTransform(tr.a / BS, tr.b / BS, tr.c / BS, tr.d / BS, tr.e / BS, tr.f / BS);
    bc.filter = `blur(${Math.max(1, Math.round((r * 0.12 * tr.a) / BS))}px)`; // soft beams, not spikes
    bc.globalCompositeOperation = ctx.globalCompositeOperation;
    {
    const ctx = bc;
    ctx.translate(cx, cy); ctx.rotate(this.t * 0.03);
    for (let i = 0; i < 7; i++) {
      ctx.rotate((Math.PI * 2) / 7);
      const len = r * (2.2 + 0.8 * Math.sin(this.t * 0.4 + i * 1.7) + 1.2 * b);
      const rg = ctx.createLinearGradient(0, 0, len, 0);
      rg.addColorStop(0, col(0.1 * a * (0.5 + b))); rg.addColorStop(1, col(0));
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.moveTo(0, -r * 0.22); ctx.lineTo(len, 0); ctx.lineTo(0, r * 0.22); ctx.closePath(); ctx.fill();
    }
    }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = true;
    ctx.drawImage(bc.canvas, 0, 0, bw * BS, bh * BS);
    ctx.restore();
    // the orb: a white-hot heart into its colour, with no edge at all
    const body = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 1.25);
    body.addColorStop(0, `rgba(255,255,255,${(0.6 + 0.35 * b) * a})`);
    body.addColorStop(0.3, col((0.45 + 0.4 * b) * a));
    body.addColorStop(0.7, col((0.14 + 0.18 * b) * a));
    body.addColorStop(1, col(0));
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(cx, cy, r * 1.25, 0, Math.PI * 2); ctx.fill();
    // motes floating round it; as you breathe in (the light grows) they drift into it, and out again as you breathe out
    const pullTo = this.mode === 'follow' ? clamp01((b - 0.15) / 0.75) : 0;
    this.pull += (pullTo - this.pull) * (1 - Math.exp(-dt / 700));
    for (const m of this.motes) {
      m.a += m.v * dt / 1000;
      const k = clamp01(this.pull * m.lag); // each at its own pace
      const into = k * k * (3 - 2 * k);
      const rr = r * (m.r + (0.25 - m.r) * into), x = cx + Math.cos(m.a) * rr, y = cy + Math.sin(m.a) * rr * 0.85;
      const tw = (0.35 + 0.4 * Math.sin(this.t * 1.1 + m.ph)) * a * (0.5 + 0.5 * b) * (1 - 0.6 * into);
      const mg = ctx.createRadialGradient(x, y, 0, x, y, m.s * 4);
      mg.addColorStop(0, col(tw)); mg.addColorStop(1, col(0));
      ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(x, y, m.s * 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}
