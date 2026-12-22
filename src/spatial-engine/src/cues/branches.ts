/**
 * The side branches' sounds (The Cave of Echoes, The Portals).
 *
 * Every cue here is a "custom" cue in cues.json (ids starting "br."), behind the "branches" feature. The numbers
 * (where, how loud) live in cues.json; this file says how each sound is made and how it moves.
 *
 * Levels: cues.json gives each one in dB relative to the narrator (0 dB). Recordings are normalised so their
 * active parts sit near the narration's level (about -20 dBFS RMS) and synthesised sounds are built to the same
 * reference, then the level is applied at the sound's starting distance (the engine's own distance roll-off is
 * divided back out there, so the level in cues.json is what you hear; moving away or closer still changes it).
 *
 * Physical things are real CC0 recordings (public/spatial/branches, see CREDITS.md there). Abstract things are
 * synthesised, all tuned to D (D2 = 73.42 Hz, with A and F sharp), so every tone in a branch agrees.
 */
import type { Engine } from '../engine';
import type { Pos } from '../core/coords';
import { clamp, dbToGain } from '../core/math';
import type { SpatialSource } from '../core/source';
import { noiseSource } from '../synth/noise';
import { chime, heartbeat } from '../synth/pulse';
import { chestBloom, sparkle } from '../synth/city';
import type { CueDef } from '../types';
import type { CustomCue } from './custom';
import { CueRun } from './run';

// ---------------------------------------------------------------- tuning
export const D2 = 73.42, A2 = 110, FS3 = 185, D3 = 146.83, A3 = 220, D4 = 293.66, A4 = 440;

interface BrDef extends CueDef {
  pos?: Pos;
  /** Level relative to the narrator, dB. */
  db?: number;
  [k: string]: unknown;
}

// ---------------------------------------------------------------- helpers
const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** ±3% pitch, ±2 dB level on every repeat, so nothing sounds copied. */
const vary = () => ({ rate: rand(0.97, 1.03), gain: dbToGain(rand(-2, 2)) });

function distGain(eng: Engine, d: number): number {
  const g = eng.global.distance;
  return clamp(g.refDist / Math.max(0.05, d), g.minGain, g.nearMaxGain);
}
/** Fade level for a source at distance d so that it is heard at `db` relative to the narrator. */
export function levelAt(eng: Engine, db: number, d: number): number {
  return dbToGain(db) / distGain(eng, d);
}

const ASSET = (name: string) => `branches/${name}.mp3`;
const normCache = new WeakMap<AudioBuffer, number>();
/** Gain that brings a recording's active parts (its loudest 30% of 10 ms frames) to about -20 dBFS RMS. */
function norm(buf: AudioBuffer): number {
  const hit = normCache.get(buf);
  if (hit) return hit;
  const x = buf.getChannelData(0), w = Math.round(buf.sampleRate * 0.01), frames: number[] = [];
  for (let i = 0; i + w < x.length; i += w) { let s = 0; for (let j = i; j < i + w; j++) s += x[j] * x[j]; frames.push(s / w); }
  frames.sort((a, b) => b - a);
  const top = frames.slice(0, Math.max(1, Math.round(frames.length * 0.3)));
  const rms = Math.sqrt(top.reduce((a, b) => a + b, 0) / top.length);
  // never more than +30 dB of make-up, and peaks kept under -1 dBTP by the engine's limiter in any case
  const g = Math.min(31.6, 0.1 / Math.max(1e-5, rms));
  normCache.set(buf, g);
  return g;
}
export async function loadAsset(eng: Engine, name: string): Promise<AudioBuffer | null> {
  return eng.assets.load(ASSET(name));
}
/** Already-decoded recording, or null (then a cue falls back to a synthesised stand-in). */
function asset(eng: Engine, name: string): AudioBuffer | null {
  return eng.assets.peek(ASSET(name)) ?? null;
}
/** All the recordings the branches use: preload these when a branch starts. */
export const BRANCH_ASSETS = ['tunnel-steps', 'drip', 'candle', 'candle-out', 'meadow', 'morningbirds'];

/** One slice of a recording into `dest`, with short fades (never a click) and optional filters. */
function slice(eng: Engine, buf: AudioBuffer, dest: AudioNode, when: number, offset: number, dur: number,
  o: { rate?: number; gain?: number; lp?: number; hp?: number; fadeIn?: number; fadeOut?: number } = {}): number {
  const c = eng.ctx;
  const src = new AudioBufferSourceNode(c, { buffer: buf, playbackRate: o.rate ?? 1 });
  const g = new GainNode(c, { gain: 0 });
  const peak = (o.gain ?? 1) * norm(buf);
  const fi = o.fadeIn ?? 0.02, fo = o.fadeOut ?? 0.06;
  const len = Math.min(dur, buf.duration - offset) / (o.rate ?? 1);
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(peak, when + fi);
  g.gain.setValueAtTime(peak, when + Math.max(fi, len - fo));
  g.gain.linearRampToValueAtTime(0, when + len);
  let node: AudioNode = src;
  if (o.hp) { const f = new BiquadFilterNode(c, { type: 'highpass', frequency: o.hp, Q: 0.5 }); node.connect(f); node = f; }
  if (o.lp) { const f = new BiquadFilterNode(c, { type: 'lowpass', frequency: o.lp, Q: 0.5 }); node.connect(f); node = f; }
  node.connect(g).connect(dest);
  src.start(when, offset, len * (o.rate ?? 1) + 0.01);
  src.onended = () => { try { g.disconnect(); } catch { /* gone */ } };
  return len;
}

/** A recording played as a seamless loop: two copies crossfading every `seg` seconds from random offsets. */
function loop(eng: Engine, buf: AudioBuffer, dest: AudioNode, when: number, o: { gain?: number; lp?: number; hp?: number; seg?: number } = {}): { stop(t: number): void } {
  const seg = o.seg ?? 8, xf = 2;
  let stopped = false, t = when, timer = 0;
  const out = new GainNode(eng.ctx, { gain: 1 });
  out.connect(dest);
  const schedule = () => {
    while (!stopped && t < eng.now + 4) {
      const off = rand(0, Math.max(0, buf.duration - seg - xf - 0.1));
      slice(eng, buf, out, t, off, seg + xf, { gain: o.gain, lp: o.lp, hp: o.hp, fadeIn: xf, fadeOut: xf });
      t += seg;
    }
    if (!stopped) timer = window.setTimeout(schedule, 1000);
  };
  schedule();
  return { stop(at: number) { stopped = true; clearTimeout(timer); out.gain.setTargetAtTime(0, at, 0.3); } };
}

/** A sustained, soft tone: sines (root and partials) with a slow breathing swell and an optional air layer. */
function softTone(eng: Engine, partials: [number, number][], o: { air?: number; airHz?: number; breatheHz?: number; lp?: number; tremHz?: number; tremDepth?: number } = {}) {
  const c = eng.ctx;
  const out = new GainNode(c, { gain: 0.3 });
  const lp = new BiquadFilterNode(c, { type: 'lowpass', frequency: o.lp ?? 1800, Q: 0.4 });
  const swell = new GainNode(c, { gain: 0.85 });
  const lfo = new OscillatorNode(c, { frequency: o.breatheHz ?? 0.06 });
  lfo.connect(new GainNode(c, { gain: 0.15 })).connect(swell.gain);
  const nodes: AudioScheduledSourceNode[] = [lfo];
  for (const [hz, amp] of partials) {
    for (const det of [-3, 3]) {
      const osc = new OscillatorNode(c, { type: 'sine', frequency: hz, detune: det });
      osc.connect(new GainNode(c, { gain: amp / 2 })).connect(lp);
      nodes.push(osc);
    }
  }
  if (o.air) {
    const n = noiseSource(c, 'pink');
    const bp = new BiquadFilterNode(c, { type: 'bandpass', frequency: o.airHz ?? 1200, Q: 0.7 });
    n.node.connect(bp).connect(new GainNode(c, { gain: o.air })).connect(lp);
    nodes.push(n.node);
  }
  let trem: OscillatorNode | null = null;
  if (o.tremHz) {
    trem = new OscillatorNode(c, { frequency: o.tremHz });
    trem.connect(new GainNode(c, { gain: o.tremDepth ?? 0.15 })).connect(swell.gain);
    nodes.push(trem);
  }
  lp.connect(swell).connect(out);
  return {
    out,
    start(t: number) { for (const n of nodes) n.start(t); },
    stop(t: number) { for (const n of nodes) { try { n.stop(t); } catch { /* stopped */ } } },
  };
}

/** Filtered noise as a sound (beds, the grey presence, wind, gusts). */
function noiseLayer(eng: Engine, kind: 'pink' | 'brown' | 'white', filters: BiquadFilterOptions[], gain = 1) {
  const c = eng.ctx;
  const n = noiseSource(c, kind);
  let node: AudioNode = n.node;
  const fs: BiquadFilterNode[] = [];
  for (const f of filters) { const b = new BiquadFilterNode(c, f); node.connect(b); node = b; fs.push(b); }
  const out = new GainNode(c, { gain });
  node.connect(out);
  return { out, filters: fs, start: (t: number) => n.start(t), stop: (t: number) => { try { n.node.stop(t); } catch { /* stopped */ } } };
}

/** Make a source, place it, fade it in to `db` at its starting distance. */
function place(eng: Engine, label: string, pos: Pos, db: number, o: { wet?: number; bus?: 'fx' | 'bed' | 'voice'; fade?: number; at?: number } = {}): SpatialSource {
  const s = eng.createSource({ label, bus: o.bus ?? 'fx', pos, wet: o.wet ?? 0.2 });
  s.fadeTo(levelAt(eng, db, pos.dist), o.fade ?? 0.05, o.at ?? eng.now);
  return s;
}

/** A cue made of sources that live until stopped. `extra` runs on stop (timers, generators). */
function holdRun(eng: Engine, id: string, def: BrDef, sources: SpatialSource[], stopGen: (t: number) => void, markers: Record<string, number> = {}): CueRun {
  const run = new CueRun(id, eng, eng.now, markers, (fade) => {
    const t = eng.now;
    for (const s of sources) s.release(fade, t);
    eng.afterTime(t + fade * 2 + 0.2, () => { stopGen(t + fade * 2 + 0.1); run.finish(); });
  }, (def.fadeOut as number) ?? 2);
  return run;
}

/** A cue that ends by itself after `sec`. */
function oneShotRun(eng: Engine, id: string, sec: number, sources: SpatialSource[] = []): CueRun {
  const run = new CueRun(id, eng, eng.now, {}, (fade) => { for (const s of sources) s.release(fade); }, 0.3);
  eng.afterTime(eng.now + sec, () => { for (const s of sources) s.release(0.3); });
  eng.afterTime(eng.now + sec + 0.8, () => run.finish());
  return run;
}

// Onsets measured in the recordings (seconds), so each step or drip is cut cleanly.
const TUNNEL_STEPS = [0.44, 0.81, 1.27, 1.62, 2.01, 2.45, 2.77, 3.16, 3.62, 4.16, 4.47, 4.99, 5.3, 5.88, 6.46, 6.89, 7.47, 7.93];
const DRIPS = [0.03, 0.91, 1.6, 2.44, 4.41, 5.08, 7.03, 7.76, 10.05];

// ================================================================ Branch 2: The Cave of Echoes
/** A thought sent with a reach: a soft rush of air leaving the hand towards opts.az, out to opts.dist. */
const caveRush: CustomCue = (eng, id, def0, opts) => {
  const def = def0 as BrDef;
  const az = Number(opts.az ?? 0), dist = Number(opts.dist ?? 10), t = eng.now + 0.02;
  const s = place(eng, 'a rush of air', { az: az * 0.3, el: -5, dist: 0.5 }, def.db ?? -18, { wet: 0.45, at: t });
  const n = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: 900, Q: 0.6 }], 0);
  const bp = n.filters[0], a = n.out.gain;
  a.setValueAtTime(0, t); a.linearRampToValueAtTime(1, t + 0.25); a.setTargetAtTime(0, t + 0.5, 0.35);
  bp.frequency.setValueAtTime(700, t); bp.frequency.exponentialRampToValueAtTime(2400, t + 0.4); bp.frequency.exponentialRampToValueAtTime(600, t + 1.6);
  n.out.connect(s.input); n.start(t); n.stop(t + 2.2);
  s.setPosition({ az, el: 5, dist: Math.min(dist, 12) }, 1.4, t + 0.05);
  return oneShotRun(eng, id, 2, [s]);
};

