import { cue, ensure, setSurround, SURROUND_UNDER_VOICE } from '../audio/spatial';
import { setEyesClosed } from '../eyesClosed';
import { runTimeline, sleep, type Beat, type RunHandle } from '../engine/timeline';
import { speak, setVoiceCrisp } from '../speech';
import { state } from '../state';
import { stageFx } from '../stagefx';
import type { PoseTracker } from '../tracking/pose';
import { BranchCtx } from '../branches/common';
import { partHands } from '../branches/gestures/portals';
import type { GestureSession } from '../branches/gestures/session';
import { hooks } from '../branches/hooks';
import { DoorArt } from '../branches/visuals/door';
import { CONFIG } from '../config';
import { routeOf } from '../route';

/**
 * Stage 2 (Witnessing) and Stage 3 Parts A-C (the Door, Arrival, The Trial). Eyes closed and nothing tracked,
 * except at the door: everyone opens their eyes, opens it by parting their hands, and steps through. Behind it is
 * the field (courage, calm: Parts B and C follow here) or the cave (kindness, acceptance: the cave route follows,
 * src/branches/cave.ts).
 * Text and order from docs/session-script.md; the 3D sound and voice movement from the spatial engine
 * (src/spatial-engine/cues.json, and docs/3D-SOUND.md for what goes where).
 */
export type JourneyPart = 'W' | 'A' | 'C';
export const JOURNEY_PARTS: JourneyPart[] = ['W', 'A', 'C'];

const P = 5000; // the script's "(...)"
const LONG = 10000; // "(...long pause...)" (10 s, was 20)

export interface JourneyDeps { tracker: PoseTracker; handle: RunHandle; gestures: GestureSession }

