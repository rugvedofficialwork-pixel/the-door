/**
 * The lake's gestures (the cave's second half, 25 Nov): snapping your fingers to light a flame, the flame riding on
 * the tip of your index finger, and your palm held in the water (calm's flow parts round it).
 */
import { CONFIG } from '../../config';
import type { BranchCtx } from '../common';
import { upperHand, type Body } from './body';
import { Smooth, type Pt } from './kit';
import { glow, WARM, type Moment } from './session';
import type { Flame } from '../visuals/flame';
import type { FlowLines } from '../visuals/lakeFx';
import { theLake } from '../visuals/lake';

const ar = () => CONFIG.camera.width / CONFIG.camera.height;
const dist = (a: Pt, b: Pt) => Math.hypot((a.x - b.x) * ar(), a.y - b.y);

/** The hand model's hand nearest the raised hand the pose sees. */
function nearestHand(b: Body, at: Pt): Pt[] | null {
  let best: Pt[] | null = null, bd = 0.15;
  for (const hh of b.hands) { const d = Math.hypot(hh[0].x - at.x, hh[0].y - at.y); if (d < bd) { bd = d; best = hh; } }
  return best;
}

/**
 * A snap (28 Nov, in three steps, as a real snap is made):
 *   1. ready: the ring and little fingers curled into the palm, the thumb, index and middle fingers out, held a moment
 *   2. set: within a few seconds, the thumb tip and middle fingertip pressed together (ring and little still curled)
 *   3. snap: they fly apart quickly (or the hand blurs out of the model's sight and comes back apart)
 * A hand opening, a pinch, or fingers passing near each other does not count without the ready shape first.
 * done: the index fingertip of that hand, where the flame will sit. Without the hand model nothing fires here: the
 * part moves on by itself.
 */
export function snapFingers(x: BranchCtx) {
  void x;
  const READY_MS = 150, READY_KEEP_MS = 5000, TOUCH = 0.35, SET_MS = 60, APART = 0.6, SPLIT_MS = 250, BLUR_MS = 700;
  type Slot = { readySince: number | null; readyAt: number | null; setSince: number | null; lastSet: number | null; lostAt: number | null };
  const fresh = (): Slot => ({ readySince: null, readyAt: null, setSince: null, lastSet: null, lostAt: null });
  const slots: Record<'l' | 'r', Slot> = { l: fresh(), r: fresh() };
  let resolve: ((at: Pt) => void) | null = null, stage = 'waiting for a hand';
  let hand: Pt | null = null, glowK = 0.12;
  const done = new Promise<Pt>((r) => (resolve = r));
  const fire = (at: Pt) => { if (resolve) { const r = resolve; resolve = null; r({ ...at }); } };
  return {
    done,
    moment: {
      name: 'snapping your fingers',
      update(b: Body, now: number) {
        const seen = { l: false, r: false };
        glowK = 0.12;
        for (const pts of b.hands) {
          const k: 'l' | 'r' = pts[0].x < 0.5 ? 'l' : 'r', sl = slots[k];
          seen[k] = true;
          const w = pts[0], size = Math.max(1e-3, dist(w, pts[9]));
          const reach = (i: number) => dist(pts[i], w);
          const curled = (tip: number, mcp: number) => reach(tip) < reach(mcp) * 1.3; // the tip folded back near the palm
          const out = (tip: number, pip: number) => reach(tip) > reach(pip) * 1.12; // straightened past its middle joint
          const tucked = curled(16, 13) && curled(20, 17);
          const gap = dist(pts[4], pts[12]) / size;
          const thumbOut = dist(pts[4], pts[5]) / size > 0.4;
          hand = { x: pts[9].x, y: pts[9].y };
          // 1. ready
          if (tucked && out(8, 6) && out(12, 10) && thumbOut && gap > TOUCH) {
            sl.readySince ??= now;
            if (now - sl.readySince >= READY_MS) sl.readyAt = now;
          } else sl.readySince = null;
          const ready = sl.readyAt !== null && now - sl.readyAt < READY_KEEP_MS;
          const set = sl.setSince !== null && sl.lastSet !== null && sl.lastSet - sl.setSince >= SET_MS;
          // 3b. back after a blur, apart
          if (set && sl.lostAt !== null && now - sl.lostAt < BLUR_MS) {
            if (gap > APART * 0.9) { fire(pts[8]); return; }
          }
          sl.lostAt = null;
          if (ready && tucked && gap < TOUCH) {
            // 2. set: thumb and middle pressed together
            sl.setSince ??= now; sl.lastSet = now;
          } else if (set && now - sl.lastSet! <= SPLIT_MS) {
            // 3. the snap
            if (gap > APART) { fire(pts[8]); return; }
          } else if (sl.lastSet === null || now - sl.lastSet > SPLIT_MS) {
            sl.setSince = null; sl.lastSet = null;
          }
          const isSet = sl.setSince !== null && now - sl.setSince >= SET_MS;
          stage = isSet ? 'set: thumb and middle pressed, now snap' : ready ? 'ready: now press thumb and middle together' : tucked ? 'ring and little curled: open thumb, index, middle' : 'curl ring and little fingers into the palm';
          glowK = isSet ? 0.32 : ready ? 0.22 : 0.12;
        }
        for (const k of ['l', 'r'] as const) {
          const sl = slots[k];
          if (!seen[k] && sl.lostAt === null && sl.lastSet !== null) sl.lostAt = now;
          if (!seen[k] && sl.lostAt !== null && now - sl.lostAt > BLUR_MS) { sl.setSince = null; sl.lastSet = null; sl.lostAt = null; }
        }
        if (!b.hands.length) { hand = null; stage = 'waiting for a hand'; }
      },
      draw(g: CanvasRenderingContext2D, w: number, h: number) { if (hand) glow(g, hand.x * w, hand.y * h, 26, WARM, glowK); },
      info: () => stage,
    } as Moment,
  };
}

