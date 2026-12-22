/**
 * The Cave of Echoes' gestures: the lantern held in a hand, a thought sent out into the dark by a reach, stillness
 * in the dark, and a turn of the head towards the daylight.
 */
import { CONFIG } from '../../config';
import type { BranchCtx } from '../common';
import { upperHand, type Body } from './body';
import { Hold, Reach, Smooth, Stillness, type Pt } from './kit';
import { glow, PALE, type Moment } from './session';
import type { Flame } from '../visuals/flame';

const K = CONFIG.branches.cave;
export interface Wall { az: number; el: number; dist: number; db: number; delay: number; lp?: number }

/**
 * A hand read from the hand model's 21 points: the palm's centre, its size (wrist to middle knuckle, in camera-image
 * heights) and whether it is held as a loose cup: the fingers pointing up from the wrist and not closed into a fist.
 */
export function readCup(pts: Pt[]): { palm: Pt; size: number; open: number; cup: boolean } {
  const ar = CONFIG.camera.width / CONFIG.camera.height; // x and y on the same scale
  const d = (a: Pt, b: Pt) => Math.hypot((a.x - b.x) * ar, a.y - b.y);
  const w = pts[0], knuckles = [5, 9, 13, 17], tips = [8, 12, 16, 20];
  const palm = {
    x: (w.x + knuckles.reduce((sum, i) => sum + pts[i].x, 0)) / 5,
    y: (w.y + knuckles.reduce((sum, i) => sum + pts[i].y, 0)) / 5,
  };
  const size = d(w, pts[9]);
  // how open the fingers are: tip to wrist over knuckle to wrist (a fist about 1.0, a flat hand about 1.9)
  const open = tips.reduce((sum, t, i) => sum + d(w, pts[t]) / Math.max(1e-4, d(w, pts[knuckles[i]])), 0) / 4;
  const up = pts[9].y < w.y - size * 0.3;
  return { palm, size, open, cup: up && open > K.lantern.cupOpen };
}

/** The hand model's hand nearest a wrist the pose sees (null if none is near). */
function handPoints(b: Body, at: Pt): Pt[] | null {
  let best: Pt[] | null = null, bd = 0.12;
  for (const hh of b.hands) {
    const dd = Math.hypot(hh[0].x - at.x, hh[0].y - at.y);
    if (dd < bd) { bd = dd; best = hh; }
  }
  return best;
}

/**
 * The lantern: it is lit (the flame appears) once a raised hand is held as a cup for a moment, then burns just above
 * the fingertips and follows the hand until it goes out. With no hand up for 3 s it rests on the ground beside you,
 * and comes back to the hand when it is raised again. It runs as a follower (alongside the other gestures).
 * Without the hand model (stand-ins, a recording) a raised hand counts as the cup.
 */
export function holdLantern(x: BranchCtx, light: () => Flame): Moment {
  const l = K.lantern;
  const sx = new Smooth(l.smoothMs, 0.5), sy = new Smooth(l.smoothMs, 0.5);
  let downSince: number | null = null, cupSince: number | null = null, resting = false, held = false;
  let flame: Flame | null = null, at: Pt | null = null;
  x.hooks.live.lanternPos = true;
  return {
    name: 'the lantern in your hand',
    update(b, now, dt) {
      const hand = upperHand(b);
      const up = hand.seen && hand.h > l.raised;
      const pts = up ? handPoints(b, hand) : null;
      const c = pts ? readCup(pts) : null;
      if (!flame) {
        // not lit yet: it lights once the hand is held as a cup
        if (up && (c ? c.cup : true)) {
          cupSince ??= now;
          if (now - cupSince > l.cupMs) flame = light();
        } else cupSince = null;
        if (!flame) { at = up ? { x: hand.x, y: hand.y } : null; return; }
      }
      if (up) {
        downSince = null; held = true; resting = false;
        sx.step(hand.x, dt); sy.step(hand.h, dt);
        at = { x: hand.x, y: hand.y };
        // just above the fingertips (the round base of the flame clear of the fingers), sized to the hand;
        // without the hand model, the same height above the wrist
        if (c && pts) {
          const top = Math.min(...[4, 8, 12, 16, 20].map((i) => pts[i].y));
          flame.hold({ x: (pts[9].x + pts[12].x) / 2, y: top - c.size * 0.85 }, c.size, null);
        } else flame.hold({ x: hand.x, y: hand.y - (hand.size || 0.1) * 2.9 }, hand.size || 0.1, null);
        x.hooks.set('lanternY', sy.value);
        x.hooks.set('lanternPos', sx.value);
        x.control('br.cave.lantern', 'pos', { x: sx.value, y: sy.value });
      } else {
        downSince ??= now;
        if (held && !resting && now - downSince > l.restAfterMs) { resting = true; at = null; x.control('br.cave.lantern', 'rest'); flame.moveTo(0.64, 0.93); }
      }
    },
    // the flame itself is scenery (it stays when this gesture ends); nothing extra to draw here
    stop() { x.hooks.live.lanternPos = false; },
    info: () => (!flame ? (at ? `waiting for the cup (${cupSince ? 'cupped' : 'open'})` : 'waiting for a hand') : resting ? 'resting on the ground' : at ? `held at x ${sx.value.toFixed(2)}` : 'lit, in front'),
  };
}

