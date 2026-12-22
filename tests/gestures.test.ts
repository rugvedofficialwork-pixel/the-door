/**
 * The side branches' gesture detectors, fed short movement sequences frame by frame (30 frames a second):
 * for each, the gesture seen, not seen, and done too fast or too small. Run: node --test tests/
 * The thresholds are the ones in src/config.ts (branches), copied here because the kit takes plain numbers.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Count, Crossing, Fall, Hold, Reach, Smooth, Stillness, Sweep } from '../src/branches/gestures/kit.ts';

const DT = 1000 / 30;
/** Runs fn over a sequence of values, one frame each; returns the times (ms) at which fn returned truthy. */
function run<T>(values: T[], fn: (v: T, now: number) => unknown): number[] {
  const hits: number[] = [];
  values.forEach((v, i) => { if (fn(v, i * DT)) hits.push(Math.round(i * DT)); });
  return hits;
}
const ramp = (from: number, to: number, ms: number) => { const n = Math.max(2, Math.round(ms / DT)); return Array.from({ length: n }, (_, i) => from + ((to - from) * i) / (n - 1)); };
const hold = (v: number, ms: number) => Array.from({ length: Math.round(ms / DT) }, () => v);

// ---------------------------------------------------------------- steps on the breath (a Crossing; used by the removed Stairway, kept as a kit test)
test('descent: a breath out after a breath in is a step; at least 4 s apart', () => {
  const c = new Crossing(0.35, 0.15, 'down', 4000);
  const breath = [...ramp(0.1, 0.6, 1500), ...ramp(0.6, 0.05, 1500)];
  const hits = run([...breath, ...breath, ...breath], (v, now) => c.step(v, now));
  // three breaths 3 s each: the second comes 3 s after the first (too soon), the third counts
  assert.equal(hits.length, 2);
  assert.ok(hits[1] - hits[0] >= 4000);
});
test('descent: a head that only drifts (never above 0.35) is not a step', () => {
  const c = new Crossing(0.35, 0.15, 'down', 4000);
  assert.equal(run([...ramp(0.1, 0.3, 2000), ...ramp(0.3, 0.05, 2000)], (v, n) => c.step(v, n)).length, 0);
});
test('climb: a breath in after a breath out is a step up', () => {
  const c = new Crossing(0.35, 0.15, 'up', 2500);
  assert.equal(run([...ramp(0.4, 0.05, 1500), ...ramp(0.05, 0.6, 1500)], (v, n) => c.step(v, n)).length, 1);
});

// ---------------------------------------------------------------- setting something down (Hold + Fall)
test('setting down: hands held up 500 ms, then lowered by 0.25 within 3 s', () => {
  const h = new Hold(500), f = new Fall(0.25, 3000);
  let held = false;
  const hits = run([...hold(0.55, 800), ...ramp(0.55, 0.2, 1500)], (v, now) => {
    if (!held && h.step(v > 0.45, now)) { held = true; f.arm(v, now); return false; }
    return held && f.step(v, now);
  });
  assert.equal(hits.length, 1);
});
test('setting down: hands up for only 300 ms do not count', () => {
  const h = new Hold(500);
  assert.equal(run([...hold(0.55, 300), ...hold(0.1, 1000)], (v, n) => h.step(v > 0.45, n)).length, 0);
});
test('setting down: lowered too slowly (over 6 s) is not a set-down', () => {
  const f = new Fall(0.25, 3000);
  f.arm(0.55, 0);
  assert.equal(run(ramp(0.55, 0.25, 6000), (v, n) => f.step(v, n)).length, 0);
});

// ---------------------------------------------------------------- an open hand held still (Hold)
test('open hand: held still for 1.5 s stops the hum; a brief dropout is forgiven', () => {
  const h = new Hold(1500, 120);
  const still = [...hold(1, 700), ...hold(0, 66), ...hold(1, 1000)];
  const hits = run(still, (v, n) => h.step(v === 1, n));
  assert.ok(hits.length > 0 && hits[0] >= 1500 && hits[0] < 1800);
});
test('open hand: a hand that keeps moving never holds', () => {
  const h = new Hold(1500, 120);
  const moving = Array.from({ length: 90 }, (_, i) => (i % 10 < 5 ? 1 : 0));
  assert.equal(run(moving, (v, n) => h.step(v === 1, n)).length, 0);
});