/** The day behind you: open air and a far bird, muffled as you walk in. control('in', 0..1). */
const caveOutside: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const t0 = eng.now + 0.05;
  const sources = [150, -150].map((az, i) => place(eng, `outside ${i + 1}`, { az, el: 5, dist: 6 }, def.db ?? -26, { bus: 'bed', fade: 3, at: t0, wet: 0.1 }));
  const air = asset(eng, 'meadow'), birds = asset(eng, 'morningbirds');
  const g1 = air ? loop(eng, air, sources[0].input, t0, { hp: 120, seg: 10 }) : null;
  const g2 = birds ? loop(eng, birds, sources[1].input, t0, { hp: 300, gain: 0.5, seg: 9 }) : null;
  if (air) loop(eng, air, sources[1].input, t0 + 3, { hp: 120, seg: 11 });
  const run = holdRun(eng, id, def, sources, (t) => { g1?.stop(t); g2?.stop(t); });
  run.onControl = (name, v) => {
    if (name !== 'in') return;
    const k = clamp(Number(v), 0, 1);
    sources.forEach((s, i) => { s.setOcclusion(0.85 * k, 3); s.setPosition({ az: i ? -160 : 160, el: 5, dist: 6 + 14 * k }, 3); s.fadeTo(levelAt(eng, (def.db ?? -26) - 14 * k, 6), 3); });
  };
  return run;
};

/** A step on rock, with a soft late reply off a side wall (alternating sides). opts.i. */
const caveStep: CustomCue = (eng, id, def0, opts) => {
  const def = def0 as BrDef;
  const i = Number(opts.i ?? 0), t = eng.now + 0.02;
  const buf = asset(eng, 'tunnel-steps');
  const s = place(eng, 'step', def.pos ?? { az: 0, el: -80, dist: 1 }, def.db ?? -16, { wet: 0.2, at: t });
  const sideAz = i % 2 ? 80 : -80;
  const r = place(eng, 'step reply', { az: sideAz, el: 0, dist: 6 }, (def.replyDb as number) ?? -26, { wet: 0.6, at: t });
  if (buf) {
    const off = TUNNEL_STEPS[(i * 7) % TUNNEL_STEPS.length] - 0.02;
    const v = vary();
    slice(eng, buf, s.input, t, off, 0.32, { ...v, hp: 80, fadeOut: 0.08 });
    slice(eng, buf, r.input, t + rand(0.18, 0.26), off, 0.32, { ...v, hp: 200, lp: 2600, fadeOut: 0.1 });
  }
  return oneShotRun(eng, id, 0.9, [s, r]);
};

/** The lantern in your hand: a small flame. control('pos', {x, y}) 0..1 (gesture hook lanternPos); control('out'). */
const caveLantern: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const base = def.pos ?? { az: 0, el: -10, dist: 0.4 };
  const s = place(eng, 'lantern', base, def.db ?? -20, { fade: 1.5, wet: 0.08 });
  const buf = asset(eng, 'candle');
  const gen = buf ? loop(eng, buf, s.input, eng.now + 0.05, { hp: 150, lp: 10000, seg: 7 }) : null;
  const run = holdRun(eng, id, def, [s], (t) => gen?.stop(t));
  run.onControl = (name, v) => {
    if (name === 'rest') { s.setPosition({ az: 35, el: -55, dist: 0.7 }, 1.2); return; } // set down on the ground beside you
    if (name !== 'pos' || !v) return;
    const { x = 0.5, y = 0.5 } = v as { x?: number; y?: number };
    s.setPosition({ az: (clamp(x, 0, 1) - 0.5) * 80, el: base.el + (clamp(y, 0, 1) - 0.5) * 30, dist: base.dist }, 0.3);
  };
  return run;
};

/**
 * Single drips, each placed, never behind, every 4 to 9 s. control('stillness', 0..1): the drips come closer, louder
 * and clearer (the trial in the dark).
 */
const caveDrips: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const spots = (def.azs as number[]) ?? [40, 70, -70, -40];
  const buf = asset(eng, 'drip');
  let still = 0, alive = true, timer = 0;
  const live: SpatialSource[] = [];
  const one = () => {
    if (!alive) return;
    const az = spots[Math.floor(Math.random() * spots.length)] + rand(-6, 6);
    const dist = rand(6, 15) * (1 - 0.35 * still);
    const db = (def.db ?? -22) + 4 * still;
    const s = place(eng, 'drip', { az, el: rand(-10, 20), dist }, db, { wet: 0.5 - 0.15 * still });
    if (buf) slice(eng, buf, s.input, eng.now + 0.02, DRIPS[Math.floor(Math.random() * DRIPS.length)], 0.45, { ...vary(), lp: 3000 + 4000 * still, hp: 300 });
    live.push(s);
    eng.afterTime(eng.now + 1.2, () => { s.release(0.3); live.splice(live.indexOf(s), 1); });
    timer = window.setTimeout(one, rand(4000, 9000) * (1 - 0.3 * still));
  };
  timer = window.setTimeout(one, 1500);
  const run = holdRun(eng, id, def, live, () => { alive = false; clearTimeout(timer); });
  run.onControl = (name, v) => { if (name === 'stillness') still = clamp(Number(v), 0, 1); };
  return run;
};

/** The cave's own stillness: very low, slow filtered noise, wide. */
const caveAir: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const t0 = eng.now + 0.05;
  const sources = [-60, 60].map((az, i) => place(eng, `cave air ${i + 1}`, { az, el: 10, dist: 4 }, def.db ?? -34, { bus: 'bed', fade: 6, at: t0, wet: 0.4 }));
  const gens = sources.map((s, i) => {
    const n = noiseLayer(eng, 'brown', [{ type: 'lowpass', frequency: 260 + 60 * i, Q: 0.5 }, { type: 'highpass', frequency: 40, Q: 0.5 }], 1.2);
    n.out.connect(s.input); n.start(t0);
    return n;
  });
  return holdRun(eng, id, def, sources, (t) => gens.forEach((g) => g.stop(t)));
};

/** "And goes out.": the flame flickers and stops (the lantern cue is stopped as it does). */
const caveOut: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const s = place(eng, 'lantern out', def.pos ?? { az: 0, el: -10, dist: 0.4 }, def.db ?? -18, { wet: 0.1 });
  const buf = asset(eng, 'candle-out');
  if (buf) slice(eng, buf, s.input, eng.now + 0.02, 0, buf.duration, { hp: 120, fadeOut: 0.3 });
  eng.afterTime(eng.now + 0.25, () => eng.stopCue('br.cave.lantern', 1.2)); // the fire dies away under the gutter
  return oneShotRun(eng, id, buf?.duration ?? 2.5, [s]);
};

/** The thin line of daylight, far off to one side (opts.az, about 45 degrees front left or right): bright air and far birds, lowpassed. */
const caveDaylight: CustomCue = (eng, id, def0, opts) => {
  const def = def0 as BrDef;
  const pos = { ...(def.pos ?? { az: 0, el: 0, dist: 30 }), ...(opts.az !== undefined ? { az: Number(opts.az) } : {}) };
  const s = place(eng, 'daylight', pos, def.db ?? -30, { bus: 'bed', fade: 6, wet: 0.3 });
  const airL = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: 3800, Q: 0.6 }, { type: 'lowpass', frequency: 5000 }], 0.5);
  airL.out.connect(s.input); airL.start(eng.now + 0.05);
  const birds = asset(eng, 'morningbirds');
  const g = birds ? loop(eng, birds, s.input, eng.now + 0.05, { lp: 3000, hp: 400, gain: 0.8 }) : null;
  const run = holdRun(eng, id, def, [s], (t) => { airL.stop(t); g?.stop(t); });
  /** control('found'): you have turned towards it; it stays where it is, a little nearer and brighter. */
  run.onControl = (name) => {
    if (name !== 'found') return;
    s.setPosition({ ...pos, dist: pos.dist * 0.8 }, 3);
    s.fadeTo(levelAt(eng, (def.db ?? -30) + 3, pos.dist), 3);
  };
  return run;
};

/** The return: the outdoor air opens from in front and spreads around you, then fades. */
const caveReturn: CustomCue = (eng, id, def0, opts) => {
  const def = def0 as BrDef;
  const t0 = eng.now + 0.05;
  const air = asset(eng, 'meadow'), birds = asset(eng, 'morningbirds');
  const c0 = Number(opts.az ?? 0); // where the daylight was: the way out opens from there
  const sources = [0, -12, 12].map((az, i) => place(eng, `outside again ${i + 1}`, { az: c0 + az, el: 5, dist: 8 }, def.db ?? -24, { bus: 'bed', fade: 4, at: t0, wet: 0.1 }));
  const gens = sources.map((s, i) => (i === 0 ? (birds ? loop(eng, birds, s.input, t0, { hp: 300, gain: 0.6 }) : null) : air ? loop(eng, air, s.input, t0 + i, { hp: 120, seg: 9 + i }) : null));
  sources.forEach((s, i) => s.setPosition({ az: [c0, -80, 80][i], el: 5, dist: [8, 4, 4][i] }, 8, t0 + 2));
  for (const s of sources) s.fadeTo(0, 12, t0 + 14);
  const run = holdRun(eng, id, def, sources, (t) => gens.forEach((g) => g?.stop(t)));
  eng.afterTime(t0 + 30, () => run.stop(1));
  return run;
};

/**
 * A thought, echoed: the narrator's own clip returning off the walls, each later, quieter, darker and further.
 * opts.buffers: the clip(s) of the line; opts.walls: [{az, el, dist, db, delay, lp}]. Marker 'done' at the last tail.
 */
const caveEcho: CustomCue = (eng, id, _def, opts) => {
  const bufs = (opts.buffers as AudioBuffer[]) ?? [];
  const walls = (opts.walls as { az: number; el: number; dist: number; db: number; delay: number; lp?: number }[]) ?? [];
  const t0 = eng.now + 0.02;
  const clipLen = bufs.reduce((a, b) => a + b.duration, 0) / 0.95;
  const sources: SpatialSource[] = [];
  let end = t0;
  for (const w of walls) {
    const at = t0 + w.delay;
    const s = eng.createSource({ label: 'echo', bus: 'voice', pos: { az: w.az, el: w.el, dist: w.dist }, wet: 0.95 });
    s.fadeTo(levelAt(eng, w.db, w.dist), 0.05, at);
    const lp = new BiquadFilterNode(eng.ctx, { type: 'lowpass', frequency: w.lp ?? 6000, Q: 0.5 });
    const hp = new BiquadFilterNode(eng.ctx, { type: 'highpass', frequency: 160, Q: 0.5 });
    lp.connect(hp).connect(s.input);
    let t = at;
    for (const b of bufs) {
      const src = new AudioBufferSourceNode(eng.ctx, { buffer: b, playbackRate: 0.95 });
      const g = new GainNode(eng.ctx, { gain: 0 });
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.04);
      g.gain.setValueAtTime(0.5, t + b.duration / 0.95 - 0.1); g.gain.linearRampToValueAtTime(0, t + b.duration / 0.95);
      src.connect(g).connect(lp);
      src.start(t);
      t += b.duration / 0.95;
    }
    sources.push(s);
    end = Math.max(end, at + clipLen);
    eng.afterTime(at + clipLen + 0.2, () => s.release(0.5));
  }
  // the reverb tail (the chamber rings for about 4.5 s): "done" when it has mostly gone
  const tail = 2.2;
  const run = new CueRun(id, eng, t0, { done: end - t0 + tail }, (f) => sources.forEach((s) => s.release(f)), 0.5);
  eng.afterTime(end + tail, () => run.finish());
  return run;
};

/**
 * The live echo: your own voice, from the microphone, sent out to the far walls of the chamber and back. opts.stream
 * (a MediaStream). Never played back dry: only the returns are heard. Each wall has its own delay, distance and
 * darkening, and a feedback loop so it comes back again, quieter and duller each time (about 4 returns). A gate
 * opens only while you are speaking, so the room's own hiss is not echoed. Runs until stopped; the tails then ring
 * out for about 4 s. Never from behind you.
 */