/** The returns of a thought sent with a reach: further and with more returns the longer the reach. */
export function wallsFor(az: number, k: number): Wall[] {
  const r = K.reach;
  const dist = r.near + (r.far - r.near) * k;
  const n = 2 + Math.round(2 * k);
  const spread = [0, 30, -30, 12];
  const db = [-10, -16, -24, -30], delay = [0.45, 1.1, 1.9, 2.6], lp = [undefined, 3000, 1500, 1100];
  const scale = Math.sqrt(dist / r.near);
  return Array.from({ length: n }, (_, i) => ({
    az: Math.max(-r.azMax, Math.min(r.azMax, az + spread[i] * (az >= 0 ? -1 : 1))),
    el: 5 * (i % 2), dist: dist * (1 + 0.55 * i), db: db[i], delay: delay[i] * scale, lp: lp[i],
  }));
}

/** Sending a thought: a hand reaches out from the chest. done resolves with the walls the echo will come back from. */
export function sendThought(x: BranchCtx) {
  const r = K.reach;
  const reach = new Reach(r.by, r.minMs, r.maxMs, r.gapMs);
  let resolve: ((w: { walls: Wall[]; az: number }) => void) | null = null;
  const done = new Promise<{ walls: Wall[]; az: number }>((res) => (resolve = res));
  let hand: { x: number; y: number } | null = null;
  return {
    done,
    moment: {
      name: 'sending a thought',
      update(b: Body, now: number) {
        const u = upperHand(b);
        const up = u.seen && u.h > r.raised;
        hand = up ? { x: u.x, y: u.y } : null;
        const got = reach.step({ x: u.x, y: u.y }, b.chest, now, up);
        if (got && resolve) {
          const az = Math.max(-r.azMax, Math.min(r.azMax, (got.dx / 0.35) * r.azMax));
          const k = Math.min(1, Math.max(0, (got.length - r.by) / r.scaleBy));
          // a soft rush of air leaves the hand, towards where it reached
          x.cue('br.cave.rush', { az, dist: r.near + (r.far - r.near) * k });
          const from = { x: b.chest.x, y: b.chest.y }, to = { x: u.x, y: u.y };
          x.gestures?.afterglow(1800, (g, w, h, a) => {
            const f = 1 - a;
            glow(g, (from.x + (to.x - from.x) * (1 + 2 * f)) * w, (from.y + (to.y - from.y) * (1 + 2 * f)) * h, 40 * a + 10, PALE, 0.35 * a);
          });
          const res = resolve; resolve = null; res({ walls: wallsFor(az, k), az });
        }
      },
      draw(g: CanvasRenderingContext2D, w: number, h: number) { if (hand) glow(g, hand.x * w, hand.y * h, 36, PALE, 0.22); },
      info: () => (hand ? 'hand up: reach out' : 'waiting for a hand'),
    } as Moment,
  };
}

/** Stillness in the dark: builds while the hands rest low and the body is still; eases back slowly with movement. */
export function stayStill(x: BranchCtx): Moment {
  const s = K.still;
  const acc = new Stillness(s.buildSec, s.easeSec);
  x.hooks.live.stillness = true;
  acc.value = x.hooks.get('stillness');
  return {
    name: 'staying still',
    update(b, _now, dt) {
      let v: number;
      if (!b.tracking) v = Math.min(1, acc.value + dt / 1000 / s.noCameraSec); // not seen: it builds anyway, more slowly
      else v = acc.step(Math.max(b.left.h, b.right.h) < s.below && b.motion < s.speed, dt);
      acc.value = v;
      x.hooks.set('stillness', v);
    },
    draw(g, w, h) { glow(g, 0.5 * w, 0.95 * h, 120 + 120 * acc.value, PALE, 0.05 + 0.12 * acc.value); },
    stop() { x.hooks.live.stillness = false; },
    info: () => `stillness ${acc.value.toFixed(2)}`,
  };
}

/** Turning towards the daylight: the head turned beyond 15 degrees either way for 1 s. done: -1 left, 1 right. */
export function turnToLight(x: BranchCtx, side: -1 | 1) {
  const t = K.turn;
  const hold = new Hold(t.holdMs, 200);
  let yaw = 0, resolve: ((side: -1 | 1) => void) | null = null;
  const done = new Promise<-1 | 1>((r) => (resolve = r));
  void x;
  return {
    done,
    moment: {
      name: 'turning to the light',
      update(b: Body, now: number) {
        yaw = b.yaw ?? 0;
        // turned towards the side the daylight is on (+ is your right), past t.deg, for t.holdMs
        if (hold.step(yaw * side > t.deg, now) && resolve) { const r = resolve; resolve = null; r(side); }
      },
      draw(g: CanvasRenderingContext2D, w: number, h: number) {
        // the daylight's side, faint, growing as you turn towards it
        const k = 0.25 + 0.75 * Math.min(1, Math.max(0, (yaw * side) / (t.deg * 1.5)));
        glow(g, (side < 0 ? 0.12 : 0.88) * w, 0.42 * h, 170, [255, 240, 210], 0.22 * k);
      },
      info: () => `head ${Math.round(yaw)} degrees`,
    } as Moment,
  };
}
