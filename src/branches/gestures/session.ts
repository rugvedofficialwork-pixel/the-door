/**
 * Runs the side branches' gestures: one live at a time, fed one Body snapshot per frame, each drawing one calm light
 * for the people watching. Without a camera (and without stand-ins or a replay) no gesture is live and every
 * branch moment falls back to its timer.
 */
import type { PoseTracker } from '../../tracking/pose';
import { BodyReader, type Body } from './body';

export interface Moment {
  name: string;
  /** One frame. */
  update(b: Body, now: number, dt: number): void;
  /** Its light, in screen pixels (positions in Body are 0 to 1 of the mirrored picture). */
  draw?(g: CanvasRenderingContext2D, w: number, h: number, b: Body, now: number): void;
  stop?(): void;
  /** A line for the debug panel. */
  info?(): string;
}

export class GestureSession {
  readonly reader: BodyReader;
  current: Moment | null = null;
  /** Lights that stay a little after their moment (a set-down mark, a closed portal), drawn until they fade. */
  private afterglows: { until: number; draw: (g: CanvasRenderingContext2D, w: number, h: number, k: number) => void; dur: number }[] = [];
  private lastBody: Body | null = null;
  /** The body as last read (for the studio view). */
  get body(): Body | null { return this.lastBody; }

  constructor(private tracker: PoseTracker) { this.reader = new BodyReader(tracker); }

  /** Can anything be detected? (camera ready, stand-ins on, or a replay loaded) */
  /** (26 Nov) The face model's expressions (lips rounded, cheeks puffed...) and its points, for the blow. */
  get face() { return this.tracker.face; }
  get faceLms() { return this.tracker.faceLms; }
  get canSee(): boolean { return this.tracker.ready || !!this.tracker.manual || this.replaying; }
  replaying = false;

  /** Lasting pictures (the lantern's flame, a portal) drawn under the gesture lights until removed or done. */
  private scenery = new Map<string, { draw(g: CanvasRenderingContext2D, w: number, h: number, now: number): void; done?: boolean }>();
  scene(name: string, art: { draw(g: CanvasRenderingContext2D, w: number, h: number, now: number): void; done?: boolean } | null): void {
    if (art) this.scenery.set(name, art); else this.scenery.delete(name);
  }
  clearScenery(): void { this.scenery.clear(); for (const f of this.followers.values()) f.stop?.(); this.followers.clear(); }

  set(m: Moment | null): void {
    this.current?.stop?.();
    this.tracker.resetGestures(); // a pose held from before must not count at once
    this.current = m;
  }

  afterglow(durMs: number, draw: (g: CanvasRenderingContext2D, w: number, h: number, k: number) => void): void {
    this.afterglows.push({ until: performance.now() + durMs, dur: durMs, draw });
  }

  /** Followers: things that keep reading the body alongside whatever gesture is live (the lantern in your hand). */
  private followers = new Map<string, Moment>();
  follow(name: string, m: Moment | null): void {
    this.followers.get(name)?.stop?.();
    if (m) this.followers.set(name, m); else this.followers.delete(name);
  }
  get following(): string[] { return [...this.followers.values()].map((m) => `${m.name}${m.info ? ': ' + m.info() : ''}`); }

  frame(now: number, dt: number): void {
    const b = this.reader.read(now, dt);
    this.lastBody = b;
    this.current?.update(b, now, dt);
    for (const f of this.followers.values()) f.update(b, now, dt);
  }

  draw(g: CanvasRenderingContext2D, w: number, h: number, now: number): void {
    for (const [k, a] of this.scenery) { a.draw(g, w, h, now); if (a.done) this.scenery.delete(k); }
    if (this.lastBody) this.current?.draw?.(g, w, h, this.lastBody, now);
    this.afterglows = this.afterglows.filter((a) => a.until > now);
    for (const a of this.afterglows) a.draw(g, w, h, (a.until - now) / a.dur);
  }

  info(): string {
    const b = this.lastBody;
    const body = b ? `lift ${b.headLift.toFixed(2)} · yaw ${b.yaw === null ? '-' : Math.round(b.yaw)} · L ${b.left.h.toFixed(2)} R ${b.right.h.toFixed(2)} · spread ${b.spread.toFixed(2)} · motion ${b.motion.toFixed(2)}${b.chestTouch ? ' · chest' : ''}` : 'no body';
    return `${this.current ? `${this.current.name}${this.current.info ? ': ' + this.current.info() : ''}` : 'no gesture live'} | ${body}${this.reader.recording ? ' | REC' : ''}`;
  }
}

// ---------------------------------------------------------------- the lights
/** A soft round glow. */
export function glow(g: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: [number, number, number], a: number): void {
  if (a <= 0.005 || r <= 1) return;
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`);
  gr.addColorStop(0.45, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a * 0.35})`);
  gr.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
  g.fillStyle = gr;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
}
/** A thin, soft ring. */
export function ring(g: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: [number, number, number], a: number, width = 1.5): void {
  if (a <= 0.005 || r <= 1) return;
  // a soft halo (two wide, faint strokes) under a thin line: no canvas blur, which is slow to draw every frame
  g.save();
  for (const [lw, k] of [[width * 9, 0.08], [width * 4, 0.16], [width, 1]] as const) {
    g.strokeStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a * k})`;
    g.lineWidth = lw;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
  }
  g.restore();
}
export const WARM: [number, number, number] = [255, 214, 150];
export const PALE: [number, number, number] = [220, 232, 255];
export const GREY: [number, number, number] = [170, 175, 185];
