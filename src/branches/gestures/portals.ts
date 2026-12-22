/**
 * The Portals' gestures: parting the hands to open a portal, fingertips on the chest, rising on the breath and
 * the arms, moving the grey shape aside with one hand, and palms together to close the portals on the way back.
 */
import { CONFIG } from '../../config';
import type { BranchCtx } from '../common';
import { oneHandUp, type Body } from './body';
import { Count, Hold, Smooth, Sweep } from './kit';
import { glow, GREY, PALE, WARM, type Moment } from './session';
import type { GreyShape } from '../visuals/grey';

const P = CONFIG.branches.portals;

/** Opening a portal: both hands raised close together (400 ms), then parting; portalOpen follows. done at 0.9. */
export function partHands(x: BranchCtx) {
  const o = P.open;
  const arm = new Hold(o.armMs);
  const open = new Smooth(o.smoothMs);
  let s0: number | null = null, resolve: (() => void) | null = null, auto = false;
  let lastV = 0, rate = 0; // how fast your hands are opening it (per second, smoothed)
  /**
   * (26 Nov) From your hands on, one continuous movement: it carries on at the speed your hands gave it, gathers
   * pace to its full swing, and eases only near the end (the door's own drift then keeps it going). No stop at the
   * hand-over.
   */
  const glide = async (from: number, rate0: number) => {
    const cruise = ((1 - from) / o.autoSec) * 1.35;
    let p = from, vel = Math.max(rate0, 0.05);
    let last = performance.now();
    while (p < 1 && !x.handle.aborted && !x.hooks.live.portalOpen) {
      await new Promise((r) => requestAnimationFrame(r));
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
      const target = Math.max(0.06, cruise * Math.min(1, Math.sqrt((1 - p) / 0.18)));
      vel += (target - vel) * (1 - Math.exp(-dt / 0.7));
      p = Math.min(1, p + vel * dt);
      x.hooks.set('portalOpen', p);
    }
  };
  const done = new Promise<void>((r) => (resolve = r));
  x.hooks.live.portalOpen = true;
  x.hooks.set('portalOpen', 0);
  return {
    done,
    /** The handles are held: both hands up, close together (the door shows it with a highlight). */
    get grabbed(): boolean { return s0 !== null || auto; },
    moment: {
      name: 'opening the portal',
      update(b: Body, now: number, dt: number) {
        if (auto) return;
        if (s0 === null) {
          // (26 Nov) the handles are held with both hands seen close together, at any height (no need to raise them)
          const both = b.left.seen && b.right.seen;
          if (arm.step(both && b.spread < o.closeBelow, now)) s0 = b.spread;
          return;
        }
        if (!(b.left.seen && b.right.seen) && b.spread < s0 + 0.05) { s0 = null; arm.reset(); open.value = 0; lastV = 0; rate = 0; x.hooks.set('portalOpen', 0); return; }
        const v = open.step(Math.min(1, Math.max(0, (b.spread - s0) / o.range)), dt);
        x.hooks.set('portalOpen', v);
        if (dt > 0) rate = rate * 0.7 + 0.3 * Math.max(0, (v - lastV) / (dt / 1000));
        lastV = v;
        // (26 Nov) your hands open it to a quarter; from there it carries on by itself, without a break
        if (v >= o.handsTo) {
          auto = true;
          x.hooks.live.portalOpen = false;
          void glide(v, rate);
          if (resolve) { const r = resolve; resolve = null; r(); }
        }
      },
      // the gate itself answers the hands (visuals/portal.ts); here only a soft warmth at each hand once they are ready
      draw(g: CanvasRenderingContext2D, w: number, h: number, b: Body) {
        if (s0 === null) return;
        for (const hd of [b.left, b.right]) if (hd.seen) glow(g, hd.x * w, hd.y * h, 34, WARM, 0.3);
      },
      stop() { x.hooks.live.portalOpen = false; },
      info: () => (s0 === null ? 'waiting: both hands up, close together' : `open ${x.hooks.get('portalOpen').toFixed(2)}`),
    } as Moment,
  };
}

/** Inside the body: fingertips on the chest for 1 s bring the heart in; the wind follows the head-lift breath. */
export function handsOnChest(x: BranchCtx) {
  const hold = new Hold(P.chest.holdMs);
  let resolve: (() => void) | null = null, touching = false;
  const done = new Promise<void>((r) => (resolve = r));
  return {
    done,
    moment: breathWind(x, {
      name: 'fingertips on the chest',
      extra(b, now) { touching = b.chestTouch; if (hold.step(b.chestTouch, now) && resolve) { const r = resolve; resolve = null; r(); } },
      draw(g, w, h, b) { if (touching) glow(g, b.chest.x * w, b.chest.y * h, 70, WARM, 0.35); },
    }),
  };
}

/** The breath as wind, while inside the body (no other gesture): hooks.breath follows the head-lift breath. */
export function breathWind(x: BranchCtx, more?: { name: string; extra: (b: Body, now: number) => void; draw?: Moment['draw'] }): Moment {
  const br = new Smooth(300);
  x.hooks.live.breath = true;
  return {
    name: more?.name ?? 'breathing (the wind follows)',
    update(b, now, dt) { x.hooks.set('breath', br.step(b.headLift, dt)); more?.extra(b, now); },
    draw(g, w, h, b, now) { glow(g, b.chest.x * w, (b.chest.y - 0.3) * h, 60 + 40 * br.value, PALE, 0.05 + 0.12 * br.value); more?.draw?.(g, w, h, b, now); },
    stop() { x.hooks.live.breath = false; },
    info: () => `breath ${br.value.toFixed(2)}`,
  };
}