/** The live echo's walls (also read by the Cave to draw its ripples). */
export const LIVE_WALLS = [
  { az: -55, el: 5, dist: 9, db: -6, delay: 0.42, lp: 4200, fb: 0.38 },
  { az: 70, el: 0, dist: 15, db: -10, delay: 0.78, lp: 2800, fb: 0.42 },
  { az: 15, el: 12, dist: 24, db: -14, delay: 1.25, lp: 1800, fb: 0.45 },
  { az: -95, el: 8, dist: 30, db: -18, delay: 1.7, lp: 1300, fb: 0.4 },
];
const caveLive: CustomCue = (eng, id, _def, opts) => {
  const stream = opts.stream as MediaStream | undefined;
  const onSpeak = opts.onSpeak as (() => void) | undefined; // each time you start speaking (for the ripples)
  const c = eng.ctx, t0 = eng.now + 0.02;
  const walls = LIVE_WALLS;
  const sources: SpatialSource[] = [];
  let timer: ReturnType<typeof setInterval> | null = null;
  if (stream) {
    const mic = new MediaStreamAudioSourceNode(c as AudioContext, { mediaStream: stream });
    const hp = new BiquadFilterNode(c, { type: 'highpass', frequency: 140, Q: 0.6 });
    const gate = new GainNode(c, { gain: 0 });
    const meter = new AnalyserNode(c, { fftSize: 1024 });
    mic.connect(hp); hp.connect(meter); hp.connect(gate);
    for (const w of walls) {
      const s = eng.createSource({ label: 'your echo', bus: 'voice', pos: { az: w.az, el: w.el, dist: w.dist }, wet: 0.95 });
      s.fadeTo(levelAt(eng, w.db, w.dist), 0.3, t0);
      const d = new DelayNode(c, { delayTime: w.delay, maxDelayTime: 3 });
      const lp = new BiquadFilterNode(c, { type: 'lowpass', frequency: w.lp, Q: 0.4 });
      const fb = new GainNode(c, { gain: w.fb });
      gate.connect(d); d.connect(lp); lp.connect(s.input); lp.connect(fb); fb.connect(d);
      sources.push(s);
    }
    // the gate: open while the voice is above the room's floor, held a little, closing gently
    const buf = new Float32Array(meter.fftSize);
    let openUntil = 0, wasOpen = false, lastSpeak = 0;
    timer = setInterval(() => {
      meter.getFloatTimeDomainData(buf);
      let sum = 0; for (const v of buf) sum += v * v;
      const db = 10 * Math.log10(sum / buf.length + 1e-12);
      const now = c.currentTime;
      if (db > -46) openUntil = now + 0.25;
      const open = now < openUntil;
      if (open && !wasOpen && now - lastSpeak > 0.6) { lastSpeak = now; onSpeak?.(); }
      wasOpen = open;
      gate.gain.setTargetAtTime(open ? 1 : 0, now, open ? 0.01 : 0.08);
    }, 30);
  }
  const run = new CueRun(id, eng, t0, {}, (fade) => {
    if (timer) clearInterval(timer);
    const t = eng.now;
    // the mic stops being heard now; what is already in the walls rings out
    eng.afterTime(t + 4 + fade, () => { sources.forEach((s) => s.release(fade)); eng.afterTime(eng.now + fade + 0.2, () => run.finish()); });
  }, 1);
  return run;
};

/**
 * The underground lake: water lapping low around you (in front and to both sides, below the ear), with drops
 * falling into it. control('churn', 0..1): how disturbed the water is. Churning, the lapping is louder, brighter and
 * restless, and drops land often; still, it falls to a near silence with a single clear drop now and then, close.
 * (The acceptance effect settles it; it starts a little stirred.)
 */
const lakeWater: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const t0 = eng.now + 0.05;
  const db = def.db ?? -20;
  const spots: Pos[] = [{ az: -45, el: -25, dist: 2.5 }, { az: 0, el: -30, dist: 3 }, { az: 45, el: -25, dist: 2.5 }];
  const sources = spots.map((p, i) => place(eng, `lake ${i + 1}`, p, db - 6, { fade: 4, at: t0, wet: 0.35 }));
  const layers = sources.map((s, i) => {
    // pink only, and nothing below 180 Hz: the lake laps, it does not rumble (26 Nov: no roar)
    const n = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: 380 + 170 * i, Q: 0.8 }, { type: 'highpass', frequency: 180 }, { type: 'lowpass', frequency: 1400 }], 0.6);
    // a slow, uneven slosh
    const lfo = new OscillatorNode(eng.ctx, { frequency: 0.13 + 0.07 * i });
    const depth = new GainNode(eng.ctx, { gain: 0.35 });
    lfo.connect(depth).connect(n.out.gain); lfo.start(t0);
    n.out.connect(s.input); n.start(t0);
    return { n, lfo, depth };
  });
  const buf = asset(eng, 'drip');
  let churn = 0.25, alive = true, timer = 0;
  const live: SpatialSource[] = [];
  /** One drop and its ripple at pos. */
  const playDrop = (pos: Pos, big = false) => {
    if (!alive) return;
    const t0 = eng.now + 0.02;
    // (27 Nov) the drip recording is very quiet: the drops get their own level, matched to the cave's background
    // drips (br.cave.drips: -22 dB plus its 24.7 dB trim), not the lapping water's (they were ~25 dB too quiet)
    const dropDb = (def.dropDb as number | undefined) ?? 2;
    const s = place(eng, 'drop', pos, dropDb - 3 * churn + (big ? 3 : 0), { wet: big ? 0.7 : 0.55 });
    if (buf) slice(eng, buf, s.input, t0, DRIPS[Math.floor(Math.random() * DRIPS.length)], 0.45, { ...vary(), lp: 6000, hp: 300 });
    // (26 Nov) no synthesised plink (it sounded like a laser): every drop is the same recorded drip as the cave's own
    // and its ripple: a soft lap of water spreading out from where it fell, a moment after, a little lower down
    const rp = place(eng, 'ripple', { az: pos.az + rand(-8, 8), el: pos.el - 6, dist: pos.dist * 1.1 }, db - 6 - 4 * churn, { wet: 0.6 });
    const lap = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: rand(550, 900), Q: 1.1 }, { type: 'lowpass', frequency: 2400 }], 0);
    lap.out.connect(rp.input); lap.start(t0 + 0.08);
    const lg = lap.out.gain;
    lg.setValueAtTime(0, t0 + 0.08); lg.linearRampToValueAtTime(0.5, t0 + 0.3); lg.setTargetAtTime(0, t0 + 0.35, 0.35);
    lap.stop(t0 + 2);
    live.push(s, rp);
    eng.afterTime(eng.now + 2.1, () => { for (const x of [s, rp]) { x.release(0.3); live.splice(live.indexOf(x), 1); } });
  };
  // a few drops of their own, all round you (behind and above too), for the surround; every drop you SEE comes
  // through control('drop', {x, y}) from the picture, so each ripple on screen has its sound (26 Nov)
  const drop = () => {
    if (!alive) return;
    playDrop({ az: rand(-180, 180), el: rand(-35, 20), dist: rand(2.5, 8) });
    timer = window.setTimeout(drop, churn > 0.3 ? rand(2500, 5000) : rand(5000, 10000));
  };
  timer = window.setTimeout(drop, 2000);
  const apply = (sec: number) => {
    const t = eng.now;
    sources.forEach((s, i) => s.fadeTo(levelAt(eng, db - 14 + 16 * churn, spots[i].dist), sec, t));
    layers.forEach((l, i) => {
      l.n.filters[1].frequency.setTargetAtTime(500 + 2200 * churn, t, sec / 3);
      l.lfo.frequency.setTargetAtTime(0.13 + 0.07 * i + 0.5 * churn, t, sec / 3);
      l.depth.gain.setTargetAtTime(0.2 + 0.5 * churn, t, sec / 3);
    });
  };
  apply(4);
  const run = holdRun(eng, id, def, [...sources, ...live], (t) => { alive = false; clearTimeout(timer); layers.forEach((l) => { l.n.stop(t); l.lfo.stop(t); }); });
  run.onControl = (name, v) => {
    if (name === 'churn') { churn = clamp(Number(v), 0, 1); apply(0.8); }
    // a drop seen on screen at x (0 left .. 1 right), y (0 high .. 1 low): heard where it lands, in front of you
    if (name === 'drop' && v) {
      const { x = 0.5, y = 0.5, big = false } = v as { x?: number; y?: number; big?: boolean };
      playDrop({ az: (clamp(x, 0, 1) - 0.5) * 140, el: -8 - clamp(y, 0, 1) * 25, dist: 2 + clamp(y, 0, 1) * 3 }, big);
    }
    // (26 Nov) calm: the glowing ripple sent out from your palm as the water settles. A soft glassy chord where your
    // hand is, then the swell of it travelling out across the lake all round you, fading as it goes.
    if (name === 'pulse' && alive) {
      const { x = 0.5 } = (v ?? {}) as { x?: number };
      const az0 = (clamp(x, 0, 1) - 0.5) * 100, t1 = eng.now + 0.05;
      const here = place(eng, 'the ripple from your hand', { az: az0, el: -30, dist: 0.8 }, db + 2, { wet: 0.5, at: t1 });
      [D4 * 2, A4 * 2, FS4 * 2].forEach((f, i) => chime(eng.ctx, here.input, t1 + i * 0.05, f, 0.09, 3.5));
      eng.afterTime(t1 + 4, () => here.release(0.5));
      for (let k = 0; k < 6; k++) {
        const az = az0 + k * 60, tk = t1 + 0.4 + k * 0.12;
        const s = place(eng, 'the ripple going out', { az, el: -20, dist: 1.5 }, db - 2, { wet: 0.6, at: tk });
        eng.afterTime(tk, () => s.setPosition({ az, el: -12, dist: 7 }, 3.5));
        const n = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: rand(500, 800), Q: 0.9 }, { type: 'lowpass', frequency: 1800 }], 0);
        n.out.connect(s.input); n.start(tk);
        n.out.gain.setValueAtTime(0, tk); n.out.gain.linearRampToValueAtTime(0.45, tk + 0.6); n.out.gain.setTargetAtTime(0, tk + 1.2, 0.9);
        n.stop(tk + 5);
        chime(eng.ctx, s.input, tk + 0.3, [D4, A4, FS4][k % 3] * 4, 0.025, 2.5);
        eng.afterTime(tk + 5.2, () => s.release(0.3));
      }
    }
  };
  return run;
};

// ================================================================ Branch 3: The Portals
/**
 * A portal: a low, wide hum in front. opts.n 1 (D2 with A2), 2 (a fifth higher, brighter) or 3 (overhead,
 * shimmering D4 with A4). control('open', 0..1) (gesture hook portalOpen): its parts move out around you; at 0.9 it
 * blooms, then fades over 4 s.
 */
const portalHum: CustomCue = (eng, id, def0, opts) => {
  const def = def0 as BrDef;
  const n = Number(opts.n ?? 1);
  const t0 = eng.now + 0.05;
  const base: Pos = n === 3 ? { az: 0, el: 60, dist: 1.8 } : { az: 0, el: 0, dist: 1.5 };
  const targets = n === 3 ? [{ az: -60, el: 70 }, { az: 60, el: 70 }, { az: -120, el: 55 }, { az: 120, el: 55 }]
    : [{ az: -30, el: 0 }, { az: 30, el: 0 }, { az: -90, el: 5 }, { az: 90, el: 5 }];
  const chord: [number, number][] = n === 1 ? [[D2, 1], [A2, 0.6], [D3, 0.25]]
    : n === 2 ? [[A2, 1], [A2 * 1.5, 0.55], [A3, 0.3], [A3 * 1.5, 0.08]]
      : [[D4, 1], [A4, 0.7], [D4 * 2, 0.25], [A4 * 2, 0.1]];
  const db = (def.db as number) ?? (n === 3 ? -18 : -16);
  const sources = targets.map((_, i) => place(eng, `portal ${n}.${i + 1}`, { ...base, az: base.az + (i - 1.5) * 3 }, db - 6, { fade: 3, at: t0, wet: 0.3 }));
  const tones = sources.map((s, i) => {
    const st = softTone(eng, chord.map(([hz, a]) => [hz * (1 + (i - 1.5) * 0.002), a] as [number, number]), {
      air: n === 1 ? 0.25 : 0.35, airHz: n === 3 ? 5000 : n === 2 ? 1800 : 900, lp: n === 3 ? 6000 : n === 2 ? 2600 : 1400,
      breatheHz: 0.05 + 0.013 * i, tremHz: n === 3 ? 4.5 + 0.3 * i : undefined, tremDepth: 0.08,
    });
    st.out.connect(s.input); st.start(t0);
    return st;
  });
  // it appears: a soft shimmer of light settling into the frame, from above to its place
  const shimmer = place(eng, `portal ${n} appears`, { ...base, el: base.el + 25, dist: base.dist + 0.5 }, db - 2, { wet: 0.5, at: t0 });
  sparkle(eng.ctx, shimmer.input, t0 + 0.2, 0.5, false);
  shimmer.setPosition(base, 2.2, t0 + 0.2);
  eng.afterTime(t0 + 4, () => shimmer.release(0.5));
  let opened = false;
  const run = holdRun(eng, id, def, sources, (t) => tones.forEach((x) => x.stop(t)));
  /** Through: a bright chord (D, A, F sharp, in this portal's register). */
  const crossing = () => {
    const c = eng.ctx, t = eng.now + 0.02;
    const root = n === 3 ? D4 * 2 : n === 2 ? A3 * 2 : D4;
    const bell = place(eng, `portal ${n} through`, { ...base, dist: 1.2 }, db + 1, { wet: 0.55, at: t });
    [1, 1.5, 1.26].forEach((k, i) => chime(c, bell.input, t + i * 0.09, root * k, 0.32 / (1 + i * 0.4), 4.5));
    eng.afterTime(t + 6, () => bell.release(0.5));
    // (the rush of air around you is the main story's portal sound, stage3.partA.portal, fired by the branch)
  };
  run.onControl = (name, v) => {
    if (name === 'rise' && n === 3) {
      // the third portal rises as you rise
      const k = clamp(Number(v), 0, 1);
      sources.forEach((s, i) => { const p = s.currentPos(); s.setPosition({ ...p, el: Math.min(85, (opened ? targets[i].el : base.el) + 15 * k) }, 1); });
      return;
    }
    if (name !== 'open' || opened) return;
    const k = clamp(Number(v), 0, 1);
    sources.forEach((s, i) => {
      const tg = targets[i];
      s.setPosition({ az: base.az + (tg.az - base.az) * k, el: base.el + (tg.el - base.el) * k, dist: base.dist - 0.4 * k }, 0.6);
      s.fadeTo(levelAt(eng, db - 6 + 6 * k, base.dist - 0.4 * k), 0.6);
    });
    if (k >= 0.9) {
      opened = true;
      crossing();
      // the bloom as you go through: a little louder for a moment, then it fades over 4 s
      for (const s of sources) { s.fadeTo(levelAt(eng, db + 2, 1.1), 0.8); s.fadeTo(0, 4, eng.now + 1); }
      eng.afterTime(eng.now + 6, () => run.stop(0.5));
    }
  };
  return run;
};

