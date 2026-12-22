/**
 * The portals, drawn for the people watching: not rings but openings you could go through, each its own kind.
 *
 *   1  The gate (into the mind): a tall arched gateway of warm light, a double frame with a glowing inner edge and
 *      small marks along it; inside, a veil of golden mist that parts down the middle as your hands part.
 *   2  The ring in the rock (the cave, going deeper): a WebGL shader. A round opening in the rock ahead, its rim
 *      a thin cool light with light running round it, the rock around it faintly lit, and inside a slow swirl of deep
 *      blue-green light, like looking down into still water; it widens and brightens as your hands part.
 *   3  The opening above (to rise and look down): a WebGL shader. An opening in the air overhead, seen from below,
 *      with a slowly swirling sky inside, a thin bright rim with light running round it, and rays of light
 *      fanning down from it; as you rise it comes nearer and wider, and the light grows.
 *
 * `open` (0 to 1) comes from the gesture (portalOpen). through() flashes and lets it fade; closing() plays it shutting.
 * Drawn with additive light and plain strokes (no canvas blur: it has to draw every frame, cheaply).
 */
import { lazyShader, NOISE, type ShaderCanvas } from './shader';

type RGB = [number, number, number];

/** The opening above: (0, 0) bottom left; x is scaled by the screen's aspect so the opening stays round. */
const SKY = `precision mediump float;
varying vec2 uv;
uniform float t; uniform float open; uniform float fade; uniform float flash; uniform float aspect;
${NOISE}
void main(){
  vec2 p = vec2((uv.x - 0.5) * 2.0 * aspect, uv.y * 2.0);
  // it comes nearer and wider as you rise
  vec2 c = vec2(0.0, 1.68 - 0.16 * open);
  float rx = 0.4 + 0.25 * open, ry = 0.11 + 0.07 * open;
  vec2 d = (p - c) / vec2(rx, ry);
  float r = length(d), ang = atan(d.y, d.x);
  vec3 col = vec3(0.0);
  // inside: a sky slowly swirling, pale gold at the heart and blue-violet towards the rim
  if (r < 1.0) {
    float sw = ang + t * 0.12 + (1.0 - r) * 2.4;
    vec2 q = vec2(cos(sw), sin(sw)) * r * 2.6;
    float cl = fbm(q * 1.6 + vec2(t * 0.05, -t * 0.03));
    float heart = pow(1.0 - r, 1.4);
    vec3 sky = mix(vec3(0.30, 0.40, 0.85), vec3(1.0, 0.93, 0.80), heart);
    float b = (0.22 + 0.7 * open) * (0.5 + 0.7 * cl) + heart * 0.7 * (0.3 + open) + flash;
    col = sky * b * smoothstep(1.0, 0.9, r);
  }
  // the rim: a thin bright line with light running round it, and its soft glow
  float ring = exp(-pow((r - 1.0) / 0.04, 2.0));
  float run = 0.55 + 0.45 * sin(ang * 6.0 - t * 1.4) * (0.5 + noise(vec2(ang * 3.0, t * 0.6)));
  float halo = exp(-pow((r - 1.0) / 0.3, 2.0)) * 0.28;
  col += vec3(1.0, 0.92, 0.76) * (ring * (0.7 + 0.7 * open + flash) * run + halo * (0.4 + open));
  // the light pouring down: rays fanning out below the opening
  float below = c.y - p.y;
  if (below > 0.0) {
    float spread = rx * (1.0 + below * (0.7 + 0.6 * open));
    float xn = p.x / spread;
    float cone = smoothstep(1.0, 0.45, abs(xn));
    float rays = 0.45 + 0.55 * fbm(vec2(xn * 5.0 + t * 0.04, t * 0.12));
    rays *= 0.65 + 0.35 * noise(vec2(xn * 13.0, t * 0.25));
    float L = cone * rays * exp(-below * 0.9) * (0.06 + 0.36 * open + 0.6 * flash);
    col += vec3(1.0, 0.95, 0.86) * L;
  }
  col *= fade;
  gl_FragColor = vec4(col, max(col.r, max(col.g, col.b)));
}`;
const skyGL = lazyShader(SKY, 256, 320);