/** Rising: half the head-lift breath plus half the hands' height, smoothed; never falls back faster than over 2 s. */
export function riseUp(x: BranchCtx) {
  const r = P.rise;
  const rise = new Smooth(r.smoothMs);
  let resolve: (() => void) | null = null;
  const done = new Promise<void>((res) => (resolve = res));
  x.hooks.live.rise = true;
  x.hooks.live.portalOpen = true;
  return {
    done,
    moment: {
      name: 'rising',
      update(b: Body, _now: number, dt: number) {
        const target = 0.5 * b.headLift + 0.5 * Math.max(b.left.h, b.right.h);
        const v = rise.stepSlowFall(target, dt, 1 / r.fallSec);
        x.hooks.set('rise', v);
        x.hooks.set('portalOpen', Math.min(1, v / r.through));
        if (v >= r.through && resolve) { const res = resolve; resolve = null; res(); }
      },
      // the oculus and its shaft of light answer the rise (visuals/portal.ts)
      stop() { x.hooks.live.rise = false; x.hooks.live.portalOpen = false; },
      info: () => `rise ${x.hooks.get('rise').toFixed(2)}`,
    } as Moment,
  };
}

/**
 * Moving the grey shape aside: one hand raised near the chest for 500 ms holds it; it follows the hand; released past
 * 0.25 to a side (or the hand lowered there), it stays at that side. Too fast: it drifts back in front.
 * done resolves with the side (-1 left, 1 right).
 */
export function moveGreyAside(x: BranchCtx, onTooFast: () => void, shape?: GreyShape) {
  const s = P.sweep;
  const sweep = new Sweep(s.nearChest, s.holdMs, s.release, s.tooFast);
  let resolve: ((side: -1 | 1) => void) | null = null, pos: number | null = null;
  const done = new Promise<-1 | 1>((r) => (resolve = r));
  x.hooks.live.greySide = true;
  return {
    done,
    moment: {
      name: 'moving the grey shape aside',
      update(b: Body, now: number) {
        if (!resolve) return;
        const hand = oneHandUp(b, s.raised);
        const up = !!hand && hand.h > s.lowered;
        const ev = sweep.step(hand?.x ?? 0.5, b.chest.x, up, now);
        if (!ev) return;
        if (ev.kind === 'grab') { pos = 0; x.control('br.trial.grey', 'follow', 0); shape?.follow(b.chest.x); }
        else if (ev.kind === 'move') { pos = ev.offset; x.control('br.trial.grey', 'follow', Math.max(-90, Math.min(90, (ev.offset / s.release) * 90))); shape?.follow(b.chest.x + ev.offset); }
        else if (ev.kind === 'release') {
          pos = null;
          x.hooks.set('greySide', 1);
          x.control('br.trial.grey', 'side', ev.side);
          shape?.toSide(ev.side);
          const r = resolve; resolve = null; r(ev.side);
        } else { pos = null; x.control('br.trial.grey', 'front', s.driftSec); shape?.toFront(s.driftSec); if (ev.kind === 'tooFast') onTooFast(); }
      },
      draw(g: CanvasRenderingContext2D, w: number, h: number, b: Body) {
        if (pos !== null) glow(g, (b.chest.x + pos) * w, b.chest.y * h, 90, GREY, 0.3);
      },
      stop() { x.hooks.live.greySide = false; },
      info: () => (pos === null ? 'waiting: one hand up, near the chest' : `holding it, offset ${pos.toFixed(2)}`),
    } as Moment,
  };
}

/** Palms together at the chest: each time (at least 2 s apart) one portal closes. next() resolves on each. */
export function palmsTogether(x: BranchCtx) {
  const p = P.palms;
  const count = new Count(p.minGapMs);
  let waiter: ((how: 'gesture' | 'timer') => void) | null = null, lit = 0, touching = false;
  const m: Moment = {
    name: 'palms together',
    update(b, now) {
      touching = b.chestTouch && b.wristsApart < p.apart;
      if (count.step(touching, now) && waiter) { const w = waiter; waiter = null; w('gesture'); }
    },
    draw(g, w, h, b) {
      for (let i = 0; i < 2; i++) glow(g, (b.chest.x + (i - 0.5) * 0.05) * w, (b.chest.y + 0.12) * h, 14, WARM, i < lit ? 0.55 : 0.12);
      if (touching) glow(g, b.chest.x * w, b.chest.y * h, 60, WARM, 0.3);
    },
    info: () => `closed ${lit} of 2${touching ? ' · palms together' : ''}`,
  };
  return {
    moment: m,
    next(fallbackMs: number = p.fallbackMs): Promise<'gesture' | 'timer'> {
      return new Promise((res) => {
        waiter = (how) => { lit++; res(how); };
        // this step's own fallback: a timer left from an earlier step must never trigger a later one
        const mine = waiter;
        void x.pause(fallbackMs).then(() => { if (waiter && waiter === mine) { waiter = null; mine('timer'); } });
      });
    },
  };
}
