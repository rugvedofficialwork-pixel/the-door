/**
 * The Cave's echoes, for the people watching: each return off a wall sends a ripple across the screen from where
 * that wall is (its angle sets the place across the screen, its height the place up it).
 *
 * 26 Nov, after the author's note ("just circles"): at most four ripples at a time (a new echo while four are out
 * is let go), each one three concentric water rings, one after the next (26 Nov), each ring not a perfect circle: a bright crest with a darker trough just
 * inside it, wavering a little round its edge and brighter on some sides than others. They travel slowly, and bounce
 * back off the edges of the screen (the part that has reached an edge comes back inwards, fainter), fading over
 * about twelve seconds.
 */
interface Ripple { x: number; y: number; at: number; strength: number; speed: number; ph: number[] }

const MAX = 4;
const LIFE = 12; // seconds

export class Ripples {
  private list: Ripple[] = [];

  /**
   * A ripple from a wall, after `delayMs`: az -90 (your left) .. +90 (your right), el in degrees, strength 0 to 1,
   * dist in metres (further: slower and fainter).
   */
  add(az: number, el: number, strength: number, delayMs = 0, dist = 10): void {
    const now = performance.now();
    if (this.list.filter((r) => now - r.at < LIFE * 1000).length >= MAX) return;
    const x = 0.5 + Math.max(-0.42, Math.min(0.42, az / 200));
    const y = 0.48 - Math.max(-0.2, Math.min(0.25, el / 120));
    this.list.push({
      x, y, at: now + delayMs,
      strength: Math.max(0.15, Math.min(1, strength * 1.6)),
      speed: 0.075 - Math.min(0.025, dist / 800), // screen widths a second: slow
      ph: [Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28],
    });
  }

  draw(g: CanvasRenderingContext2D, w: number, h: number, now: number): void {
    const S = Math.max(w, h);
    this.list = this.list.filter((r) => now - r.at < LIFE * 1000);
    if (!this.list.length) return;
    g.save();
    for (const r of this.list) {
      const age = (now - r.at) / 1000;
      if (age < 0) continue;
      const cx = r.x * w, cy = r.y * h;
      const rad = 6 + age * r.speed * S;
      // fades in over the first second, out over its life
      const a = r.strength * Math.min(1, age) * Math.pow(Math.max(0, 1 - age / LIFE), 1.4);
      if (a < 0.004) continue;
      // the centre and its reflections in the four edges: what has reached an edge comes back from it
      const centres: [number, number, number][] = [[cx, cy, 1], [-cx, cy, 0.55], [2 * w - cx, cy, 0.55], [cx, -cy, 0.55], [cx, 2 * h - cy, 0.55]];
      // three waves, one after the next, each a little fainter than the one ahead of it
      const gap = 0.032 * S;
      for (let k = 0; k < 3; k++) {
        const rk = rad - k * gap;
        if (rk < 4) break;
        const ak = a * (1 - k * 0.3);
        for (const [x, y, m] of centres) {
          if (m < 1 && Math.hypot(x - cx, y - cy) / 2 > rk) continue;
          ring(g, x, y, rk, ak * m, r.ph, age + k * 0.7);
        }
      }
    }
    g.restore();
  }
}

/** One water ring: a wavering crest of light, a darker trough just inside, brighter on some sides. */
function ring(g: CanvasRenderingContext2D, x: number, y: number, rad: number, a: number, ph: number[], t: number): void {
  const N = 96;
  const path = (off: number) => {
    g.beginPath();
    for (let i = 0; i <= N; i++) {
      const th = (i / N) * Math.PI * 2;
      // a slight, slowly changing waver round the edge: not a drawn circle
      const k = 1 + 0.012 * Math.sin(3 * th + ph[0] + t * 0.4) + 0.008 * Math.sin(5 * th + ph[1] - t * 0.3) + 0.005 * Math.sin(9 * th + ph[2]);
      const rr = rad * k + off;
      const px = x + Math.cos(th) * rr, py = y + Math.sin(th) * rr;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
  };
  // brighter on some sides than others (light catching the water's slope), as a conic sweep of strength
  const sweep = g.createConicGradient(ph[0] + t * 0.05, x, y);
  // glints and gaps: the ring is caught by the light in arcs, and almost gone between them
  sweep.addColorStop(0, `rgba(215,232,255,${0.75 * a})`);
  sweep.addColorStop(0.18, `rgba(215,232,255,${0.06 * a})`);
  sweep.addColorStop(0.36, `rgba(215,232,255,${0.5 * a})`);
  sweep.addColorStop(0.5, `rgba(215,232,255,${0.02 * a})`);
  sweep.addColorStop(0.68, `rgba(215,232,255,${0.65 * a})`);
  sweep.addColorStop(0.85, `rgba(215,232,255,${0.04 * a})`);
  sweep.addColorStop(1, `rgba(215,232,255,${0.75 * a})`);
  // the trough: a soft dark band just inside the crest
  g.globalCompositeOperation = 'source-over';
  g.filter = 'blur(3px)';
  g.strokeStyle = `rgba(0,8,20,${0.35 * a})`; g.lineWidth = 6;
  path(-6); g.stroke();
  // the crest: a wide soft glow and a fine bright line
  g.globalCompositeOperation = 'lighter';
  g.filter = 'blur(4px)';
  g.strokeStyle = sweep; g.lineWidth = 7;
  path(0); g.stroke();
  g.filter = 'none';
  g.lineWidth = 1.2;
  path(0); g.stroke();
}