/** Inside the body: your breath as a slow wind passing left to right and back (no breath sound). control('breath', 0..1). */
const bodyWind: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const t0 = eng.now + 0.05;
  const s = place(eng, 'breath wind', { az: -50, el: 0, dist: 1.2 }, def.db ?? -22, { fade: 4, at: t0, wet: 0 });
  const w = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: 520, Q: 0.6 }, { type: 'lowpass', frequency: 2200, Q: 0.4 }], 0.8);
  w.out.connect(s.input); w.start(t0);
  const run = holdRun(eng, id, def, [s], (t) => w.stop(t));
  run.onControl = (name, v) => {
    if (name !== 'breath') return;
    const b = clamp(Number(v), 0, 1);
    s.setPosition({ az: -50 + 100 * b, el: 0, dist: 1.2 }, 0.6);
    w.out.gain.setTargetAtTime(0.45 + 0.55 * b, eng.now, 0.3);
    w.filters[0].frequency.setTargetAtTime(420 + 260 * b, eng.now, 0.3);
  };
  return run;
};

/** Your heart: deep and soft (45 Hz with its 90 Hz overtone), low and centred, 58 a minute. */
const bodyHeart: CustomCue = (eng, id, def0, opts) => {
  const def = def0 as BrDef;
  const near = def.pos ?? { az: 0, el: -20, dist: 0.3 };
  // opts.approach (seconds): it starts far off in front and comes slowly towards you, until it beats at your chest
  const sec = Number(opts.approach ?? 0);
  const s = place(eng, 'heart', sec > 0 ? { az: 0, el: 0, dist: 9 } : near, def.db ?? -16, { fade: 3, wet: sec > 0 ? 0.3 : 0 });
  if (sec > 0) s.setPosition(near, sec, eng.now + 0.5);
  // (26 Nov) opts.gentle (kindness): half the strength, rounded off (no sharp thump) and a little slower
  const gentle = !!opts.gentle;
  const bus = new GainNode(eng.ctx, { gain: gentle ? 0.8 : 1.6 });
  if (gentle) bus.connect(new BiquadFilterNode(eng.ctx, { type: 'lowpass', frequency: 160, Q: 0.4 })).connect(s.input);
  else bus.connect(s.input);
  const bpm = gentle ? 54 : 58;
  let alive = true, next = eng.now + 0.3, timer = 0;
  const beats = () => {
    while (alive && next < eng.now + 2) { heartbeat(eng.ctx, bus, next, gentle ? 0.45 : 0.6, 45, bpm); next += 60 / bpm; }
    if (alive) timer = window.setTimeout(beats, 700);
  };
  beats();
  return holdRun(eng, id, def, [s], () => { alive = false; clearTimeout(timer); });
};

/** The heavy cloud: a low, slow, soft rumble on the left, drifting. */
const plainCloud: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const pos = def.pos ?? { az: -60, el: 15, dist: 30 };
  const s = place(eng, 'cloud', pos, def.db ?? -24, { bus: 'bed', fade: 5, wet: 0.35 });
  const r = noiseLayer(eng, 'brown', [{ type: 'lowpass', frequency: 220, Q: 0.6 }, { type: 'highpass', frequency: 35 }], 1.4);
  const lfo = new OscillatorNode(eng.ctx, { frequency: 0.07 });
  lfo.connect(new GainNode(eng.ctx, { gain: 0.35 })).connect(r.out.gain);
  r.out.connect(s.input); r.start(eng.now + 0.05); lfo.start(eng.now + 0.05);
  s.setPosition({ ...pos, az: pos.az + 20 }, 60, eng.now + 1);
  return holdRun(eng, id, def, [s], (t) => { r.stop(t); lfo.stop(t); });
};

/** A gust that keeps coming back, on the right: every 12 to 18 s a soft swell of filtered wind. */
const plainGust: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const pos = def.pos ?? { az: 70, el: 5, dist: 10 };
  const s = place(eng, 'gust', pos, def.db ?? -22, { bus: 'bed', fade: 0.2, wet: 0.3 });
  const g = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: 500, Q: 0.7 }], 0);
  g.out.connect(s.input); g.start(eng.now + 0.05);
  let alive = true, timer = 0;
  const gust = (t: number) => {
    const bp = g.filters[0], a = g.out.gain;
    a.setValueAtTime(0, t); a.linearRampToValueAtTime(1, t + 1.4); a.linearRampToValueAtTime(0.6, t + 2.2); a.linearRampToValueAtTime(0, t + 3.6);
    bp.frequency.setValueAtTime(400, t); bp.frequency.linearRampToValueAtTime(1200, t + 1.5); bp.frequency.linearRampToValueAtTime(450, t + 3.6);
  };
  const loopG = () => { if (!alive) return; gust(eng.now + 0.1); timer = window.setTimeout(loopG, rand(12000, 18000)); };
  loopG();
  return holdRun(eng, id, def, [s], (t) => { alive = false; clearTimeout(timer); g.stop(t); });
};

/** The bright patch where the sun gets through: a faint, high, airy shimmer up to the right. */
const plainSun: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const s = place(eng, 'sun', def.pos ?? { az: 30, el: 30, dist: 12 }, def.db ?? -28, { bus: 'bed', fade: 5, wet: 0.4 });
  const st = softTone(eng, [[D4 * 4, 0.5], [A4 * 4, 0.35], [FS3 * 8, 0.12]], { air: 0.5, airHz: 6000, lp: 9000, tremHz: 3.2, tremDepth: 0.12, breatheHz: 0.08 });
  st.out.connect(s.input); st.start(eng.now + 0.05);
  return holdRun(eng, id, def, [s], (t) => st.stop(t));
};

/** Above: open, wide, gentle wind all around (three sources, never directly behind). */
const aboveWind: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const t0 = eng.now + 0.05;
  const sources = [-100, 0, 100].map((az, i) => place(eng, `high wind ${i + 1}`, { az, el: 10, dist: 3 }, (def.db ?? -24) - 4.8, { bus: 'bed', fade: 5, at: t0, wet: 0.15 }));
  const gens = sources.map((s, i) => {
    const w = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: 650 + 180 * i, Q: 0.5 }], 1);
    const lfo = new OscillatorNode(eng.ctx, { frequency: 0.05 + 0.021 * i });
    lfo.connect(new GainNode(eng.ctx, { gain: 0.3 })).connect(w.out.gain);
    w.out.connect(s.input); w.start(t0); lfo.start(t0);
    return { stop: (t: number) => { w.stop(t); lfo.stop(t); } };
  });
  return holdRun(eng, id, def, sources, (t) => gens.forEach((g) => g.stop(t)));
};

/** The plain's weather, far below: small, soft, drifting left to right. control('rise', 0..1): further and smaller. */
const aboveBelow: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const t0 = eng.now + 0.05;
  const s = place(eng, 'weather below', { az: -50, el: -50, dist: 40 }, def.db ?? -26, { bus: 'bed', fade: 5, at: t0, wet: 0.4 });
  const r = noiseLayer(eng, 'brown', [{ type: 'lowpass', frequency: 300 }], 1.2);
  const g = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: 700, Q: 0.6 }, { type: 'lowpass', frequency: 1800 }], 0.4);
  const lfo = new OscillatorNode(eng.ctx, { frequency: 0.06 });
  lfo.connect(new GainNode(eng.ctx, { gain: 0.3 })).connect(g.out.gain);
  r.out.connect(s.input); g.out.connect(s.input); r.start(t0); g.start(t0); lfo.start(t0);
  s.setPosition({ az: 50, el: -55, dist: 45 }, 40, t0 + 1);
  const run = holdRun(eng, id, def, [s], (t) => { r.stop(t); g.stop(t); lfo.stop(t); });
  run.onControl = (name, v) => {
    if (name !== 'rise') return;
    const k = clamp(Number(v), 0, 1);
    const p = s.currentPos();
    s.setPosition({ az: p.az, el: -50 - 20 * k, dist: 40 + 30 * k }, 2);
  };
  return run;
};

/**
 * The trial: a low, grainy grey presence. It starts at your left side and moves in front of you, close; control('side')
 * (gesture hook greySide, or the release line) slides it back to your left, where it stays.
 */
const trialGrey: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const c = eng.ctx, t0 = eng.now + 0.05;
  const from = def.pos ?? { az: -70, el: 0, dist: 1.5 };
  const front: Pos = (def.front as Pos) ?? { az: 0, el: 0, dist: 0.8 };
  const s = place(eng, 'the grey shape', from, (def.db ?? -8) - 8, { fade: 3, at: t0, wet: 0.15 });
  const body = noiseLayer(eng, 'brown', [{ type: 'bandpass', frequency: 120, Q: 1 }, { type: 'lowpass', frequency: 600 }], 2.2);
  // grain: the level moves slowly and unevenly, like something heavy walking
  const grainSrc = noiseSource(c, 'brown');
  const grainLp = new BiquadFilterNode(c, { type: 'lowpass', frequency: 3 });
  grainSrc.node.connect(grainLp).connect(new GainNode(c, { gain: 6 })).connect(body.out.gain);
  const air = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: 300, Q: 0.8 }], 0.25);
  body.out.connect(s.input); air.out.connect(s.input);
  body.start(t0); air.start(t0); grainSrc.start(t0);
  // into the way ahead over 6 s, growing to its peak
  s.setPosition(front, 6, t0 + 0.5);
  s.fadeTo(levelAt(eng, def.db ?? -8, front.dist), 6, t0 + 0.5);
  let moved = false;
  const run = holdRun(eng, id, def, [s], (t) => { body.stop(t); air.stop(t); try { grainSrc.node.stop(t); } catch { /* stopped */ } });
  run.onControl = (name, v) => {
    if (name === 'follow' && !moved) {
      // held by your hand: it follows it (az -90 .. +90), a little closer
      s.setPosition({ az: clamp(Number(v), -90, 90), el: 0, dist: 1.0 }, 0.25);
      return;
    }
    if (name === 'front' && !moved) {
      // let go too soon or too fast: it drifts back in front of you
      s.setPosition(front, Number(v ?? 2));
      return;
    }
    if (name !== 'side' || moved) return;
    moved = true;
    const side = Number(v ?? -1) >= 0 ? 90 : -90;
    const p: Pos = { az: side, el: 0, dist: 1.2 };
    s.setPosition(p, 4);
    s.fadeTo(levelAt(eng, (def.sideDb as number) ?? -14, p.dist), 4);
  };
  return run;
};

/** The way ahead opening: a soft, bright air far in front. */
const trialAhead: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const s = place(eng, 'the way ahead', def.pos ?? { az: 0, el: 5, dist: 20 }, def.db ?? -26, { bus: 'bed', fade: 6, wet: 0.35 });
  const a = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: 3000, Q: 0.5 }], 0.7);
  const st = softTone(eng, [[D4 * 2, 0.3], [A4 * 2, 0.2]], { lp: 5000, breatheHz: 0.05 });
  a.out.connect(s.input); st.out.connect(s.input);
  a.start(eng.now + 0.05); st.start(eng.now + 0.05);
  return holdRun(eng, id, def, [s], (t) => { a.stop(t); st.stop(t); });
};

