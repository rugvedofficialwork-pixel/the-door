/**
 * The cave's second half, at the lake (25 Nov): what is drawn beyond the lake itself (visuals/lake.ts).
 *
 *   liquid      the liquid-glass filter over the whole picture (the camera, the lake, the flame): an SVG
 *               displacement that slowly ripples, a little blur, darker. set(level, ripple).
 *   GlowThreads luminous threads, the light running along them towards one side (26 Nov).
 *   CaveLights  acceptance: the cave lighting up by itself as a glow-worm grotto; then path(side): glowing threads
 *               rising from the water on that side, leading the way out.
 *   FlowLines   calm: once the water is still, glowing threads under it, the light running along them the way the
 *               water flows (side), and the water flowing round your palm (palmAt) towards that side.
 */
import { theLake } from './lake';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// ---------------------------------------------------------------- the liquid-glass filter
class Liquid {
  private level = 0;
  private target = 0;
  private ripple = 0.5;
  private rippleTarget = 0.5;
  private raf = 0;
  private turb: SVGFETurbulenceElement | null = null;
  private disp: SVGFEDisplacementMapElement | null = null;
  private applied = '';
  private last = performance.now();

  private ensure(): void {
    if (this.turb) return;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
    svg.style.position = 'absolute';
    svg.innerHTML = `<filter id="door-liquid" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.006 0.018" numOctaves="2" seed="3" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G"/>
    </filter>`;
    document.body.appendChild(svg);
    this.turb = svg.querySelector('feTurbulence');
    this.disp = svg.querySelector('feDisplacementMap');
  }

  /** level 0 (off) to 1 (full); ripple 0 (glassy) to 1 (churning). Eases there over a few seconds. */
  set(level: number, ripple = this.rippleTarget): void {
    this.ensure();
    this.target = clamp01(level);
    this.rippleTarget = clamp01(ripple);
    if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  }

  private tick = (now: number): void => {
    const dt = Math.min(100, now - this.last); this.last = now;
    this.level += (this.target - this.level) * (1 - Math.exp(-dt / 1800));
    this.ripple += (this.rippleTarget - this.ripple) * (1 - Math.exp(-dt / 2500));
    const stage = document.getElementById('stage');
    if (stage && this.turb && this.disp) {
      if (this.level < 0.01 && this.target === 0) {
        stage.style.filter = ''; this.applied = '';
        this.level = 0;
        this.raf = 0;
        return;
      }
      const r = this.ripple, L = this.level * 0.3; // (26 Nov: the lake is now a full-screen water layer; this only softens it)
      // (28 Nov) no SVG displacement any more: redrawing that ripple over the whole camera picture every frame ran on
      // the processor, slowed everything, and made the voice crack. The lake layer ripples by itself; this softens
      // and darkens it (on the graphics card), and is only touched when it changes.
      const f = `blur(${(L * (0.6 + 1.4 * r)).toFixed(1)}px) brightness(${(1 - 0.4 * L).toFixed(2)}) saturate(${(1 - 0.35 * L).toFixed(2)}) hue-rotate(${(-12 * L).toFixed(0)}deg)`;
      if (f !== this.applied) { stage.style.filter = f; this.applied = f; }
    }
    this.raf = requestAnimationFrame(this.tick);
  };

  /** Off at once (a skip or the end). */
  off(): void {
    this.target = 0; this.level = 0;
    const stage = document.getElementById('stage');
    if (stage) stage.style.filter = '';
    this.applied = '';
  }
}
export const liquid = new Liquid();

/**
 * (27 Nov) A cheap, smooth blur: draw the soft parts on a small canvas (a fifth of the screen), then stretch it over
 * the screen; the stretching blurs it. Much lighter than a canvas blur filter, and without the hard steps that wide
 * faint strokes left. Each user keeps its own small canvas.
 */
