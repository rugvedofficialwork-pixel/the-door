/**
 * The field's gestures (courage, kindness), all seated: holding the weight in front of you, setting it down, raising
 * your hands, opening your arms (the effect follows how wide), breathing out (the head-lift breath, as in the opening),
 * the pinch at the fingertips, and the fingertips at the chest. Each one-off gesture is a Moment plus a `done` promise
 * for BranchCtx.ask; the arms and the breath are followers that keep feeding the picture and the sound.
 */
import type { PoseTracker } from '../../tracking/pose';
import type { Body } from './body';
import { Hold, Smooth, type Pt } from './kit';
import { glow, WARM, type Moment } from './session';

/** A pose held for a moment: done once `pose` has been true for holdMs (brief tracking drop-outs are forgiven). */
function heldPose<T>(name: string, holdMs: number, pose: (b: Body) => T | null, light?: (g: CanvasRenderingContext2D, w: number, h: number, b: Body, k: number) => void) {
  const hold = new Hold(holdMs, 250);
  let resolve: ((v: T) => void) | null = null, k = 0, last: T | null = null;
  const done = new Promise<T>((r) => (resolve = r));
  const moment: Moment = {
    name,
    update(b, now) {
      const v = pose(b);
      if (v !== null) last = v;
      const ok = hold.step(v !== null, now);
      k = hold.heldSince === null ? 0 : Math.min(1, (now - hold.heldSince) / holdMs);
      if (ok && resolve && last !== null) { const r = resolve; resolve = null; r(last); }
    },
    draw(g, w, h, b) { light?.(g, w, h, b, k); },
    info: () => (k > 0 ? `holding ${Math.round(k * 100)}%` : 'waiting'),
  };
  return { moment, done };
}

const mid = (b: Body): Pt => ({ x: (b.left.x + b.right.x) / 2, y: (b.left.y + b.right.y) / 2 });

/** The weight in your arms: forearms forward, both hands in front of you at about chest height, close together. */
export function holdWeight() {
  return heldPose('holding the weight', 1200, (b) => {
    const both = b.left.seen && b.right.seen;
    const height = (hh: number) => hh > 0.22 && hh < 0.8;
    return both && height(b.left.h) && height(b.right.h) && b.wristsApart < 0.32 ? mid(b) : null;
  }, (g, w, h, b, k) => { if (k > 0) glow(g, mid(b).x * w, mid(b).y * h, 60 + 40 * k, WARM, 0.12 + 0.2 * k); });
}

/** Setting it down: both hands lowered (in the lap, or out of the picture). */
export function handsDown() {
  return heldPose('setting the weight down', 900, (b) => {
    const low = (s: Body['left']) => !s.seen || s.h < 0.2;
    return low(b.left) && low(b.right) ? true : null;
  });
}

/** Both hands raised. */
export function handsUp() {
  return heldPose('both hands raised', 500, (b) => (b.bothRaised ? mid(b) : null), (g, w, h, b, k) => {
    for (const s of [b.left, b.right]) if (s.seen) glow(g, s.x * w, s.y * h, 40, WARM, 0.1 + 0.2 * k);
  });
}

/** Fingertips at the centre of your chest. done: where the chest is. */
export function chestTouch() {
  return heldPose('fingertips at the chest', 800, (b) => (b.chestTouch ? b.chest : null), (g, w, h, b, k) => {
    if (k > 0) glow(g, b.chest.x * w, b.chest.y * h, 50 + 30 * k, WARM, 0.15 + 0.25 * k);
  });
}

/** The pinch, thumb to first finger (either hand counts, both is better). done: the pinch points on screen. */
export function pinch(tracker: PoseTracker) {
  return heldPose('the pinch', 600, () => {
    const s = tracker.signals;
    const pts: Pt[] = [];
    if (s.pinched.left) pts.push(s.pinchPoints.left);
    if (s.pinched.right) pts.push(s.pinchPoints.right);
    return pts.length ? pts.map((p) => ({ ...p })) : null;
  });
}

/**
 * Your arms, followed: how wide they are open (0 to 1, smoothed; it never shrinks fast, so the effect you made
 * stays while your arms rest) and where your hands are. onFrame gets both every frame.
 */
export function armsFollower(onFrame: (spread: number, hands: Pt[]) => void): Moment {
  const sp = new Smooth(500);
  let reach = 0;
  return {
    name: 'your arms',
    update(b, _now, dt) {
      const hands = [b.left, b.right].filter((s) => s.seen && s.h > 0.3).map((s) => ({ x: s.x, y: s.y }));
      const open = hands.length ? b.spread : 0;
      sp.step(open, dt);
      reach = Math.max(reach * Math.exp(-dt / 20000), sp.value);
      onFrame(reach, hands);
    },
    info: () => `open ${Math.round(reach * 100)}%`,
  };
}

/**
 * The breath, from the head lifting with the in-breath (as in the opening breathing): each breath out (a lift, then
 * the head settling again) calls onOut. With nothing seen, a slow timer breathes instead (every 7 s).
 */
export function breathFollower(canSee: () => boolean, onOut: () => void): Moment {
  let peak = 0, inBreath = false, lastOut = performance.now(), timer = performance.now();
  return {
    name: 'your breath',
    update(b, now) {
      if (!canSee() || !b.tracking) {
        if (now - timer > 7000) { timer = now; onOut(); }
        return;
      }
      const v = b.headLift;
      if (!inBreath && v > 0.5) { inBreath = true; peak = v; }
      if (inBreath) {
        peak = Math.max(peak, v);
        if (v < peak - 0.35 && now - lastOut > 2500) { inBreath = false; lastOut = now; onOut(); }
      }
      // a breath not seen for a long while: the light still moves on, slowly
      if (now - lastOut > 14000) { lastOut = now; onOut(); }
    },
    info: () => (inBreath ? 'breathing in' : 'breathing out'),
  };
}
