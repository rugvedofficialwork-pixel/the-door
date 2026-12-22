/**
 * Plays the cave route inside the main session (see src/branches/cave.ts): its first half after the door, its
 * second half after Parts D to G at the lake. Also loads the branch recordings and keeps the 3D world in place while
 * the head turns.
 */
import { setEyesClosed } from '../eyesClosed';
import { getEngine } from '../audio/spatial';
import { runTimeline, type RunHandle } from '../engine/timeline';
import { BRANCH_ASSETS, loadAsset } from '../spatial-engine/src/cues/branches';
import { setVoiceWarmthExtra } from '../speech';
import { state } from '../state';
import type { PoseTracker } from '../tracking/pose';
import { cave, type CaveHalf } from './cave';
import { BranchCtx, type Stage } from './common';
import type { GestureSession } from './gestures/session';
import { headYawDeg as yawOf } from './gestures/body';
import { CONFIG } from '../config';
import { stageFx } from '../stagefx';

export interface CaveDeps { tracker: PoseTracker; handle: RunHandle; gestures: GestureSession }

/** Stage ids of a half of the cave, in order, for Skip. */
export function caveStageIds(half: CaveHalf): string[] {
  return cave(new BranchCtx({ aborted: true }), half).map((s) => s.id);
}

/** Load the branch recordings and switch the branch cues on. */
export async function prepareBranches(): Promise<void> {
  const eng = getEngine();
  if (!eng) return;
  eng.setFeature('branches', true);
  await Promise.all(BRANCH_ASSETS.map((a) => loadAsset(eng, a)));
}

// ---------------------------------------------------------------- head turning keeps the world in place
let headTimer = 0;
export function followHead(tracker: PoseTracker, force = false): void {
  clearInterval(headTimer);
  // Off since 26 Nov (decided with the author): the sound does not turn with the head. Re-aiming every 3D sound
  // 20 times a second is the likely cause of the crackle. Only the crackle test's version F still forces it.
  if (!force) return;
  let yaw = 0;
  headTimer = window.setInterval(() => {
    const eng = getEngine();
    const y = yawOf(tracker);
    if (!eng) return;
    // smoothed, and eased back to straight ahead when the face is lost
    yaw += ((y ?? 0) - yaw) * (y === null ? 0.02 : 0.25);
    eng.setHeadPose({ yaw, pitch: 0 });
  }, 50);
}
export function stopFollowingHead(): void {
  clearInterval(headTimer);
  getEngine()?.setHeadPose({ yaw: 0, pitch: 0 });
}

/** Play a half of the cave from one of its stages (default: its first). Resolves when it ends (or is aborted). */
export async function runCave(half: CaveHalf, deps: CaveDeps, from?: string): Promise<'done' | 'aborted'> {
  const { tracker, handle } = deps;
  state.scene = 2; state.phase = 'cave';
  tracker.breathSource = 'hand';
  tracker.handsEnabled = true;
  tracker.faceAlways = true; // the eyes and the head turn are read from the face
  followHead(tracker);
  stageFx.videoTarget = CONFIG.branches.videoTarget; stageFx.tauMs = 2500;
  const x = new BranchCtx(handle);
  x.gestures = deps.gestures;
  const stages: Stage[] = cave(x, half);
  let i = from ? Math.max(0, stages.findIndex((s) => s.id === from)) : 0;
  try {
    for (; i < stages.length; i++) {
      if (handle.aborted) return 'aborted';
      state.part = `K:${stages[i].id}`;
      // (27 Nov) as in the script: eyes closed from the door to the snap at the lake (the lake opens them; acceptance's dark closes them again)
      setEyesClosed(['mouth', 'echoes', 'listening', 'dark', 'lake', 'snap'].includes(stages[i].id));
      state.beat = stages[i].title;
      await runTimeline(stages[i].beats, handle);
    }
    return handle.aborted ? 'aborted' : 'done';
  } finally {
    if (handle.aborted) setVoiceWarmthExtra(0, 0.3);
    deps.gestures.set(null);
    x.dispose();
  }
}

/** The session is over (or restarted): the head no longer turns the world, the face model rests. */
export function endGestures(tracker: PoseTracker): void {
  stopFollowingHead();
  tracker.faceAlways = false;
  setVoiceWarmthExtra(0, 0.5);
  tracker.breathSource = 'hand';
  tracker.handsEnabled = true;
}