function softLayer(prev: CanvasRenderingContext2D | null, w: number, h: number): CanvasRenderingContext2D {
  const sw = Math.max(8, Math.round(w / 5)), sh = Math.max(8, Math.round(h / 5));
  let g = prev;
  if (!g || g.canvas.width !== sw || g.canvas.height !== sh) {
    const c = document.createElement('canvas'); c.width = sw; c.height = sh;
    g = c.getContext('2d')!;
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, sw, sh);
  g.setTransform(sw / w, 0, 0, sh / h, 0, 0); // draw in screen coordinates
  g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
  return g;
}

// ---------------------------------------------------------------- glowing threads (26 Nov, after the author's reference)
/**
 * Long luminous threads, like filaments of light under water: each sways gently along its length, with a soft wide
 * glow and a fine bright core, and sparks drifting about them. The light runs along them as a wave, always towards
 * `side` (-1 left, 1 right): a brightness that travels across the threads and up along each one, so the eye is drawn
 * that way. Used for calm's flow under the water and for acceptance's path out.
 */
export class GlowThreads {
  private threads: { x: number; top: number; amp: number; freq: number; ph: number; speed: number; w: number; hue: number; per?: number; off?: number }[] = [];
  private sparks: { x: number; y: number; v: number; ph: number; r: number }[] = [];
  /** 0 to 1: how much they show; how strongly they glow. */
  k = 0;
  bright = 0;
  /** (26 Nov) For calm: the threads lie across the water, left to right, instead of rising. */
  horizontal = false;
  private soft: CanvasRenderingContext2D | null = null;
  /** Where your palm is (0 to 1 of the screen): horizontal threads bend a little round it. */
  palm: { x: number; y: number } | null = null;
  constructor(public side: -1 | 1, private region: { x0: number; x1: number; y0: number; y1: number }, n = 26, private colour: 'violet' | 'cyan' = 'violet', horizontal = false) {
    this.horizontal = horizontal;
    for (let i = 0; i < n; i++) {
      if (horizontal) {
        // x holds the thread's height on the screen here; top its start across (they begin a little in, at random)
        this.threads.push({
          x: region.y0 + (region.y1 - region.y0) * (i + 0.2 + Math.random() * 0.6) / n,
          top: Math.random() * 0.25,
          amp: 0.006 + Math.random() * 0.012, freq: 1.5 + Math.random() * 2, ph: Math.random() * 6.28, speed: 0.2 + Math.random() * 0.3,
          w: 0.6 + Math.random() * 1.2, hue: Math.random(),
          // (28 Nov) each line's glow on its own clock: its own pace (8 to 18 s a pass, half the earlier speed) and its own random start
          per: 8 + Math.random() * 10, off: Math.random() * 1.4,
        });
        continue;
      }
      this.threads.push({
        x: region.x0 + (region.x1 - region.x0) * (i + Math.random() * 0.8) / n,
        top: region.y0 + Math.random() * (region.y1 - region.y0) * 0.55,
        amp: 0.012 + Math.random() * 0.03, freq: 2 + Math.random() * 3, ph: Math.random() * 6.28, speed: 0.25 + Math.random() * 0.35,
        w: 0.6 + Math.random() * 1.2, hue: Math.random(),
      });
    }
    for (let i = 0; i < (horizontal ? 18 : 70); i++) this.sparks.push({ x: region.x0 + Math.random() * (region.x1 - region.x0), y: region.y0 + Math.random() * (region.y1 - region.y0), v: 0.01 + Math.random() * 0.03, ph: Math.random() * 6.28, r: 0.8 + Math.random() * 1.6 });
  }

