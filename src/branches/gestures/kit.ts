/**
 * The side branches' gesture kit: small detectors that take plain numbers frame by frame and say when something
 * happened. No imports, so the tests can run them directly (tests/gestures.test.ts). Times are in milliseconds.
 *
 *   Smooth     exponential smoothing with a time constant (sounds glide, never jump)
 *   Hold       a condition held for a while (with a little forgiveness for one-frame dropouts)
 *   Crossing   a value going above `high`, then below `low` (or the reverse): a breath, with hysteresis
 *   Fall       a value dropping by at least `by` within `withinMs` after it was armed (setting something down)
 *   Reach      a point moving away from an anchor by at least `by` over minMs..maxMs (sending something out)
 *   Sweep      a held point following a hand sideways, released past a distance (moving something aside)
 *   Stillness  builds while still, eases back slowly while moving
 *   Count      edges of a condition, at least minGapMs apart
 */

export class Smooth {
  value: number;
  tauMs: number;
  constructor(tauMs: number, init = 0) { this.tauMs = tauMs; this.value = init; }
  step(target: number, dtMs: number): number {
    this.value += (target - this.value) * (1 - Math.exp(-dtMs / Math.max(1, this.tauMs)));
    return this.value;
  }
  /** Smooth, but never falling faster than `maxFallPerSec` (rising follows the smoothing). */
  stepSlowFall(target: number, dtMs: number, maxFallPerSec: number): number {
    const prev = this.value;
    this.step(target, dtMs);
    const minAllowed = prev - (maxFallPerSec * dtMs) / 1000;
    if (this.value < minAllowed) this.value = minAllowed;
    return this.value;
  }
}

export class Hold {
  private since: number | null = null;
  private lastTrue = -Infinity;
  holdMs: number;
  graceMs: number;
  /** graceMs: a dropout shorter than this does not reset the hold (tracking flickers). */
  constructor(holdMs: number, graceMs = 120) { this.holdMs = holdMs; this.graceMs = graceMs; }
  step(cond: boolean, now: number): boolean {
    if (cond) { this.lastTrue = now; this.since ??= now; }
    else if (now - this.lastTrue > this.graceMs) this.since = null;
    return this.since !== null && now - this.since >= this.holdMs;
  }
  get heldSince(): number | null { return this.since; }
  reset(): void { this.since = null; this.lastTrue = -Infinity; }
}

export class Crossing {
  private armed = false;
  private last = -Infinity;
  /** dir 'down': fires when the value, having been above `high`, falls below `low`. 'up': the reverse. */
  high: number; low: number; dir: 'down' | 'up'; minGapMs: number;
  constructor(high: number, low: number, dir: 'down' | 'up', minGapMs = 0) { this.high = high; this.low = low; this.dir = dir; this.minGapMs = minGapMs; }
  step(v: number, now: number): boolean {
    if (this.dir === 'down') {
      if (v > this.high) this.armed = true;
      if (this.armed && v < this.low && now - this.last >= this.minGapMs) { this.armed = false; this.last = now; return true; }
    } else {
      if (v < this.low) this.armed = true;
      if (this.armed && v > this.high && now - this.last >= this.minGapMs) { this.armed = false; this.last = now; return true; }
    }
    return false;
  }
  reset(): void { this.armed = false; }
}

export class Fall {
  private top: number | null = null;
  private topAt = 0;
  by: number; withinMs: number;
  constructor(by: number, withinMs: number) { this.by = by; this.withinMs = withinMs; }
  /** Arm with the current value (e.g. when the hands have been held up long enough). */
  arm(v: number, now: number): void { this.top = v; this.topAt = now; }
  get armed(): boolean { return this.top !== null; }
  step(v: number, now: number): boolean {
    if (this.top === null) return false;
    if (v > this.top) { this.top = v; this.topAt = now; } // still rising: the drop counts from the highest point
    if (this.top - v >= this.by) {
      const ok = now - this.topAt <= this.withinMs;
      this.top = null;
      return ok;
    }
    if (now - this.topAt > this.withinMs) { this.top = v; this.topAt = now; } // too slow: start counting again from here
    return false;
  }
  reset(): void { this.top = null; }
}

