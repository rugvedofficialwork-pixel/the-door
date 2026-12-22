/**
 * The cave route (acceptance, calm): what lies behind the door for the two inward words.
 *
 *   The mouth of the cave and the lantern, imagined in your hand (eyes closed since the door); walking in; the echo
 *   chamber (two thoughts echoing off the walls, then your own voice, live); the lantern goes out and you stay in the
 *   dark (the trial, with music under it).
 *   The lake (25 Nov): walking on into shallow water; eyes open and a snap lights a flame on your fingertip; a vast
 *   dark lake under the liquid-glass filter; a drop is a thought and you are the water; the choice. Then:
 *     acceptance: the drops keep falling and you let them; at peace, you blow the flame out and let it be dark; the
 *                 cave lights up by itself and its lights make a path to one side; turn, hear the day, follow it out.
 *     calm:       your hand in the rippling water; slow breaths still it, and your calm spreads across the lake; then
 *                 you feel the flow underneath, against your palm, all one way; follow it, and the day appears.
 *   Then Stage 4 (scene3.ts, the cave's own lines). 'after' is empty now (the old way back through the ring is gone).
 *
 * Sound map: cues.json ("br.cave.*", "br.lake.*", "br.flame.*"). Gestures: gestures/cave.ts, gestures/lake.ts.
 */
import { setEyesClosed, setSpeakNow } from '../eyesClosed';
import { CONFIG } from '../config';
import { setSurround, SURROUND_UNDER_VOICE } from '../audio/spatial';
import { lineClips } from '../speech';
import { state } from '../state';
import type { BranchCtx, Stage } from './common';
import { stayStill, turnToLight, type Wall } from './gestures/cave';
import { flameOnFinger, palmInWater, snapFingers } from './gestures/lake';
import { CaveLights, FlowLines, liquid } from './visuals/lakeFx';
import { stageFx } from '../stagefx';
import { Flame, warmFlame } from './visuals/flame';
import { theLake } from './visuals/lake';
import { Ripples } from './visuals/ripples';
import { LIVE_WALLS } from '../spatial-engine/src/cues/branches';

const K = CONFIG.branches.cave;

/** The returns of each example thought when no reach is seen: left, far right, far ahead (then other walls). */
const WALLS_1: Wall[] = [
  { az: -60, el: 5, dist: 8, db: -10, delay: 0.45 },
  { az: 70, el: 0, dist: 14, db: -16, delay: 1.1, lp: 3000 },
  { az: 10, el: 10, dist: 22, db: -24, delay: 1.9, lp: 1500 },
];
const WALLS_2: Wall[] = [
  { az: 45, el: 5, dist: 8, db: -10, delay: 0.45 },
  { az: -70, el: 0, dist: 14, db: -16, delay: 1.1, lp: 3000 },
  { az: -20, el: 10, dist: 22, db: -24, delay: 1.9, lp: 1500 },
];
export type CaveHalf = 'before' | 'after';