  draw(g: CanvasRenderingContext2D, w: number, h: number, now: number, dt: number): void {
    if (this.k < 0.01) return;
    const t = now / 1000, R = this.region;
    // the wave of light: a band that travels across the threads towards the side, every 5 s
    const span = R.x1 - R.x0;
    const front = (t / 5) % 1.4 - 0.2; // 0 .. 1 across, in the direction of `side`
    const col = (a: number, hue: number) => this.colour === 'violet'
      ? `rgba(${Math.round(150 + 80 * hue)},${Math.round(150 + 60 * (1 - hue))},255,${a})`
      : `rgba(${Math.round(120 + 60 * hue)},235,${Math.round(225 + 30 * hue)},${a})`;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    const soft = (this.soft = softLayer(this.soft, w, h));
    if (this.horizontal) {
      // lying across the water: each sways up and down along its length; the light runs along it towards `side`
      for (const th of this.threads) {
        const N = 40, yc = th.x * h;
        const xa = (R.x0 + (this.side > 0 ? th.top : 0) * span) * w, xb = (R.x1 - (this.side > 0 ? 0 : th.top) * span) * w;
        const pts: [number, number][] = [];
        for (let j = 0; j <= N; j++) {
          const s = j / N;
          const x = xa + (xb - xa) * s;
          let y = yc + Math.sin(s * th.freq * Math.PI + t * th.speed + th.ph) * th.amp * h;
          if (this.palm) {
            // the line gives way round your palm, a little, like water round a pressed hand
            const dx = (x / w - this.palm.x) / 0.1, dy = th.x - (this.palm.y - 0.05);
            y += Math.sign(dy || 1) * 0.045 * h * Math.exp(-dx * dx) * Math.exp(-Math.abs(dy) / 0.12);
          }
          pts.push([x, y]);
        }
        const path = () => { g.beginPath(); pts.forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y))); };
        // the glow travelling along it, each thread a little behind the next. (26 Nov) It runs smoothly on past
        // the ends instead of being held at them and jumping back, and the brightness along the line is sampled
        // from one smooth curve, so nothing steps from frame to frame.
        const f = ((t / (th.per ?? 5) + (th.off ?? th.ph * 0.05)) % 1.4) - 0.2;
        const pos = this.side > 0 ? f : 1 - f;
        const lum = (0.35 + 0.6 * this.bright) * this.k, bump = 1.3 * this.k;
        const lg = g.createLinearGradient(xa, 0, xb, 0);
        const M = 24;
        for (let j = 0; j <= M; j++) {
          const u = j / M, ends = Math.min(1, u / 0.12, (1 - u) / 0.12);
          const a = (0.6 * lum + bump * Math.exp(-(((u - pos) / 0.1) ** 2))) * ends;
          lg.addColorStop(u, col(Math.min(1, a), th.hue));
        }
        g.strokeStyle = lg;
        // the glow on the small canvas (blurred when stretched), the fine core here
        soft.strokeStyle = lg; soft.lineWidth = 10 * th.w; soft.beginPath(); pts.forEach(([x, y], j) => (j ? soft.lineTo(x, y) : soft.moveTo(x, y))); soft.stroke();
        g.lineWidth = 1.4 * th.w; path(); g.stroke();
      }
    }
    for (const th of this.horizontal ? [] : this.threads) {
      // how far along the travel this thread is (0 at the start side, 1 at the far side)
      const along = this.side > 0 ? (th.x - R.x0) / span : (R.x1 - th.x) / span;
      const wave = Math.exp(-Math.pow((along - front) / 0.16, 2));
      const lum = (0.35 + 1.3 * wave + 0.6 * this.bright) * this.k;
      const N = 28, y0 = th.top * h, y1 = R.y1 * h;
      const pts: [number, number][] = [];
      for (let j = 0; j <= N; j++) {
        const s = j / N; // 0 at the top of the thread, 1 at the bottom
        const y = y0 + (y1 - y0) * s;
        // swaying, and leaning towards the side the light runs to
        const x = th.x * w + Math.sin(s * th.freq * Math.PI + t * th.speed + th.ph) * th.amp * w * (0.4 + 0.6 * (1 - s)) + this.side * (1 - s) * 0.03 * w;
        pts.push([x, y]);
      }
      const path = () => { g.beginPath(); pts.forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y))); };
      // a pulse running up each thread too (the glow moving along it)
      const runY = y1 - ((t * 0.35 + th.ph) % 1) * (y1 - y0);
      const lg = g.createLinearGradient(0, y0, 0, y1);
      const ry = Math.max(0, Math.min(1, (runY - y0) / Math.max(1, y1 - y0)));
      lg.addColorStop(0, col(0, th.hue));
      lg.addColorStop(Math.max(0.01, ry - 0.2), col(Math.min(1, 0.6 * lum), th.hue));
      lg.addColorStop(ry, col(Math.min(1, 1.0 * lum), th.hue));
      lg.addColorStop(Math.min(0.99, ry + 0.2), col(Math.min(1, 0.6 * lum), th.hue));
      lg.addColorStop(1, col(Math.min(1, 0.2 * lum), th.hue));
      g.strokeStyle = lg;
      // (27 Nov) the glow on the small canvas (blurred when stretched; a blur filter per thread made it lag), the core here
      soft.strokeStyle = lg; soft.lineWidth = 10 * th.w; soft.beginPath(); pts.forEach(([x, y], j) => (j ? soft.lineTo(x, y) : soft.moveTo(x, y))); soft.stroke();
      g.lineWidth = 1.4 * th.w; path(); g.stroke();
    }
    // the glow, stretched over the screen (twice, for strength)
    g.globalAlpha = 0.45; g.drawImage(soft.canvas, 0, 0, w, h); g.globalAlpha = 1;
    // sparks drifting the same way, twinkling
    for (const sp of this.sparks) {
      sp.x += this.side * sp.v * (dt / 1000);
      if (sp.x > R.x1) sp.x = R.x0; if (sp.x < R.x0) sp.x = R.x1;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.3 + sp.ph));
      g.fillStyle = col(0.7 * tw * this.k, 0.5);
      g.beginPath(); g.arc(sp.x * w, (sp.y + 0.01 * Math.sin(t + sp.ph)) * h, sp.r, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
}

