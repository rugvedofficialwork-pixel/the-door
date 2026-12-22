/**
 * Kindness in the field (26 Nov, after the author's reference): glowing dandelion seeds flying past you.
 *
 * A large dandelion head glows low in one corner, its seeds standing out all round it on their fine stalks. As you
 * open your arms they let go, a few at a time and more the wider your arms are, and drift up and across the screen
 * on the air, turning slowly, fluttering; near ones larger and softer, far ones small and sharp, all blue-white
 * light with feathery crowns. Tiny motes of light hang in the dark around them. Along the bottom, glass lotuses
 * (generated artwork) blossom one by one from the middle outwards, more of them as your arms open wider.
 */
import type { Effect, EffectInput } from './effects';
import { cue, getEngine } from '../audio/spatial';

/** (28 Nov) How long the little flowers take to fade once your hands are dropped. */
const FADE_MS = 3000;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOut = (x: number) => 1 - (1 - x) * (1 - x);
const smoothstep = (x: number) => x * x * (3 - 2 * x);
/** Eases past 1 a little and settles back: a flower opening out. */
const backOut = (x: number) => { const c = 1.4; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

/** One seed, drawn once: a thin stalk, the crown at its top, and a fan of fine filaments, glowing. */
function seedSprite(variant: number): HTMLCanvasElement {
  const S = 160, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!;
  const cx = S / 2, crownY = S * 0.34, baseY = S * 0.96;
  g.lineCap = 'round';
  // the glow round the crown
  const halo = g.createRadialGradient(cx, crownY, 0, cx, crownY, S * 0.34);
  halo.addColorStop(0, 'rgba(170,200,255,0.35)'); halo.addColorStop(1, 'rgba(120,160,255,0)');
  g.fillStyle = halo; g.fillRect(0, 0, S, S);
  // the stalk down to the seed
  g.strokeStyle = 'rgba(200,220,255,0.75)'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(cx, crownY); g.quadraticCurveTo(cx + 2 * (variant - 1), (crownY + baseY) / 2, cx, baseY); g.stroke();
  g.fillStyle = 'rgba(220,235,255,0.9)'; g.beginPath(); g.ellipse(cx, baseY - 3, 1.6, 4, 0, 0, Math.PI * 2); g.fill();
  // the crown: a fan of fine filaments, each curving out and down a little, with soft tips
  const n = 46 + variant * 6;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI + (i / (n - 1)) * Math.PI + (Math.random() - 0.5) * 0.06; // the upper half-circle
    const L = S * (0.24 + Math.random() * 0.06);
    const ex = cx + Math.cos(a) * L, ey = crownY + Math.sin(a) * L * 0.62 + L * 0.12;
    g.strokeStyle = `rgba(215,230,255,${0.32 + Math.random() * 0.3})`; g.lineWidth = 0.6;
    g.beginPath(); g.moveTo(cx, crownY); g.quadraticCurveTo(cx + Math.cos(a) * L * 0.6, crownY + Math.sin(a) * L * 0.5, ex, ey); g.stroke();
    // feathery tips
    for (let k = 0; k < 3; k++) {
      const ta = a + (Math.random() - 0.5) * 0.9, tl = L * 0.12;
      g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + Math.cos(ta) * tl, ey + Math.sin(ta) * tl + tl * 0.4); g.stroke();
    }
  }
  // the bright point where they meet
  g.fillStyle = 'rgba(240,248,255,0.95)'; g.beginPath(); g.arc(cx, crownY, 2, 0, Math.PI * 2); g.fill();
  return c;
}

