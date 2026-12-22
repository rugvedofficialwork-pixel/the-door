/**
 * Detailed tracking, drawn over the mirrored camera picture (object-fit: cover), for the studio view:
 *   the face: the full 478-point mesh (faint), its outlines (oval, brows, eyes, lips) brighter, and both irises;
 *   the hands: all 21 points with their bones, and every fingertip marked and named (T I M R P), solid when that
 *   finger is straight, hollow when folded, with how many fingers are open beside the wrist.
 */
import { FaceLandmarker, HandLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { CONFIG } from '../config';
import type { PoseTracker } from '../tracking/pose';

const TESS = FaceLandmarker.FACE_LANDMARKS_TESSELATION;
const OUTLINES = [
  ...FaceLandmarker.FACE_LANDMARKS_FACE_OVAL,
  ...FaceLandmarker.FACE_LANDMARKS_LEFT_EYEBROW, ...FaceLandmarker.FACE_LANDMARKS_RIGHT_EYEBROW,
  ...FaceLandmarker.FACE_LANDMARKS_LEFT_EYE, ...FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE,
  ...FaceLandmarker.FACE_LANDMARKS_LIPS,
];
const IRISES = [FaceLandmarker.FACE_LANDMARKS_LEFT_IRIS, FaceLandmarker.FACE_LANDMARKS_RIGHT_IRIS];
const HAND = HandLandmarker.HAND_CONNECTIONS;
const TIPS = [4, 8, 12, 16, 20];
const NAMES = ['T', 'I', 'M', 'R', 'P'];

type Map = (p: { x: number; y: number }) => { x: number; y: number };

/** The picture's mapping: raw (unmirrored) model points to the canvas, as the video is drawn. */
export function pictureMap(w: number, h: number, video: HTMLVideoElement): Map {
  const vw = video.videoWidth || CONFIG.camera.width, vh = video.videoHeight || CONFIG.camera.height;
  const sc = Math.max(w / vw, h / vh), dw = vw * sc, dh = vh * sc, ox = (w - dw) / 2, oy = (h - dh) / 2;
  return (p) => ({ x: ox + (1 - p.x) * dw, y: oy + p.y * dh });
}

function lines(g: CanvasRenderingContext2D, pts: NormalizedLandmark[], links: { start: number; end: number }[], P: Map): void {
  g.beginPath();
  for (const { start, end } of links) {
    const a = pts[start], b = pts[end];
    if (!a || !b) continue;
    const p = P(a), q = P(b);
    g.moveTo(p.x, p.y); g.lineTo(q.x, q.y);
  }
  g.stroke();
}

export function drawFace(g: CanvasRenderingContext2D, tracker: PoseTracker, P: Map): void {
  const face = tracker.faceReady && tracker.faceTracking() ? tracker.faceLms : null;
  if (!face || face.length < 468) return;
  g.save();
  g.lineWidth = 0.6; g.strokeStyle = 'rgba(160,220,255,0.22)';
  lines(g, face, TESS, P);
  g.lineWidth = 1.4; g.strokeStyle = 'rgba(170,228,255,0.85)';
  lines(g, face, OUTLINES, P);
  if (face.length >= 478) {
    g.strokeStyle = 'rgba(255,236,170,0.95)'; g.lineWidth = 1.2;
    for (const iris of IRISES) lines(g, face, iris, P);
    // the iris centres (468 and 473)
    g.fillStyle = 'rgba(255,236,170,0.95)';
    for (const i of [468, 473]) { const p = P(face[i]); g.beginPath(); g.arc(p.x, p.y, 2.2, 0, Math.PI * 2); g.fill(); }
  }
  // expressions beside the chin
  const f = tracker.face;
  if (f) {
    const chin = P(face[152]);
    const pct = (v: number) => `${Math.round(v * 100)}`;
    tag(g, chin.x - 80, chin.y + 22, `eyes ${pct(f.eyeClosedL)}/${pct(f.eyeClosedR)} shut · mouth ${pct(f.jawOpen)} · lips round ${pct(f.pucker)} · smile ${pct(f.smile)}`);
  }
  g.restore();
}

export function drawHands(g: CanvasRenderingContext2D, tracker: PoseTracker, P: Map): void {
  g.save();
  g.lineCap = 'round';
  g.font = 'bold 10px ui-monospace, Consolas, monospace';
  tracker.handLms.forEach((hand, hi) => {
    g.strokeStyle = 'rgba(255,154,213,0.7)'; g.lineWidth = 1.8;
    lines(g, hand, HAND, P);
    for (let i = 0; i < hand.length; i++) {
      if (TIPS.includes(i)) continue;
      const p = P(hand[i]);
      g.fillStyle = 'rgba(255,205,232,0.85)'; g.beginPath(); g.arc(p.x, p.y, 2.2, 0, Math.PI * 2); g.fill();
    }
    const d = [tracker.fingers.left, tracker.fingers.right].find((x) => x?.lmIndex === hi) ?? null;
    TIPS.forEach((t, f) => {
      const p = P(hand[t]);
      const straight = d ? d.extended[f] : true;
      g.lineWidth = 1.6;
      g.strokeStyle = '#ff9ad5'; g.fillStyle = straight ? '#ff9ad5' : 'rgba(0,0,0,0.35)';
      g.beginPath(); g.arc(p.x, p.y, 5, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#fff4fa';
      g.fillText(NAMES[f], p.x + 7, p.y - 6);
    });
    if (d) {
      const wr = P(hand[0]);
      tag(g, wr.x - 30, wr.y + 22, `${d.open === 5 ? 'open hand' : d.open === 0 ? 'fist' : d.open + ' fingers'} · ${NAMES.filter((_, i) => d.extended[i]).join('') || '-'}`);
    }
  });
  g.restore();
}

function tag(g: CanvasRenderingContext2D, x: number, y: number, s: string): void {
  g.font = '11px ui-monospace, Consolas, monospace';
  const w = g.measureText(s).width;
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x - 4, y - 12, w + 8, 16);
  g.fillStyle = '#f2eadb'; g.fillText(s, x, y);
}
