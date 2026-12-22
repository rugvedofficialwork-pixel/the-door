import { EffectAudio } from '../audio/effects';
import { spatialWanted } from '../audio/spatial';
import { SpatialEffectAudio, type EffectSound } from '../audio/spatialEffects';
import { state, type Word } from '../state';
import type { PoseTracker } from '../tracking/pose';
import { createEffect, type Effect } from '../visuals/effects';
import { Gather } from '../visuals/gather';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const FLOOR = 0.12; // a little effect as soon as it triggers
const GENTLE_FLOOR = 0.4; // fixed gentle intensity when the trigger timed out
const TIMED_FADE_MS = 8000;

/**
 * Owns the running word effect: intensity follows arm spread (and only spread, so it holds when you stop
 * widening), and release follows hand height 1:1, so lowering the hands is an active choice.
 */
export class EffectLayer {
  phase: 'off' | 'on' | 'release' = 'off';
  fade = 0; // release fade 0-1
  intensity = 0;
  /** 0-1: how much the external effect is quietened (F2: the gesture takes over). No new particles spawn near 1. */
  dim = 0;
  private dimTarget = 0;
  private dimTau = 1500;
  /** 0-1: the effect's picture only is hidden (F2: you see just the gathering light; its sound stays). */
  hide = 0;
  private hideTarget = 0;
  private hideTau = 1500;
  /** 3D sound from the spatial engine; ?spatial=0 gives the original stereo sound. */
  readonly audio: EffectSound = spatialWanted() ? new SpatialEffectAudio() : new EffectAudio();
  /** Part F2: particles gathering at the pinch points. */
  readonly gather = new Gather();

  private effect: Effect | null = null;
  private appear = 0;
  private gentle = false;
  private h0 = 1;
  private bySpread = false;
  private mode: 'hand' | 'timed' = 'hand';
  private lostSince: number | null = null;
  private lastChime = 0;
  private stopped = false;
  private word: Word = 'kindness';
  private wasPinched = false;

  constructor(private tracker: PoseTracker, private reduced: boolean) {}

  get active(): boolean { return this.phase !== 'off'; }
  /** The running effect (kindness's flow drives its flowers directly). */
  get current(): Effect | null { return this.effect; }
  get faded(): boolean { return this.phase === 'release' && this.fade < 0.03; }

  start(word: Word, gentle: boolean): void {
    this.effect = createEffect(word, this.reduced);
    this.word = word;
    this.gather.reset();
    this.phase = 'on';
    this.fade = 1; this.appear = 0; this.intensity = 0;
    this.gentle = gentle; this.stopped = false;
    this.audio.startEffect(word);
  }

  /** Part G: from now, lowering the hands fades the effect at the same rate. */
  beginRelease(): void {
    if (this.phase !== 'on') return;
    const s = this.tracker.signals;
    // Acceptance's arms are already low: its release follows the arms coming back in (spread), not hand height
    this.bySpread = this.word === 'acceptance';
    this.h0 = this.bySpread ? s.spread : s.handHeight;
    const hasSignal = this.tracker.ready || !!this.tracker.manual;
    this.mode = hasSignal && this.h0 >= 0.3 ? 'hand' : 'timed';
    this.lostSince = null;
    this.phase = 'release';
    this.audio.release?.();
  }

  setDim(v: number, tauMs: number): void { this.dimTarget = v; this.dimTau = tauMs; }
  setHide(v: number, tauMs: number): void { this.hideTarget = v; this.hideTau = tauMs; }

  forceTimedFade(): void { if (this.phase === 'release') this.mode = 'timed'; }

  stop(): void {
    this.effect = null;
    this.gather.reset();
    this.dim = 0; this.dimTarget = 0;
    this.hide = 0; this.hideTarget = 0;
    this.phase = 'off';
    this.fade = 0; this.appear = 0;
    this.audio.stopAll();
    state.fx = '';
  }

  private lastW = 1;
  private lastH = 1;
  /**
   * (26 Nov) A point the tracker gives (0 to 1 of the camera picture) as a point of the screen: the picture is scaled
   * to cover the screen and cropped, so the two differ (most of all low down, at the chest). Without this the orbs
   * landed beside the chest's centre.
   */
  toScreen(p: { x: number; y: number }, w = this.lastW, h = this.lastH): { x: number; y: number } {
    const v = document.getElementById('video') as HTMLVideoElement | null;
    const vw = v?.videoWidth || 640, vh = v?.videoHeight || 480;
    const sc = Math.max(w / vw, h / vh), dw = vw * sc, dh = vh * sc;
    return { x: ((w - dw) / 2 + p.x * dw) / w, y: ((h - dh) / 2 + p.y * dh) / h };
  }

