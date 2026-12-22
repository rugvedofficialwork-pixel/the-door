/**
 * (27 Nov) The study's expression log. Once a second it records, from the face model's expression scores (MediaPipe
 * blendshapes, read a few times a second anyway), how tense or relaxed the face is:
 *
 *   brow     frowning: browDownLeft/Right (the corrugator; it relaxes as stress and negative feeling fall)
 *   inner    the inner brows raised: browInnerUp (worry)
 *   press    lips pressed: mouthPressLeft/Right (tension)
 *   squint   eyes narrowed: eyeSquintLeft/Right (strain)
 *   smile    lip corners up: mouthSmileLeft/Right
 *   cheek    cheeks raised: cheekSquintLeft/Right (with a smile, a felt "Duchenne" smile)
 *   jaw      jaw open: jawOpen (a loose jaw goes with relaxation)
 *   blinks   blinks in that second (a short closing of both eyes, under 0.4 s)
 *   move     how much the head moved (face widths per second)
 *   open     the share of that second the eyes were open (only eyes-open seconds compare with each other)
 *
 * and the part of the session it was in. Numbers only: no picture is kept, and nothing leaves this computer
 * unless the researcher saves the file.
 */
import type { PoseTracker } from '../tracking/pose';
import { state } from '../state';

export interface ExprSample {
  t: number; part: string; word: string; seen: number; open: number;
  brow: number; inner: number; press: number; squint: number; smile: number; cheek: number; jaw: number;
  blinks: number; move: number;
}

const KEYS = ['brow', 'inner', 'press', 'squint', 'smile', 'cheek', 'jaw'] as const;

export class ExpressionLog {
  samples: ExprSample[] = [];
  startedAt = 0;
  private acc = { n: 0, seen: 0, open: 0, brow: 0, inner: 0, press: 0, squint: 0, smile: 0, cheek: 0, jaw: 0, move: 0, moveN: 0 };
  private blinks = 0;
  private secStart = 0;
  private lastFaceAt = -1;
  private closedSince: number | null = null;
  private lastNose: { x: number; y: number; t: number } | null = null;
  private on = false;

  constructor(private tracker: PoseTracker) {}

  start(now: number): void {
    this.samples = []; this.startedAt = now; this.secStart = now; this.on = true;
    this.resetAcc(); this.blinks = 0; this.closedSince = null; this.lastNose = null;
  }
  stop(): void { this.on = false; }
  get running(): boolean { return this.on; }

  private resetAcc(): void { for (const k of Object.keys(this.acc) as (keyof typeof this.acc)[]) this.acc[k] = 0; }

  /** Every frame while a session plays. */
  tick(now: number): void {
    if (!this.on) return;
    const tr = this.tracker, f = tr.face;
    const fresh = tr.faceSeenAt !== this.lastFaceAt && now - tr.faceSeenAt < 300;
    if (f && fresh) {
      this.lastFaceAt = tr.faceSeenAt;
      const a = f.all, v = (k: string) => a[k] ?? 0;
      const closed = (v('eyeBlinkLeft') + v('eyeBlinkRight')) / 2;
      // a blink: both eyes closing, and opening again within 0.4 s (longer is eyes closed, not a blink)
      if (closed > 0.55) this.closedSince ??= now;
      else if (closed < 0.35 && this.closedSince !== null) { if (now - this.closedSince < 400) this.blinks++; this.closedSince = null; }
      const s = this.acc;
      s.n++; s.seen++; s.open += closed < 0.5 ? 1 : 0;
      s.brow += (v('browDownLeft') + v('browDownRight')) / 2;
      s.inner += v('browInnerUp');
      s.press += (v('mouthPressLeft') + v('mouthPressRight')) / 2;
      s.squint += (v('eyeSquintLeft') + v('eyeSquintRight')) / 2;
      s.smile += (v('mouthSmileLeft') + v('mouthSmileRight')) / 2;
      s.cheek += (v('cheekSquintLeft') + v('cheekSquintRight')) / 2;
      s.jaw += v('jawOpen');
      // head movement, from the nose tip, in face widths (cheek to cheek) per second
      const lm = tr.faceLms;
      if (lm) {
        const w = Math.hypot(lm[234].x - lm[454].x, lm[234].y - lm[454].y) || 0.2;
        const nose = { x: lm[1].x, y: lm[1].y, t: now };
        if (this.lastNose && now - this.lastNose.t < 500) { s.move += Math.hypot(nose.x - this.lastNose.x, nose.y - this.lastNose.y) / w / ((now - this.lastNose.t) / 1000); s.moveN++; }
        this.lastNose = nose;
      }
    } else if (!f || now - tr.faceSeenAt > 1000) this.acc.n++; // a frame with no face
    if (now - this.secStart >= 1000) this.flush(now);
  }

  private flush(now: number): void {
    const s = this.acc, k = s.seen || 1;
    const sample: ExprSample = {
      t: Math.round((this.secStart - this.startedAt) / 100) / 10, part: state.part, word: state.word,
      seen: s.seen ? 1 : 0, open: s.seen ? s.open / s.seen : 0,
      brow: 0, inner: 0, press: 0, squint: 0, smile: 0, cheek: 0, jaw: 0,
      blinks: this.blinks, move: s.moveN ? s.move / s.moveN : 0,
    };
    for (const key of KEYS) sample[key] = Math.round((s[key] / k) * 1000) / 1000;
    sample.move = Math.round(sample.move * 1000) / 1000;
    this.samples.push(sample);
    this.resetAcc(); this.blinks = 0; this.secStart = now;
  }

  toCSV(): string {
    const cols: (keyof ExprSample)[] = ['t', 'part', 'word', 'seen', 'open', 'brow', 'inner', 'press', 'squint', 'smile', 'cheek', 'jaw', 'blinks', 'move'];
    return [cols.join(','), ...this.samples.map((s) => cols.map((c) => s[c]).join(','))].join('\n');
  }
}