// ---------------------------------------------------------------- acceptance: the cave lights up by itself (glow-worms)
interface Worm { x: number; y: number; r: number; silk: number; b: number; ph: number; wake: number }

/** A soft cyan glow, drawn once and stamped for every glow-worm (cheap). */
let sprite: HTMLCanvasElement | null = null;
function glowSprite(): HTMLCanvasElement {
  if (sprite) return sprite;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(235,255,255,1)'); gr.addColorStop(0.12, 'rgba(160,250,245,0.9)'); gr.addColorStop(0.35, 'rgba(60,200,210,0.28)'); gr.addColorStop(1, 'rgba(20,120,140,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (sprite = c);
}

/**
 * Acceptance: the cave lights up by itself, like a glow-worm grotto (after the author's reference): hundreds of tiny
 * blue-green points across the roof, gathered in long sweeping bands, each hanging a faint thread of silk, twinkling,
 * waking slowly from a few into many over about 25 s, and reflected in the water as soft vertical streaks.
 * Then path(side): glowing threads rise from the water on that side, the light running along them that way.
 */
export class CaveLights {
  private worms: Worm[] = [];
  private t0 = performance.now();
  /** (27 Nov) The way out, once shown: the side it is on, and when. */
  private pathSide: -1 | 1 | null = null;
  private pathAt = 0;
  private brightAt: number | null = null;
  private fadeAt: number | null = null;
  vis = 0;

  constructor() {
    // the bands: long arcs across the roof, as the worms gather along the rock's ridges
    const bands = [
      { x0: -0.05, y0: 0.62, x1: 0.55, y1: 0.08, n: 170, spread: 0.07 },
      { x0: 0.25, y0: 0.55, x1: 0.85, y1: 0.18, n: 140, spread: 0.06 },
      { x0: 0.6, y0: 0.05, x1: 1.05, y1: 0.42, n: 90, spread: 0.08 },
      { x0: 0.0, y0: 0.12, x1: 0.35, y1: 0.02, n: 40, spread: 0.1 },
    ];
    for (const b of bands) {
      for (let i = 0; i < b.n; i++) {
        const u = Math.random();
        const cx = b.x0 + (b.x1 - b.x0) * u, cy = b.y0 + (b.y1 - b.y0) * u - Math.sin(u * Math.PI) * 0.06;
        const off = (Math.random() + Math.random() + Math.random() - 1.5) * b.spread; // denser in the middle of a band
        this.worms.push({
          x: cx + off * 0.6, y: cy + off, r: 0.6 + Math.random() * 1.6, silk: 0.008 + Math.pow(Math.random(), 2) * 0.06,
          b: 0.35 + Math.random() * 0.65, ph: Math.random() * 6.28,
          wake: Math.pow(Math.random(), 0.8) * 22 + Math.abs(u - 0.5) * 6, // the middle of each band wakes first
        });
      }
    }
    // a few strays in the dark
    for (let i = 0; i < 40; i++) this.worms.push({ x: Math.random(), y: Math.random() * 0.6, r: 0.6 + Math.random(), silk: 0.01, b: 0.3 + Math.random() * 0.4, ph: Math.random() * 6.28, wake: 5 + Math.random() * 20 });
  }

  /**
   * (27 Nov) The way out: no separate path any more. The glow-worms themselves show it: waves of light run across the
   * roof towards that side, one after another, each worm brightening as a wave reaches it and dimming after, so the
   * light keeps travelling the way to go.
   */
  path(side: -1 | 1): void { this.pathSide = side; this.pathAt = performance.now(); }
  /** Following it: the path brightens, then everything fades. */
  brighten(): void { this.brightAt = performance.now(); }
  fade(): void { this.fadeAt = performance.now(); }
  get done(): boolean { return this.fadeAt !== null && performance.now() - this.fadeAt > 6000; }

  draw(g: CanvasRenderingContext2D, w: number, h: number, now: number): void {
    const age = (now - this.t0) / 1000, t = now / 1000;
    const fadeK = this.fadeAt === null ? 1 : Math.max(0, 1 - (now - this.fadeAt) / 5000);
    this.vis = Math.min(1, age / 3) * fadeK;
    if (this.vis < 0.005) return;
    const spr = glowSprite();
    const S = Math.min(w, h) / 900;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const lit: Worm[] = [];
    // (27 Nov) the silk threads all in one stroke (they were ~480 separate ones: part of the lag)
    g.strokeStyle = `rgba(120,230,225,${0.13 * this.vis})`; g.lineWidth = 0.8;
    g.beginPath();
    for (const wm of this.worms) {
      if (age - wm.wake <= 0.5) continue;
      g.moveTo(wm.x * w, wm.y * h); g.lineTo(wm.x * w, (wm.y + wm.silk) * h);
    }
    g.stroke();
    // the waves towards the way out: they come in over 3 s once the path is shown, stronger as you follow it
    const waveK = this.pathSide === null ? 0 : Math.min(1, (now - this.pathAt) / 3000) * (this.brightAt === null ? 1 : 1 + 0.4 * Math.min(1, (now - this.brightAt) / 3000));
    for (const wm of this.worms) {
      const on = Math.max(0, Math.min(1, (age - wm.wake) / 3));
      if (on <= 0) continue;
      const tw = 0.75 + 0.25 * Math.sin(t * (0.6 + wm.ph * 0.1) + wm.ph);
      let lift = 1;
      if (waveK > 0) {
        // how far across towards the way out this worm is (0 the far side .. 1 the way out), a little uneven
        const along = (this.pathSide! > 0 ? wm.x : 1 - wm.x) + 0.04 * Math.sin(wm.ph * 3);
        const pulse = Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * (along * 1.6 - t / 2.6)), 6);
        // between the waves they rest dimmer, so the travelling light stands out
        lift = 1 + waveK * (1.6 * pulse - 0.45);
      }
      const a = wm.b * on * tw * this.vis * lift;
      const x = wm.x * w, y = wm.y * h, r = wm.r * S;
      // the light, a little larger as a wave passes
      const s = r * 11 * (1 + 0.25 * Math.max(0, lift - 1));
      g.globalAlpha = Math.min(1, a * 1.3);
      g.drawImage(spr, x - s / 2, y - s / 2, s, s);
      g.globalAlpha = 1;
      if (wm.b > 0.75 && on > 0.5) lit.push(wm);
    }
    // (27 Nov) no reflections drawn low on the screen any more, and no separate path: the worms show the way
    g.restore();
    // (27 Nov) no warm glows in the water under the worms (they read as yellow lights over the cave): only the worms
    theLake.lights = []; void lit;
    theLake.churn = 0.05;
  }
}