/** A portal closing on the way back: a short, soft swell that folds in. opts.n 0, 1, 2: each nearer and drier. */
const portalClose: CustomCue = (eng, id, def0, opts) => {
  const def = def0 as BrDef;
  const n = clamp(Number(opts.n ?? 0), 0, 2);
  const dist = [3, 2, 1][n], wet = [0.3, 0.15, 0.05][n];
  const t = eng.now + 0.05;
  // the plain (high), the body (middle), the room (low): each portal's own chord, closing in reverse order
  const pair = [[D4, A4], [A2 * 2, A3 * 1.5], [D2 * 2, A2]][n];
  const chord: [number, number][] = [[pair[0], 1], [pair[1], 0.6]];
  const sources = [-25, 25].map((az) => place(eng, `portal closing ${n + 1}`, { az, el: 0, dist: dist + 1 }, (def.db ?? -16) - 3, { wet, at: t, fade: 0.8 }));
  const tones = sources.map((s) => {
    const st = softTone(eng, chord, { air: 0.4, airHz: 1500, lp: 2400 });
    st.out.connect(s.input); st.start(t);
    s.setPosition({ az: 0, el: 0, dist }, 1.6, t);
    s.fadeTo(0, 1.4, t + 1.2);
    eng.afterTime(t + 3.5, () => st.stop(eng.now + 0.05));
    return st;
  });
  void tones;
  return oneShotRun(eng, id, 3, sources);
};

/** The optional memory: a line of the narrator's, faint and far below you (?memory=1). opts.buffers. */
const voiceMemory: CustomCue = (eng, id, def0, opts) => {
  const def = def0 as BrDef;
  const bufs = (opts.buffers as AudioBuffer[]) ?? [];
  const pos = (opts.pos as Pos | undefined) ?? def.pos ?? { az: 0, el: -60, dist: 12 }; // opts.pos: from elsewhere (the lake: far above)
  const s = eng.createSource({ label: 'a memory', bus: 'voice', pos, wet: 0.5 });
  const t0 = eng.now + 0.05;
  s.fadeTo(levelAt(eng, def.db ?? -24, pos.dist), 0.3, t0);
  const lp = new BiquadFilterNode(eng.ctx, { type: 'lowpass', frequency: 2000, Q: 0.5 });
  lp.connect(s.input);
  let t = t0;
  for (const b of bufs) {
    const src = new AudioBufferSourceNode(eng.ctx, { buffer: b, playbackRate: 0.95 });
    const g = new GainNode(eng.ctx, { gain: 0.5 });
    src.connect(g).connect(lp); src.start(t); t += b.duration / 0.95;
  }
  const run = new CueRun(id, eng, t0, { done: t - t0 + 1.5 }, (f) => s.release(f), 0.5);
  eng.afterTime(t + 0.2, () => s.release(0.8));
  eng.afterTime(t + 2, () => run.finish());
  return run;
};

// ================================================================ Added 25 Nov (from the script review)
/** The cave's mouth: a gentle wind in front of you, coming out of the cave (cool air), slowly gusting. */
const caveWind: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const t0 = eng.now + 0.05;
  const sources = [-18, 18].map((az, i) => place(eng, `cave wind ${i + 1}`, { az, el: 5, dist: 5 }, (def.db ?? -28) - 3, { bus: 'bed', fade: 4, at: t0, wet: 0.25 }));
  const gens = sources.map((s, i) => {
    const w = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: 420 + 170 * i, Q: 0.55 }, { type: 'lowpass', frequency: 1600 }], 0.9);
    const lfo = new OscillatorNode(eng.ctx, { frequency: 0.07 + 0.03 * i });
    lfo.connect(new GainNode(eng.ctx, { gain: 0.35 })).connect(w.out.gain);
    w.out.connect(s.input); w.start(t0); lfo.start(t0);
    return { stop: (t: number) => { w.stop(t); lfo.stop(t); } };
  });
  return holdRun(eng, id, def, sources, (t) => gens.forEach((g) => g.stop(t)));
};

/**
 * Music in the dark: ominous and celestial. A low D drone with a minor colour (F natural, B flat), very slow chords
 * that shift every 12 s, left and right, and a faint high shimmer far above. Wide, never sudden, under the narration.
 */
const caveMusic: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const c = eng.ctx, t0 = eng.now + 0.05;
  const db = def.db ?? -30;
  const F3 = 174.61, BB2 = 116.54, C3 = 130.81, F4 = 349.23;
  const low = place(eng, 'music: the low drone', { az: 0, el: -10, dist: 3 }, db, { bus: 'bed', fade: 8, at: t0, wet: 0.5 });
  const drone = softTone(eng, [[D2, 1], [A2, 0.35], [D3, 0.15]], { lp: 500, breatheHz: 0.04 });
  drone.out.connect(low.input); drone.start(t0);
  // the slow chords: D minor, B flat, F over C, D minor
  const chords: [number, number][][] = [
    [[D3, 0.6], [F3, 0.45], [A3, 0.3]],
    [[BB2, 0.6], [D3, 0.4], [F3, 0.35]],
    [[C3, 0.55], [F3, 0.4], [A3, 0.3]],
    [[D3, 0.6], [F3, 0.45], [A3, 0.25], [D4, 0.12]],
  ];
  const sides = [-60, 60].map((az, i) => place(eng, `music: chords ${i + 1}`, { az, el: 15, dist: 6 }, db - 4, { bus: 'bed', fade: 4, at: t0, wet: 0.7 }));
  const high = place(eng, 'music: shimmer above', { az: 0, el: 60, dist: 10 }, db - 8, { bus: 'bed', fade: 10, at: t0 + 4, wet: 0.8 });
  const shimmer = softTone(eng, [[D4 * 4, 0.4], [A4 * 4, 0.3], [F4 * 4, 0.15]], { lp: 9000, tremHz: 2.1, tremDepth: 0.2, breatheHz: 0.03, air: 0.15, airHz: 7000 });
  shimmer.out.connect(high.input); shimmer.start(t0 + 4);
  const playing: { stop(t: number): void }[] = [drone, shimmer];
  let alive = true, k = 0, timer = 0;
  const next = () => {
    if (!alive) return;
    const t = eng.now + 0.05, seg = 12;
    sides.forEach((s, i) => {
      const st = softTone(eng, chords[(k + i) % chords.length], { lp: 1400, breatheHz: 0.05 + 0.02 * i, air: 0.05 });
      const env = new GainNode(c, { gain: 0 });
      st.out.connect(env).connect(s.input);
      env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(1, t + 5); env.gain.setValueAtTime(1, t + seg); env.gain.linearRampToValueAtTime(0, t + seg + 5);
      st.start(t); st.stop(t + seg + 5.2);
      playing.push(st);
    });
    k++;
    timer = window.setTimeout(next, seg * 1000);
  };
  next();
  return holdRun(eng, id, def, [low, high, ...sides], (t) => { alive = false; clearTimeout(timer); playing.forEach((p) => p.stop(t)); });
};

/**
 * The heavy door, in 3D (26 Nov polish): each leaf groans from its own side as it swings (left and right, an arm's
 * length and a half away), the two handles give a soft metal clink just in front of your hands when you take hold of
 * them (control 'grip'), the latch gives at the first pull, and an airy shimmer of light swells out of the gap in
 * front of you as it opens, with a warm, quiet chord under it. control('open', 0..1) (gesture hook portalOpen).
 */
const doorOpen: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const c = eng.ctx, t0 = eng.now + 0.05;
  const db = def.db ?? -14;
  const leaves = [-1, 1].map((side) => {
    const s = place(eng, side < 0 ? 'the left leaf' : 'the right leaf', { az: 38 * side, el: 0, dist: 1.5 }, db - 2, { at: t0, wet: 0.35 });
    const n = noiseLayer(eng, 'brown', [{ type: 'bandpass', frequency: side < 0 ? 150 : 172, Q: 7 }, { type: 'peaking', frequency: side < 0 ? 400 : 455, Q: 4, gain: 8 }, { type: 'lowpass', frequency: 1400 }], 0);
    const creak = new OscillatorNode(c, { type: 'sawtooth', frequency: side < 0 ? 55 : 61 });
    const wob = new OscillatorNode(c, { frequency: side < 0 ? 6.3 : 7.4 });
    wob.connect(new GainNode(c, { gain: 6 })).connect(creak.frequency);
    const cg = new GainNode(c, { gain: 0 });
    creak.connect(new BiquadFilterNode(c, { type: 'lowpass', frequency: 380, Q: 3 })).connect(cg).connect(s.input);
    n.out.connect(s.input); n.start(t0); creak.start(t0); wob.start(t0);
    return { s, n, creak, wob, cg, side };
  });
  // the handles, just in front of your hands
  const handles = [-1, 1].map((side) => place(eng, side < 0 ? 'the left handle' : 'the right handle', { az: 9 * side, el: -8, dist: 0.7 }, db - 4, { at: t0, wet: 0.15 }));
  // the light in the gap: an airy shimmer and a warm, quiet chord, straight ahead
  const light = place(eng, 'the light in the gap', { az: 0, el: 4, dist: 2.2 }, db - 6, { at: t0, wet: 0.5 });
  const air = noiseLayer(eng, 'white', [{ type: 'highpass', frequency: 1800 }, { type: 'bandpass', frequency: 4200, Q: 0.6 }], 0);
  const shimmerLfo = new OscillatorNode(c, { frequency: 0.37 });
  shimmerLfo.connect(new GainNode(c, { gain: 1100 })).connect(air.filters[1].frequency);
  air.out.connect(light.input); air.start(t0); shimmerLfo.start(t0);
  const pad = new GainNode(c, { gain: 0 });
  const padOsc = [220, 329.63, 440, 554.37].map((hz, i) => {
    const o = new OscillatorNode(c, { type: 'sine', frequency: hz, detune: (i - 1.5) * 4 });
    o.connect(new GainNode(c, { gain: 0.18 / (1 + i * 0.6) })).connect(pad); o.start(t0); return o;
  });
  pad.connect(new BiquadFilterNode(c, { type: 'lowpass', frequency: 1800 })).connect(light.input);
  const thud = (dest: SpatialSource, t: number, hz: number, amp: number) => {
    const o = new OscillatorNode(c, { frequency: hz });
    const g = new GainNode(c, { gain: 0 });
    o.frequency.setValueAtTime(hz * 1.6, t); o.frequency.exponentialRampToValueAtTime(hz, t + 0.12);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.01); g.gain.linearRampToValueAtTime(0, t + 0.6);
    o.connect(g).connect(dest.input); o.start(t); o.stop(t + 0.7);
    const k = noiseLayer(eng, 'white', [{ type: 'bandpass', frequency: 2500, Q: 1.5 }], 0);
    k.out.gain.setValueAtTime(0, t); k.out.gain.linearRampToValueAtTime(0.5 * amp, t + 0.005); k.out.gain.linearRampToValueAtTime(0, t + 0.15);
    k.out.connect(dest.input); k.start(t); k.stop(t + 0.3);
  };
  /**
   * (26 Nov) Holding the handles: no metal clink any more, but a gentle, majestic answer. A warm major chord blooms
   * slowly (D, A, D, F sharp), split across the two handles (low on the left, high on the right), with a soft bell
   * over it, and dies away over about five seconds.
   */
  const majesty = (t: number) => {
    const parts: [SpatialSource, number, number][] = [[handles[0], D3, 0.16], [handles[0], A3, 0.11], [handles[1], D4, 0.1], [handles[1], FS4, 0.07]];
    parts.forEach(([dest, hz, amp], i) => {
      const o = new OscillatorNode(c, { type: 'triangle', frequency: hz, detune: (i - 1.5) * 3 });
      const f = new BiquadFilterNode(c, { type: 'lowpass', frequency: 1400, Q: 0.5 });
      const g = new GainNode(c, { gain: 0 });
      const ti = t + i * 0.09; // the notes arrive one after another, like a slow strum
      g.gain.setValueAtTime(0, ti); g.gain.linearRampToValueAtTime(amp, ti + 0.6); g.gain.setTargetAtTime(0, ti + 1.4, 1.3);
      o.connect(f).connect(g).connect(dest.input); o.start(ti); o.stop(ti + 7);
    });
    chime(c, handles[1].input, t + 0.45, D4 * 4, 0.05, 4);
    chime(c, handles[0].input, t + 0.6, A4 * 2, 0.04, 4);
  };
  let last = 0, lastT = eng.now, latched = false, settled = false, gripped = false;
  const run = holdRun(eng, id, def, [...leaves.map((l) => l.s), ...handles, light], (t) => {
    for (const l of leaves) { l.n.stop(t); try { l.creak.stop(t); l.wob.stop(t); } catch { /* stopped */ } }
    air.stop(t); try { shimmerLfo.stop(t); padOsc.forEach((o) => o.stop(t)); } catch { /* stopped */ }
  });
  run.onControl = (name, v) => {
    const now = eng.now;
    if (name === 'grip') {
      if (!gripped) { gripped = true; majesty(now + 0.03); }
      return;
    }
    if (name !== 'open') return;
    const k = clamp(Number(v), 0, 1);
    if (!latched && k > 0.02) { latched = true; thud(leaves[0].s, now + 0.02, 70, 0.7); thud(leaves[1].s, now + 0.04, 74, 0.7); } // the latch gives
    const speed = clamp(Math.abs(k - last) / Math.max(0.08, now - lastT) / 0.6, 0, 1); // (26 Nov) not over tiny gaps: no jumps
    last = k; lastT = now;
    for (const l of leaves) {
      l.n.out.gain.setTargetAtTime(1.4 * speed, now, 0.12);
      l.cg.gain.setTargetAtTime(0.1 * speed, now, 0.12);
      l.n.filters[0].frequency.setTargetAtTime((l.side < 0 ? 125 : 140) + 140 * speed + 60 * k, now, 0.2);
      l.creak.frequency.setTargetAtTime((l.side < 0 ? 50 : 56) + 20 * speed + 14 * k, now, 0.2);
      // the leaf swings away from you: its groan moves out to its side and back
      l.s.setPosition({ az: l.side * (38 + 50 * k), el: 0, dist: 1.5 + 0.6 * k }, 0.3, now); // (26 Nov) glides between updates
    }
    // the light pours out of the gap
    if (!settled) air.out.gain.setTargetAtTime(0.22 * Math.pow(k, 0.7), now, 0.25); // (26 Nov) softer: it hissed
    pad.gain.setTargetAtTime(0.9 * Math.pow(k, 1.2), now, 0.5);
    if (!settled && k >= 0.9) {
      settled = true;
      thud(leaves[0].s, now + 0.05, 50, 0.45); thud(leaves[1].s, now + 0.1, 52, 0.45);
      for (const l of leaves) { l.n.out.gain.setTargetAtTime(0, now + 0.1, 0.4); l.cg.gain.setTargetAtTime(0, now + 0.1, 0.4); }
      air.out.gain.setTargetAtTime(0, now + 0.3, 0.8); // (26 Nov) and the airy hiss goes once it is open: only the warm chord stays
    }
  };
  return run;
};