// ---------------------------------------------------------------- the cave: sending a thought
test('reach: the hand moving 0.25 away from the chest over 1 s is a reach, towards its side', () => {
  const r = new Reach(0.18, 400, 2500, 6000);
  const chest = { x: 0.5, y: 0.6 };
  const xs = [...hold(0.55, 500), ...ramp(0.55, 0.8, 1000)];
  let got: { dx: number } | null = null;
  run(xs, (x, n) => { const g = r.step({ x, y: 0.5 }, chest, n); if (g) got = g; return g; });
  assert.ok(got && (got as { dx: number }).dx > 0);
});
test('reach: a twitch (0.25 in 150 ms) is too fast to count', () => {
  const r = new Reach(0.18, 400, 2500, 6000);
  const chest = { x: 0.5, y: 0.6 };
  const xs = [...hold(0.55, 1000), ...ramp(0.55, 0.8, 150), ...ramp(0.8, 0.55, 150), ...hold(0.55, 1000)];
  assert.equal(run(xs, (x, n) => r.step({ x, y: 0.5 }, chest, n)).length, 0);
});
test('reach: at most once every 6 s', () => {
  const r = new Reach(0.18, 400, 2500, 6000);
  const out = [...hold(0.55, 500), ...ramp(0.55, 0.85, 900), ...ramp(0.85, 0.55, 900)];
  assert.equal(run([...out, ...out], (x, n) => r.step({ x, y: 0.5 }, { x: 0.5, y: 0.6 }, n)).length, 1);
});

// ---------------------------------------------------------------- the cave: stillness
test('stillness: builds to 1 over 20 s of stillness; eases back slowly with movement', () => {
  const s = new Stillness(20, 40);
  run(hold(1, 20000), (v) => s.step(v === 1, DT));
  assert.ok(s.value > 0.98);
  run(hold(0, 4000), (v) => s.step(v === 1, DT));
  assert.ok(s.value > 0.85 && s.value < 0.95, `eased to ${s.value}`);
});

// ---------------------------------------------------------------- the cave: turning to the light
test('turn: the head turned past 15 degrees for 1 s', () => {
  const h = new Hold(1000, 200);
  assert.equal(run([...ramp(0, 25, 500), ...hold(25, 1200)], (y, n) => h.step(Math.abs(y) > 15, n)).length > 0, true);
  const h2 = new Hold(1000, 200);
  assert.equal(run([...ramp(0, 25, 300), ...hold(25, 500), ...ramp(25, 0, 300)], (y, n) => h2.step(Math.abs(y) > 15, n)).length, 0);
});

// ---------------------------------------------------------------- the portals: parting the hands, rising
test('portal: the opening follows the parting, smoothed, and passes 0.9', () => {
  const s = new Smooth(250);
  const spread = ramp(0.2, 0.75, 2000);
  const vals = spread.map((sp) => s.step(Math.min(1, Math.max(0, (sp - 0.2) / 0.5)), DT));
  assert.ok(vals.at(-1)! > 0.9);
  for (let i = 1; i < vals.length; i++) assert.ok(vals[i] - vals[i - 1] < 0.06, 'glides, never jumps');
});
test('rise: never falls back faster than over 2 s', () => {
  const s = new Smooth(800, 0.8);
  run(hold(0, 1000), () => s.stepSlowFall(0, DT, 0.5));
  assert.ok(s.value >= 0.28 && s.value <= 0.33, `fell to ${s.value}`); // 0.5 a second from 0.8
});

// ---------------------------------------------------------------- the portals: moving the grey shape aside
test('sweep: held near the chest 500 ms, moved slowly to the left, released past 0.25', () => {
  const s = new Sweep(0.12, 500, 0.25, 1.2);
  const xs = [...hold(0.5, 700), ...ramp(0.5, 0.2, 1500)];
  const evs: string[] = [];
  run(xs, (x, n) => { const e = s.step(x, 0.5, true, n); if (e && e.kind !== 'move') evs.push(e.kind + ('side' in e ? e.side : '')); return e; });
  assert.deepEqual(evs, ['grab', 'release-1']);
});
test('sweep: moved too fast (a flick) drifts back', () => {
  const s = new Sweep(0.12, 500, 0.25, 1.2);
  const evs: string[] = [];
  run([...hold(0.5, 700), ...ramp(0.5, 0.3, 100)], (x, n) => { const e = s.step(x, 0.5, true, n); if (e && e.kind !== 'move') evs.push(e.kind); return e; });
  assert.deepEqual(evs, ['grab', 'tooFast']);
});
test('sweep: a hand that never comes near the chest holds nothing', () => {
  const s = new Sweep(0.12, 500, 0.25, 1.2);
  assert.equal(run(hold(0.8, 2000), (x, n) => s.step(x, 0.5, true, n)).length, 0);
});

// ---------------------------------------------------------------- the portals: palms together
test('palms: three touches 2.5 s apart count three; a double touch counts once', () => {
  const c = new Count(2000);
  const touch = [...hold(1, 400), ...hold(0, 2100)];
  assert.equal(run([...touch, ...touch, ...touch], (v, n) => c.step(v === 1, n)).length, 3);
  const c2 = new Count(2000);
  assert.equal(run([...hold(1, 300), ...hold(0, 300), ...hold(1, 300), ...hold(0, 300)], (v, n) => c2.step(v === 1, n)).length, 1);
});