/** The ring in the rock, straight ahead at eye height. */
const RING = `precision mediump float;
varying vec2 uv;
uniform float t; uniform float open; uniform float fade; uniform float flash; uniform float aspect;
${NOISE}
void main(){
  vec2 p = vec2((uv.x - 0.5) * 2.0 * aspect, (uv.y - 0.55) * 2.0);
  float R = 0.34 + 0.12 * open;
  float r = length(p) / R, ang = atan(p.y, p.x);
  vec3 col = vec3(0.0);
  // the rock around it, faintly lit by the rim
  float rock = fbm(p * 5.0) * 0.6 + fbm(p * 13.0) * 0.4;
  float lit = exp(-pow((r - 1.0) / 0.9, 2.0)) * (0.25 + 0.5 * open);
  col += vec3(0.35, 0.55, 0.58) * rock * lit * 0.5 * step(1.0, r);
  // inside: a slow swirl of deep blue-green light, brighter at the heart as it opens
  if (r < 1.0) {
    float sw = ang - t * 0.1 + (1.0 - r) * 3.0;
    vec2 q = vec2(cos(sw), sin(sw)) * r * 2.4;
    float cl = fbm(q * 1.5 + vec2(0.0, t * 0.04));
    float heart = pow(1.0 - r, 1.6);
    vec3 deep = mix(vec3(0.05, 0.22, 0.30), vec3(0.65, 0.92, 0.90), heart);
    float b = (0.18 + 0.6 * open) * (0.45 + 0.8 * cl) + heart * 0.6 * (0.2 + open) + flash;
    col += deep * b * smoothstep(1.0, 0.92, r);
  }
  // the rim: a thin bright line with light running round it, and its glow
  float ring = exp(-pow((r - 1.0) / 0.035, 2.0));
  float run = 0.55 + 0.45 * sin(ang * 5.0 + t * 1.2) * (0.5 + noise(vec2(ang * 3.0, t * 0.5)));
  float halo = exp(-pow((r - 1.0) / 0.35, 2.0)) * 0.3;
  col += vec3(0.82, 0.97, 0.95) * (ring * (0.6 + 0.8 * open + flash) * run + halo * (0.35 + open));
  col *= fade;
  gl_FragColor = vec4(col, max(col.r, max(col.g, col.b)));
}`;
const ringGL = lazyShader(RING, 300, 220);
const STYLE: Record<1 | 2 | 3, { edge: RGB; glow: RGB; fill: RGB }> = {
  1: { edge: [255, 226, 160], glow: [255, 170, 80], fill: [255, 200, 120] },
  2: { edge: [210, 245, 240], glow: [90, 190, 200], fill: [140, 210, 215] },
  3: { edge: [255, 246, 220], glow: [200, 215, 255], fill: [255, 240, 210] },
};
const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, a)})`;

export class PortalArt {
  private born = performance.now();
  private throughAt: number | null = null;
  private closeAt: number | null = null;
  private motes: { a: number; r: number; v: number; s: number }[] = [];
  /** Finished drawing (gone through, or closed). */
  get done(): boolean {
    const now = performance.now();
    return (this.throughAt !== null && now - this.throughAt > 2600) || (this.closeAt !== null && now - this.closeAt > 2400);
  }

  /** beyond: what is glimpsed through the gate as it opens (the field's pale sky, or the cave's cool dark). */
  constructor(readonly n: 1 | 2 | 3, private open: () => number, readonly scale = 1, readonly beyond: 'sky' | 'cave' | 'light' = 'light') {
    for (let i = 0; i < 46; i++) this.motes.push({ a: Math.random() * Math.PI * 2, r: Math.random(), v: 0.2 + Math.random() * 0.5, s: Math.random() });
  }
  through(): void { this.throughAt ??= performance.now(); }
  /** Play it closing (the return): it appears open and shuts. */
  closing(): this { this.closeAt = performance.now(); return this; }

  draw(g: CanvasRenderingContext2D, w: number, h: number, now: number, cx = 0.5): void {
    const st = STYLE[this.n];
    const appear = Math.min(1, (now - this.born) / 1800);
    let open = this.open();
    let fade = appear * appear * (3 - 2 * appear), flash = 0;
    if (this.throughAt !== null) { const k = (now - this.throughAt) / 2600; flash = Math.max(0, 1 - k * 2.2); fade *= Math.max(0, 1 - k); open = 1; }
    if (this.closeAt !== null) { const k = Math.min(1, (now - this.closeAt) / 2000); open = 1 - k * k; fade = Math.max(0, 1 - Math.max(0, (now - this.closeAt - 1600) / 800)); }
    if (fade <= 0.005) return;
    const t = now / 1000, S = Math.min(w, h) * this.scale;
    g.save();
    g.globalCompositeOperation = 'lighter';
    if (this.n === 2) { const sh = ringGL(); if (sh) g.drawImage(sh.render({ t, open, fade, flash, aspect: w / h }), 0, 0, w, h); }
    else if (this.n === 3) { const sh = skyGL(); if (sh) this.drawSky(g, sh, w, h, t, open, fade, flash, st); else this.drawOculus(g, w, h, t, S, open, fade, flash, st); }
    else this.drawFrame(g, w, h, t, S, open, fade, flash, st, cx);
    g.restore();
  }

  /** The gate (1): the frame, its glow, the veil, the light inside, the motes. */
  private drawFrame(g: CanvasRenderingContext2D, w: number, h: number, t: number, S: number, open: number, fade: number, flash: number, st: typeof STYLE[1], cx: number): void {
    const gate = this.n === 1;
    const fw = (gate ? 0.46 : 0.36) * S, fh = (gate ? 0.78 : 0.5) * S;
    const x0 = cx * w - fw / 2, yb = h * (gate ? 0.95 : 0.8), y0 = yb - fh;
    const path = (inset: number) => {
      g.beginPath();
      if (gate) {
        const r = fw / 2 - inset;
        g.moveTo(x0 + inset, yb);
        g.lineTo(x0 + inset, y0 + fw / 2);
        g.arc(x0 + fw / 2, y0 + fw / 2, r, Math.PI, 0);
        g.lineTo(x0 + fw - inset, yb);
      } else {
        g.rect(x0 + inset, y0 + inset, fw - 2 * inset, fh - 2 * inset);
      }
    };
    g.save(); path(10); if (!gate) g.closePath(); g.clip();
    const midX = x0 + fw / 2;
    if (gate) {
      // beyond the gate: a deep warm light, seen only where the veil has parted
      const gap = (fw / 2) * open;
      if (gap > 0.5) {
        const beyond = g.createLinearGradient(midX - gap, 0, midX + gap, 0);
        const core = (0.35 + 0.45 * open + 0.4 * flash) * fade;
        // what is on the other side: the field's pale sky, the cave's cool dark mouth, or plain warm light
        const far: RGB = this.beyond === 'sky' ? [215, 232, 255] : this.beyond === 'cave' ? [90, 150, 160] : st.edge;
        const k = this.beyond === 'cave' ? 0.55 : 1;
        beyond.addColorStop(0, rgba(st.glow, 0.05 * fade));
        beyond.addColorStop(0.5, rgba(far, core * k));
        beyond.addColorStop(1, rgba(st.glow, 0.05 * fade));
        g.fillStyle = beyond;
        g.fillRect(midX - gap, y0, gap * 2, fh);
        // the light spilling out of the gap, wider than the gap itself
        const spill = g.createRadialGradient(midX, yb - fh * 0.42, 0, midX, yb - fh * 0.42, fh * 0.6);
        spill.addColorStop(0, rgba(st.edge, 0.22 * open * fade)); spill.addColorStop(1, rgba(st.glow, 0));
        g.fillStyle = spill; g.fillRect(x0, y0, fw, fh);
      }
      // the veil: two halves of faint golden mist, slowly folding, their inner edges lit by the light behind
      for (const side of [-1, 1]) {
        const edgeX = midX + side * gap;
        const outerX = side < 0 ? x0 : x0 + fw;
        for (let k = 0; k < 5; k++) {
          const fold = Math.sin(t * 0.5 + k * 1.7 + side * 0.8) * 10 + k * 7;
          const vx0 = side < 0 ? outerX : edgeX, vx1 = side < 0 ? edgeX - fold * 0.3 : outerX;
          if (vx1 - vx0 < 2) continue;
          const vg = g.createLinearGradient(side < 0 ? vx1 : vx0, 0, side < 0 ? vx0 : vx1, 0);
          vg.addColorStop(0, rgba(st.edge, 0.09 * fade * (1 - 0.5 * open)));
          vg.addColorStop(0.25, rgba(st.fill, 0.035 * fade));
          vg.addColorStop(1, rgba(st.glow, 0.01 * fade));
          g.fillStyle = vg;
          g.fillRect(vx0, y0 + fold, vx1 - vx0, fh);
        }
        // the lit edge of the veil
        if (gap > 0.5) { g.fillStyle = rgba(st.edge, 0.35 * open * fade); g.fillRect(edgeX - (side < 0 ? 2 : 0), y0, 2, fh); }
      }
    }
    // motes of light drifting up inside, faster when open
    for (const m of this.motes) {
      m.r = (m.r + 0.0016 * m.v * (1 + 3 * open)) % 1;
      const mx = x0 + fw * (0.15 + 0.7 * ((Math.sin(m.a + t * 0.3 * m.v) + 1) / 2));
      const my = yb - fh * m.r;
      g.fillStyle = rgba(st.edge, (0.25 + 0.5 * open) * fade * Math.sin(Math.PI * m.r));
      g.beginPath(); g.arc(mx, my, 1 + 1.6 * m.s, 0, Math.PI * 2); g.fill();
    }
    g.restore();
    // the frame: a wide soft halo, then the double edge, brightest on the inner line
    const breathe = 0.85 + 0.15 * Math.sin(t * 1.1);
    for (const [lw, a] of [[46, 0.035], [24, 0.07], [11, 0.13]] as const) { g.strokeStyle = rgba(st.glow, a * fade * breathe * (1 + 0.8 * open + 2 * flash)); g.lineWidth = lw; path(0); g.stroke(); }
    g.strokeStyle = rgba(st.edge, 0.55 * fade); g.lineWidth = 2; path(0); g.stroke();
    g.strokeStyle = rgba(st.edge, (0.75 + 0.25 * open) * fade); g.lineWidth = 1.4; path(10); g.stroke();
    // small marks along the gate's frame, lighting one after another as it opens
    if (gate) {
      const marks = 14;
      for (let i = 0; i < marks; i++) {
        const u = i / (marks - 1);
        const lit = Math.max(0, Math.min(1, open * marks * 1.1 - i * 0.55));
        let mx: number, my: number;
        if (u < 0.3) { mx = x0 + 5; my = yb - (u / 0.3) * (fh - fw / 2); }
        else if (u > 0.7) { mx = x0 + fw - 5; my = yb - ((1 - u) / 0.3) * (fh - fw / 2); }
        else { const a = Math.PI + ((u - 0.3) / 0.4) * Math.PI; mx = x0 + fw / 2 + Math.cos(a) * (fw / 2 - 5); my = y0 + fw / 2 + Math.sin(a) * (fw / 2 - 5); }
        g.fillStyle = rgba(st.edge, (0.15 + 0.75 * lit) * fade);
        g.beginPath(); g.arc(mx, my, 2.2, 0, Math.PI * 2); g.fill();
      }
    }
    // going through: a bright bloom from the middle
    if (flash > 0) {
      const R = fh * (0.4 + 0.8 * (1 - flash));
      const bg = g.createRadialGradient(x0 + fw / 2, yb - fh * 0.45, 0, x0 + fw / 2, yb - fh * 0.45, R);
      bg.addColorStop(0, rgba(st.edge, 0.6 * flash)); bg.addColorStop(1, rgba(st.glow, 0));
      g.fillStyle = bg; g.beginPath(); g.arc(x0 + fw / 2, yb - fh * 0.45, R, 0, Math.PI * 2); g.fill();
    }
  }

  /** The opening above, drawn by its shader over the whole screen, with motes of light falling through the rays. */
  private drawSky(g: CanvasRenderingContext2D, sh: ShaderCanvas, w: number, h: number, t: number, open: number, fade: number, flash: number, st: typeof STYLE[3]): void {
    g.drawImage(sh.render({ t, open, fade, flash, aspect: w / h }), 0, 0, w, h);
    const cy = h * (0.16 + 0.08 * open), R = (0.4 + 0.25 * open) * h * 0.5;
    for (const m of this.motes) {
      m.r = (m.r + 0.0012 * m.v * (0.5 + open)) % 1;
      const my = cy + (h - cy) * m.r, spread = R * (0.9 + (0.9 + 0.8 * open) * m.r);
      const mx = w / 2 + Math.sin(m.a + t * 0.2) * spread;
      g.fillStyle = rgba(st.edge, (0.2 + 0.5 * open) * fade * Math.sin(Math.PI * m.r));
      g.beginPath(); g.arc(mx, my, 1 + 1.4 * m.s, 0, Math.PI * 2); g.fill();
    }
  }

  /** Without WebGL: the oculus overhead, a turning rim of light, and a shaft of light pouring down as you rise. */
  private drawOculus(g: CanvasRenderingContext2D, w: number, h: number, t: number, S: number, open: number, fade: number, flash: number, st: typeof STYLE[3]): void {
    const cx = w / 2, cy = h * 0.14, R = 0.17 * S;
    // the shaft of light, from the opening down to you
    const shaft = g.createLinearGradient(0, cy, 0, h);
    shaft.addColorStop(0, rgba(st.fill, (0.05 + 0.22 * open + 0.3 * flash) * fade));
    shaft.addColorStop(1, rgba(st.glow, 0));
    g.fillStyle = shaft;
    g.beginPath(); g.moveTo(cx - R * 0.9, cy); g.lineTo(cx + R * 0.9, cy); g.lineTo(cx + R * (1.6 + 0.8 * open), h); g.lineTo(cx - R * (1.6 + 0.8 * open), h); g.closePath(); g.fill();
    // the sky beyond
    const sky = g.createRadialGradient(cx, cy, 0, cx, cy, R);
    sky.addColorStop(0, rgba(st.edge, (0.15 + 0.5 * open + 0.4 * flash) * fade)); sky.addColorStop(1, rgba(st.glow, 0.05 * fade));
    g.fillStyle = sky; g.beginPath(); g.ellipse(cx, cy, R, R * 0.42, 0, 0, Math.PI * 2); g.fill();
    // the rim: halo, then a turning ring of marks
    for (const [lw, a] of [[30, 0.05], [14, 0.1]] as const) { g.strokeStyle = rgba(st.glow, a * fade * (1 + open + 2 * flash)); g.lineWidth = lw; g.beginPath(); g.ellipse(cx, cy, R, R * 0.42, 0, 0, Math.PI * 2); g.stroke(); }
    g.strokeStyle = rgba(st.edge, 0.8 * fade); g.lineWidth = 1.6; g.beginPath(); g.ellipse(cx, cy, R, R * 0.42, 0, 0, Math.PI * 2); g.stroke();
    const marks = 24;
    for (let i = 0; i < marks; i++) {
      const a = (i / marks) * Math.PI * 2 + t * 0.15;
      const lit = 0.25 + 0.75 * Math.max(0, Math.min(1, open * 1.3 - Math.abs(Math.sin(a / 2)) * 0.3));
      g.fillStyle = rgba(st.edge, lit * fade * (0.5 + 0.5 * Math.sin(a)));
      g.beginPath(); g.arc(cx + Math.cos(a) * R * 1.08, cy + Math.sin(a) * R * 0.45, 2, 0, Math.PI * 2); g.fill();
    }
    // motes falling slowly through the shaft
    for (const m of this.motes) {
      m.r = (m.r + 0.0012 * m.v * (0.5 + open)) % 1;
      const my = cy + (h - cy) * m.r, spread = R * (0.9 + (0.7 + 0.8 * open) * m.r);
      const mx = cx + Math.sin(m.a + t * 0.2) * spread;
      g.fillStyle = rgba(st.edge, (0.15 + 0.4 * open) * fade * Math.sin(Math.PI * m.r));
      g.beginPath(); g.arc(mx, my, 1 + 1.4 * m.s, 0, Math.PI * 2); g.fill();
    }
  }
}