/** Passing through: a soft rush that comes from in front, goes over you and away behind, with a low swell under it. */
const portalPass: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const c = eng.ctx, t = eng.now + 0.05;
  const db = def.db ?? -16;
  // (26 Nov rebuild) you pass through it: two streams of air come at you from far in front, part round your head on
  // either side at arm's length, and run on behind; a third goes over the top. Each brightens as it nears you and
  // falls as it passes (like something rushing by). Moves are slow and never closer than 1.2 m (no crackle).
  const paths: { from: Pos; by: Pos; to: Pos; hz: number; amp: number }[] = [
    { from: { az: -12, el: 0, dist: 7 }, by: { az: -75, el: 5, dist: 1.3 }, to: { az: -165, el: 5, dist: 6 }, hz: 700, amp: 1 },
    { from: { az: 12, el: 0, dist: 7 }, by: { az: 75, el: 5, dist: 1.3 }, to: { az: 165, el: 5, dist: 6 }, hz: 780, amp: 1 },
    { from: { az: 0, el: 10, dist: 7 }, by: { az: 0, el: 60, dist: 1.5 }, to: { az: 180, el: 20, dist: 6 }, hz: 1100, amp: 0.6 },
  ];
  const T1 = 2.8, T2 = 6.2; // reaching you; gone behind
  const srcs = paths.map((pth, i) => {
    const s = place(eng, i === 2 ? 'passing over you' : i ? 'passing on your right' : 'passing on your left', pth.from, db, { at: t, wet: 0.35 });
    const n = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: pth.hz * 0.5, Q: 0.9 }, { type: 'lowpass', frequency: 5000 }], 0);
    const a = n.out.gain, bp = n.filters[0].frequency;
    a.setValueAtTime(0, t); a.linearRampToValueAtTime(0.35 * pth.amp, t + 1.2); a.linearRampToValueAtTime(1.1 * pth.amp, t + T1);
    a.linearRampToValueAtTime(0.5 * pth.amp, t + T1 + 1.4); a.linearRampToValueAtTime(0, t + T2 + 1.5);
    bp.setValueAtTime(pth.hz * 0.5, t); bp.exponentialRampToValueAtTime(pth.hz * 2.6, t + T1); bp.exponentialRampToValueAtTime(pth.hz * 0.6, t + T1 + 1.6);
    n.out.connect(s.input); n.start(t); n.stop(t + T2 + 2);
    s.setPosition(pth.by, T1, t);
    s.setPosition(pth.to, T2 - T1, t + T1 + 0.05);
    return s;
  });
  // a low swell under it all, felt more than heard
  const sub = new OscillatorNode(c, { frequency: D2 });
  const sg = new GainNode(c, { gain: 0 });
  sg.gain.setValueAtTime(0, t); sg.gain.linearRampToValueAtTime(0.28, t + T1); sg.gain.linearRampToValueAtTime(0, t + T2 + 1.5);
  sub.connect(sg).connect(srcs[2].input); sub.start(t); sub.stop(t + T2 + 2);
  return oneShotRun(eng, id, T2 + 2.5, srcs);
};

/** Stage 2, "There it goes.": the thought going on away behind you, a soft breath of air and tone fading into the distance. */
const thoughtAway: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const t = eng.now + 0.05;
  const s = place(eng, 'the thought going', { az: 150, el: 0, dist: 1.5 }, def.db ?? -22, { at: t, wet: 0.3, fade: 0.6 });
  const n = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: 1100, Q: 0.8 }, { type: 'lowpass', frequency: 3000 }], 0);
  const st = softTone(eng, [[D4, 0.5], [A4, 0.3]], { lp: 2500, breatheHz: 0.2 });
  st.out.connect(new GainNode(eng.ctx, { gain: 0.5 })).connect(s.input);
  n.out.gain.setValueAtTime(0, t); n.out.gain.linearRampToValueAtTime(0.8, t + 0.8); n.out.gain.setTargetAtTime(0, t + 2, 1.5);
  n.filters[0].frequency.setValueAtTime(1400, t); n.filters[0].frequency.exponentialRampToValueAtTime(500, t + 6);
  n.out.connect(s.input); n.start(t); n.stop(t + 8); st.start(t); st.stop(t + 8);
  s.setPosition({ az: 175, el: 5, dist: 25 }, 6, t + 0.3);
  s.fadeTo(0, 6, t + 1.5);
  return oneShotRun(eng, id, 7.5, [s]);
};

// ================================================================ The lake (the cave's second half, 25 Nov)
/** A step that turns from rock into shallow water: opts.i, opts.wet 0 (rock) .. 1 (water: a soft splash and slosh). */
const lakeWade: CustomCue = (eng, id, def0, opts) => {
  const def = def0 as BrDef;
  const i = Number(opts.i ?? 0), wet = clamp(Number(opts.wet ?? 1), 0, 1), t = eng.now + 0.02;
  const s = place(eng, 'a step in water', def.pos ?? { az: i % 2 ? 8 : -8, el: -80, dist: 1 }, def.db ?? -16, { wet: 0.25, at: t });
  const buf = asset(eng, 'tunnel-steps');
  if (buf && wet < 0.9) { const off = TUNNEL_STEPS[(i * 5) % TUNNEL_STEPS.length] - 0.02; slice(eng, buf, s.input, t, off, 0.3, { ...vary(), gain: 1 - wet, hp: 80, fadeOut: 0.08 }); }
  if (wet > 0) {
    // the splash: a bright short burst, then a slosh that settles
    const sp = noiseLayer(eng, 'white', [{ type: 'bandpass', frequency: rand(1800, 2600), Q: 0.9 }], 0);
    sp.out.gain.setValueAtTime(0, t); sp.out.gain.linearRampToValueAtTime(0.9 * wet, t + 0.015); sp.out.gain.setTargetAtTime(0, t + 0.03, 0.06);
    const sl = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: rand(500, 800), Q: 1.2 }], 0);
    sl.out.gain.setValueAtTime(0, t + 0.05); sl.out.gain.linearRampToValueAtTime(0.7 * wet, t + 0.15); sl.out.gain.setTargetAtTime(0, t + 0.25, 0.18);
    sp.out.connect(s.input); sl.out.connect(s.input);
    sp.start(t); sp.stop(t + 0.5); sl.start(t); sl.stop(t + 1.3);
  }
  return oneShotRun(eng, id, 1.3, [s]);
};

/** A snap of the fingers, and a flame catching: a dry click, then a soft rising rush of fire, close in front. */
const flameLight: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const c = eng.ctx, t = eng.now + 0.02;
  const s = place(eng, 'the snap and the flame', def.pos ?? { az: 10, el: 0, dist: 0.5 }, def.db ?? -14, { wet: 0.2, at: t });
  const click = noiseLayer(eng, 'white', [{ type: 'highpass', frequency: 1800 }, { type: 'peaking', frequency: 3200, Q: 2, gain: 9 }], 0);
  click.out.gain.setValueAtTime(0, t); click.out.gain.linearRampToValueAtTime(1.6, t + 0.002); click.out.gain.setTargetAtTime(0, t + 0.004, 0.012);
  click.out.connect(s.input); click.start(t); click.stop(t + 0.2);
  const f = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: 500, Q: 0.7 }], 0);
  const at = t + 0.12;
  f.out.gain.setValueAtTime(0, at); f.out.gain.linearRampToValueAtTime(0.9, at + 0.25); f.out.gain.setTargetAtTime(0, at + 0.4, 0.3);
  f.filters[0].frequency.setValueAtTime(300, at); f.filters[0].frequency.exponentialRampToValueAtTime(1600, at + 0.35); f.filters[0].frequency.exponentialRampToValueAtTime(700, at + 1.2);
  f.out.connect(s.input); f.start(at); f.stop(at + 2);
  const warm = new OscillatorNode(c, { frequency: D3 });
  const wg = new GainNode(c, { gain: 0 });
  wg.gain.setValueAtTime(0, at); wg.gain.linearRampToValueAtTime(0.08, at + 0.3); wg.gain.setTargetAtTime(0, at + 0.6, 0.6);
  warm.connect(wg).connect(s.input); warm.start(at); warm.stop(at + 3);
  return oneShotRun(eng, id, 2.5, [s]);
};

/** Blowing out the flame: a soft breath close in front (the lantern's own going-out sound follows, br.cave.out). */
const flameBlow: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const t = eng.now + 0.02;
  const s = place(eng, 'a breath', def.pos ?? { az: 0, el: -5, dist: 0.35 }, def.db ?? -18, { wet: 0.1, at: t });
  const b = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: 900, Q: 0.5 }, { type: 'lowpass', frequency: 3500 }], 0);
  b.out.gain.setValueAtTime(0, t); b.out.gain.linearRampToValueAtTime(1, t + 0.15); b.out.gain.setValueAtTime(1, t + 0.45); b.out.gain.linearRampToValueAtTime(0, t + 0.9);
  b.out.connect(s.input); b.start(t); b.stop(t + 1.1);
  return oneShotRun(eng, id, 1.2, [s]);
};

/**
 * The cave lighting up by itself: small bright tones waking one by one, scattered all round and above (never behind
 * you), more and more often over about 25 s. control('swell'): a warm, wide chord rises under them.
 */
const caveGlowTones: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const c = eng.ctx, t0 = eng.now + 0.05, db = def.db ?? -24;
  const bus = place(eng, 'the lights waking', { az: 0, el: 30, dist: 6 }, db, { bus: 'fx', at: t0, wet: 0.7, fade: 0.5 });
  const notes = [D4, FS3 * 2, A4, D4 * 2, A3 * 2, FS3 * 4];
  let alive = true, timer = 0, n = 0, ringing = 0;
  const live: SpatialSource[] = [bus];
  const one = () => {
    if (!alive) return;
    // (28 Nov) at most 6 ringing at once and at least 0.9 s apart: up to 16 placed sources at the peak overloaded the
    // sound and made the voice crack
    if (ringing < 6) {
      const az = rand(-120, 120), el = rand(5, 70);
      const s = place(eng, 'a light waking', { az, el, dist: rand(4, 14) }, db - rand(0, 6), { wet: 0.75 });
      chime(c, s.input, eng.now + 0.02, notes[Math.floor(Math.random() * notes.length)], 0.18, 4.5);
      ringing++;
      eng.afterTime(eng.now + 5, () => { s.release(0.5); ringing--; });
      n++;
    }
    timer = window.setTimeout(one, Math.max(900, (2600 - n * 120) * rand(0.6, 1.4)));
  };
  one();
  let pad: ReturnType<typeof softTone> | null = null;
  const run = holdRun(eng, id, def, live, (t) => { alive = false; clearTimeout(timer); pad?.stop(t); });
  run.onControl = (name) => {
    if (name !== 'swell' || pad) return;
    pad = softTone(eng, [[D3, 0.6], [FS3, 0.4], [A3, 0.35], [D4, 0.2]], { lp: 2200, breatheHz: 0.05, air: 0.1, airHz: 3000 });
    const g = new GainNode(c, { gain: 0 });
    pad.out.connect(g).connect(bus.input);
    g.gain.setValueAtTime(0, eng.now); g.gain.linearRampToValueAtTime(1, eng.now + 6);
    pad.start(eng.now);
  };
  return run;
};

/**
 * The flow under the still water (calm): a low, soft, moving sound beneath you that drifts one way (opts.side -1/1).
 * control('show', 0..1): how much it is heard. control('hand', 0..1): the water running past your palm, close.
 */