export function cave(x: BranchCtx, half: CaveHalf): Stage[] {
  const h = x.hooks;
  const offs: (() => void)[] = [];
  const ripples = new Ripples(); // the echoes, for the people watching
  /** Ripples for a set of returns: each wall at its own delay, fainter the quieter it is. */
  const rippleWalls = (walls: { az: number; el: number; dist: number; db: number; delay: number }[], extraDelayMs = 0, scale = 1) => {
    for (const w of walls) ripples.add(w.az, w.el, scale * Math.pow(10, (w.db + 4) / 20), extraDelayMs + w.delay * 1000, w.dist);
  };
  /** Echo a line off the walls; waits for it to fade. */
  const echo = async (line: string, walls: Wall[], ripple = true) => {
    const bufs = await lineClips(line);
    const run = x.cue('br.cave.echo', { buffers: bufs, walls });
    if (ripple) rippleWalls(walls);
    await x.afterLayer(run);
  };
  /** A thought, spoken, and echoed back off its walls (no gesture: the script asks for none here). */
  const thought = async (line: string, walls: Wall[]) => {
    if (!x.alive) return;
    await x.pause(500);
    await x.say(line);
    await echo(line, walls);
  };
  /**
   * The live echo: your own voice, from the microphone, comes back from the far walls for a short while (K.live.sec).
   * The microphone is asked for as the narrator invites you; without one (or ?mic=0) the story simply goes on.
   */
  const liveEcho = async () => {
    if (!K.live.on || new URLSearchParams(location.search).get('mic') === '0' || !navigator.mediaDevices?.getUserMedia) return;
    const asking = navigator.mediaDevices
      .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .catch(() => null);
    await x.say('br.cave.live.1');
    const stream = await asking;
    if (!stream) return;
    if (x.alive) {
      // each time you start speaking, ripples from the four walls, coming back again fainter (the feedback)
      x.cue('br.cave.live', {
        stream,
        onSpeak: () => { for (let k = 0; k < 3; k++) rippleWalls(LIVE_WALLS.map((w) => ({ ...w, delay: w.delay * (k + 1) })), 0, Math.pow(0.45, k)); },
      });
      setSpeakNow(true); // (27 Nov) "Speak now", with an open mouth, while the cave listens
      try { await x.pause(K.live.sec * 1000); } finally { setSpeakNow(false); }
      x.stop('br.cave.live', 1);
      await x.pause(4500); // the last returns ring out
    }
    stream.getTracks().forEach((t) => t.stop());
    if (x.alive) await x.say('br.cave.live.2');
  };
  /** The lake, as scenery and sound (also when a part is skipped to). */
  const lakeOn = () => {
    theLake.show(true);
    x.gestures?.scene('lake', theLake);
    if (!x.eng?.runningCues().includes('br.lake.water')) x.cue('br.lake.water');
  };

  const before: Stage[] = [
    {
      id: 'mouth', title: 'The cave · The mouth of the cave',
      beats: [{
        do: async () => {
          x.space('cave.outside', 2);
          x.voiceWet(0.06, 1);
          x.gestures?.scene('ripples', ripples);
          x.cue('br.cave.outside');
          x.cue('br.cave.wind'); // a gentle wind in front, from the cave's mouth
          // through the door: only the surround for 10 s, then the narration, with the surround a little lower
          await x.pause(10000);
          setSurround(SURROUND_UNDER_VOICE, 3);
          await x.say('br.cave.s2.a');
          // the lantern, imagined in your hand (eyes closed since the door: it is heard, not seen)
          x.cue('br.cave.lantern');
          await x.say('br.cave.s2.b');
          await x.say('br.cave.g.lantern'); // "Imagine holding it in your hand as you go on."
          await x.pause(2500);
          await x.say('br.cave.s2.c'); // "Walk in."
          // walking: steps with late replies; the day behind you narrows and dulls
          x.space('cave.passage', 6);
          let walking = true;
          void (async () => {
            for (let i = 0; walking && x.alive; i++) {
              x.cue('br.cave.step', { i });
              x.control('br.cave.outside', 'in', Math.min(1, i / 12));
              if (i === 4) x.stop('br.cave.wind', 8); // the mouth's wind falls behind as you go in
              await x.pause(780);
            }
          })();
          await x.beat();
          x.cue('br.cave.drips');
          await x.say('br.cave.s2.d'); // the day behind fading away behind you as the drips begin
          await x.say('br.cave.s2.e');
          await x.pause(3000);
          walking = false;
        },
      }],
    },
    {
      id: 'echoes', title: 'The cave · The echo chamber',
      beats: [{
        do: async () => {
          x.space('cave.chamber', 5);
          x.stop('br.cave.outside', 8);
          // (the chamber's low 'air' was taken out on 26 Nov: it read as a roar)
          x.voiceWet(0.1, 3);
          await x.say('br.cave.a.1');
          await x.say('br.cave.a.2');
          await x.say('br.cave.a.3');
          await thought('br.cave.echo1', WALLS_1);
        },
      }],
    },
    {
      id: 'listening', title: 'The cave · Listening to them go',
      beats: [{
        do: async () => {
          await x.say('br.cave.b.1');
          await x.beat();
          await x.say('br.cave.b.3');
          await thought('br.cave.echo2', WALLS_2);
          await liveEcho(); // and now your own voice, live, into the dark
          await x.say('br.cave.b.5');
          await x.pause(5000); // (a 5 s pause after it: 26 Nov)
        },
      }],
    },
    {
      id: 'dark', title: 'The cave · The lantern goes out',
      beats: [{
        do: async () => {
          await x.say('br.cave.c.1'); // "Soon your lantern flickers."
          // the flame gutters and dies, heard clearly between the two lines (26 Nov: it was lost under the fire and the voice)
          await x.pause(500);
          x.cue('br.cave.out');
          await x.pause(2200);
          await x.say('br.cave.c.2'); // "And goes out."
          x.stop('br.cave.lantern', 0.5);
          x.gestures?.follow('lantern', null); // (the lantern is only imagined now: nothing on screen to put out)
          await x.pause(4000); // near silence
          await x.say('br.cave.c.3');
          await x.say('br.cave.c.4');
          // stillness in the dark: the drips come closer and clearer; the walls seem nearer
          let near = false;
          offs.push(h.onChange('stillness', (v) => {
            x.control('br.cave.drips', 'stillness', v);
            if (v > 0.5 && !near) { near = true; x.space('cave.near', 6); }
          }));
          await x.say('br.cave.g.still');
          x.cue('br.cave.music'); // dark, slow, celestial music under the dark (fades at the ring)
          if (x.canSee) x.live(stayStill(x)); else void h.drive('stillness', 1, 30, x.handle);
          await x.say('br.cave.c.5');
          await x.beat();
          await x.say('br.cave.c.6');
          await x.pause(8000); // (...long pause...)
          await x.say('br.cave.c.7');
          await x.pause(4000);
          x.live(null);
          offs.forEach((f) => f());
        },
      }],
    },
  ];

  // ---------------------------------------------------------------- the lake (25 Nov): replaces the ring, Parts D to G and the way back
  let fingerFlame: Flame | null = null;
  /** The flame on your fingertip (lit by the snap). */
  const lightFinger = (at?: { x: number; y: number }): Flame => {
    if (!fingerFlame) { fingerFlame = new Flame(); if (at) fingerFlame.place(at.x, at.y); x.gestures?.scene('flame', fingerFlame); x.gestures?.follow('lantern', flameOnFinger(x, fingerFlame)); }
    return fingerFlame;
  };
  /** The lake on screen and heard, with the liquid-glass filter over the picture (also when a stage is skipped to). */
  const lakeUp = (ripple = 0.6) => {
    theLake.horizon = 0.55;
    theLake.shade = 0; // (the dark veil is only for the cave lighting up)
    theLake.dripping = false;
    lakeOn();
    // the flame stays in front of the water (drawn after it)
    if (fingerFlame) { x.gestures?.scene('flame', null); x.gestures?.scene('flame', fingerFlame); }
    liquid.set(0.85, ripple);
  };
  /**
   * (26 Nov) Seeing the blow on your face (MediaPipe's face model): the lips rounded and pushed forward (its "pucker"
   * and "funnel" shapes), or the mouth narrowing (the corners drawing in, from the face's own points), coming on with
   * a sudden jerk compared with a moment before, held for a tenth of a second; puffed cheeks count towards it.
   */
  const lipWatch = () => {
    let avgRound = 0, avgWidth = 0, seenSince: number | null = null, n = 0, last = 0;
    const read = () => {
      const f = x.gestures?.face, lm = x.gestures?.faceLms;
      if (!f) return null;
      const round = Math.max(f.pucker, f.all.mouthFunnel ?? 0) + 0.3 * (f.all.cheekPuff ?? 0);
      // the mouth's width against the face's (corners 61, 291; cheeks 234, 454)
      const width = lm ? Math.hypot(lm[61].x - lm[291].x, lm[61].y - lm[291].y) / (Math.hypot(lm[234].x - lm[454].x, lm[234].y - lm[454].y) || 1) : 0;
      return { round, width };
    };
    return {
      /** True once a blow is seen. */
      step(): boolean {
        const r = read();
        if (!r) return false;
        const now = performance.now(), dt = last ? Math.min(200, now - last) : 40; last = now;
        if (n++ < 5) { avgRound = r.round; avgWidth = r.width; return false; } // learn the face at rest first
        const jerk = r.round - avgRound > 0.28 || (avgWidth > 0 && r.width < avgWidth * 0.84);
        const shaped = r.round > 0.45 || (avgWidth > 0 && r.width < avgWidth * 0.8);
        // the resting face is learned slowly, so a quick change stands out against it
        const k = 1 - Math.exp(-dt / 1500);
        avgRound += (r.round - avgRound) * k; avgWidth += (r.width - avgWidth) * k;
        if (jerk && shaped) { seenSince ??= now; return now - seenSince > 100; }
        seenSince = null;
        return false;
      },
      /** The lips are rounded now (to confirm a sound as a blow). */
      rounded(): boolean { const r = read(); return !!r && r.round > 0.35; },
    };
  };
  /** Blowing out the flame: heard by the microphone (a breath on it), or seen on your lips, or after a while by itself. */
  const blowOut = async (): Promise<void> => {
    const noMic = new URLSearchParams(location.search).get('mic') === '0' || !navigator.mediaDevices?.getUserMedia;
    let stream: MediaStream | null = null;
    if (!noMic) stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).catch(() => null);
    const eng = x.eng;
    if (stream && eng) {
      const src = new MediaStreamAudioSourceNode(eng.ctx as AudioContext, { mediaStream: stream });
      const lp = new BiquadFilterNode(eng.ctx, { type: 'lowpass', frequency: 1200 });
      const an = new AnalyserNode(eng.ctx, { fftSize: 1024 });
      src.connect(lp).connect(an);
      const buf = new Float32Array(an.fftSize);
      const t0 = performance.now();
      let loudSince: number | null = null;
      const lips = lipWatch();
      // a blow: a loud, low rush on the microphone with the lips rounded for it (either alone, if clear enough)
      while (x.alive && performance.now() - t0 < K.blow.maxMs) {
        an.getFloatTimeDomainData(buf);
        let s = 0; for (const v of buf) s += v * v;
        const rms = Math.sqrt(s / buf.length);
        const lip = lips.step();
        if (rms > K.blow.rms) loudSince ??= performance.now(); else loudSince = null;
        const loudMs = loudSince === null ? 0 : performance.now() - loudSince;
        if (loudMs > 120 && lips.rounded()) break; // heard and seen together: at once
        if (loudMs > 300) break; // heard clearly
        if (lip) break; // seen clearly: the lips rounded and pushed out with a sudden jerk
        await x.pause(40);
      }
      src.disconnect();
      stream.getTracks().forEach((tr) => tr.stop());
    } else {
      // no microphone: the face alone, or after a while it goes out by itself
      const lips = lipWatch(), t0 = performance.now();
      while (x.alive && performance.now() - t0 < K.blow.noMicMs * 2.5) { if (lips.step()) break; await x.pause(40); }
    }
    if (!x.alive) return;
    x.cue('br.flame.blow');
    x.cue('br.cave.out');
    x.stop('br.cave.lantern', 1.2);
    setTimeout(() => { fingerFlame?.gutter(); x.gestures?.follow('lantern', null); }, 500);
  };
  /** Out towards the day: the daylight (already placed), then the cave fades and the outdoor air opens; steps out. */
  /**
   * (27 Nov) leaveAtMs: when, into the line, it says to let the cave fall behind you. From that moment everything you
   * see fades away (the lights or the flow, the water, the filter), slowly, while the line goes on.
   */
  const walkOut = async (side: -1 | 1, line: string, leaveAtMs: number, onLeave: () => void) => {
    x.control('br.cave.daylight', 'found');
    const leave = () => { if (!x.alive) return; onLeave(); liquid.set(0); theLake.show(false); };
    const timer = window.setTimeout(leave, leaveAtMs);
    await x.say(line);
    clearTimeout(timer); leave();
    for (const id of ['br.cave.drips', 'br.cave.air', 'br.lake.water', 'br.lake.flow', 'br.cave.glowtones', 'br.cave.daylight', 'br.cave.lantern']) x.stop(id, 7);
    x.space('cave.outside', 8);
    x.cue('br.cave.return', { az: K.turn.az * side });
    for (let i = 0; i < 8 && x.alive; i++) { x.cue('br.lake.wade', { i: i + 40, wet: Math.max(0, 1 - i / 4) }); await x.pause(800); }
    fingerFlame?.gutter();
    x.gestures?.follow('lantern', null);
    await x.pause(3000);
  };

  const lake: Stage[] = [
    {
      id: 'lake', title: 'The lake · Into the water',
      beats: [{
        do: async () => {
          x.stop('br.cave.music', 8);
          x.space('cave.passage', 4);
          // walking on: rock, then shallow water underfoot
          let walking = true, i = 0;
          let wet = 0;
          void (async () => {
            for (; walking && x.alive; i++) { x.cue('br.lake.wade', { i, wet }); await x.pause(900); }
          })();
          await x.say('lake.walk');
          await x.pause(1500);
          wet = 0.5;
          await x.say('lake.wet');
          wet = 1;
          await x.pause(1000);
          x.cue('br.lake.water');
          x.control('br.lake.water', 'churn', 0.15);
          await x.say('lake.water');
          walking = false;
          warmFlame(); // (28 Nov) ready before the snap, so lighting it does not stall
          await x.pause(1500);
        },
      }],
    },
    {
      // (28 Nov) the snap is its own part, so it can be jumped to directly
      id: 'snap', title: 'The lake · The snap, the flame, the lake',
      beats: [{
        do: async () => {
          warmFlame();
          if (!x.eng?.runningCues().includes('br.lake.water')) { x.space('cave.passage', 2); x.cue('br.lake.water'); x.control('br.lake.water', 'churn', 0.15); }
          // the snap: eyes open, a hand up, snap, and a flame on the fingertip
          // (28 Nov) the snap is watched for from the moment "Open your eyes... snap your fingers" begins
          const g = snapFingers(x);
          // (28 Nov) the flame lights the instant the snap is seen, even while the line is still being spoken
          let lit: Flame | null = null;
          const light = (at: { x: number; y: number }): Flame => {
            if (lit) return lit;
            x.cue('br.flame.light');
            lit = lightFinger(at); // it catches on the fingertip that snapped
            if (!x.canSee) lit.moveTo(0.5, 0.5);
            x.cue('br.cave.lantern');
            return lit;
          };
          let early: { x: number; y: number } | undefined;
          void g.done.then((p) => { if (!x.alive) return; early = p; light(p); if (x.gestures?.current === g.moment) x.live(null); });
          x.live(g.moment);
          await x.eyes('lake.snap', false, () => early !== undefined);
          const litAt = early ?? await x.ask(g.moment, g.done, { hint: 'lake.snap.h', hintAfterMs: 6000, guide: 'snap', moveOnMs: K.snap.moveOnMs, noCameraMs: 1500, onMoveOn: () => ({ x: 0.5, y: 0.6 }) });
          if (!x.alive) return;
          light(litAt ?? { x: 0.5, y: 0.6 });
          await x.pause(800);
          await x.say('lake.flame');
          await x.pause(1000);
          // the lake, in its light; the liquid-glass filter over everything
          x.space('cave.lake', 5);
          x.voiceWet(0.12, 3);
          lakeUp(0.55);
          await x.say('lake.see');
          await x.pause(1500);
          await x.say('lake.look');
          await x.pause(1500);
          // (26 Nov) the drop falls as it is named ("A drop falls from somewhere above"), clearly heard, close
          const firstDrop = window.setTimeout(() => { if (x.alive) theLake.drop(0.5, 0.35, true); }, 1700);
          await x.say('lake.drop');
          if (!x.alive) { clearTimeout(firstDrop); return; }
          await x.pause(3500);
          await x.say('lake.all');
          // (26 Nov) twice as many: every drop is taken in, each with its own sound
          for (const [dx, dy] of [[0.3, 0.3], [0.62, 0.45], [0.45, 0.6], [0.75, 0.28], [0.22, 0.55], [0.56, 0.22]]) { theLake.drop(dx, dy); await x.pause(1300); }
          // the realisation, with room around it
          await x.pause(4000);
          await x.say('lake.thought');
          await x.pause(4000);
          await x.say('lake.you');
          await x.pause(20000); // stillness
        },
      }],
    },
    {
      id: 'choice', title: 'The lake · The choice',
      beats: [{
        do: async () => {
          lakeUp();
          x.cue('stage3.partD.resolve'); // a rising tone
          await x.pause(1500);
          await x.say(state.word === 'calm' ? 'lake.choose.calm' : 'lake.choose.acceptance');
          await x.pause(3000);
        },
      }],
    },
  ];

  // acceptance: let it move, let it be dark, and the cave lights the way
  const acceptance: Stage[] = [
    {
      id: 'letgo', title: 'The lake · Acceptance: the drops, and the dark',
      beats: [{
        do: async () => {
          // (26 Nov) the water filter stays as it was ("Look at the water" no longer jumps it up); the drops keep
          // falling, at half the rate they did
          lakeUp(0.55);
          theLake.dripping = true;
          theLake.dripMs = [1800, 4000];
          x.control('br.lake.water', 'churn', 0.4);
          await x.say('acc.drops');
          await x.pause(2000);
          await x.say('acc.yours');
          await x.pause(2500);
          await x.say('acc.water');
          // a shorter watch: a few more drops, then they stop and the last ripples settle, and then the flame
          await x.pause(7000);
          theLake.dripping = false; theLake.dripMs = null;
          x.control('br.lake.water', 'churn', 0.15);
          await x.pause(5000);
          await x.say('acc.peace');
          await x.pause(2000);
          await x.say('acc.blow');
          await blowOut();
          await x.pause(1500);
          // the dark: the picture goes, only the water
          theLake.dripping = false;
          theLake.show(false);
          stageFx.videoTarget = 0; stageFx.tauMs = 2500;
          x.control('br.lake.water', 'churn', 0.05);
          // (27 Nov) no "Eyes closed now" here: the line is said, the dark simply comes
          await x.say('acc.dark');
          await x.pause(1500);
          await x.pause(10000);
        },
      }],
    },
    {
      id: 'glow', title: 'The lake · Acceptance: the cave lights the way',
      beats: [{
        do: async () => {
          // the cave lights up by itself
          setEyesClosed(false); // (27 Nov) the lights are to be seen: the eyes-closed screen lifts slowly as they come
          stageFx.videoTarget = 0; stageFx.tauMs = 2500;
          liquid.set(0.6, 0.25);
          theLake.show(true); theLake.dripping = false; theLake.churn = 0.05; theLake.reflect = 0.7;
          theLake.shade = 0.88; // (26 Nov) a very dark veil over the room, so the cave's lights glow clearly (you, faintly, under them)
          x.gestures?.scene('lake', theLake);
          const lights = new CaveLights();
          x.gestures?.scene('caveLights', lights);
          x.cue('br.cave.glowtones');
          await x.say('acc.glow');
          x.control('br.cave.glowtones', 'swell');
          await x.pause(2500);
          await x.say('acc.glow2');
          await x.pause(2500);
          // the path, off to one side; the day at the end of it
          const side: -1 | 1 = Math.random() < 0.5 ? -1 : 1;
          lights.path(side);
          x.cue('br.cave.pathglow', { side }); // (26 Nov) bells running out along the path, in step with its light
          await x.say('acc.path');
          const g = turnToLight(x, side);
          await x.ask(g.moment, g.done, { moveOnMs: K.turn.fallbackMs, noCameraMs: 1500, onMoveOn: () => side });
          x.cue('br.cave.daylight', { az: K.turn.az * side });
          await x.pause(2500);
          await x.say('acc.day');
          lights.brighten();
          // "Follow the lights. Let the cave fall behind you." : the lights fade as it is said
          await walkOut(side, 'acc.out', 2600, () => { lights.fade(); x.stop('br.cave.pathglow', 5); });
        },
      }],
    },
  ];

  // calm: still the water with the breath, feel the flow underneath, follow it out
  const calm: Stage[] = [
    {
      id: 'still', title: 'The lake · Calm: your hand in the water, your breath stills it',
      beats: [{
        do: async () => {
          // (26 Nov) the water no messier than it was at the lake's first sight: it is heard stirred, and settles
          lakeUp(0.55);
          theLake.dripping = false;
          let churn = 0.75;
          const VIS = 0.3; // the picture's churn is this share of the sound's
          theLake.churn = churn * VIS; x.control('br.lake.water', 'churn', churn);
          const flow = new FlowLines(Math.random() < 0.5 ? -1 : 1);
          calmFlow = flow;
          x.gestures?.scene('flow', flow);
          // (26 Nov) the flame leaves your fingertip for a top corner (away from the way the water will flow), so
          // both hands are free for the water; heard there too
          if (fingerFlame) {
            const fx = flow.side > 0 ? 0.12 : 0.88, fy = 0.2;
            x.gestures?.follow('lantern', null);
            fingerFlame.moveTo(fx, fy);
            x.control('br.cave.lantern', 'pos', { x: fx, y: 1 - fy });
          }
          await x.say('calm.hand');
          x.gestures?.follow('palm', palmInWater(flow));
          await x.pause(2000);
          await x.say('calm.breathe');
          // four slow breaths: each one stills the water (and the filter) a little more
          for (let k = 0; k < 4 && x.alive; k++) {
            await x.say('calm.in');
            await x.pause(2500);
            await x.say('calm.out');
            const to = Math.max(0.04, churn * 0.45);
            for (let s = 0; s < 20 && x.alive; s++) { churn += (to - churn) * 0.15; theLake.churn = Math.max(0.04, churn * VIS); await x.pause(150); }
            x.control('br.lake.water', 'churn', churn);
            liquid.set(0.85, Math.min(0.55, 0.15 + churn * 0.5));
            await x.pause(1500);
          }
          // (26 Nov) and as it settles, a blue glowing ripple goes out from your palm through the whole lake
          const pa = flow.palmAt ?? { x: 0.5, y: 0.8 };
          theLake.pulse(pa.x, pa.y);
          await x.pause(2500);
          theLake.churn = 0.04; theLake.reflect = 0.7; // (26 Nov) you, clearly seen through the still water
          liquid.set(0.75, 0.1);
          await x.say('calm.settle');
          await x.pause(2000);
          await x.say('calm.spread');
          await x.pause(3000);
        },
      }],
    },
    {
      id: 'flow', title: 'The lake · Calm: the flow underneath, and out',
      beats: [{
        do: async () => {
          lakeUp(0.1);
          theLake.churn = 0.04;
          const flow = calmFlow ?? new FlowLines(1);
          if (!calmFlow) { x.gestures?.scene('flow', flow); x.gestures?.follow('palm', palmInWater(flow)); }
          const side = flow.side;
          x.cue('br.lake.flow', { side });
          flow.show = 1;
          x.control('br.lake.flow', 'show', 1);
          x.control('br.lake.flow', 'hand', 1);
          await x.say('calm.feel');
          await x.pause(2500);
          await x.say('calm.always');
          await x.pause(15000);
          await x.say('calm.shows');
          await x.pause(2500);
          await x.say('calm.follow');
          const g = turnToLight(x, side);
          await x.ask(g.moment, g.done, { moveOnMs: K.turn.fallbackMs, noCameraMs: 1500, onMoveOn: () => side });
          await x.say('calm.walk');
          // walking with the water; only later the day appears ahead
          for (let i = 0; i < 10 && x.alive; i++) { x.cue('br.lake.wade', { i: i + 20, wet: 1 }); await x.pause(900); }
          x.cue('br.cave.daylight', { az: K.turn.az * side });
          await x.pause(3000);
          // "...Follow it out, and let the cave fall behind you." : the flow and the water fade as it is said
          await walkOut(side, 'calm.day', 6500, () => flow.fade());
        },
      }],
    },
  ];
  let calmFlow: FlowLines | null = null;

  if (half === 'after') return [];
  return [...before, ...lake, ...(state.word === 'calm' ? calm : acceptance)];
}
