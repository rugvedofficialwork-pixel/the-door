/**
 * The field route (courage, kindness): what lies behind the door for the two outward words. Seated throughout: the
 * walking is told and heard (steps on grass at your feet), never asked for.
 *
 *   arrive   eyes closed: the open ground, the grass, the stream to your right, room to breathe
 *   hill     the land rises; the path narrows, the wind picks up; a weight to carry, held in your arms; the climb
 *   top      the top: set the weight down; eyes open on the view: hills rolling on into the light, and a look back
 *            down the way you came; the path keeps going
 *   choice   the word, and "Raise your hands. Let's see what happens."
 *   courage  the wind parts round your hands and the grass stands steady; the wider your arms, the further a path of
 *            light runs out over the hills; each breath out lights more; the wind swings behind you; the light is
 *            gathered at your fingertips and let in at the chest; the weight, lighter, taken up again
 *   kindness flowers open at your feet and spread as your arms open, over the hills; dandelions; you blow, and the
 *            seeds lift off over the hills; a few drift back to your fingertips, and are let in at the chest
 *   Then Stage 4 (scene3.ts, the field's own lines).
 *
 * Picture: visuals/field.ts. Sound map: cues.json "br.field.*", over the world bed (stage3.partB.ambientBed: the wind
 * all round, its strength the engine's windIntensity, and the stream low to the front-right). Gestures: gestures/field.ts.
 */
import { setEyesClosed } from '../eyesClosed';
import { CONFIG } from '../config';
import { runTimeline, type RunHandle } from '../engine/timeline';
import { state } from '../state';
import { stageFx } from '../stagefx';
import type { PoseTracker } from '../tracking/pose';
import { BranchCtx, type Stage } from './common';
import type { GestureSession } from './gestures/session';
import { armsFollower, breathFollower, chestTouch, handsDown, handsUp, holdWeight, pinch } from './gestures/field';
import { FieldArt } from './visuals/field';
import { followHead } from './run';
import type { Pt } from './gestures/kit';

const BLOW = CONFIG.branches.cave.blow;

/** The one picture (kept between stages, so a skip lands in the same world). */
let art: FieldArt | null = null;
export function fieldArt(): FieldArt { return (art ??= new FieldArt()); }
export function resetFieldArt(): void { art = null; }