const lakeFlow: CustomCue = (eng, id, def0, opts) => {
  const def = def0 as BrDef;
  const side = Number(opts.side ?? 1) >= 0 ? 1 : -1, t0 = eng.now + 0.05, db = def.db ?? -22;
  const deep = place(eng, 'the flow underneath', { az: -side * 40, el: -40, dist: 3 }, db, { bus: 'bed', at: t0, wet: 0.35, fade: 0.1 });
  const n = noiseLayer(eng, 'brown', [{ type: 'bandpass', frequency: 260, Q: 0.8 }, { type: 'lowpass', frequency: 900 }], 0);
  const lfo = new OscillatorNode(eng.ctx, { frequency: 0.17 });
  lfo.connect(new GainNode(eng.ctx, { gain: 0.25 })).connect(n.filters[0].frequency);
  n.out.connect(deep.input); n.start(t0); lfo.start(t0);
  deep.setPosition({ az: side * 70, el: -35, dist: 5 }, 30, t0 + 1);
  const near = place(eng, 'water past your palm', { az: 0, el: -30, dist: 0.6 }, db + 2, { at: t0, wet: 0.15, fade: 0.1 });
  const m = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: 1300, Q: 1.1 }], 0);
  const lfo2 = new OscillatorNode(eng.ctx, { frequency: 0.9 });
  lfo2.connect(new GainNode(eng.ctx, { gain: 300 })).connect(m.filters[0].frequency);
  m.out.connect(near.input); m.start(t0); lfo2.start(t0);
  const run = holdRun(eng, id, def, [deep, near], (t) => { n.stop(t); m.stop(t); lfo.stop(t); lfo2.stop(t); });
  run.onControl = (name, v) => {
    const k = clamp(Number(v), 0, 1);
    if (name === 'show') n.out.gain.setTargetAtTime(1.4 * k, eng.now, 1.5);
    if (name === 'hand') m.out.gain.setTargetAtTime(0.7 * k, eng.now, 0.8);
  };
  return run;
};

// ================================================================ The field (courage, kindness), 25 Nov
// D major and its pentatonic: the field's tones agree with each other and with the cave's D.
const FS4 = 369.99, E4 = 329.63, B4 = 493.88, FIELD_NOTES = [D4, E4, FS4, A4, B4, D4 * 2, E4 * 2, FS4 * 2, A4 * 2];

/** A step on grass, at your feet, alternating sides: a soft thud and a brush of grass. opts.i, opts.climb (0..1, slower and heavier). */
const fieldStep: CustomCue = (eng, id, def0, opts) => {
  const def = def0 as BrDef;
  const i = Number(opts.i ?? 0), climb = clamp(Number(opts.climb ?? 0), 0, 1), t = eng.now + 0.02;
  const s = place(eng, 'a step on grass', { az: i % 2 ? 8 : -8, el: -80, dist: 1 }, (def.db ?? -20) + rand(-1.5, 1.5), { wet: 0.06, at: t });
  const thud = noiseLayer(eng, 'brown', [{ type: 'lowpass', frequency: 170 + 40 * climb, Q: 0.7 }], 0);
  const a = thud.out.gain;
  a.setValueAtTime(0, t); a.linearRampToValueAtTime(1.4 + climb * 0.6, t + 0.015); a.setTargetAtTime(0, t + 0.03, 0.05);
  thud.out.connect(s.input); thud.start(t); thud.stop(t + 0.5);
  const brush = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: rand(2600, 3800), Q: 0.9 }, { type: 'highpass', frequency: 1200 }], 0);
  const b = brush.out.gain;
  b.setValueAtTime(0, t + 0.01); b.linearRampToValueAtTime(0.35, t + 0.06); b.setTargetAtTime(0, t + 0.12, 0.07 + 0.05 * climb);
  brush.out.connect(s.input); brush.start(t); brush.stop(t + 0.8);
  return oneShotRun(eng, id, 0.8, [s]);
};

/**
 * The open air of the field: meadow air wide on both sides, birds far off ahead and up. control('top', 0..1): you
 * have reached the top: the air opens, brighter, the birds come nearer.
 */
const fieldAir: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const t0 = eng.now + 0.05, db = def.db ?? -28;
  const sides = [-115, 115].map((az, i) => place(eng, `meadow air ${i + 1}`, { az, el: 8, dist: 7 }, db, { bus: 'bed', fade: 6, at: t0, wet: 0.2 }));
  const birdsAt = place(eng, 'birds far off', { az: 35, el: 22, dist: 26 }, db - 6, { bus: 'bed', fade: 8, at: t0, wet: 0.4 });
  const air = asset(eng, 'meadow'), birds = asset(eng, 'morningbirds');
  const lps: BiquadFilterNode[] = [];
  const gens: { stop(t: number): void }[] = [];
  sides.forEach((s, i) => {
    const lp = new BiquadFilterNode(eng.ctx, { type: 'lowpass', frequency: 2500 });
    lp.connect(s.input); lps.push(lp);
    if (air) gens.push(loop(eng, air, lp, t0 + i * 3, { hp: 120, seg: 10 + i }));
  });
  if (birds) gens.push(loop(eng, birds, birdsAt.input, t0 + 2, { hp: 500, lp: 6000, seg: 9 }));
  const run = holdRun(eng, id, def, [...sides, birdsAt], (t) => gens.forEach((g) => g.stop(t)));
  run.onControl = (name, v) => {
    if (name !== 'top') return;
    const k = clamp(Number(v), 0, 1);
    lps.forEach((lp) => lp.frequency.setTargetAtTime(2500 + 7000 * k, eng.now, 2));
    sides.forEach((s) => s.fadeTo(levelAt(eng, db + 4 * k, 7), 4));
    birdsAt.setPosition({ az: 35 - 15 * k, el: 22, dist: 26 - 14 * k }, 6);
    birdsAt.fadeTo(levelAt(eng, db - 6 + 6 * k, 26), 5);
  };
  return run;
};

/**
 * The weight in your arms: a low, heavy hum close in front of you, a little uneven, like something you are straining
 * to hold. control('light', 0..1): it gets lighter (softer).
 */
const fieldWeight: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const t0 = eng.now + 0.05, db = def.db ?? -24;
  const s = place(eng, 'the weight in your arms', { az: 0, el: -20, dist: 0.6 }, db, { fade: 2.5, at: t0, wet: 0.08 });
  const st = softTone(eng, [[D2, 1], [A2, 0.45], [D3, 0.2]], { lp: 420, breatheHz: 0.11, tremHz: 0.7, tremDepth: 0.12 });
  st.out.connect(s.input); st.start(t0);
  const run = holdRun(eng, id, def, [s], (t) => st.stop(t));
  run.onControl = (name, v) => {
    if (name !== 'light') return;
    const k = clamp(Number(v), 0, 1);
    s.fadeTo(levelAt(eng, db - 9 * k, 0.6), 3);
  };
  return run;
};

/** The view from the top: a warm, wide open chord (D major, added ninth) across the front and above. control('swell'). */
const fieldTop: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const t0 = eng.now + 0.05, db = def.db ?? -28;
  const spots: [number, number, [number, number][]][] = [
    [-70, 10, [[D3, 0.6], [A3, 0.4]]], [70, 10, [[FS3, 0.5], [D4, 0.3]]], [0, 35, [[A3, 0.4], [E4, 0.25], [FS4, 0.15]]],
  ];
  const srcs = spots.map(([az, el], i) => place(eng, `the view ${i + 1}`, { az, el, dist: 9 }, db - 2, { bus: 'bed', fade: 9, at: t0 + i, wet: 0.6 }));
  const tones = spots.map(([, , p], i) => { const st = softTone(eng, p, { lp: 2400, breatheHz: 0.04 + 0.013 * i, air: 0.06, airHz: 4000 }); st.out.connect(srcs[i].input); st.start(t0 + i); return st; });
  const run = holdRun(eng, id, def, srcs, (t) => tones.forEach((x) => x.stop(t)));
  run.onControl = (name) => { if (name === 'swell') srcs.forEach((s) => s.fadeTo(levelAt(eng, db + 3, 9), 5)); };
  return run;
};

/**
 * Courage: the wind parting round your hands. Two close rushes either side of you that widen as your arms open,
 * and a warm, still pocket in the middle. control('open', 0..1).
 */
const fieldPart: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const t0 = eng.now + 0.05, db = def.db ?? -22;
  const sides = [-45, 45].map((az, i) => place(eng, `wind parting ${i ? 'right' : 'left'}`, { az, el: 5, dist: 1.4 }, db, { fade: 0.2, at: t0, wet: 0.2 }));
  const rush = sides.map((s, i) => {
    const n = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: 700 + 200 * i, Q: 0.6 }], 0);
    const lfo = new OscillatorNode(eng.ctx, { frequency: 0.13 + 0.05 * i });
    lfo.connect(new GainNode(eng.ctx, { gain: 250 })).connect(n.filters[0].frequency);
    n.out.connect(s.input); n.start(t0); lfo.start(t0);
    return { n, lfo };
  });
  const pocket = place(eng, 'the still pocket', { az: 0, el: 10, dist: 1.2 }, db - 4, { fade: 0.2, at: t0, wet: 0.35 });
  const warm = softTone(eng, [[D3, 0.5], [A3, 0.35], [D4, 0.15]], { lp: 1500, breatheHz: 0.07 });
  const wg = new GainNode(eng.ctx, { gain: 0 });
  warm.out.connect(wg).connect(pocket.input); warm.start(t0);
  const run = holdRun(eng, id, def, [...sides, pocket], (t) => { rush.forEach((r) => { r.n.stop(t); r.lfo.stop(t); }); warm.stop(t); });
  run.onControl = (name, v) => {
    if (name !== 'open') return;
    const k = clamp(Number(v), 0, 1);
    rush.forEach((r, i) => { r.n.out.gain.setTargetAtTime(0.25 + 0.9 * k, eng.now, 0.4); sides[i].setPosition({ az: (i ? 1 : -1) * (40 + 50 * k), el: 5, dist: 1.4 + 1.6 * k }, 0.6); });
    wg.gain.setTargetAtTime(0.3 + 0.9 * k, eng.now, 0.6);
  };
  return run;
};

/**
 * Courage: the path of light running out ahead of you. A line of soft bells straight ahead, each further away, as far
 * as the path is lit. control('reach', 0..1): how far it is lit (new bells ring out to there). control('out'): a breath
 * out: one bright run of bells out to the end of the light.
 */
const fieldPath: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const db = def.db ?? -22;
  let reach = 0, rung = 0;
  const bell = (k: number, t: number, amp = 0.2) => {
    const dist = 2 + 45 * k, az = 6 * Math.sin(k * 9);
    const s = place(eng, 'the path, ringing', { az, el: -4 + 10 * k, dist }, db + 2 - 4 * k, { wet: 0.4 + 0.4 * k, at: t });
    chime(eng.ctx, s.input, t, FIELD_NOTES[Math.min(FIELD_NOTES.length - 1, Math.floor(k * FIELD_NOTES.length))], amp, 4);
    eng.afterTime(t + 4.5, () => s.release(0.5));
  };
  const bed = place(eng, 'the path, glowing', { az: 0, el: 5, dist: 6 }, db - 8, { bus: 'bed', fade: 3, wet: 0.6 });
  const glowT = softTone(eng, [[D4, 0.3], [A4, 0.2], [FS4 * 2, 0.06]], { lp: 5000, tremHz: 1.3, tremDepth: 0.1, air: 0.08, airHz: 6000 });
  glowT.out.connect(bed.input); glowT.start(eng.now + 0.05);
  const run = holdRun(eng, id, def, [bed], (t) => glowT.stop(t));
  run.onControl = (name, v) => {
    if (name === 'reach') {
      reach = clamp(Number(v), 0, 1);
      // a bell for every new stretch of path that lights
      while (rung < reach - 0.06) { rung += 0.08; bell(rung, eng.now + 0.05); }
      bed.setPosition({ az: 0, el: 5, dist: 4 + 30 * reach }, 2);
    }
    if (name === 'out') {
      const n = Math.max(3, Math.round(reach * 8));
      for (let k = 0; k < n; k++) bell(((k + 1) / n) * reach, eng.now + 0.05 + k * 0.22, 0.13);
    }
  };
  return run;
};

/**
 * Kindness (26 Nov): a dandelion seed drifting past in front of you: a light, airy breath with a faint high glint,
 * crossing from one side to the other (opts.dir 1: left to right, -1: right to left) at arm's length, over about 4 s.
 */
