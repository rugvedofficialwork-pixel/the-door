import { cue, getEngine, setSurround, stopCue } from '../audio/spatial';
import { runTimeline, sleep, type Beat, type RunHandle } from '../engine/timeline';
import { speak } from '../speech';
import { state } from '../state';
import { routeOf } from '../route';
import { stageFx } from '../stagefx';
import type { Drone } from '../audio/drone';
import type { PoseTracker } from '../tracking/pose';
import type { Glow } from '../visuals/glow';

const IN_MS = 4500;
const OUT_MS = 4200;
const FADE_MS = 5500;
const ease = (t: number) => t * t * (3 - 2 * t);

export interface Scene3Deps { tracker: PoseTracker; glow: Glow; drone: Drone; handle: RunHandle }

/** Stage 4: conclusion. Settle to one soft glow, one last breath that follows the head (as in the first breathing), a chime, and out. */
export function buildScene3({ tracker, glow, drone, handle }: Scene3Deps): Beat[] {
  const alive = () => !handle.aborted;
  // Without a camera the last breath follows a timer instead of the head
  const noCamera = () => !tracker.ready && !tracker.manual;
  let phase: 'in' | 'out' | 'none' = 'none';
  let phaseStart = 0;
  const timerLevel = () => {
    const t = (performance.now() - phaseStart) * state.timeScale;
    if (phase === 'in') return ease(Math.min(1, t / IN_MS));
    if (phase === 'out') return 1 - ease(Math.min(1, t / OUT_MS));
    return 0;
  };

  return [
    {
      label: 'settle to a steady glow',
      do: async () => {
        state.part = '3';
        cue('stage4.voice.dry'); // eyes open, back in the room: the voice close and dry again
        for (const id of getEngine()?.runningCues() ?? []) stopCue(id, 4);
        setSurround(1, 4);
        // the last breath is read from the head, as in the opening breathing: the hand model is not needed
        tracker.breathSource = 'head';
        tracker.handsEnabled = false;
        stageFx.videoTarget = 0.18; stageFx.tauMs = 2500;
        glow.reset();
        glow.follow = () => (noCamera() ? timerLevel() : tracker.signals.handHeight);
        glow.show();
        await sleep(2200, handle);
      },
    },
    {
      label: 'closing lines',
      do: async () => {
        // the head at rest is learned while you listen (it also re-learns itself as you breathe)
        const calib = tracker.ready && !tracker.manual ? tracker.calibrate() : Promise.resolve(false);
        const cave = routeOf(state.word) === 'cave';
        await speak(cave ? 's4.cave.a' : 's4.a');
        await calib;
        await sleep(2600, handle);
        // the cave: turn round, and there is no cave; it was always inside you
        if (cave && alive()) { await speak('s4.cave.turn'); await sleep(3000, handle); }
      },
    },
    {
      label: 'final breath: in',
      do: async () => {
        if (!alive()) return;
        glow.mode = 'follow'; // brightness now follows the head lifting with the in-breath
        phase = 'in'; phaseStart = performance.now();
        await speak('s4.b');
        await sleep(2200, handle); // room to breathe in
      },
    },
    {
      label: 'final breath: out',
      do: async () => {
        if (!alive()) return;
        phase = 'out'; phaseStart = performance.now();
        drone.cue(392, 0.07, 5); // one soft chime on the final exhale
        await speak('s4.c');
        await sleep(3200, handle);
      },
    },
    {
      label: 'that’s it for today',
      do: async () => {
        if (!alive()) return;
        glow.mode = 'steady';
        await speak('s4.e'); // "You don't need to see it to have it."
        await sleep(1400, handle);
        if (!alive()) return;
        await speak('s4.d');
      },
    },
    {
      label: 'fade to the end card',
      do: async () => {
        if (!alive()) return;
        glow.fadeOut(FADE_MS / state.timeScale, performance.now());
        await sleep(FADE_MS, handle);
      },
    },
    { label: 'scene 3 done', do: () => { state.phase = 'done'; state.part = 'end'; } },
  ];
}

export async function runScene3(deps: Scene3Deps): Promise<void> {
  state.scene = 3;
  state.phase = 'conclusion';
  try {
    await runTimeline(buildScene3(deps), deps.handle);
  } finally {
    deps.tracker.breathSource = 'hand'; // back to the default for anything after
    deps.tracker.handsEnabled = true;
  }
}