/** The glass lotus (generated artwork, 26 Nov): a closed bud and the same lotus in full bloom, both on black. */
let tints: HTMLCanvasElement[] = [];
let budImg: HTMLCanvasElement | null = null, bloomImg: HTMLCanvasElement | null = null, topImg: HTMLCanvasElement | null = null, loading = false;
/** Load a picture on black and key the black away: the darker a pixel, the more see-through (the glass stays). */
function keyed(src: string, done: (c: HTMLCanvasElement) => void): void {
  const im = new Image();
  im.onload = () => {
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const g = c.getContext('2d')!; g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), px = d.data;
    for (let i = 0; i < px.length; i += 4) {
      const m = Math.max(px[i], px[i + 1], px[i + 2]);
      const a = Math.min(1, Math.max(0, (m - 10) / 120));
      px[i + 3] = Math.round(a * 255);
      if (a > 0) { const k = Math.min(1 / Math.max(a, 0.2), 2.5); px[i] = Math.min(255, px[i] * k); px[i + 1] = Math.min(255, px[i + 1] * k); px[i + 2] = Math.min(255, px[i + 2] * k); }
    }
    g.putImageData(d, 0, 0);
    done(c);
  };
  im.src = src;
}
function loadLotus(): void {
  if (loading) return;
  loading = true;
  keyed('./flowers/lotus-bud.png', (c) => (budImg = c));
  keyed('./flowers/lotus-bloom.png', (c) => (bloomImg = c));
  // (26 Nov) the flower now: glowing pink, seen from above
  keyed('./flowers/flower-top.png', (c) => {
    topImg = c;
    // the same flower in white and in a very light yellow, for the tiny ones
    const tint = (filter: string) => { const t = document.createElement('canvas'); t.width = c.width; t.height = c.height; const g = t.getContext('2d')!; g.filter = filter; g.drawImage(c, 0, 0); return t; };
    tints = [c, tint('saturate(0.08) brightness(1.35)'), tint('saturate(0.2) sepia(0.55) saturate(2.2) hue-rotate(8deg) brightness(1.7)')];
  });
}
const ready = (im: HTMLCanvasElement | null): im is HTMLCanvasElement => !!im;
interface Lotus { x: number; y: number; size: number; born: number; ph: number; chimed: boolean; flip: 1 | -1; tilt: number; lum: number; heart?: boolean; onPalm?: boolean; fadeAt?: number; vx: number; vy: number; tint: number }

interface Seed { x: number; y: number; vx: number; vy: number; z: number; rot: number; spin: number; ph: number; v: number; age: number }
interface Held { a: number; v: number; on: boolean }

