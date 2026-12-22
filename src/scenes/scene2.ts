import { hideHint, showHint } from '../captions';
import { setEyesClosed } from '../eyesClosed';
import { guideUnless } from '../branches/handGuide';
import { runTimeline, sleep, type Beat, type RunHandle } from '../engine/timeline';
import { speak, setVoiceCrisp } from '../speech';
import { state } from '../state';
import { stageFx } from '../stagefx';
import type { PoseTracker } from '../tracking/pose';
import type { EffectLayer } from './effectLayer';
import { cue, ensure, getEngine, stopCue } from '../audio/spatial';
import { setEffectWorld } from '../audio/spatialEffects';
import { routeOf } from '../route';
import type { GestureSession } from '../branches/gestures/session';
import { theLake } from '../branches/visuals/lake';

// Timings (ms). The session must never block: hint at 25s, gentle fixed intensity / auto path at 45s.
const HINT_AFTER = 25000;
const PROCEED_AFTER = 45000;
const RELEASE_TIMEOUT = 30000;

export type Scene2Part = 'D' | 'E' | 'F' | 'F2' | 'G';
export const SCENE2_PARTS: Scene2Part[] = ['D', 'E', 'F', 'F2', 'G'];

export interface Scene2Deps { tracker: PoseTracker; layer: EffectLayer; handle: RunHandle; gestures?: GestureSession }