export function field(x: BranchCtx, tracker: PoseTracker): Stage[] {
  const a = fieldArt();
  const word = state.word === 'kindness' ? 'kindness' : 'courage';
  const wind = (v: number, sec: number) => x.eng?.rampParam('windIntensity', v, sec);
  const has = (cueId: string) => !!x.eng?.runningCues().includes(cueId);
  const ensure = (cueId: string, opts: Record<string, unknown> = {}) => { if (!has(cueId)) x.cue(cueId, opts); };
  /** The world: the bed (wind, the stream) and the meadow air; the picture placed. */
  const world = () => {
    ensure('stage3.partB.ambientBed');
    ensure('br.field.air');
    x.gestures?.scene('field', a);
  };
  /** Steps on grass while `on()` holds: every ~0.8 s (slower and heavier on the climb). */
  const walk = (on: () => boolean, climb = 0) => {
    void (async () => {
      for (let i = 0; on() && x.alive; i++) {
        x.cue('br.field.step', { i, climb });
        await x.pause(780 + 420 * climb + Math.random() * 80);
      }
    })();
  };
  const eyesOpenWorld = () => {
    a.show(true, 4);
    stageFx.videoTarget = CONFIG.branches.videoTarget; stageFx.tauMs = 3000; // you, in the picture: only your traces are drawn over you
  };
  const timer = (ms: number, f: (k: number) => void) => {
    // without a camera: the gesture's effect played by a timer, 0 to 1 over ms
    void (async () => { const t0 = performance.now(); while (x.alive) { const k = Math.min(1, (performance.now() - t0) / ms); f(k); if (k >= 1) break; await x.pause(60); } })();
  };
  /** Blowing: the microphone hears a breath on it (a loud low rush for a quarter second), or it goes on by itself. */
  const listenForBlow = async (): Promise<void> => {
    const noMic = new URLSearchParams(location.search).get('mic') === '0' || !navigator.mediaDevices?.getUserMedia;
    const stream = noMic ? null : await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).catch(() => null);
    const eng = x.eng;
    if (!stream || !eng) { await x.pause(BLOW.noMicMs); return; }
    const src = new MediaStreamAudioSourceNode(eng.ctx as AudioContext, { mediaStream: stream });
    const lp = new BiquadFilterNode(eng.ctx, { type: 'lowpass', frequency: 1200 });
    const an = new AnalyserNode(eng.ctx, { fftSize: 1024 });
    src.connect(lp).connect(an);
    const buf = new Float32Array(an.fftSize);
    const t0 = performance.now();
    let loudSince: number | null = null;
    while (x.alive && performance.now() - t0 < BLOW.maxMs) {
      an.getFloatTimeDomainData(buf);
      let s = 0; for (const v of buf) s += v * v;
      if (Math.sqrt(s / buf.length) > BLOW.rms) { loudSince ??= performance.now(); if (performance.now() - loudSince > 250) break; } else loudSince = null;
      await x.pause(40);
    }
    src.disconnect();
    stream.getTracks().forEach((tr) => tr.stop());
  };
  /** The pinch, then the chest, then "Let it in" (as in the original Door's Part F2). */
  const gatherAndLetIn = async (line: string, gather: (at: Pt[]) => void) => {
    await x.say('s3.f2.a');
    const p = pinch(tracker);
    const at = await x.ask(p.moment, p.done, { hint: 's3.f2.hint1', hintAfterMs: 9000, guide: 'pinch', moveOnMs: 20000, noCameraMs: 2500, onMoveOn: () => [{ x: 0.42, y: 0.6 }, { x: 0.58, y: 0.6 }] });
    if (!x.alive) return;
    x.cue('br.field.gather');
    gather(at ?? [{ x: 0.5, y: 0.6 }]);
    await x.say(line);
    await x.say('s3.f2.b');
    await x.pause(1500);
    await x.say('s3.f2.chest');
    const c = chestTouch();
    const chest = await x.ask(c.moment, c.done, { hint: 's3.f2.hint2', hintAfterMs: 9000, guide: 'chest', moveOnMs: 20000, noCameraMs: 2500, onMoveOn: () => ({ x: 0.5, y: 0.62 }) });
    if (!x.alive) return;
    a.takeIn(chest ?? { x: 0.5, y: 0.62 });
    x.cue('br.field.chest');
    await x.say('s3.f2.letin');
    await x.pause(1500);
  };
  /** Hands down, the weight taken up again (lighter), and "what went in, stayed". */
  const takeUpAgain = async (line: string) => {
    x.gestures?.follow('arms', null);
    a.handGlowTo = 0;
    await x.say('s3.g.1');
    await x.pause(1500);
    await x.say(line);
    x.cue('br.field.weight');
    x.control('br.field.weight', 'light', 0.85);
    const g = holdWeight();
    await x.ask(g.moment, g.done, { guide: 'weight', moveOnMs: 12000, noCameraMs: 2000, onMoveOn: () => ({ x: 0.5, y: 0.6 }) });
    await x.pause(1000);
    await x.say('s3.g.look');
    await x.pause(2500);
  };

  const shared: Stage[] = [
    {
      id: 'arrive', title: 'The field · The open ground',
      beats: [{
        do: async () => {
          world();
          a.dim(); a.dayTo = 0.15; a.windTo = 0.35;
          x.space('field.open', 3);
          x.voiceWet(0.04, 2);
          await x.pause(1000);
          await x.say('s3.b.1');
          await x.pause(2500);
          await x.say('s3.b.2');
          await x.pause(2500);
          await x.say('s3.b.3'); // "...It just needs you to walk."
          wind(0.25, 6); // the background becomes a bit gentler
          await x.pause(4000);
          await x.say('s3.b.4'); // "So walk."
          let walking = true;
          walk(() => walking);
          await x.pause(3000);
          await x.say('fd.grass');
          await x.pause(3000);
          await x.say('fd.room');
          await x.pause(8000);
          await x.say('fd.walkon');
          await x.pause(6000);
          walking = false;
        },
      }],
    },
    {
      id: 'hill', title: 'The field · The hill, and the weight',
      beats: [{
        do: async () => {
          world();
          a.dim(); a.windTo = 0.5;
          let walking = true, climb = 0;
          walk(() => walking && climb === 0);
          await x.say('fd.rise');
          x.cue('stage3.partC.trial'); // a low pulse far ahead, coming closer
          await x.pause(2000);
          await x.say('fd.narrows');
          x.cue('stage3.partC.windPicksUp');
          a.windTo = 0.7;
          await x.say('s3.c.1b');
          await x.pause(2500);
          walking = false;
          await x.say('s3.c.2'); // the weight
          await x.pause(1000);
          await x.say('fd.hold');
          x.cue('br.field.weight');
          const g = holdWeight();
          await x.ask(g.moment, g.done, { hint: 'fd.h.hold', hintAfterMs: 7000, guide: 'weight', moveOnMs: 14000, noCameraMs: 3000, onMoveOn: () => ({ x: 0.5, y: 0.6 }) });
          await x.pause(2500);
          // the climb: slower, heavier steps
          climb = 1; walking = true;
          walk(() => walking, 1);
          await x.say('s3.c.3');
          await x.pause(3000);
          await x.say('fd.climb');
          await x.pause(15000);
          await x.say('s3.c.4a');
          x.cue('stage3.partC.windLouder');
          a.windTo = 0.95;
          await x.say('s3.c.4b');
          await x.pause(4000);
          await x.say('s3.c.5');
          await x.pause(3000);
          walking = false;
        },
      }],
    },
    {
      id: 'top', title: 'The field · The top of the hill',
      beats: [{
        do: async () => {
          world();
          ensure('br.field.weight');
          await x.say('fd.level');
          await x.pause(3000);
          await x.say('fd.top');
          // the wind opens out; the pulse eases away
          x.control('stage3.partC.trial', 'resolve');
          wind(0.35, 8);
          a.windTo = 0.45;
          x.control('br.field.air', 'top', 1);
          x.space('field.top', 6);
          await x.pause(1500);
          await x.say('fd.setdown');
          const g = handsDown();
          await x.ask(g.moment, g.done, { guide: 'down', moveOnMs: 10000, noCameraMs: 2000, onMoveOn: () => true });
          x.stop('br.field.weight', 4);
          await x.pause(2500);
          // eyes open on the view
          await x.eyes('s3.e.open', false);
          eyesOpenWorld();
          a.dayTo = 1;
          x.cue('br.field.top');
          await x.pause(2500);
          await x.say('fd.far');
          x.control('br.field.top', 'swell');
          await x.pause(3000);
          await x.say('fd.back');
          await x.pause(4000);
          await x.say('fd.walked');
          await x.pause(3000);
          await x.pause(2000);
          await x.say('fd.more');
          await x.pause(12000); // stillness: wind in the grass
        },
      }],
    },
    {
      id: 'choice', title: 'The field · The word',
      beats: [{
        do: async () => {
          world();
          eyesOpenWorld(); a.dayTo = 1; a.viewTo = 0;
          x.cue('stage3.partD.risingTone');
          await x.pause(1500);
          await x.say(`fd.choose.${word}`);
          await x.pause(3000);
          await x.say('s3.e.raise');
          const g = handsUp();
          await x.ask(g.moment, g.done, { guide: 'up', moveOnMs: 15000, noCameraMs: 2000, onMoveOn: () => ({ x: 0.5, y: 0.45 }) });
        },
      }],
    },
  ];

  // ---------------------------------------------------------------- courage: going on
  const courage: Stage[] = [
    {
      id: 'wind', title: 'Courage · The wind parts, and the path lights',
      beats: [{
        do: async () => {
          world(); eyesOpenWorld(); a.dayTo = 1;
          x.cue('br.field.part');
          x.cue('br.field.path');
          a.handGlowTo = 1;
          // your arms: the steadier circle and the light along the path both follow how wide they open
          let reach = 0;
          const apply = (k: number, hands: Pt[]) => {
            reach = Math.max(reach, k);
            a.hands = hands;
            if (hands.length) a.stillAt = { x: hands.reduce((s, p) => s + p.x, 0) / hands.length, y: Math.min(0.95, Math.max(...hands.map((p) => p.y)) + 0.15) };
            a.stillTo = 0.12 + 0.55 * reach;
            a.pathTo = Math.max(a.pathTo, 0.08 + 0.42 * reach);
            x.control('br.field.part', 'open', reach);
            x.control('br.field.path', 'reach', a.pathTo);
          };
          if (x.canSee) x.gestures?.follow('arms', armsFollower(apply));
          else timer(12000, (k) => apply(k, []));
          await x.say('fc.parts');
          await x.pause(2500);
          await x.say('fc.wider');
          await x.pause(9000);
          await x.say('fc.looks');
          await x.pause(4000);
        },
      }],
    },
    {
      id: 'breath', title: 'Courage · Each breath lights it further; the wind behind you',
      beats: [{
        do: async () => {
          world(); eyesOpenWorld(); a.dayTo = 1;
          ensure('br.field.path');
          a.pathTo = Math.max(a.pathTo, 0.45); a.stillTo = Math.max(a.stillTo, 0.4);
          await x.say('fc.breathe');
          let breaths = 0;
          x.gestures?.follow('breath', breathFollower(() => x.canSee, () => {
            breaths++;
            a.pathTo = Math.min(1, a.pathTo + 0.12);
            x.control('br.field.path', 'reach', a.pathTo);
            x.control('br.field.path', 'out');
            a.pulse();
          }));
          // a few breaths (or about half a minute)
          const t0 = performance.now();
          while (x.alive && breaths < 4 && performance.now() - t0 < 32000) await x.pause(200);
          a.pathTo = 1; x.control('br.field.path', 'reach', 1);
          x.gestures?.follow('breath', null);
          // the wind swings round behind you
          x.cue('br.field.tailwind');
          a.tailTo = 1; a.windTo = 0.6;
          wind(0.45, 6);
          await x.pause(2500);
          await x.say('fc.behind');
          await x.pause(5000);
        },
      }],
    },
    {
      id: 'gather', title: 'Courage · Gathered, let in, and on',
      beats: [{
        do: async () => {
          world(); eyesOpenWorld(); a.dayTo = 1; a.pathTo = 1; a.tailTo = 1;
          await gatherAndLetIn('fc.gather', (at) => a.gatherLight(at));
          await x.say('fc.carry');
          await x.pause(2500);
          await takeUpAgain('fc.pickup');
          await x.say('fc.day');
          await x.pause(3000);
          for (const id of ['br.field.part', 'br.field.path', 'br.field.tailwind', 'br.field.weight', 'br.field.top']) x.stop(id, 6);
          a.show(false, 6);
          await x.pause(2000);
        },
      }],
    },
  ];

  // ---------------------------------------------------------------- kindness: blooming
  const kindness: Stage[] = [
    {
      id: 'bloom', title: 'Kindness · Flowers open as your arms do',
      beats: [{
        do: async () => {
          world(); eyesOpenWorld(); a.dayTo = 1;
          x.cue('br.field.bloom');
          a.onBloom = (fx, d) => x.control('br.field.bloom', 'at', { x: fx, d });
          await x.say('fk.look');
          a.bloomTo = 0.06; // one flower at your feet, then the next
          await x.pause(2500);
          let reach = 0;
          const apply = (k: number, hands: Pt[]) => { reach = Math.max(reach, k); a.hands = hands; a.bloomTo = Math.max(a.bloomTo, 0.08 + 0.92 * reach); };
          if (x.canSee) x.gestures?.follow('arms', armsFollower(apply));
          else timer(14000, (k) => apply(k, []));
          await x.say('fk.bloom');
          await x.pause(8000);
          a.bloomTo = Math.max(a.bloomTo, 0.7); // the dandelions are among them, whatever your arms did
          await x.say('fk.dand');
          await x.pause(3000);
        },
      }],
    },
    {
      id: 'seeds', title: 'Kindness · The dandelions, blown',
      beats: [{
        do: async () => {
          world(); eyesOpenWorld(); a.dayTo = 1; a.bloomTo = Math.max(a.bloomTo, 0.7);
          x.gestures?.follow('arms', null);
          await x.say('fk.blow');
          await listenForBlow();
          if (!x.alive) return;
          a.blow();
          x.cue('br.field.seeds');
          a.windTo = 0.55; a.tailTo = 0.6;
          await x.pause(1500);
          await x.say('fk.seeds');
          await x.pause(4000);
          a.bloomTo = 1; // and where they go, more flowers
          await x.say('fk.land');
          await x.pause(4000);
          await x.say('fk.looks');
          await x.pause(4000);
        },
      }],
    },
    {
      id: 'gather', title: 'Kindness · A few seeds back, let in, and on',
      beats: [{
        do: async () => {
          world(); eyesOpenWorld(); a.dayTo = 1; a.bloomTo = 1;
          await gatherAndLetIn('fk.gather', (at) => a.settleSeeds(at));
          await x.say('fk.self');
          await x.pause(3000);
          await takeUpAgain('fk.pickup');
          await x.say('s3.g.3.kindness');
          await x.pause(3000);
          for (const id of ['br.field.bloom', 'br.field.weight', 'br.field.top']) x.stop(id, 6);
          a.show(false, 6);
          await x.pause(2000);
        },
      }],
    },
  ];

  return [...shared, ...(word === 'kindness' ? kindness : courage)];
}