  update(now: number, dt: number, w: number, h: number): void {
    this.lastW = w; this.lastH = h;
    const fx = this.effect;
    if (!fx || this.phase === 'off') return;
    const s = this.tracker.signals;
    this.appear = Math.min(1, this.appear + dt / 1500);

    const target = Math.max(this.gentle ? GENTLE_FLOOR : FLOOR, s.spread);
    this.intensity += (target - this.intensity) * (1 - Math.exp(-dt / 220)); // (26 Nov) quicker: it felt unresponsive

    if (this.phase === 'release') {
      if (this.mode === 'hand') {
        if (!s.tracking) {
          this.lostSince ??= now;
          if (now - this.lostSince > 1500) this.mode = 'timed'; // tracking lost: slow timed fade instead
        } else {
          this.lostSince = null;
        }
        this.fade = clamp01((this.bySpread ? s.spread : s.handHeight) / Math.max(this.h0, 0.4));
      } else {
        this.fade = clamp01(this.fade - dt / (TIMED_FADE_MS / state.timeScale));
      }
    }

    const ease = this.appear * this.appear * (3 - 2 * this.appear);
    // Part F2: as particles gather at the fingertips, the effect around the user thins
    const P = (p: { x: number; y: number }) => this.toScreen(p, w, h);
    const hands = { left: P(s.handPositions.left), right: P(s.handPositions.right) }, chest = P(s.chestPoint);
    this.gather.update(dt, {
      bothPinched: s.bothPinched, points: { left: P(s.pinchPoints.left), right: P(s.pinchPoints.right) }, chest, hands, word: this.word,
    }, w, h, this.reduced ? 0.5 : 1);
    if (s.bothPinched && !this.wasPinched && this.gather.mode === 'live') this.audio.pinchTick((s.pinchPoints.left.x + s.pinchPoints.right.x - 1) * 0.9);
    this.wasPinched = s.bothPinched;
    this.dim += (this.dimTarget - this.dim) * (1 - Math.exp(-dt / this.dimTau));
    this.hide += (this.hideTarget - this.hide) * (1 - Math.exp(-dt / this.hideTau));
    const vis = ease * this.fade * (1 - this.gather.thin) * (1 - this.dim);
    const seen = vis * (1 - this.hide);
    // spawning stops before existing particles have faded, so no new flowers appear during the gesture
    const spawnVis = Math.max(0, seen * (1 - 1.3 * Math.max(this.dim, this.hide)));
    fx.update(dt, { intensity: this.intensity, hands, chest }, spawnVis, w, h);

    // chimes for kindness blooms (rate-limited), panned by where the flower landed
    for (const x of fx.bloomed.splice(0)) {
      if (now - this.lastChime > 350 && vis > 0.05) {
        this.audio.chime((x - 0.5) * 1.8, (0.022 + 0.03 * this.intensity) * vis);
        this.lastChime = now;
      }
    }
    this.audio.update(this.intensity, (s.chestPoint.x - 0.5) * 1.8, vis, s.handHeight, this.fade);
    // the lake's water (acceptance): its sound follows how disturbed it is
    const churn = (fx as { churn?: number }).churn;
    if (churn !== undefined) this.audio.water?.(churn * this.fade);

    if (this.phase === 'release' && this.fade < 0.01 && !this.stopped) {
      this.stopped = true;
      this.audio.stopEffect(1.2);
    }
    state.fx = `${this.phase} I=${this.intensity.toFixed(2)} fade=${this.fade.toFixed(2)}${this.phase === 'release' ? ' ' + this.mode : ''}${this.gentle ? ' gentle' : ''}`;
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (!this.effect || this.phase === 'off') return;
    const ease = this.appear * this.appear * (3 - 2 * this.appear);
    this.effect.draw(ctx, w, h, ease * this.fade * (1 - this.gather.thin) * (1 - this.dim) * (1 - this.hide));
    this.gather.draw(ctx, w, h);
  }
}