const fieldSeedPass: CustomCue = (eng, id, def0, opts) => {
  const def = def0 as BrDef;
  const c = eng.ctx, t0 = eng.now + 0.05, db = def.db ?? -28;
  const dir = Number(opts.dir ?? 1) < 0 ? -1 : 1, dur = 4.2;
  const s = place(eng, 'a seed drifting past', { az: -75 * dir, el: 8, dist: 1.6 }, db, { at: t0, wet: 0.3 });
  s.setPosition({ az: 75 * dir, el: 18, dist: 2.2 }, dur, t0);
  const n = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: 2600, Q: 0.9 }, { type: 'highpass', frequency: 900 }], 0);
  const g = n.out.gain;
  g.setValueAtTime(0, t0); g.linearRampToValueAtTime(0.5, t0 + dur * 0.45); g.linearRampToValueAtTime(0, t0 + dur);
  n.out.connect(s.input); n.start(t0); n.stop(t0 + dur + 0.2);
  const o = new OscillatorNode(c, { frequency: 2900 + Math.random() * 600 });
  const og = new GainNode(c, { gain: 0 });
  og.gain.setValueAtTime(0, t0); og.gain.linearRampToValueAtTime(0.03, t0 + dur * 0.4); og.gain.linearRampToValueAtTime(0, t0 + dur);
  o.connect(og).connect(s.input); o.start(t0); o.stop(t0 + dur + 0.2);
  return oneShotRun(eng, id, dur + 0.5, [s]);
};

/**
 * Acceptance (26 Nov): the path of glowing threads out of the cave. Every 5 s, in step with the light running along the
 * threads, a soft run of small high bells travels from just in front of you out to the side of the way out (opts.side
 * -1 left, 1 right), fading as it goes, over a faint airy bed on that side.
 */
const cavePathGlow: CustomCue = (eng, id, def0, opts) => {
  const def = def0 as BrDef;
  const side = Number(opts.side ?? 1) < 0 ? -1 : 1, db = def.db ?? -26;
  const bed = place(eng, 'the path of light', { az: 55 * side, el: 0, dist: 5 }, db - 8, { bus: 'bed', fade: 4, wet: 0.5 });
  const air = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: 3200, Q: 0.7 }], 0.25);
  air.out.connect(bed.input); air.start(eng.now + 0.05);
  const notes = [D4 * 2, FS4 * 2, A4 * 2, E4 * 4];
  let alive = true, timer = 0;
  const run1 = () => {
    if (!alive) return;
    const t0 = eng.now + 0.05;
    for (let k = 0; k < 6; k++) {
      const u = k / 5, t = t0 + k * 0.32;
      const s = place(eng, 'a light along the path', { az: side * (10 + 70 * u), el: -10 + 6 * u, dist: 1.6 + 5 * u }, db - 3 * u, { wet: 0.35 + 0.3 * u, at: t });
      chime(eng.ctx, s.input, t, notes[k % notes.length], 0.1 * (1 - 0.5 * u), 1.8);
      eng.afterTime(t + 2.2, () => s.release(0.3));
    }
    timer = window.setTimeout(run1, 5000);
  };
  run1();
  return holdRun(eng, id, def, [bed], (t) => { alive = false; clearTimeout(timer); air.stop(t); });
};

/** Courage: the wind swings round behind you and pushes you on: from in front, round one side, to behind and a little above. */
const fieldTailwind: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const t0 = eng.now + 0.05, db = def.db ?? -22;
  const s = place(eng, 'the wind behind you', { az: 10, el: 5, dist: 3 }, db, { bus: 'bed', fade: 3, at: t0, wet: 0.25 });
  const n = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: 600, Q: 0.5 }, { type: 'lowpass', frequency: 3000 }], 1);
  const lfo = new OscillatorNode(eng.ctx, { frequency: 0.09 });
  lfo.connect(new GainNode(eng.ctx, { gain: 0.35 })).connect(n.out.gain);
  n.out.connect(s.input); n.start(t0); lfo.start(t0);
  s.setPosition({ az: 90, el: 8, dist: 2.5 }, 3, t0 + 0.5);
  s.setPosition({ az: 165, el: 12, dist: 2.2 }, 4, t0 + 3.5);
  return holdRun(eng, id, def, [s], (t) => { n.stop(t); lfo.stop(t); });
};

/**
 * Kindness: a flower opening, heard where it is: a tiny, bright bell, close for the flowers near you, further and
 * softer for those far off, over a soft pad. control('at', { x: 0..1 across, d: 0 near .. 1 far }) rings one.
 */
const fieldBloom: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const db = def.db ?? -26;
  let last = 0;
  const bed = place(eng, 'flowers, opening', { az: 0, el: -10, dist: 3 }, db - 10, { bus: 'bed', fade: 4, wet: 0.5 });
  const pad = softTone(eng, [[D4, 0.2], [FS4, 0.15], [A4, 0.12], [E4 * 2, 0.05]], { lp: 4500, breatheHz: 0.05, air: 0.05, airHz: 5000 });
  pad.out.connect(bed.input); pad.start(eng.now + 0.05);
  const run = holdRun(eng, id, def, [bed], (t) => pad.stop(t));
  run.onControl = (name, v) => {
    if (name !== 'at' || !v || typeof v !== 'object') return;
    const now = eng.now;
    if (now - last < 0.09) return;
    last = now;
    const { x, d } = v as { x: number; d: number };
    const dd = clamp(Number(d), 0, 1);
    const az = clamp((Number(x) - 0.5) * 150, -85, 85), dist = 1.2 + 30 * dd;
    const s = place(eng, 'a flower', { az, el: -35 + 30 * dd, dist }, db - 3 * dd, { wet: 0.3 + 0.4 * dd, at: now + 0.02 });
    chime(eng.ctx, s.input, now + 0.02, FIELD_NOTES[3 + Math.floor(Math.random() * 6)], 0.12, 2.2);
    eng.afterTime(now + 2.6, () => s.release(0.3));
  };
  return run;
};

/**
 * Kindness: the dandelion seeds let go. A soft rush from just in front of you, then a cloud of tiny glints that
 * rises and drifts off ahead and to the right, far over the hills, until it is gone (about 16 s).
 */
const fieldSeeds: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const c = eng.ctx, t0 = eng.now + 0.05, db = def.db ?? -22, dur = 16;
  const rushS = place(eng, 'the breath, letting go', { az: 0, el: -10, dist: 0.6 }, db, { at: t0, wet: 0.2 });
  const r = noiseLayer(eng, 'pink', [{ type: 'bandpass', frequency: 1800, Q: 0.6 }], 0);
  r.out.gain.setValueAtTime(0, t0); r.out.gain.linearRampToValueAtTime(0.9, t0 + 0.25); r.out.gain.setTargetAtTime(0, t0 + 0.6, 0.5);
  r.out.connect(rushS.input); r.start(t0); r.stop(t0 + 4);
  const cloud = [0, 1, 2].map((i) => {
    const s = place(eng, `seeds drifting ${i + 1}`, { az: -20 + 20 * i, el: 0, dist: 1 }, db - 2, { at: t0, wet: 0.35 });
    s.setPosition({ az: 25 + 15 * i, el: 25, dist: 8 }, 5, t0 + 0.3);
    s.setPosition({ az: 35 + 10 * i, el: 15, dist: 40 }, 10, t0 + 5.5);
    s.fadeTo(0, dur - 4, t0 + 4);
    return s;
  });
  // the glints: tiny high bells, many, thinning out as they go
  for (let k = 0; k < 70; k++) {
    const t = t0 + 0.3 + Math.pow(k / 70, 1.4) * (dur - 3);
    chime(c, cloud[k % 3].input, t, FIELD_NOTES[4 + ((k * 5) % 5)] * (Math.random() < 0.3 ? 2 : 1), 0.05 * (1 - k / 90), 1.6);
  }
  const air = noiseLayer(eng, 'white', [{ type: 'highpass', frequency: 6000 }, { type: 'lowpass', frequency: 11000 }], 0.12);
  air.out.connect(cloud[1].input); air.start(t0); air.stop(t0 + dur);
  return oneShotRun(eng, id, dur, [rushS, ...cloud]);
};

/** The pinch: what was out there drawn in to your fingertips: soft glints closing in from all round to just in front of you. */
const fieldGather: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const t0 = eng.now + 0.05, db = def.db ?? -24;
  const srcs = [-120, -40, 40, 120].map((az, i) => {
    const s = place(eng, `drawing in ${i + 1}`, { az, el: 15, dist: 7 }, db, { at: t0, wet: 0.4 });
    s.setPosition({ az: az * 0.15, el: 0, dist: 0.7 }, 3, t0 + 0.1);
    for (let k = 0; k < 6; k++) chime(eng.ctx, s.input, t0 + k * 0.45 + i * 0.1, FIELD_NOTES[((i + k) % 6) + 2], 0.07, 1.8);
    return s;
  });
  return oneShotRun(eng, id, 4.5, srcs);
};

/** Fingertips at the chest, "Let it in": a deep warm bloom, at the centre of you. */
/** (26 Nov) One gentle chime, just in front of your chest ("Let it in", as the ripple starts). */
const chimeOne: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const t0 = eng.now + 0.03;
  const s = place(eng, 'a single chime', { az: 0, el: -10, dist: 0.9 }, def.db ?? -20, { at: t0, wet: 0.45 });
  chime(eng.ctx, s.input, t0, A4 * 2, 0.14, 5);
  return oneShotRun(eng, id, 5.5, [s]);
};

const fieldChest: CustomCue = (eng, id, def0) => {
  const def = def0 as BrDef;
  const t0 = eng.now + 0.05;
  const s = place(eng, 'warmth, going in', { az: 0, el: -15, dist: 0.3 }, def.db ?? -18, { at: t0, wet: 0.15 });
  chestBloom(eng.ctx, s.input, t0, 1, 7);
  return oneShotRun(eng, id, 7.5, [s]);
};

/**
 * Each cue's measured trim (cues.json "trimDb", from the lab's "Measure levels"): it shifts every level of that cue
 * so what you hear lands on the target, while cues.json keeps the targets themselves readable.
 */
const LEVEL_KEYS = ['db', 'endDb', 'laterDb', 'knockDb', 'toneDb', 'peakDb', 'heldDb', 'replyDb', 'sideDb'];
function trimmed(cue: CustomCue): CustomCue {
  return (eng, id, def, opts) => {
    const trim = typeof (def as BrDef).trimDb === 'number' ? ((def as BrDef).trimDb as number) : 0;
    if (!trim) return cue(eng, id, def, opts);
    const d = { ...def } as BrDef;
    for (const k of LEVEL_KEYS) if (typeof d[k] === 'number') d[k] = (d[k] as number) + trim;
    if (d.db === undefined) d.db = (id === 'br.portal.hum' && Number(opts.n) === 3 ? -18 : -16) + trim;
    const o = Array.isArray(opts.walls) ? { ...opts, walls: (opts.walls as { db: number }[]).map((w) => ({ ...w, db: w.db + trim })) } : opts;
    return cue(eng, id, d, o);
  };
}

const RAW_CUES: Record<string, CustomCue> = {
  'br.cave.rush': caveRush,
  'br.cave.outside': caveOutside,
  'br.cave.step': caveStep,
  'br.cave.lantern': caveLantern,
  'br.cave.drips': caveDrips,
  'br.cave.air': caveAir,
  'br.cave.out': caveOut,
  'br.cave.daylight': caveDaylight,
  'br.cave.return': caveReturn,
  'br.cave.echo': caveEcho,
  'br.cave.live': caveLive,
  'br.lake.water': lakeWater,
  'br.portal.hum': portalHum,
  'br.body.wind': bodyWind,
  'br.body.heart': bodyHeart,
  'br.plain.cloud': plainCloud,
  'br.plain.gust': plainGust,
  'br.plain.sun': plainSun,
  'br.above.wind': aboveWind,
  'br.above.below': aboveBelow,
  'br.trial.grey': trialGrey,
  'br.trial.ahead': trialAhead,
  'br.portal.close': portalClose,
  'br.voice.memory': voiceMemory,
  'br.cave.wind': caveWind,
  'br.cave.music': caveMusic,
  'br.door.open': doorOpen,
  'br.portal.pass': portalPass,
  'stage2.thoughtAway': thoughtAway,
  'br.lake.wade': lakeWade,
  'br.flame.light': flameLight,
  'br.flame.blow': flameBlow,
  'br.cave.glowtones': caveGlowTones,
  'br.lake.flow': lakeFlow,
  'br.field.step': fieldStep,
  'br.field.air': fieldAir,
  'br.field.weight': fieldWeight,
  'br.field.top': fieldTop,
  'br.field.part': fieldPart,
  'br.field.path': fieldPath,
  'br.field.tailwind': fieldTailwind,
  'br.cave.pathglow': cavePathGlow,
  'br.field.seedpass': fieldSeedPass,
  'br.field.bloom': fieldBloom,
  'br.field.seeds': fieldSeeds,
  'br.field.gather': fieldGather,
  'br.field.chest': fieldChest,
  'br.chime.one': chimeOne,
};

export const BRANCH_CUES: Record<string, CustomCue> = Object.fromEntries(Object.entries(RAW_CUES).map(([k, f]) => [k, trimmed(f)]));
