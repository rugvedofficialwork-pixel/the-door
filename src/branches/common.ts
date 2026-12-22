/**
 * What every side branch script uses: narration, pauses, cues, acoustic spaces and the voice's reverb send.
 *
 * Rules kept here so the scripts stay readable:
 * - The narrator is the engine's head-locked voice: centred, never moving. Only its reverb send changes (voiceWet).
 * - Voices never overlap: an echo or memory is started only after the narrator's line has finished, and the next
 *   line waits for its 'done' marker plus 600 ms (afterLayer).
 */
import { guideUnless, type GuideName } from './handGuide';
import { setEyesClosed } from '../eyesClosed';
import cuesJson from '../spatial-engine/cues.json';
import type { Engine } from '../spatial-engine/src/engine';
import type { SpaceDef } from '../spatial-engine/src/core/mixer';
import type { CueHandle } from '../spatial-engine/src/types';
import { cue as fire, getEngine, stopCue } from '../audio/spatial';
import { sleep, type Beat, type RunHandle } from '../engine/timeline';
import { speak } from '../speech';
import { state } from '../state';
import { hooks } from './hooks';
import type { GestureSession, Moment } from './gestures/session';
import { CONFIG } from '../config';

/** What the studio view shows that lives nowhere else (the current branch space). */
/** eyes: what the script last asked of the eyes ('open' at the start). */
export const live = { space: '', eyes: 'open' };


const SPACES = (cuesJson as unknown as { branchSpaces: Record<string, SpaceDef> }).branchSpaces;

/** One part of a branch, for the Skip button and the cue sheet ("Stage 2", "Stage 3 A", ...). */
export interface Stage { id: string; title: string; beats: Beat[] }

export class BranchCtx {
  readonly hooks = hooks;
  private wetNode: GainNode | null = null;
  constructor(readonly handle: RunHandle) {}

  get eng(): Engine | null { return getEngine(); }
  get alive(): boolean { return !this.handle.aborted; }

  /** Speak a line (centred narrator). */
  say(id: string): Promise<void> { return this.alive ? speak(id) : Promise.resolve(); }
  pause(ms: number): Promise<void> { return sleep(ms, this.handle); }
  /**
   * An eyes cue: the narrator says it, then the story waits gently (up to CONFIG.branches.eyes.waitMs) for the eyes to
   * close or open as asked, plus a moment to settle. Without a face to read, it just leaves a short pause.
   */
  /** until: (28 Nov) stop waiting for the eyes once this is true (a gesture already made during the line). */
  async eyes(line: string, closed: boolean, until?: () => boolean): Promise<void> {
    live.eyes = closed ? 'asked closed' : 'asked open';
    setEyesClosed(closed); // (27 Nov) the dark "eyes closed now" screen, faded in or out as the eyes are asked
    await this.say(line);
    const t0 = performance.now(), max = CONFIG.branches.eyes.waitMs;
    while (this.alive && performance.now() - t0 < max) {
      if (until?.()) break;
      const seen = this.gestures?.body?.eyesClosed;
      if (seen === null || seen === undefined) { await this.pause(1500); break; }
      if (seen === closed) { await this.pause(700); break; }
      await this.pause(100);
    }
    live.eyes = closed ? 'closed' : 'open';
  }

  /** A (...) in the script. */
  beat(): Promise<void> { return this.pause(2500); }

  cue(id: string, opts: Record<string, unknown> = {}): CueHandle | null { return this.alive ? fire(id, opts) : null; }
  stop(id: string, fade = 2): void { stopCue(id, fade); }
  control(id: string, name: string, value?: unknown): void { this.eng?.cueControl(id, name, value); }

  /** Crossfade to one of the branch spaces in cues.json "branchSpaces". */
  space(name: string, sec = 4): void {
    live.space = name;
    const def = SPACES[name];
    if (def && this.eng) this.eng.setSpace(def, sec);
  }

  /** The narrator's reverb send (its only change, as it moves between spaces). */
  voiceWet(v: number, sec = 3): void {
    const eng = this.eng;
    if (!eng) return;
    if (!this.wetNode) {
      this.wetNode = new GainNode(eng.ctx, { gain: 0 });
      eng.voiceInput.connect(this.wetNode).connect(eng.reverbInput);
    }
    this.wetNode.gain.setTargetAtTime(v, eng.ctx.currentTime, sec / 3);
  }

  /** Wait for a voice layer (echo, memory) to finish its tail, then 600 ms, before the narrator goes on. */
  async afterLayer(h: CueHandle | null, maxMs = 15000): Promise<void> {
    if (h) await Promise.race([h.marker('done'), sleep(maxMs, this.handle)]);
    await this.pause(600);
  }

  label(s: string): void { state.beat = s; }

  // ---------------------------------------------------------------- gestures
  /** Set by the runner: the live gesture session (null without one). */
  gestures: GestureSession | null = null;
  get canSee(): boolean { return !!this.gestures?.canSee; }

  /** Make a moment the one live gesture (null: none). */
  live(m: Moment | null): void { this.gestures?.set(m); }

  /**
   * Ask for a gesture: make it live, then wait for `done`. If it is not seen, one gentle hint line after 12 s, and
   * after 25 s the story goes on by itself (onMoveOn does softly what the gesture would have done). Without any way to
   * see (no camera, no stand-ins), it moves on after `noCameraMs` instead. keep: leave the moment live afterwards.
   */
  async ask<T>(m: Moment, done: Promise<T>, o: { hint?: string; hintAfterMs?: number; moveOnMs?: number; noCameraMs?: number; onMoveOn: () => T; keep?: boolean; guide?: GuideName }): Promise<T | undefined> {
    if (!this.alive) return undefined;
    const see = this.canSee;
    if (this.gestures?.current !== m) this.live(m); // (28 Nov) it may already be watching (made live as its line began)
    let settled = false;
    // (27 Nov) after 10 s without the gesture, a dotted outline of the hands shows how to make it
    const stopGuide = see && o.guide ? guideUnless(o.guide, () => settled, () => this.alive) : () => {};
    const result = await new Promise<T | undefined>((resolve) => {
      void done.then((v) => { if (!settled) { settled = true; resolve(v); } });
      if (see && o.hint) void this.pause(o.hintAfterMs ?? CONFIG.branches.hintAfterMs).then(() => { if (!settled && this.alive) void this.say(o.hint!); });
      // with a guide, time to see it and try (it comes at 10 s): at least 22 s before moving on
      const moveOn = Math.max(o.moveOnMs ?? CONFIG.branches.moveOnMs, o.guide ? 22000 : 0);
      void this.pause(see ? moveOn : (o.noCameraMs ?? 2500)).then(() => {
        // not seen: the gesture steps aside first (so a timer can drive what it drove), then the story moves on
        if (!settled) { settled = true; if (this.gestures?.current === m) this.live(null); resolve(this.alive ? o.onMoveOn() : undefined); }
      });
    });
    stopGuide();
    if (!o.keep && this.gestures?.current === m) this.live(null);
    return result;
  }

  dispose(): void {
    try { this.wetNode?.disconnect(); } catch { /* gone */ }
    this.wetNode = null;
  }
}