/** Builds the beats for Scene 2 starting at `from` (so parts can be skipped to directly). */
export function buildScene2({ tracker, layer, handle, gestures }: Scene2Deps, from: Scene2Part = 'D'): Beat[] {
  const word = state.word;
  // the cave words have Parts D to G at the underground lake: its water, its sound, and the cave's own lines
  const inCave = routeOf(word) === 'cave';
  setEffectWorld(inCave ? 'cave' : 'field');
  if (inCave) { theLake.show(true); gestures?.scene('lake', theLake); ensure('br.lake.water'); }
  const s = tracker.signals;
  const alive = () => !handle.aborted;
  let triggered = false;
  // Acceptance has its own gesture: arms low and open, palms forward, making room (no effortful reaching up).
  // The other words raise both hands.
  const open = word === 'acceptance';
  const check = () => (triggered ||= open ? s.armsOpenLow : s.bothHandsRaised);

  // ---------------------------------------------------------------- D: lead-in (dark)
  const D: Beat[] = [{
    label: 'D lead-in (dark)',
    do: async () => {
      state.part = '2D';
      setVoiceCrisp(!inCave); // (28 Nov) still eyes closed on the field: the clearer voice
      setEyesClosed(true); // (27 Nov) still eyes closed, as since the door
      tracker.handsEnabled = false; // eyes closed: nothing hand-driven is read
      stageFx.videoTarget = 0; stageFx.tauMs = 400;
      await sleep(1200, handle);
      if (!alive()) return;
      // "Here's what's true, even now..." (the script's lead-in to the word); from here the wind eases to half (26 Nov)
      getEngine()?.rampParam('windIntensity', 0.5, 12);
      await speak(inCave ? 's3.d.intro1.cave' : 's3.d.intro1');
      await sleep(1500, handle);
      if (!alive()) return;
      await speak('s3.d.intro2');
      await sleep(2000, handle);
      if (!alive()) return;
      await speak(`s3.d.${word}`);
      await sleep(1100, handle);
      if (!alive()) return;
      layer.audio.riseTone();
      await speak(inCave ? 's3.d.open.cave' : 's3.d.open');
      await sleep(1800, handle);
    },
  }];

  // ---------------------------------------------------------------- E: eyes open, raise both hands
  const E: Beat[] = [
    {
      label: 'E: eyes open',
      do: async () => {
        state.part = '2E';
        tracker.handsEnabled = true;
        stageFx.videoTarget = 0.55; stageFx.tauMs = 2600; // webcam fades back in
        setEyesClosed(false); setVoiceCrisp(false); // (27 Nov) the eyes-closed screen lifts as the eyes are asked open: effects follow
        await speak('s3.e.open');
        await sleep(1600, handle);
        // (26 Nov: "Raise your hands" was cut; the effect starts by itself and Part F's line asks for the arms)
        triggered = true;
      },
    },
  ];
  void check;

  // ---------------------------------------------------------------- F: the effect
  const F: Beat[] = [
    {
      label: 'F: trigger',
      do: () => {
        state.part = '2F';
        tracker.handsEnabled = true;
        setEyesClosed(false); setVoiceCrisp(false);
        stageFx.videoTarget = 0.55; stageFx.tauMs = 800;
        hideHint();
        if (!layer.active) {
          layer.start(word, !triggered); // no trigger -> gentle fixed intensity, never blocks
          layer.audio.swell();
          layer.audio.endTone(5);
        }
      },
    },
    { wait: 1600 },
    {
      label: `F: ${word}`,
      do: async () => {
        if (word === 'courage') cue('br.field.tailwind'); // (26 Nov) the wind sweeps round you as the calm takes hold
        // (27 Nov) and if the pocket stays small, a dotted outline of two hands holding it, opening wider
        guideUnless('pocket', () => layer.intensity >= 0.25 || state.part !== '2F', alive);
        // If the arms stay narrow for a while, nudge (so it is clear the effect is yours to shape)
        void (async () => {
          await sleep(9000, handle);
          if (alive() && state.part === '2F' && layer.intensity < 0.25) {
            showHint(open ? 'Breathe out, and let your arms open a little wider' : 'Slowly open your arms wider');
            await sleep(6000, handle);
            hideHint();
          }
        })();
        await speak(`s3.f.${word}`);
      },
    },
    // (26 Nov) time with the pocket of air before moving on (longer for courage, whose line asks for the most)
    { label: 'F: hold', wait: word === 'courage' ? 9000 : 3500 },
  ];

  // ---------------------------------------------------------------- F2: Taking It In
  let autoPinch = false;
  let autoChest = false;
  let pinchSeen = false;
  let chestSeen = false;
  let chestArmed = false; // only counts after the chest instruction has been spoken
  const pinchLatch = () => (pinchSeen ||= s.bothPinched);
  const chestLatch = () => (chestSeen ||= chestArmed && s.fingertipsAtChest);

  /** Polls a gesture in the background so it is not missed while a line is still being spoken. */
  const watch = (poll: () => boolean, done: () => boolean) => {
    void (async () => { while (alive() && !done()) { poll(); await sleep(50, handle); } })();
  };

  const F2: Beat[] = [
    // Beat 1: pinch
    {
      label: 'F2 · 1 pinch: instruction',
      do: async () => {
        state.part = '2F2';
        setEyesClosed(false);
        tracker.handsEnabled = true;
        tracker.resetGestures(); // a hand shape held during Part F must not count as an instant pinch here
        stageFx.videoTarget = 0.55; stageFx.tauMs = 800;
        if (!layer.active) layer.start(word, true); // (reached by skipping) keep an effect running
        layer.gather.mode = 'live';
        layer.setDim(word === 'courage' ? 0.85 : 0.55, 2000); // the surrounding effect's sound calms
        // (26 Nov) after the pocket of air, the wind is only very faint
        if (word === 'courage') getEngine()?.rampParam('windIntensity', 0.12, 4);
        layer.setHide(1, 1500); // and its picture (wind lines, bubble, flowers...) goes, so only the gathering light is seen
        watch(pinchLatch, () => pinchSeen); // a pinch made while the instruction is still playing counts
        guideUnless('pinch', () => pinchSeen || autoPinch, alive); // (27 Nov) the hands' shape, after 10 s
        await speak('s3.f2.a');
      },
    },
    { label: 'F2 · 1 pinch: waiting for both pinches', waitFor: pinchLatch, timeout: HINT_AFTER, onTimeout: () => void speak('s3.f2.hint1') },
    { label: 'F2 · 1 pinch: waiting (hint spoken)', waitFor: pinchLatch, timeout: PROCEED_AFTER - HINT_AFTER, onTimeout: () => { autoPinch = true; } },
    {
      label: 'F2 · 1 pinch: gathering',
      do: async () => {
        if (autoPinch) {
          layer.gather.mode = 'auto'; // no pinch found: gather anyway
          await speak('s3.f2.timeout1');
        }
        if (!alive()) return;
        await speak(`s3.f2.word.${word}`);
        await sleep(1400, handle);
        if (!alive()) return;
        await speak('s3.f2.b');
        await sleep(2200, handle);
      },
    },
    // Beat 2: chest
    {
      label: 'F2 · 2 chest: instruction',
      do: async () => {
        watch(chestLatch, () => chestSeen);
        guideUnless('chest', () => chestSeen || autoChest || state.part !== '2F2', alive); // (27 Nov)
        await speak('s3.f2.chest');
        await sleep(600, handle);
        chestArmed = true;
      },
    },
    { label: 'F2 · 2 chest: waiting for fingertips at the chest', waitFor: chestLatch, timeout: HINT_AFTER, onTimeout: () => void speak('s3.f2.hint2') },
    { label: 'F2 · 2 chest: waiting (hint spoken)', waitFor: chestLatch, timeout: PROCEED_AFTER - HINT_AFTER, onTimeout: () => { autoChest = true; } },
    // Beat 3: contact, "Let it in"
    {
      label: 'F2 · 3 contact: let it in',
      do: async () => {
        if (autoChest) await speak('s3.f2.timeout2');
        if (!alive()) return;
        layer.gather.contactAt(layer.toScreen(s.chestPoint)); // the orbs sink into the chest's centre (on screen), a ring spreads from there
        layer.setDim(0.25, 2500);
        layer.audio.contactTone(true); // (26 Nov) one gentle chime as the ripple starts
        await sleep(1200, handle);
        if (!alive()) return;
        await speak('s3.f2.letin');
        await sleep(1500, handle);
      },
    },
  ];

  // ---------------------------------------------------------------- G: return
  const G: Beat[] = [
    {
      label: 'G: return',
      do: async () => {
        state.part = '2G';
        setEyesClosed(false);
        hideHint();
        tracker.handsEnabled = true;
        stageFx.videoTarget = 0.55;
        layer.gather.mode = 'off';
        layer.setDim(0, 2500);
        layer.setHide(0, 2500); // the effect returns, so lowering your hands visibly lets it go
        if (!layer.active) layer.start(word, true);
        layer.beginRelease();
        stopCue('br.body.heart', 6);
        stopCue('br.field.bloom', 8);
        await speak(open ? 's3.g.1.acceptance' : 's3.g.1');
        await sleep(2000, handle);
        if (!alive()) return;
        await speak(`s3.g.2.${word}`);
        await sleep(1200, handle);
        if (!alive()) return;
        await speak('s3.g.look'); // "And look: what went in, stayed."
        await sleep(900, handle);
        if (!alive()) return;
        layer.audio.whooshReverse();
        await speak(`s3.g.3.${word}`);
      },
    },
    { label: open ? 'G: waiting for arms to come in' : 'G: waiting for hands to lower', waitFor: () => layer.faded, timeout: RELEASE_TIMEOUT, onTimeout: () => layer.forceTimedFade() },
    { label: 'G: fading out', waitFor: () => layer.faded, timeout: 12000 },
    { label: 'scene 2 done', do: () => { state.phase = 'done'; state.part = 'end'; } },
  ];

  // ---------------------------------------------------------------- kindness in the field (26 Nov): E, F and F2 are its own
  // Your hand on your heart; a glass flower opens there; then you spread your hand and flowers follow it, until they
  // open all around you. (A dandelion seed drifts past now and then.)
  const handOnChest = (): boolean => {
    if (s.fingertipsAtChest) return true;
    const AR = 1.6, c = s.chestPoint;
    for (const d of [tracker.fingers.left, tracker.fingers.right]) if (d && Math.hypot((d.palm.x - c.x) * AR, d.palm.y - c.y) < 0.16) return true;
    return false;
  };
  let chestSince: number | null = null, onChest = false;
  const chestHeld = () => {
    if (onChest) return true;
    if (handOnChest()) { chestSince ??= performance.now(); if (performance.now() - chestSince > 700) onChest = true; } else chestSince = null;
    return onChest;
  };
  const kind = () => layer.current as unknown as { heart(p: { x: number; y: number }, palm?: { x: number; y: number } | null): void; follow: boolean; all(): boolean } | null;
  const KIND: Beat[] = [
    {
      label: 'Kindness: hand on your heart',
      do: async () => {
        state.part = '2E';
        tracker.handsEnabled = true;
        stageFx.videoTarget = 0.55; stageFx.tauMs = 2600;
        setEyesClosed(false); setVoiceCrisp(false); // (27 Nov) the eyes-closed screen lifts as the eyes are asked open: effects follow
        await speak('s3.e.open');
        await sleep(1600, handle);
        if (!alive()) return;
        if (!layer.active) { layer.start('kindness', false); layer.audio.swell(); }
        cue('br.body.heart', { approach: 14, gentle: true }); // a heartbeat, far off, coming slowly towards you until it beats at your chest
        cue('br.field.bloom'); // a soft warm chord, and a bell wherever a flower opens
        guideUnless('heart', () => state.part !== '2E', alive); // (27 Nov) a hand on the chest, shown after 10 s
        await speak('kind.chest');
      },
    },
    { label: 'Kindness: waiting for the hand on the chest', waitFor: chestHeld, timeout: HINT_AFTER, onTimeout: () => void speak('kind.chest.h') },
    { label: 'Kindness: waiting (hint spoken)', waitFor: chestHeld, timeout: PROCEED_AFTER - HINT_AFTER },
    {
      label: 'Kindness: a flower over your heart',
      do: async () => {
        state.part = '2F';
        // (28 Nov) it opens over the palm on your chest, and settles onto the chest as the hand moves away
        const c = s.chestPoint, AR = 1.6;
        const palm = [tracker.fingers.left, tracker.fingers.right].filter((d) => !!d).map((d) => d!.palm)
          .sort((a, b) => Math.hypot((a.x - c.x) * AR, a.y - c.y) - Math.hypot((b.x - c.x) * AR, b.y - c.y))[0];
        kind()?.heart(layer.toScreen(c), palm && Math.hypot((palm.x - c.x) * AR, palm.y - c.y) < 0.2 ? layer.toScreen(palm) : null);
        layer.audio.contactTone();
        await speak('kind.bloom');
        await sleep(2000, handle);
      },
    },
    {
      label: 'Kindness: spreading the flowers',
      do: async () => {
        const k = kind();
        if (k) k.follow = true;
        await speak('kind.spread');
        await sleep(12000, handle); // time to move the hand about
        if (!alive()) return;
        // (28 Nov) only if your hands are still up: once they are dropped, no burst of flowers (and no line about it)
        if (kind()?.all()) {
          await speak('kind.around');
          await sleep(2500, handle);
        }
        if (!alive()) return;
        await speak('kind.looks');
        await sleep(3000, handle);
        const k2 = kind(); if (k2) k2.follow = false;
      },
    },
  ];

  const sections: Record<Scene2Part, Beat[]> = word === 'kindness'
    ? { D, E: KIND, F: [], F2: [], G }
    : { D, E, F, F2, G };
  return SCENE2_PARTS.slice(SCENE2_PARTS.indexOf(from)).flatMap((p) => sections[p]);
}

export function runScene2(deps: Scene2Deps, from: Scene2Part = 'D'): Promise<void> {
  state.scene = 2;
  state.phase = 'effect';
  return runTimeline(buildScene2(deps, from), deps.handle);
}