export interface FieldDeps { tracker: PoseTracker; handle: RunHandle; gestures: GestureSession }

/** Stage ids of the field, in order, for Skip. */
export function fieldStageIds(tracker: PoseTracker): string[] {
  return field(new BranchCtx({ aborted: true }), tracker).map((s) => s.id);
}

/** Play the field from one of its stages (default: its first). Resolves when it ends (or is aborted). */
export async function runField(deps: FieldDeps, from?: string): Promise<'done' | 'aborted'> {
  const { tracker, handle } = deps;
  state.scene = 2; state.phase = 'field';
  tracker.breathSource = 'head'; // the breath out (courage) is read from the head, as in the opening breathing
  tracker.handsEnabled = true;
  tracker.faceAlways = true;
  followHead(tracker);
  stageFx.videoTarget = 0; stageFx.tauMs = 2500; // eyes closed at first
  const x = new BranchCtx(handle);
  x.gestures = deps.gestures;
  const stages = field(x, tracker);
  let i = from ? Math.max(0, stages.findIndex((s) => s.id === from)) : 0;
  try {
    for (; i < stages.length; i++) {
      if (handle.aborted) return 'aborted';
      state.part = `F:${stages[i].id}`;
      // (27 Nov) as in the script: eyes closed from the door to the top of the hill (where they open on the view)
      setEyesClosed(['arrive', 'hill', 'top'].includes(stages[i].id));
      state.beat = stages[i].title;
      await runTimeline(stages[i].beats, handle);
    }
    return handle.aborted ? 'aborted' : 'done';
  } finally {
    deps.gestures.set(null);
    for (const f of ['arms', 'breath']) deps.gestures.follow(f, null);
    x.dispose();
  }
}
