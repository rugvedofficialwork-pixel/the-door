/**
 * What the side branches' gestures read, once per frame: one plain snapshot of the body (`Body`), from
 *   - the camera (tracker: pose, hands and face together, see PoseTracker.faceAlways),
 *   - the debug stand-ins (M toggles them; mouse, Space, F and the extra keys below), or
 *   - a recording (?replay=<url of a JSON file made with the K key>).
 *
 * Stand-in keys, in addition to the existing ones (mouse Y = height, X = spread or position, Space = both hands,
 * F = fingertips at the chest, P = pinch):
 *   B (hold)   breathe in: the head lifts       O (hold)  one hand up, at the mouse
 *   [ / ]      turn the head left / right        U         push the raised hand forward
 *   E (hold)   eyes closed
 *   (moving the mouse counts as moving; leaving it still counts as still)
 */
import { CONFIG } from '../../config';
import type { PoseTracker } from '../../tracking/pose';
import { Smooth, type Pt } from './kit';

export interface HandRead { seen: boolean; x: number; y: number; h: number; size: number }
export interface Body {
  t: number;
  tracking: boolean;
  /** The head-lift breath, 0 to 1 (chin up = 1). */
  headLift: number;
  /** Head turn, degrees (+ right); null when the face is not seen. */
  yaw: number | null;
  /** Screen-left and screen-right hands (mirrored picture). h: 0 in the lap .. ~0.5 chest .. ~0.8 shoulders. */
  left: HandRead;
  right: HandRead;
  chest: Pt;
  spread: number;
  bothRaised: boolean;
  chestTouch: boolean;
  /** Distance between the wrists, screen units. */
  wristsApart: number;
  /** How much the body is moving: mean landmark speed, shoulder widths per second (smoothed). */
  motion: number;
  /** The hand model's 21 points per hand seen, mirrored to match the picture (0 to 1 of the camera image). */
  hands: Pt[][];
  /** How open the eyes are (lid gap over eye width, both eyes, smoothed; about 0.25 open), null without the face. */
  eyes: number | null;
  /** Eyes closed (below CONFIG.branches.eyes.closedBelow), null without the face. */
  eyesClosed: boolean | null;
}

const C = CONFIG.branches;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Head turn in degrees (+ right), from the face landmarks (as in the Far Hill). */
export function headYawDeg(tracker: PoseTracker): number | null {
  const f = tracker.faceLms;
  if (!f || !tracker.faceTracking()) return null;
  const nose = f[1], l = f[234], r = f[454];
  if (!nose || !l || !r) return null;
  const width = r.x - l.x;
  if (Math.abs(width) < 0.02) return null;
  // camera image (not mirrored): turning to your right moves your nose towards the image's left
  const ratio = (nose.x - (l.x + r.x) / 2) / Math.abs(width);
  return Math.max(-80, Math.min(80, -ratio * 150));
}

// ---------------------------------------------------------------- stand-in keys
const keys = { breath: false, one: false, yaw: 0, push: false, eyesShut: false };
let mouseSpeed = 0, lastMouse: { x: number; y: number; t: number } | null = null;
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'b') keys.breath = true;
  if (k === 'o') keys.one = true;
  if (k === '[') keys.yaw = -25;
  if (k === ']') keys.yaw = 25;
  if (k === 'u') keys.push = true;
  if (k === 'e') keys.eyesShut = true;
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'b') keys.breath = false;
  if (k === 'o') keys.one = false;
  if (k === '[' || k === ']') keys.yaw = 0;
  if (k === 'u') keys.push = false;
  if (k === 'e') keys.eyesShut = false;
});
window.addEventListener('mousemove', (e) => {
  const now = performance.now();
  if (lastMouse) mouseSpeed = Math.hypot(e.clientX - lastMouse.x, e.clientY - lastMouse.y) / Math.max(1, now - lastMouse.t) * 1000 / innerWidth;
  lastMouse = { x: e.clientX, y: e.clientY, t: now };
});
/** For tests in a headless browser: set any stand-in key directly. */
export const standInKeys = keys;

// ---------------------------------------------------------------- reading
export class BodyReader {
  private hL = new Smooth(C.hand.smoothMs);
  private hR = new Smooth(C.hand.smoothMs);
  private motion = new Smooth(C.motion.smoothMs);
  private eyeS = new Smooth(150, 0.28);
  /** The eyes from the face model (null without a face this moment). */
  private readEyes(dt: number): { eyes: number | null; eyesClosed: boolean | null } {
    const f = this.tracker.faceLms;
    if (!this.tracker.faceReady || !f || f.length < 400) return { eyes: null, eyesClosed: null };
    const v = this.eyeS.step(eyeOpenness(f), dt);
    return { eyes: v, eyesClosed: v < C.eyes.closedBelow };
  }
  private breath = new Smooth(600);
  private prev: { t: number; pts: Pt[] } | null = null;
  private replay: { frames: Body[]; t0: number } | null = null;
  private rec: Body[] | null = null;
  last: Body | null = null;

  constructor(private tracker: PoseTracker) {}

  /** Play back a recording made with the K key instead of the camera (loops). */
  async loadReplay(url: string): Promise<void> {
    const frames = await (await fetch(url)).json() as Body[];
    if (frames.length) this.replay = { frames, t0: performance.now() };
  }