/** The flame on the tip of your index finger: it follows the fingertip; with no hand up it floats where it was. */
export function flameOnFinger(x: BranchCtx, flame: Flame): Moment {
  const sx = new Smooth(120, flame.x), sy = new Smooth(120, flame.y); // (28 Nov) from where it was lit, not the middle
  let downSince: number | null = null;
  return {
    name: 'the flame on your fingertip',
    update(b, now, dt) {
      const u = upperHand(b);
      const up = u.seen && u.h > 0.2;
      if (!up) {
        downSince ??= now;
        if (now - downSince > 2500) flame.moveTo(0.5, 0.5); // let go of: it floats in front of you
        return;
      }
      downSince = null;
      const pts = nearestHand(b, u);
      if (pts) {
        // on the very tip of the index finger (it stays up after the snap), small (26 Nov)
        const size = dist(pts[0], pts[9]);
        flame.hold({ x: sx.step(pts[8].x, dt), y: sy.step(pts[8].y - size * 0.05, dt) }, size * 0.34, null); // its base right on the tip
      } else flame.hold({ x: sx.step(u.x, dt), y: sy.step(u.y - (u.size || 0.1) * 2.2, dt) }, (u.size || 0.1) * 0.34, null);
      x.control('br.cave.lantern', 'pos', { x: sx.value, y: 1 - sy.value });
    },
    info: () => (downSince ? 'hand down' : 'on the fingertip'),
  };
}

/** Your palm in the water (calm): the flow parts round it. With no hand seen, the palm is low in front of you. */
export function palmInWater(flow: FlowLines): Moment {
  const sx = new Smooth(250, 0.5), sy = new Smooth(250, 0.82);
  return {
    name: 'your palm in the water',
    update(b, _now, dt) {
      const u = upperHand(b);
      // the hand model's hand (its 21 points) for the light round your fingers; else the pose's hand
      const pts = b.hands.length ? b.hands.reduce((a, c) => (c[9].y < a[9].y ? c : a)) : null;
      flow.hand = pts;
      if (pts) flow.palmAt = { x: sx.step(pts[9].x, dt), y: sy.step(pts[9].y, dt) };
      else if (u.seen && u.h > 0.1) flow.palmAt = { x: sx.step(u.x, dt), y: sy.step(Math.max(0.68, u.y), dt) };
      else flow.palmAt = { x: sx.step(0.5, dt), y: sy.step(0.82, dt) };
      theLake.hand = { ...flow.palmAt, k: 1 };
    },
    info: () => 'palm in the water',
  };
}