export function buildJourney({ tracker, handle, gestures }: JourneyDeps, from: JourneyPart = 'W'): Beat[] {
  const route = routeOf(state.word);
  const alive = () => !handle.aborted;
  /** Say lines with pauses between them; a number is a pause in ms. Stops quietly if the run is aborted. */
  const lines = async (...items: (string | number)[]) => {
    for (const it of items) {
      if (!alive()) return;
      if (typeof it === 'number') await sleep(it, handle);
      else await speak(it);
    }
  };
  const eyesClosed = (part: string) => {
    state.part = part;
    tracker.handsEnabled = false; // eyes closed: nothing is read from the camera
    stageFx.videoTarget = 0; stageFx.tauMs = 1500;
    // (27 Nov) "Eyes closed now" first appears after the door (with "Close your eyes."); not during Witnessing before it
    if (part !== '2W') setEyesClosed(true);
  };

  // ---------------------------------------------------------------- Stage 2: Witnessing
  const W: Beat[] = [
    {
      label: 'W · M1 Arriving',
      do: async () => {
        eyesClosed('2W');
        cue('stage2.voice.close'); // the voice comes in close, dry, centred
        await sleep(3000, handle);
        await lines('s2.m1.a', P, 's2.m1.b', P);
      },
    },
    // (M2 to M5, the thought passing and the stillness after it, were cut on 26 Nov: "all this part was unnecessary")
    {
      label: 'W · M6 Transition',
      do: async () => {
        cue('stage2.fadeOut'); // everything thins to one low tone (its line was cut on 26 Nov)
        await lines(LONG);
      },
    },
  ];

  // (26 Nov) the field's walk: footsteps on grass under you, from "So walk." to the end of the trial; slower and
  // heavier as it gets harder (climb 0..1). One walker for the whole stretch.
  let walk: { on: boolean; climb: number; i: number } | null = null;
  const startWalking = () => {
    if (walk || !alive()) return;
    const w = (walk = { on: true, climb: 0, i: 0 });
    void (async () => { while (w.on && alive()) { cue('br.field.step', { i: w.i++, climb: w.climb }); await sleep(820 + 380 * w.climb, handle); } })();
  };
  const stopWalking = () => { if (walk) walk.on = false; walk = null; };

  // ---------------------------------------------------------------- Stage 3 A: Threshold, B: Arrival
  const A: Beat[] = [
    {
      label: 'A · The door',
      do: async () => {
        state.part = '2A';
        cue('center');
        ensure('stage2.lowTone'); // already there after Stage 2; starts it when jumping here
        await sleep(2000, handle);
        if (!alive()) return;
        // eyes open, the camera and hands back on: the door is in front of you, closed
        const x = new BranchCtx(handle);
        x.gestures = gestures;
        tracker.handsEnabled = true;
        tracker.faceAlways = true;
        stageFx.videoTarget = CONFIG.branches.videoTarget; stageFx.tauMs = 2500;
        await x.eyes('s3.a.eyes', false);
        hooks.set('portalOpen', 0);
        x.cue('br.portal.hum', { n: 1 });
        const door = new DoorArt(() => hooks.get('portalOpen'), route === 'cave' ? 'cave' : 'sky');
        gestures.scene('portal', door);
        await lines('s3.a.1', 1500);
        // open it by parting the hands (or it opens by itself over 6 s); through at 0.9
        x.cue('br.door.open'); // the heavy door: it groans as it moves
        // (26 Nov) the sound follows the door at most 10 times a second (every frame re-aimed its 3D sources and
        // crackled); the latest value is always sent, and the moment it reaches "through" goes at once
        let sentAt = 0, pendingV = -1, sendTimer = 0;
        const sendOpen = (v: number) => { sentAt = performance.now(); pendingV = -1; x.control('br.portal.hum', 'open', v); x.control('br.door.open', 'open', v); };
        const offRaw = hooks.onChange('portalOpen', (v) => {
          const since = performance.now() - sentAt;
          if (since >= 100 || v >= CONFIG.branches.portals.open.through) { clearTimeout(sendTimer); sendOpen(v); return; }
          if (pendingV < 0) sendTimer = window.setTimeout(() => { if (pendingV >= 0) sendOpen(pendingV); }, 100 - since);
          pendingV = v;
        });
        const off = () => { offRaw(); clearTimeout(sendTimer); };
        await x.say('s3.a.g.open');
        const g = partHands(x);
        door.grip = () => g.grabbed; // the handles light up once they are held
        await x.ask(g.moment, g.done, {
          // (27 Nov) as before: no hand guide here, and while the camera sees you the door waits for your hands
          // (it opens by itself only without a camera); Skip still moves on
          hint: 's3.a.h.open', moveOnMs: 10 * 60000, noCameraMs: 1000,
          onMoveOn: () => { void hooks.drive('portalOpen', 1, CONFIG.branches.portals.open.autoSec, handle, 'in'); },
        });
        while (alive() && hooks.get('portalOpen') < CONFIG.branches.portals.open.through) await sleep(100, handle);
        off();
        if (!alive()) return;
        await sleep(3000, handle); // (26 Nov) a moment with the door open before stepping through
        if (!alive()) return;
        await speak('s3.a.3'); // "Step through."
        cue('stage3.partA.portal'); // the tone opens into a whoosh all around you
        // (28 Nov) removed at the author's request: x.cue('br.portal.pass'), the rush from in front, over you, to behind
        door.through(); // the glow holds, then darkness (twice as long since 26 Nov)
        await sleep(5200, handle);
        if (!alive()) return;
        // eyes closed again once through, on both routes
        await x.eyes('s3.a.eyes.close', true);
        x.stop('br.door.open', 1);
        if (route === 'field') {
          eyesClosed('2A');
          setVoiceCrisp(true); // (28 Nov) the field's eyes-closed stretch: a clearer, drier voice
          cue('stage3.partB.ambientBed'); // the new world: wind all round, water low to the front-right
          await sleep(10000, handle); // through the door: only the surround for 10 s before the narration
        }
        x.dispose();
      },
    },
    {
      label: 'B · Arrival',
      do: async () => {
        setVoiceCrisp(true);
        ensure('stage3.partB.ambientBed');
        setSurround(SURROUND_UNDER_VOICE, 3); // the narration starts: the surround a little lower
        await sleep(1000, handle);
        await lines('s3.b.1', 2500, 's3.b.2', 2500, 's3.b.3', P, 's3.b.4');
        startWalking(); // "So walk."
        await sleep(4000, handle);
      },
    },
  ];

  // ---------------------------------------------------------------- Stage 3 C: The Trial
  const C: Beat[] = [
    {
      label: 'C · The Trial',
      do: async () => {
        eyesClosed('2C');
        setVoiceCrisp(true);
        ensure('stage3.partB.ambientBed');
        cue('stage3.partC.trial'); // a low pulse far ahead, coming closer through Part C
        startWalking(); // (if Part C was jumped to)
        await speak('s3.c.1a');
        cue('stage3.partC.windPicksUp');
        await lines('s3.c.1b', 2500, 's3.c.2', 2500, 's3.c.3', P, 's3.c.4a');
        if (!alive()) return;
        cue('stage3.partC.windLouder');
        if (walk) walk.climb = 0.7; // tired, heavier steps
        await lines('s3.c.4b', P, 's3.c.5', 3000);
        stopWalking();
      },
    },
    { label: 'journey done', do: () => { state.phase = 'done'; } },
  ];

  // the cave route leaves the journey at the door (Parts B and C are the field's)
  const field: Record<JourneyPart, Beat[]> = { W, A, C };
  const cave: Record<JourneyPart, Beat[]> = { W, A: [...A.slice(0, 1), { label: 'journey done', do: () => { state.phase = 'done'; } }], C: [] };
  const sections = route === 'cave' ? cave : field;
  return JOURNEY_PARTS.slice(JOURNEY_PARTS.indexOf(from)).flatMap((p) => sections[p]);
}

export function runJourney(deps: JourneyDeps, from: JourneyPart = 'W'): Promise<void> {
  state.scene = 2;
  state.phase = 'journey';
  return runTimeline(buildJourney(deps, from), deps.handle);
}