  /** K: start or stop recording; on stop the recording is saved as a JSON file. */
  toggleRecording(): boolean {
    if (!this.rec) { this.rec = []; return true; }
    const data = JSON.stringify(this.rec);
    this.rec = null;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    a.download = `door-gestures-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return false;
  }
  get recording(): boolean { return !!this.rec; }

  read(now: number, dt: number): Body {
    const b = this.replay ? this.fromReplay(now) : this.tracker.manual ? this.fromStandIns(now, dt) : this.fromCamera(now, dt);
    this.rec?.push(b);
    this.last = b;
    return b;
  }

  private fromReplay(now: number): Body {
    const r = this.replay!, f = r.frames;
    const span = f[f.length - 1].t - f[0].t || 1;
    const t = f[0].t + ((now - r.t0) % span);
    let i = 0;
    while (i < f.length - 1 && f[i + 1].t <= t) i++;
    return { ...f[i], hands: f[i].hands ?? [], eyes: f[i].eyes ?? null, eyesClosed: f[i].eyesClosed ?? null, t: now };
  }

  private fromStandIns(now: number, dt: number): Body {
    const s = this.tracker.signals, m = this.tracker.manual!;
    const both = m.bothHandsRaised;
    const half = 0.1 + s.spread * 0.3;
    const hand = (x: number, up: boolean): HandRead => ({ seen: up, x, y: 1 - m.handHeight * 0.7 - 0.1, h: up ? m.handHeight : 0, size: keys.push ? 0.14 : 0.11 });
    const left = both ? hand(m.x - half, true) : hand(m.x, false);
    const right = both ? hand(m.x + half, true) : keys.one ? hand(m.x, true) : hand(m.x, false);
    mouseSpeed *= Math.exp(-dt / 200);
    return {
      t: now, tracking: true,
      headLift: this.breath.step(keys.breath ? 0.9 : 0.05, dt),
      yaw: keys.yaw,
      left, right,
      chest: { x: 0.5, y: 0.62 },
      spread: s.spread,
      bothRaised: both,
      chestTouch: s.fingertipsAtChest,
      wristsApart: s.fingertipsAtChest ? 0.05 : Math.abs(right.x - left.x),
      motion: this.motion.step(mouseSpeed * 3, dt),
      hands: [],
      eyes: keys.eyesShut ? 0.05 : 0.28, eyesClosed: keys.eyesShut,
    };
  }

  private fromCamera(now: number, dt: number): Body {
    const tr = this.tracker, s = tr.signals, lm = tr.landmarks;
    const none: HandRead = { seen: false, x: 0.5, y: 1, h: 0, size: 0 };
    let left = none, right = none, motion = this.motion.value, apart = 1;
    if (lm && s.tracking) {
      const ls = lm[11], rs = lm[12];
      const sw = Math.hypot(ls.x - rs.x, ls.y - rs.y) || 0.2;
      const shY = (ls.y + rs.y) / 2;
      const handOf = (wrist: number, index: number): HandRead => {
        const w = lm[wrist];
        if ((w.visibility ?? 1) < C.hand.minVisibility) return none;
        const h = clamp01((shY + C.hand.restBelowShoulderSW * sw - w.y) / (C.hand.rangeSW * sw));
        // hand size on camera (for a push towards it): the hand model's wrist to middle knuckle, else the pose's
        const mx = 1 - w.x;
        const hm = tr.handLms.find((hh) => Math.abs(1 - hh[0].x - mx) < 0.08 && Math.abs(hh[0].y - w.y) < 0.08);
        const size = hm ? Math.hypot(hm[0].x - hm[9].x, hm[0].y - hm[9].y) : Math.hypot(w.x - lm[index].x, w.y - lm[index].y) * 1.6;
        return { seen: true, x: mx, y: w.y, h, size };
      };
      // pose 16 is your right wrist, on the screen's left in the mirrored picture
      const l = handOf(16, 20), r = handOf(15, 19);
      left = { ...l, h: this.hL.step(l.h, dt) };
      right = { ...r, h: this.hR.step(r.h, dt) };
      apart = Math.hypot(lm[15].x - lm[16].x, lm[15].y - lm[16].y);
      // motion: mean speed of the head, shoulders, elbows and wrists, in shoulder widths per second
      const pts = [0, 11, 12, 13, 14, 15, 16].map((i) => ({ x: lm[i].x, y: lm[i].y }));
      if (this.prev && now > this.prev.t) {
        let sum = 0;
        pts.forEach((p, i) => { sum += Math.hypot(p.x - this.prev!.pts[i].x, p.y - this.prev!.pts[i].y); });
        motion = this.motion.step((sum / pts.length / sw) / ((now - this.prev.t) / 1000), dt);
      }
      this.prev = { t: now, pts };
    }
    return {
      t: now, tracking: s.tracking,
      headLift: tr.headLift,
      yaw: headYawDeg(tr),
      left, right,
      chest: s.chestPoint,
      spread: s.spread,
      bothRaised: s.bothHandsRaised,
      chestTouch: s.fingertipsAtChest,
      wristsApart: apart,
      motion,
      hands: tr.handLms.map((hh) => hh.map((p) => ({ x: 1 - p.x, y: p.y }))),
      ...this.readEyes(dt),
    };
  }
}

/** How open the eyes are: each eye's lid gap (159-145, 386-374) over its width (33-133, 362-263). */
export function eyeOpenness(f: Pt[]): number {
  const d = (a: number, b: number) => Math.hypot(f[a].x - f[b].x, f[a].y - f[b].y);
  return (d(159, 145) / Math.max(1e-4, d(33, 133)) + d(386, 374) / Math.max(1e-4, d(362, 263))) / 2;
}

/** The higher of the two hands (the one a one-hand gesture uses). */
export function upperHand(b: Body): HandRead { return b.left.h >= b.right.h ? b.left : b.right; }
/** True when exactly one hand is raised above `h` (the other is clearly lower). */
export function oneHandUp(b: Body, h: number): HandRead | null {
  const hi = upperHand(b), lo = hi === b.left ? b.right : b.left;
  return hi.seen && hi.h > h && lo.h < h - 0.1 ? hi : null;
}