export class Dandelions implements Effect {
  bloomed: number[] = [];
  private sprites: HTMLCanvasElement[] | null = null;
  private seeds: Seed[] = [];
  private held: Held[] = [];
  private motes = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), r: 0.4 + Math.random() * 1.4, ph: Math.random() * 6.28 }));
  private side: -1 | 1 = Math.random() < 0.5 ? -1 : 1; // which corner the head is in; the seeds fly the other way
  private acc = 0;
  private t = 0;
  private I = 0;
  private lotuses: Lotus[] = [];
  /** While true, a flower opens wherever your hand goes. */
  follow = false;
  private lastAt: { left: { x: number; y: number } | null; right: { x: number; y: number } | null } = { left: null, right: null };
  private lastBloom = { left: 0, right: 0 }; // (26 Nov) one clock per hand: both hands make flowers
  private nextSeed = 3000;
  private heartAt: { x: number; y: number } | null = null;
  /** (28 Nov) Each hand: where it was last frame, since when it has been up and steady (null: down or dropping). */
  private hand = { left: { x: 0, y: 1, upSince: null as number | null }, right: { x: 0, y: 1, upSince: null as number | null } };
  /** When a hand was last up; once both have been down a while, the little flowers fade away. */
  private lastUpT = -1e9;
  private faded = false;
  private sparks: { x: number; y: number; vx: number; vy: number; age: number; max: number; c: number }[] = [];
  /** The big dandelion head (off since 26 Nov: the seeds only drift by now and then). */
  private showHead = false;

  constructor(private motion = 1) {
    loadLotus();
    // the head's seeds: all round the upper part of the sphere
    for (let i = 0; i < 64; i++) this.held.push({ a: -Math.PI * 1.05 + Math.random() * Math.PI * 1.25, v: Math.floor(Math.random() * 3), on: true });
  }

  /** The head's centre and size on screen. */
  private head(w: number, h: number) { return { x: this.side < 0 ? w * 0.1 : w * 0.9, y: h * 0.86, r: Math.min(w, h) * 0.2 }; }

  update(dt: number, inp: EffectInput, vis: number, w: number, h: number): void {
    this.t += dt;
    this.I += (clamp01(inp.intensity) - this.I) * (1 - Math.exp(-dt / 800));
    if (!this.sprites) this.sprites = [0, 1, 2].map(seedSprite);
    // (26 Nov) only now and then: one or two seeds drifting by in front of you
    this.acc += dt * this.motion;
    void w; void h;
    if (vis > 0.05 && this.acc > this.nextSeed) {
      this.acc = 0; this.nextSeed = 7000 + Math.random() * 9000;
      const n = Math.random() < 0.6 ? 1 : 2;
      for (let i = 0; i < n; i++) this.spawn(this.side < 0 ? -0.08 : 1.08, 0.3 + Math.random() * 0.5, Math.floor(Math.random() * 3), 1.1 + Math.random() * 0.7);
      cue('br.field.seedpass', { dir: -this.side }); // heard drifting past, the same way
    }
    const dts = dt / 1000;
    for (const s of this.seeds) {
      s.age += dt;
      // the air carries them up and across, faster the nearer they are; each flutters and turns slowly
      const flutter = Math.sin(this.t / 700 + s.ph) * 0.02;
      s.x += (s.vx + flutter) * dts * s.z;
      s.y += (s.vy + Math.cos(this.t / 900 + s.ph) * 0.012) * dts * s.z;
      s.rot += s.spin * dts;
    }
    this.seeds = this.seeds.filter((s) => s.x > -0.2 && s.x < 1.2 && s.y > -0.25 && s.age < 40000);
    // (28 Nov) is each hand up? Up means above the bottom of the picture and not falling: a hand being dropped
    // (moving down fast, or gone low) makes no flowers on its way down, and must be up and steady again for 0.35 s
    for (const k of ['left', 'right'] as const) {
      const hp = inp.hands[k], st = this.hand[k];
      if (!hp) { st.upSince = null; continue; }
      const vy = dt > 0 ? (hp.y - st.y) / (dt / 1000) : 0; // screen heights a second, + is down
      st.x = hp.x; st.y = hp.y;
      if (hp.y > 0.86 || vy > 0.55) st.upSince = null;
      else { st.upSince ??= this.t; this.lastUpT = this.t; }
    }
    const steady = (k: 'left' | 'right') => { const u = this.hand[k].upSince; return u !== null && this.t - u > 350; };
    // both hands down for a moment: the little flowers fade gently (the one over your heart stays)
    if (this.follow && !this.faded && this.t - this.lastUpT > 700) {
      this.faded = true;
      for (const l of this.lotuses) if (!l.heart && l.fadeAt === undefined) l.fadeAt = this.t;
    }
    if (this.t - this.lastUpT < 100) this.faded = false;
    this.lotuses = this.lotuses.filter((l) => l.fadeAt === undefined || this.t - l.fadeAt < FADE_MS);
    // while following: tiny flowers come out of your palm and drift gently away from it
    if (this.follow && vis > 0.05) {
      for (const k of ['left', 'right'] as const) {
        const hp = inp.hands[k];
        if (!hp || !steady(k)) continue;
        const awayFromHeart = Math.hypot((hp.x - inp.chest.x) * 1.6, hp.y - inp.chest.y) > 0.1;
        if (awayFromHeart && this.t - this.lastBloom[k] > 420) {
          this.lastBloom[k] = this.t; this.lastAt[k] = { x: hp.x, y: hp.y };
          this.tiny(hp.x, hp.y, 0.025);
        }
      }
    }
    // the tiny ones drift outwards, slowing as they go
    for (const l of this.lotuses) {
      if (!l.vx && !l.vy) continue;
      l.x += l.vx * (dt / 1000); l.y += l.vy * (dt / 1000);
      const d = Math.exp(-dt / 9000); l.vx *= d; l.vy *= d;
    }
    // (28 Nov) the heart flower opens over your palm (the hand on your chest) and rides on it; as you take the hand
    // away it stays behind and settles gently onto the middle of your chest, then follows your chest as you move
    const hl = this.lotuses.find((l) => l.heart);
    if (hl && inp.chest) {
      if (hl.onPalm) {
        const near = (['left', 'right'] as const).map((k) => inp.hands[k]).filter((p) => p && p.y < 0.97)
          .map((p) => ({ p, d: Math.hypot((p.x - inp.chest.x) * 1.6, p.y - inp.chest.y) })).sort((a, b) => a.d - b.d)[0];
        if (near && near.d < 0.22) {
          const k = 1 - Math.exp(-dt / 120);
          hl.x += (near.p.x + this.palmOff.x - hl.x) * k; hl.y += (near.p.y + this.palmOff.y - hl.y) * k;
        } else hl.onPalm = false; // the hand has moved away
      } else {
        const k = 1 - Math.exp(-dt / 700); // a slow, gentle glide to the middle of the chest
        hl.x += (inp.chest.x - hl.x) * k; hl.y += (inp.chest.y - hl.y) * k;
      }
      this.heartAt = { x: hl.x, y: hl.y };
    }
    // sparkles rising from the heart flower
    if (this.heartAt && vis > 0.05 && Math.random() < dt / 70) {
      const a = Math.random() * Math.PI * 2, r = 0.02 + Math.random() * 0.04;
      this.sparks.push({ x: this.heartAt.x + Math.cos(a) * r / 1.6, y: this.heartAt.y + Math.sin(a) * r, vx: Math.cos(a) * 0.012, vy: -0.015 - Math.random() * 0.02, age: 0, max: 1600 + Math.random() * 1600, c: Math.random() });
    }
    for (const sp of this.sparks) { sp.age += dt; sp.x += sp.vx * (dt / 1000); sp.y += sp.vy * (dt / 1000); }
    this.sparks = this.sparks.filter((sp) => sp.age < sp.max);
    for (const l of this.lotuses) {
      if (l.chimed || this.t - l.born < (l.heart ? 4000 : 1200)) continue;
      l.chimed = true;
      // (26 Nov) each flower rings where it opens: the heart's low and close at your chest, the tiny ones about you
      if (l.heart || Math.random() < 0.4) {
        try { getEngine()?.cueControl('br.field.bloom', 'at', { x: l.x, d: l.heart ? 0 : 0.05 + 0.25 * Math.random() }); } catch { /* no sound */ }
      }
    }
  }

  /** A flower opens at x, y (0 to 1 of the screen; the flower's middle), size as a share of the screen height. */
  private add(x: number, y: number, size: number): void {
    this.lotuses.push({ x: x + (Math.random() - 0.5) * 0.01, y, size, born: this.t, ph: Math.random() * 6.28, chimed: false, flip: Math.random() < 0.5 ? -1 : 1, tilt: (Math.random() - 0.5) * 0.18, lum: 0.75 + Math.random() * 0.25, vx: 0, vy: 0, tint: 0 });
  }
  /** The flower over your heart: large, opening where your hand rests. */
  heart(p: { x: number; y: number }, palm?: { x: number; y: number } | null): void {
    // (28 Nov) it opens on the palm resting on your chest, not on the chest itself; it rides on that hand (its wrist,
    // as tracked, plus the palm's offset from it) until the hand moves away
    const wrist = (['left', 'right'] as const).map((k) => this.hand[k]).filter((h) => h.upSince !== null && palm)
      .sort((a, b) => Math.hypot(a.x - palm!.x, a.y - palm!.y) - Math.hypot(b.x - palm!.x, b.y - palm!.y))[0];
    const at = palm ?? p;
    this.add(at.x, at.y, 0.085);
    const l = this.lotuses[this.lotuses.length - 1];
    l.heart = true; l.onPalm = !!palm; l.x = at.x;
    this.palmOff = palm && wrist ? { x: palm.x - wrist.x, y: palm.y - wrist.y } : { x: 0, y: -0.04 };
    this.heartAt = { ...at };
  }
  private palmOff = { x: 0, y: -0.04 };
  /** A tiny flower opening at x, y and drifting gently outwards, pink, white or very light yellow. */
  private tiny(x: number, y: number, speed: number): void {
    if (this.lotuses.length > 90) return;
    const a = Math.random() * Math.PI * 2, v = speed * (0.5 + Math.random());
    const r0 = 0.015 + Math.random() * 0.04; // each starts a little apart, so they never pile up
    this.add(x + Math.cos(a) * r0 / 1.6, y + Math.sin(a) * r0, 0.022 + Math.random() * 0.03);
    const l = this.lotuses[this.lotuses.length - 1];
    l.vx = Math.cos(a) * v / 1.6; l.vy = Math.sin(a) * v; l.tint = Math.random() < 0.45 ? 0 : Math.random() < 0.5 ? 1 : 2;
  }
  /** Flowers all around you: many tiny ones spreading out gently from where your hand was (or your heart). */
  /** (28 Nov) A hand is up now (or was, within the last second). */
  get handsUp(): boolean { return this.t - this.lastUpT < 1000; }
  /** Returns false (and opens nothing) when your hands have been dropped. */
  all(): boolean {
    if (!this.handsUp) return false;
    // (26 Nov) from both hands, in turn
    const fallback = this.heartAt ?? { x: 0.5, y: 0.6 };
    const froms = [this.lastAt.left ?? this.lastAt.right ?? fallback, this.lastAt.right ?? this.lastAt.left ?? fallback];
    for (let i = 0; i < 46; i++) window.setTimeout(() => { if (this.handsUp) { const f = froms[i % 2]; this.tiny(f.x, f.y, 0.09); } }, i * 120);
    return true;
  }

  private spawn(x: number, y: number, v: number, z: number): void {
    const dir = -this.side; // away from the head's corner
    this.seeds.push({ x, y, z, v, vx: dir * (0.065 + Math.random() * 0.07), vy: -(0.04 + Math.random() * 0.05), rot: (Math.random() - 0.5) * 0.8 + dir * 0.4, spin: (Math.random() - 0.5) * 0.25, ph: Math.random() * 6.28, age: 0 });
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, vis: number): void {
    if (vis <= 0.01 || !this.sprites) return;
    const t = this.t / 1000;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // the glass lotuses blossoming along the bottom: a bud rises and grows, then opens into full bloom with a glint,
    // then sways a little. Drawn as light ('lighter'), so the glass is see-through over the picture.
    // (26 Nov) each flower, seen from above, blossoms from its centre: it grows out of a point of light and turns open,
    // with a flash as it opens, then breathes and turns very slowly. Under the one over your heart, a pink glow
    // pulses like a slow heartbeat.
    if (ready(topImg)) {
      for (const l of this.lotuses) {
        const age = (this.t - l.born) / 1000;
        const D = h * l.size * 1.35; // its diameter
        const x = l.x * w, y = l.y * h;
        const open = clamp01(age / (l.heart ? 5 : 1.6)); // the heart flower appears very gradually
        const k = l.heart ? 0.05 + 0.95 * smoothstep(open) : 0.06 + 0.94 * backOut(easeOut(open));
        const breathe = 1 + 0.025 * Math.sin(t * 0.9 + l.ph);
        const turn = -0.9 * (1 - easeOut(open)) + t * 0.03 * l.flip + l.tilt;
        if (l.heart) {
          const beat = 0.6 + 0.4 * Math.pow(Math.max(0, Math.sin(t * 2.6)), 6) + 0.25 * Math.pow(Math.max(0, Math.sin(t * 2.6 - 0.5)), 6);
          const gr = ctx.createRadialGradient(x, y, 0, x, y, D * 1.6);
          gr.addColorStop(0, `rgba(255,150,190,${0.6 * beat * vis * Math.min(1, age / 5)})`);
          gr.addColorStop(0.4, `rgba(255,90,150,${0.25 * beat * vis * Math.min(1, age / 5)})`);
          gr.addColorStop(1, 'rgba(255,60,120,0)');
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gr;
          ctx.beginPath(); ctx.arc(x, y, D * 1.6, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        }
        ctx.save();
        ctx.globalCompositeOperation = 'screen'; // overlapping flowers stay soft (adding them blew out to white)
        ctx.translate(x, y); ctx.rotate(turn); ctx.scale(l.flip * k * breathe, k * breathe);
        const fade = l.fadeAt === undefined ? 1 : 1 - smoothstep(clamp01((this.t - l.fadeAt) / FADE_MS));
        ctx.globalAlpha = vis * l.lum * Math.min(1, age / (l.heart ? 3 : 0.4)) * fade;
        ctx.drawImage(tints[l.tint] ?? topImg, -D / 2, -D / 2, D, D);
        ctx.restore();
        // the flash as it opens
        const flash = l.heart ? Math.sin(clamp01((age - 2) / 3) * Math.PI) * 0.7 : 0.4 * Math.sin(clamp01((age - 0.3) / 0.8) * Math.PI);
        if (flash > 0.01) {
          const fg = ctx.createRadialGradient(x, y, 0, x, y, D * 0.35);
          fg.addColorStop(0, `rgba(255,235,245,${0.5 * flash * vis})`); fg.addColorStop(1, 'rgba(255,150,200,0)');
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = fg;
          ctx.beginPath(); ctx.arc(x, y, D * 0.35, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        }
      }
    } else if (ready(budImg) && ready(bloomImg)) {
      // (the glass lotus, kept only as a fallback while the new flower loads)
      for (const l of this.lotuses) {
        const age = (this.t - l.born) / 1000;
        const S = h * l.size * 1.25;
        const bx = l.x * w + Math.sin(t * 0.5 + l.ph) * S * 0.01, by = l.y * h + S * 0.5; // the flower's middle at (x, y)
        const sway = Math.sin(t * 0.4 + l.ph) * 0.025;
        const grow = easeOut(clamp01(age / 1.6)); // the bud rising up
        const open = smoothstep(clamp01((age - 1.2) / 2.2)); // opening into bloom
        ctx.save();
        ctx.globalCompositeOperation = 'source-over'; // the glass, its black keyed away
        ctx.translate(bx, by); ctx.rotate(sway + l.tilt); ctx.scale(l.flip, 1); // each a little different: mirrored, leaning, brighter or dimmer
        // the bud, fading as it opens
        if (open < 1) {
          const k = 0.35 + 0.65 * grow;
          ctx.globalAlpha = vis * (1 - open) * grow * l.lum;
          ctx.drawImage(budImg, -S * k / 2, -S * k, S * k, S * k);
        }
        // the bloom, opening out from it
        if (open > 0) {
          const k = 0.7 + 0.3 * backOut(open);
          ctx.globalAlpha = vis * open * l.lum;
          ctx.drawImage(bloomImg, -S * k / 2, -S * k, S * k, S * k);
          // a soft glint as it opens
          const glint = Math.sin(clamp01((age - 1.6) / 1.4) * Math.PI);
          if (glint > 0.01) {
            const gr = ctx.createRadialGradient(0, -S * 0.55, 0, 0, -S * 0.55, S * 0.45);
            gr.addColorStop(0, `rgba(235,225,255,${0.35 * glint * vis})`); gr.addColorStop(1, 'rgba(200,190,255,0)');
            ctx.globalAlpha = 1; ctx.fillStyle = gr; ctx.fillRect(-S / 2, -S, S, S);
          }
        }
        ctx.restore();
      }
    }
    // the heart flower's sparkles, rising and fading
    for (const sp of this.sparks) {
      const a = Math.sin(clamp01(sp.age / sp.max) * Math.PI) * vis;
      ctx.fillStyle = sp.c < 0.6 ? `rgba(255,170,205,${0.8 * a})` : `rgba(255,245,235,${0.8 * a})`;
      ctx.beginPath(); ctx.arc(sp.x * w, sp.y * h, 1.2 + 1.2 * (1 - sp.age / sp.max), 0, Math.PI * 2); ctx.fill();
    }
    // motes of light in the dark
    for (const m of this.motes) {
      const a = (0.25 + 0.35 * Math.sin(t * 0.7 + m.ph)) * vis;
      ctx.fillStyle = `rgba(160,190,255,${Math.max(0, a)})`;
      ctx.beginPath(); ctx.arc(m.x * w, (m.y - t * 0.004) % 1 * h + (m.y - t * 0.004 < 0 ? h : 0), m.r, 0, Math.PI * 2); ctx.fill();
    }
    // the head: a soft glowing heart and its seeds standing out all round on their stalks (off by default)
    if (this.showHead) {
    const hd = this.head(w, h);
    const core = ctx.createRadialGradient(hd.x, hd.y, 0, hd.x, hd.y, hd.r * 0.9);
    core.addColorStop(0, `rgba(210,225,255,${0.35 * vis})`); core.addColorStop(0.25, `rgba(140,175,255,${0.12 * vis})`); core.addColorStop(1, 'rgba(90,130,255,0)');
    ctx.fillStyle = core; ctx.beginPath(); ctx.arc(hd.x, hd.y, hd.r * 0.9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(230,240,255,${0.55 * vis})`;
    ctx.beginPath(); ctx.ellipse(hd.x, hd.y, hd.r * 0.16, hd.r * 0.1, 0, 0, Math.PI * 2); ctx.fill();
    const sz = hd.r * 0.8;
    for (const s of this.held) {
      if (!s.on) continue;
      const sway = Math.sin(t * 0.8 + s.a * 3) * 0.03;
      ctx.save();
      ctx.translate(hd.x, hd.y);
      ctx.rotate(s.a + Math.PI / 2 + sway); // the stalk points back to the heart, the crown outwards
      ctx.globalAlpha = 0.22 * vis;
      ctx.drawImage(this.sprites[s.v], -sz / 2, -sz * 1.05, sz, sz);
      ctx.restore();
    }
    }
    // the seeds in the air: far ones small and sharp, near ones larger and softer
    const sorted = this.seeds.slice().sort((a, b) => a.z - b.z);
    for (const s of sorted) {
      const size = Math.min(w, h) * 0.09 * s.z;
      const fadeIn = clamp01(s.age / 800);
      ctx.save();
      ctx.translate(s.x * w, s.y * h);
      ctx.rotate(s.rot);
      ctx.globalAlpha = (0.55 + 0.35 / s.z) * fadeIn * vis;
      if (s.z > 1.2) ctx.filter = `blur(${Math.min(4, (s.z - 1.2) * 4).toFixed(1)}px)`;
      ctx.drawImage(this.sprites[s.v], -size / 2, -size * 0.34, size, size);
      ctx.filter = 'none';
      ctx.restore();
    }
    ctx.restore();
  }
}