// ---------------------------------------------------------------- calm: the flow under the still surface
/**
 * Calm: once the water is still, threads of light under it, swaying, the glow running along them as a wave in the
 * direction the water flows (side), with sparks drifting that way; and round your palm, the water parting and
 * flowing past towards that side.
 */
export class FlowLines {
  /** How visible the flow is (0 to 1), eased towards `show`. */
  private k = 0;
  show = 0;
  /** Where your palm is in the water (0 to 1 of the screen), or null. */
  palmAt: { x: number; y: number } | null = null;
  /** The hand model's 21 points (mirrored, 0 to 1 of the camera image), when it sees the hand. */
  hand: { x: number; y: number }[] | null = null;
  /** The light on your hand while it is in the water (0 to 1); on from the moment you put it in. */
  handLight = 0; // (26 Nov: off; the water's swirl round the hand is the effect now)
  private hk = 0;
  private wisps = Array.from({ length: 16 }, (_, i) => ({ o: (i / 15 - 0.5) * 1.8, ph: Math.random() * 6.28, sp: 0.25 + Math.random() * 0.3, amp: 0.08 + Math.random() * 0.18, warm: Math.random() < 0.25 }));
  private last = performance.now();
  private threads: GlowThreads;
  private motes = Array.from({ length: 40 }, () => ({ a: Math.random() * Math.PI * 2, r: 0.3 + Math.random(), u: Math.random() }));
  private fadeAt: number | null = null;
  constructor(public side: -1 | 1 = 1) {
    // (26 Nov) lying across the water, half as many as before
    this.threads = new GlowThreads(side, { x0: -0.02, x1: 1.02, y0: 0.22, y1: 0.98 }, 7, 'violet', true);
  }
  fade(): void { this.fadeAt = performance.now(); }
  get done(): boolean { return this.fadeAt !== null && performance.now() - this.fadeAt > 5000; }