export interface Pt { x: number; y: number }
export class Reach {
  private hist: { t: number; d: number; p: Pt }[] = [];
  private last = -Infinity;
  by: number; minMs: number; maxMs: number; gapMs: number;
  constructor(by: number, minMs: number, maxMs: number, gapMs: number) { this.by = by; this.minMs = minMs; this.maxMs = maxMs; this.gapMs = gapMs; }
  /** p: the hand; anchor: the chest point. Returns the reach (how far beyond `by`, and where it went) or null. */
  step(p: Pt, anchor: Pt, now: number, active = true): { length: number; dx: number; dy: number } | null {
    if (!active) { this.hist = []; return null; }
    const d = Math.hypot(p.x - anchor.x, p.y - anchor.y);
    this.hist.push({ t: now, d, p });
    while (this.hist.length && now - this.hist[0].t > this.maxMs) this.hist.shift();
    if (now - this.last < this.gapMs) return null;
    // the closest point in the window, at least minMs ago
    let best: { t: number; d: number; p: Pt } | null = null;
    for (const h of this.hist) if (now - h.t >= this.minMs && (!best || h.d < best.d)) best = h;
    if (!best || d - best.d < this.by) return null;
    // the movement itself must take at least minMs: when did the hand last leave the closest point?
    let moveStart = best.t;
    for (const h of this.hist) if (h.t >= best.t && h.d <= best.d + 0.03) moveStart = h.t;
    if (now - moveStart < this.minMs) return null;
    this.last = now;
    this.hist = [];
    return { length: d - best.d, dx: p.x - anchor.x, dy: p.y - anchor.y };
  }
  reset(): void { this.hist = []; }
}

export type SweepEvent = { kind: 'grab' } | { kind: 'move'; offset: number } | { kind: 'release'; side: -1 | 1 } | { kind: 'drop' } | { kind: 'tooFast' };
export class Sweep {
  private hold: Hold;
  private grabbed = false;
  private lastX: number | null = null;
  private lastT = 0;
  nearCentre: number; release: number; tooFast: number;
  constructor(nearCentre: number, holdMs: number, release: number, tooFast: number) { this.nearCentre = nearCentre; this.release = release; this.tooFast = tooFast; this.hold = new Hold(holdMs); }
  /** x: the hand's x; cx: the chest's x; up: the hand is raised. offset = x - cx. */
  step(x: number, cx: number, up: boolean, now: number): SweepEvent | null {
    const off = x - cx;
    if (!this.grabbed) {
      if (this.hold.step(up && Math.abs(off) < this.nearCentre, now)) { this.grabbed = true; this.lastX = x; this.lastT = now; return { kind: 'grab' }; }
      return null;
    }
    if (!up) { this.grabbed = false; this.hold.reset(); return Math.abs(off) > this.nearCentre ? { kind: 'release', side: off < 0 ? -1 : 1 } : { kind: 'drop' }; }
    const speed = this.lastX === null ? 0 : Math.abs(x - this.lastX) / Math.max(1, now - this.lastT) * 1000;
    this.lastX = x; this.lastT = now;
    if (speed > this.tooFast) { this.grabbed = false; this.hold.reset(); return { kind: 'tooFast' }; }
    if (Math.abs(off) > this.release) { this.grabbed = false; this.hold.reset(); return { kind: 'release', side: off < 0 ? -1 : 1 }; }
    return { kind: 'move', offset: off };
  }
  get holding(): boolean { return this.grabbed; }
  reset(): void { this.grabbed = false; this.hold.reset(); this.lastX = null; }
}

export class Stillness {
  value = 0;
  buildSec: number; easeSec: number;
  constructor(buildSec: number, easeSec: number) { this.buildSec = buildSec; this.easeSec = easeSec; }
  step(still: boolean, dtMs: number): number {
    this.value += (still ? 1 / this.buildSec : -1 / this.easeSec) * (dtMs / 1000);
    this.value = Math.min(1, Math.max(0, this.value));
    return this.value;
  }
}

export class Count {
  n = 0;
  private was = false;
  private last = -Infinity;
  minGapMs: number;
  constructor(minGapMs: number) { this.minGapMs = minGapMs; }
  /** Counts each time `cond` becomes true, if at least minGapMs after the last count. Returns true on a count. */
  step(cond: boolean, now: number): boolean {
    const edge = cond && !this.was;
    this.was = cond;
    if (edge && now - this.last >= this.minGapMs) { this.n++; this.last = now; return true; }
    return false;
  }
  reset(): void { this.n = 0; this.was = false; this.last = -Infinity; }
}
