/**
 * The door (Part A), zoomed in, from generated artwork (Figma, 26 Nov): an antique carved wooden double door
 * (public/door/door.png) and an ornate brass pull handle (public/door/handle.png, on black, keyed out here).
 *
 *   - The picture is zoomed so the two plain stiles beside the seam sit 7 cm apart on screen (CSS centimetres:
 *     96 px to the inch), and always covers the screen. A handle stands on each stile, two thirds of the screen high,
 *     centred, glowing softly and pulsing while the door is closed.
 *   - The glow (26 Nov, after the author's reference): warm light leaking through the seam; as the door begins to
 *     open, an overexposed white gap with a soft orange bloom round it and haze the light spills into, out to each
 *     side; film grain over it all, like a photograph. (The cobweb is gone.)
 *   - Opening (`open`, 0 to 1, from the gesture hook portalOpen): each leaf (the picture's half) swings away about
 *     its outer edge, drawn in vertical strips so the far edge recedes in perspective, and the light pours through.
 *
 * through(): a slow flash, then out to light (the field) or to dark (the cave).
 */
import { getEngine } from '../../audio/spatial';

type RGB = [number, number, number];
const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a))})`;
const WARM: RGB = [255, 190, 110];
const GOLD: RGB = [255, 222, 150];
const CM = 96 / 2.54; // CSS pixels per centimetre
const LOW = 8; // (27 Nov) the soft glows are drawn at an eighth of the size
const LEAF_ALPHA = 0.5; // (26 Nov) a translucent overlay: you see yourself through the door, at half strength
const smooth = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

// ---- the artwork: where things are in door.png (1536 x 1024), measured from the picture
const ART = { w: 1536, h: 1024, seam: 766, stileL: 691, stileR: 839 };

let doorImg: HTMLImageElement | null = null;
let handleImg: HTMLCanvasElement | null = null;
/** Load the artwork once (the handle keyed off its black background and cropped to itself). */
function loadArt(): void {
  if (doorImg) return;
  doorImg = new Image();
  doorImg.src = './door/door.png';
  void doorImg.decode?.().catch(() => { /* drawn when it arrives */ });
  const h = new Image();
  h.onload = () => {
    const c = document.createElement('canvas');
    c.width = h.width; c.height = h.height;
    const g = c.getContext('2d')!;
    g.drawImage(h, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    let x0 = c.width, x1 = 0, y0 = c.height, y1 = 0;
    for (let i = 0; i < p.length; i += 4) {
      const m = Math.max(p[i], p[i + 1], p[i + 2]);
      const a = Math.max(0, Math.min(1, (m - 14) / 36)); // black -> clear, metal -> solid, a soft edge between
      p[i + 3] = Math.round(a * 255);
      if (a > 0.5) { const px = (i / 4) % c.width, py = Math.floor(i / 4 / c.width); if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
    }
    g.putImageData(d, 0, 0);
    const out = document.createElement('canvas');
    out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
    out.getContext('2d')!.drawImage(c, -x0, -y0);
    handleImg = out;
  };
  h.src = './door/handle.png';
}

/** (27 Nov) Load and prepare the door's pictures ahead of time, so its first frame does not stall the screen. */
export function preloadDoorArt(): void {
  loadArt(); grain();
  // and draw an open door once, off screen, so the glow's first frame (its blurs) is ready before the real one
  try {
    const c = document.createElement('canvas'); c.width = 640; c.height = 360;
    const d = new DoorArt(() => 0.5, 'sky');
    d.draw(c.getContext('2d')!, 640, 360, performance.now());
  } catch { /* only a warm-up */ }
}

/** Film grain, made once: a tile of soft noise laid over the door so the light reads like a photograph. */
let grainTile: HTMLCanvasElement | null = null;
function grain(): HTMLCanvasElement {
  if (grainTile) return grainTile;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!, d = g.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0);
  return (grainTile = c);
}

export class DoorArt {
  private born = performance.now();
  private throughAt: number | null = null;
  /** Soft streaks of haze the light spills into, out to each side of the gap. */
  private haze: { y: number; len: number; th: number; side: -1 | 1; k: number; ph: number; tilt: number }[] = [];
  private readonly THROUGH_MS = 6800;
  /** Whether the handles are held (set by the opening gesture): they light up to confirm it. */
  grip: () => boolean = () => false;
  private gripK = 0;
  private heldOnce = false;
  /** When it first stood fully open: from then it keeps swinging, more and more slowly, instead of stopping dead. */
  private fullAt: number | null = null;
  private lastNow = performance.now();
  /** Small canvases for the soft glows (drawn at 1/LOW size, blurred there, stretched over the screen). */
  private lows: CanvasRenderingContext2D[] = [];
  private low(i: number, w: number, h: number): CanvasRenderingContext2D {
    let c = this.lows[i];
    const lw = Math.max(1, Math.ceil(w / LOW)), lh = Math.max(1, Math.ceil(h / LOW));
    if (!c) { const cv = document.createElement('canvas'); c = this.lows[i] = cv.getContext('2d')!; }
    if (c.canvas.width !== lw || c.canvas.height !== lh) { c.canvas.width = lw; c.canvas.height = lh; }
    c.setTransform(1, 0, 0, 1, 0, 0); c.filter = 'none'; c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, lw, lh);
    c.setTransform(1 / LOW, 0, 0, 1 / LOW, 0, 0); // draw in screen coordinates
    return c;
  }
  private lowDraw(i: number, g: CanvasRenderingContext2D): void {
    const c = this.lows[i]; c.filter = 'none';
    g.save(); g.globalCompositeOperation = 'lighter'; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(c.canvas, 0, 0, c.canvas.width * LOW, c.canvas.height * LOW); g.restore();
  }

  get done(): boolean { return this.throughAt !== null && performance.now() - this.throughAt > this.THROUGH_MS; }

  constructor(private open: () => number, readonly beyond: 'sky' | 'cave' = 'sky') {
    loadArt();
    for (let i = 0; i < 9; i++) {
      this.haze.push({
        y: (Math.random() - 0.5) * 0.5, len: 0.25 + Math.random() * 0.4, th: 0.02 + Math.random() * 0.05,
        side: i % 2 ? 1 : -1, k: 0.4 + Math.random() * 0.6, ph: Math.random() * 6.28, tilt: (Math.random() - 0.5) * 0.25,
      });
    }
  }
  through(): void { this.throughAt ??= performance.now(); }

  draw(g: CanvasRenderingContext2D, w: number, h: number, now: number): void {
    const img = doorImg;
    if (!img || !img.complete || !img.naturalWidth) return; // (a moment while the picture loads)
    const appear = Math.min(1, (now - this.born) / 2200);
    let fade = appear * appear * (3 - 2 * appear);
    let open = Math.max(0, Math.min(1, this.open()));
    let flash = 0, outK = 0;
    if (this.throughAt !== null) {
      const k = (now - this.throughAt) / this.THROUGH_MS;
      open = 1;
      // (26 Nov) the glow holds, fully open, for a moment; then straight into darkness
      const ms = now - this.throughAt;
      flash = 0; void k;
      outK = smooth((ms - 1400) / 1300); // (twice as long, 26 Nov)
    }
    const t = now / 1000;
    const cx = w / 2, ym = h / 2;
    const gdt = Math.min(80, now - this.lastNow); this.lastNow = now;
    const held = this.grip() && this.throughAt === null;
    if (held && !this.heldOnce) { this.heldOnce = true; try { getEngine()?.cueControl('br.door.open', 'grip', 1); } catch { /* no sound */ } }
    this.gripK += ((held ? 1 : 0) - this.gripK) * (1 - Math.exp(-gdt / 220));
    // the zoom: the stiles 7 cm apart (never so far apart they leave the screen), and the picture covering the screen
    const gap = Math.min(7 * CM, w * 0.6);
    const sc = Math.max(gap / (ART.stileR - ART.stileL), w / ART.w, h / ART.h);
    const sx = (x: number) => cx + (x - ART.seam) * sc; // picture x -> screen x (the seam at the centre)
    const top = ym - (ART.h / 2) * sc, dh = ART.h * sc;
    const far: RGB = this.beyond === 'sky' ? [225, 238, 255] : [110, 175, 180];

    g.save();
    // ---------------------------------------------------------------- the light behind the door
    {
      g.globalCompositeOperation = 'lighter';
      const core = (0.1 + 0.65 * open + 0.5 * flash) * fade;
      const gl = g.createRadialGradient(cx, ym, 0, cx, ym, Math.max(w, h) * (0.35 + 0.45 * open));
      gl.addColorStop(0, rgba(open > 0.3 ? far : GOLD, core));
      gl.addColorStop(0.4, rgba(WARM, core * 0.5));
      gl.addColorStop(1, rgba(WARM, 0));
      g.fillStyle = gl; g.fillRect(0, 0, w, h);
    }

    // ---------------------------------------------------------------- the two leaves, and a handle on each
    if (open >= 0.995) this.fullAt ??= now;
    const drift = this.fullAt === null ? 0 : 0.22 * (1 - Math.exp(-(now - this.fullAt) / 2500)); // keeps going, gently
    const theta = open * 1.35 + drift; // up to about 77 degrees, then on a little further
    const S = 32; // strips per leaf
    for (const side of [-1, 1] as const) {
      // the leaf in picture columns: hinge (outer edge) to seam
      const pxHinge = side < 0 ? 0 : ART.w, pxSeam = ART.seam;
      const xh = sx(pxHinge), W = Math.abs(sx(pxSeam) - xh); // its width on screen (the hinge may be off screen)
      const scale = (u: number) => 1 - 0.18 * Math.sin(theta) * u; // the far edge recedes as it swings away
      const X = (u: number) => xh - side * u * W * Math.cos(theta);
      if (Math.cos(theta) * W < 2) continue;
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = LEAF_ALPHA * fade;
      for (let i = 0; i < S; i++) {
        const u0 = i / S, u1 = (i + 1) / S, um = (u0 + u1) / 2;
        const xa = X(u0), xb = X(u1);
        const dx = Math.min(xa, xb), dw = Math.abs(xb - xa) + 0.8; // a hair of overlap: no seams between strips
        if (dx > w || dx + dw < 0) continue;
        const s = scale(um);
        const c0 = pxHinge + (pxSeam - pxHinge) * u0, c1 = pxHinge + (pxSeam - pxHinge) * u1;
        g.drawImage(img, Math.min(c0, c1), 0, Math.abs(c1 - c0), ART.h, dx, ym + (top - ym) * s, dw, dh * s);
      }
      g.globalAlpha = 1;
      // turning away: the leaf darkens
      const shade = 0.5 + 0.5 * Math.cos(theta);
      if (shade < 0.999) {
        g.fillStyle = `rgba(10,6,3,${(1 - shade) * 0.75 * LEAF_ALPHA * fade})`; // (darkening only as much as the leaf covers)
        g.beginPath();
        g.moveTo(X(0), ym + (top - ym) * scale(0)); g.lineTo(X(1), ym + (top - ym) * scale(1));
        g.lineTo(X(1), ym + (top + dh - ym) * scale(1)); g.lineTo(X(0), ym + (top + dh - ym) * scale(0)); g.closePath(); g.fill();
      }
      // the leaf's seam edge, rimmed by the light behind
      if (open > 0.005) {
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = rgba(GOLD, (0.25 + 0.5 * open) * fade); g.lineWidth = 2;
        g.beginPath(); g.moveTo(X(1), ym - (ym - top) * scale(1)); g.lineTo(X(1), ym + (top + dh - ym) * scale(1)); g.stroke();
      }
      // the handle on its stile, two thirds of the screen high (doubled, 26 Nov), centred
      const hu = ((side < 0 ? ART.stileL : ART.stileR) - pxHinge) / (pxSeam - pxHinge);
      const closed = this.throughAt === null ? Math.max(0, 1 - 2 * open) : 0;
      this.drawHandle(g, X(hu), ym, ((2 * h) / 3) * scale(hu), 0.3 + 0.7 * Math.cos(theta), shade, fade, closed * (0.55 + 0.45 * Math.sin(t * 2.2)), this.gripK);
    }

    // ---------------------------------------------------------------- light bleeding out of the gap as it opens
    // (26 Nov, after the author's reference: an overexposed white gap, a soft orange bloom round it, and haze the light
    // spills into out to the sides; no drawn beams)
    {
      const bleed = Math.sqrt(smooth((open - 0.004) / 0.12)) * (this.throughAt !== null ? 1 : 1 - 0.3 * smooth((open - 0.6) / 0.4)) * fade;
      if (bleed > 0.002) {
        g.globalCompositeOperation = 'lighter';
        const half = Math.abs(sx(ART.seam) - sx(0)) * (1 - Math.cos(theta)); // how far each leaf's edge has moved
        const gapW = Math.max(2, 2 * half);
        // (27 Nov) the bloom and the haze are drawn small (an eighth of the size) and stretched over the screen:
        // blurring them full size every frame made the opening and the step through stutter
        const lo = this.low(0, w, h);
        lo.filter = `blur(${48 / LOW}px)`;
        lo.fillStyle = rgba([255, 112, 40], 0.5 * bleed); lo.fillRect(cx - gapW / 2 - w * 0.07, -40, gapW + w * 0.14, h + 80);
        lo.filter = `blur(${16 / LOW}px)`;
        lo.fillStyle = rgba([255, 186, 110], 0.65 * bleed); lo.fillRect(cx - gapW / 2 - 14, -20, gapW + 28, h + 40);
        // the haze, drifting slowly, the light caught in it out to each side
        lo.filter = `blur(${30 / LOW}px)`;
        for (const hz of this.haze) {
          const y = ym + hz.y * h + Math.sin(t * 0.18 + hz.ph) * h * 0.02;
          const L = w * hz.len * (0.55 + 0.6 * bleed);
          const gr = lo.createLinearGradient(cx, 0, cx + hz.side * L, 0);
          gr.addColorStop(0, rgba([255, 190, 120], 0.85 * hz.k * bleed)); gr.addColorStop(0.45, rgba([255, 125, 55], 0.4 * hz.k * bleed)); gr.addColorStop(1, rgba([255, 90, 30], 0));
          lo.fillStyle = gr;
          lo.beginPath(); lo.ellipse(cx + (hz.side * L) / 2, y, L / 2, hz.th * h * 1.6, hz.tilt, 0, Math.PI * 2); lo.fill();
        }
        this.lowDraw(0, g);
        g.filter = 'none';
        // the gap itself, overexposed: white-hot in the middle, peach, then orange at its edges (as a lens sees a
        // bright doorway), with the light strongest a little below the middle and a warmer glow low down
        const gx0 = cx - gapW / 2 - 3, gw = gapW + 6;
        const cg = g.createLinearGradient(gx0, 0, gx0 + gw, 0);
        cg.addColorStop(0, rgba([255, 140, 60], 0.85 * bleed)); cg.addColorStop(0.12, rgba([255, 205, 150], 0.9 * bleed));
        cg.addColorStop(0.35, rgba([255, 246, 236], 0.95 * bleed)); cg.addColorStop(0.65, rgba([255, 246, 236], 0.95 * bleed));
        cg.addColorStop(0.88, rgba([255, 205, 150], 0.9 * bleed)); cg.addColorStop(1, rgba([255, 140, 60], 0.85 * bleed));
        g.fillStyle = cg; g.fillRect(gx0, 0, gw, h);
        g.globalCompositeOperation = 'multiply';
        const vgap = g.createLinearGradient(0, 0, 0, h);
        vgap.addColorStop(0, 'rgb(230,190,170)'); vgap.addColorStop(0.55, 'rgb(255,255,255)'); vgap.addColorStop(1, 'rgb(255,200,150)');
        g.fillStyle = vgap; g.fillRect(gx0, 0, gw, h);
        g.globalCompositeOperation = 'lighter';
        // and the overexposure blooming past its edges
        const lo2 = this.low(1, w, h);
        lo2.filter = `blur(${60 / LOW}px)`;
        lo2.fillStyle = rgba([255, 200, 140], 0.35 * bleed); lo2.fillRect(gx0 - 40, h * 0.15, gw + 80, h * 0.7);
        this.lowDraw(1, g);
      }
    }

    // ---------------------------------------------------------------- the glow while closed: the seam, a warm sheen
    {
      g.globalCompositeOperation = 'lighter';
      const seam = Math.max(0, 1 - 3 * open) * fade * (0.85 + 0.15 * Math.sin(t * 1.3));
      // light leaking through the closed seam: a soft orange bloom round a thin bright line
      if (seam > 0.01) {
        g.filter = 'blur(12px)';
        g.fillStyle = rgba([255, 140, 60], 0.45 * seam); g.fillRect(cx - 9, -20, 18, h + 40);
        g.filter = 'none';
        g.fillStyle = rgba([255, 236, 200], 0.6 * seam); g.fillRect(cx - 1, 0, 2, h);
      }
      const sh = g.createRadialGradient(cx, ym, 0, cx, ym, Math.max(w, h) * 0.6);
      sh.addColorStop(0, rgba(WARM, 0.1 * fade * (1 - 0.5 * open)));
      sh.addColorStop(1, rgba(WARM, 0));
      g.fillStyle = sh; g.fillRect(0, 0, w, h);
      // the edges of the screen fall into shadow, so the eye goes to the middle
      g.globalCompositeOperation = 'source-over';
      const vg = g.createRadialGradient(cx, ym, Math.min(w, h) * 0.35, cx, ym, Math.max(w, h) * 0.75);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${0.3 * fade})`); // (26 Nov) lighter, so you stay visible
      g.fillStyle = vg; g.fillRect(0, 0, w, h);
    }

    // ---------------------------------------------------------------- film grain over it all, like a photograph
    {
      const gt = grain();
      g.globalCompositeOperation = 'overlay';
      g.globalAlpha = 0.09 * fade;
      const ox = Math.floor(Math.random() * 256), oy = Math.floor(Math.random() * 256);
      for (let y = -oy; y < h; y += 256) for (let x = -ox; x < w; x += 256) g.drawImage(gt, x, y);
      g.globalAlpha = 1;
    }

    // ---------------------------------------------------------------- going through: a slow flash, then light out or dark out
    if (this.throughAt !== null) {
      g.globalCompositeOperation = 'lighter';
      const fr = h * (0.5 + 0.9 * flash);
      const fg = g.createRadialGradient(cx, h * 0.45, 0, cx, h * 0.45, fr);
      fg.addColorStop(0, rgba(this.beyond === 'sky' ? [255, 250, 238] : GOLD, 0.85 * flash)); fg.addColorStop(1, rgba(WARM, 0));
      g.fillStyle = fg; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = `rgba(0,0,0,${outK})`; g.fillRect(0, 0, w, h); // into darkness, on both routes
    }
    g.restore();
  }

  /** The brass handle at x, centred on y, len tall; wk: how wide it looks as the leaf turns; a halo while closed. */
  private drawHandle(g: CanvasRenderingContext2D, x: number, y: number, len: number, wk: number, shade: number, fade: number, glow: number, grip = 0): void {
    const im = handleImg;
    if (!im) return;
    const hw = len * (im.width / im.height) * wk;
    g.save();
    if (glow > 0.01) {
      g.globalCompositeOperation = 'lighter';
      const hg = g.createRadialGradient(x, y, 0, x, y, len * 0.7);
      hg.addColorStop(0, rgba(GOLD, 0.22 * glow * fade)); hg.addColorStop(0.5, rgba(WARM, 0.08 * glow * fade)); hg.addColorStop(1, rgba(WARM, 0));
      g.fillStyle = hg;
      g.beginPath(); g.ellipse(x, y, len * 0.3, len * 0.7, 0, 0, Math.PI * 2); g.fill();
    }
    // its shadow on the wood, then the handle itself
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 0.45 * LEAF_ALPHA * fade;
    g.filter = 'blur(7px) brightness(0)';
    g.drawImage(im, x - hw / 2 + hw * 0.18, y - len / 2 + len * 0.025, hw, len);
    g.filter = shade < 0.999 ? `brightness(${0.35 + 0.65 * shade})` : 'none';
    g.globalAlpha = 0.6 * fade; // (26 Nov) translucent too, a little firmer than the wood so the handles still read
    g.drawImage(im, x - hw / 2, y - len / 2, hw, len);
    g.filter = 'none';
    // held: a confirming highlight, the brass lit warm and bright, with a halo round it
    if (grip > 0.01) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 1;
      const hg = g.createRadialGradient(x, y, 0, x, y, len * 0.65);
      hg.addColorStop(0, rgba(GOLD, 0.45 * grip * fade)); hg.addColorStop(0.45, rgba(WARM, 0.18 * grip * fade)); hg.addColorStop(1, rgba(WARM, 0));
      g.fillStyle = hg;
      g.beginPath(); g.ellipse(x, y, len * 0.32, len * 0.65, 0, 0, Math.PI * 2); g.fill();
      g.filter = 'blur(6px)';
      g.globalAlpha = 0.9 * grip * fade;
      g.drawImage(im, x - hw / 2, y - len / 2, hw, len);
      g.filter = 'none';
      g.globalAlpha = 0.55 * grip * fade;
      g.drawImage(im, x - hw / 2, y - len / 2, hw, len);
      g.globalAlpha = 1;
    }
    // its glint, brighter while it glows
    if (glow > 0.01) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.25 * glow * fade;
      g.drawImage(im, x - hw / 2, y - len / 2, hw, len);
    }
    g.restore();
  }
}