  /**
   * Your hand in the water (26 Nov, after the author's references): the edges of your fingers lit warm orange from
   * within, and translucent cyan wisps streaming along your hand, from behind the wrist, between the fingers and on
   * past the tips, curling as they go.
   */
  private drawHand(g: CanvasRenderingContext2D, w: number, h: number, now: number): void {
    const v = document.getElementById('video') as HTMLVideoElement | null;
    const vw = v?.videoWidth || 640, vh = v?.videoHeight || 480;
    const sc = Math.max(w / vw, h / vh), dw = vw * sc, dh = vh * sc, ox = (w - dw) / 2, oy = (h - dh) / 2;
    const P = (p: { x: number; y: number }) => ({ x: ox + p.x * dw, y: oy + p.y * dh });
    const pts = this.hand!.map(P);
    const K = this.hk, t = now / 1000;
    const wrist = pts[0], mid = pts[9], tip = pts[12];
    const len = Math.hypot(tip.x - wrist.x, tip.y - wrist.y) || 1;
    const ax = (tip.x - wrist.x) / len, ay = (tip.y - wrist.y) / len; // along the hand
    const nx = -ay, ny = ax; // across it
    const palmW = Math.max(len * 0.45, Math.hypot(pts[5].x - pts[17].x, pts[5].y - pts[17].y));
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round'; g.lineJoin = 'round';
    // the warm light along the fingers
    const chains = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
    const stroke = (ws: number, col: string, blur: number) => {
      g.filter = blur ? `blur(${blur}px)` : 'none';
      g.strokeStyle = col; g.lineWidth = ws;
      for (const ch of chains) { g.beginPath(); ch.forEach((i, j) => (j ? g.lineTo(pts[i].x, pts[i].y) : g.moveTo(pts[i].x, pts[i].y))); g.stroke(); }
    };
    stroke(palmW * 0.32, `rgba(255,120,40,${0.28 * K})`, 10);
    stroke(palmW * 0.12, `rgba(255,170,90,${0.45 * K})`, 3);
    // the fingertips glowing a little more
    g.filter = 'blur(6px)';
    for (const i of [4, 8, 12, 16, 20]) { g.fillStyle = `rgba(255,150,70,${0.35 * K})`; g.beginPath(); g.arc(pts[i].x, pts[i].y, palmW * 0.12, 0, Math.PI * 2); g.fill(); }
    // the wisps, streaming from behind the wrist along the hand and away past the fingertips
    for (const ws of this.wisps) {
      const N = 30;
      const pp: [number, number][] = [];
      for (let j = 0; j <= N; j++) {
        const s = -0.7 + (j / N) * 2.2; // along the hand: -0.7 behind the wrist .. 1.5 past the fingertips
        const flow = s * 5 - t * ws.sp * 6 + ws.ph;
        const off = ws.o * palmW * 0.75 + Math.sin(flow) * ws.amp * palmW + Math.sin(flow * 0.43 + ws.ph) * ws.amp * palmW * 1.4 * Math.max(0, s - 0.6);
        pp.push([mid.x + ax * (s - 0.45) * len + nx * off, mid.y + ay * (s - 0.45) * len + ny * off]);
      }
      const a0 = pp[0], a1 = pp[N];
      const gr = g.createLinearGradient(a0[0], a0[1], a1[0], a1[1]);
      const c = ws.warm ? '255,170,110' : '170,240,240';
      gr.addColorStop(0, `rgba(${c},0)`); gr.addColorStop(0.35, `rgba(${c},${0.35 * K})`); gr.addColorStop(0.7, `rgba(${c},${0.28 * K})`); gr.addColorStop(1, `rgba(${c},0)`);
      g.strokeStyle = gr;
      const path = () => { g.beginPath(); pp.forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y))); };
      g.filter = 'blur(4px)'; g.lineWidth = 5; path(); g.stroke();
      g.filter = 'none'; g.lineWidth = 0.9; path(); g.stroke();
    }
    g.filter = 'none';
    g.restore();
  }

  draw(g: CanvasRenderingContext2D, w: number, h: number, now: number): void {
    const dt = Math.min(80, now - this.last); this.last = now;
    const target = this.fadeAt === null ? this.show : 0;
    this.k += (target - this.k) * (1 - Math.exp(-dt / 2000));
    this.hk += ((this.fadeAt === null ? this.handLight : 0) - this.hk) * (1 - Math.exp(-dt / 1500));
    if (this.hand && this.hk > 0.01) this.drawHand(g, w, h, now);
    if (this.k < 0.01) return;
    this.threads.k = this.k * 0.8;
    this.threads.palm = null; // (26 Nov) the lines no longer bend round the palm: the palm only disperses the filter
    this.threads.draw(g, w, h, now, dt);
    g.save();
    g.globalCompositeOperation = 'lighter';
    // round the palm: the water parting and flowing past towards the side
    const palmMotes = false as boolean; // (26 Nov) off: the palm only disperses the filter now
    if (palmMotes && this.palmAt) {
      const px = this.palmAt.x * w, py = this.palmAt.y * h, R = Math.min(w, h) * 0.09;
      for (const m of this.motes) {
        m.u = (m.u + (dt / 1000) * 0.35) % 1;
        const along = (m.u - 0.5) * 2;
        const x = px + this.side * along * R * 2.2;
        const y = py + Math.sin(m.a) * R * m.r * (1 - 0.5 * Math.abs(along)) * 0.7;
        const a = 0.7 * this.k * (1 - Math.abs(along));
        g.fillStyle = `rgba(200,200,255,${a})`; g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill();
      }
      const rg = g.createRadialGradient(px, py, 0, px, py, R * 1.4);
      rg.addColorStop(0, `rgba(170,170,255,${0.12 * this.k})`); rg.addColorStop(1, 'rgba(170,170,255,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(px, py, R * 1.4, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
}
