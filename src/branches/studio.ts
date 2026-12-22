/**
 * The branches' studio view, for working on them: off by default (27 Nov); V toggles it while a side branch plays,
 * and ?studio=1 starts with it on.
 *
 *   On the picture: the body as tracked (pose skeleton, both hands' 21 points with their bones, the face's key
 *   points), drawn exactly over the mirrored, object-fit: cover camera image; the hand's cup reading and the head
 *   turn in degrees beside them.
 *   In a panel on the right: the stage and the live gesture (what it is waiting for); the body as read (hand
 *   heights, cupped or not, head lift, head turn, motion, spread, chest); the story's values (portal open, rise,
 *   stillness, ...); the current space; a top-down radar of every live sound (you in the middle, facing up;
 *   rings at 1, 3, 10 and 30 m); and the list of those sounds with angle, height, distance and level.
 */
import { CONFIG } from '../config';
import { getEngine } from '../audio/spatial';
import { getCtx } from '../audio/drone';
import { state } from '../state';
import type { PoseTracker } from '../tracking/pose';
import { live } from './common';
import { readCup } from './gestures/cave';
import type { Body } from './gestures/body';
import type { GestureSession } from './gestures/session';
import { hooks } from './hooks';
import { drawFace, drawHands } from '../visuals/trackingView';
import { FINGERS } from '../tracking/pose';

const POSE_LINKS: [number, number][] = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [15, 17], [15, 19], [16, 18], [16, 20]];

export class Studio {
  // (27 Nov) off by default: participants see only the story; V (or ?studio=1) shows it while working on the branches
  visible = new URLSearchParams(location.search).get('studio') === '1';
  private panel = document.createElement('div');
  private radar = document.createElement('canvas');
  private text = document.createElement('div');
  private lastPanel = 0;
  /** Audio dropouts (Chrome's underrun count) per part of the story, and the picture's frame rate. */
  private drops = new Map<string, number>();
  private lastUnder: number | null = null;
  private fps = 60;
  private lastFrameAt = 0;

  constructor(private tracker: PoseTracker, private session: GestureSession) {
    this.panel.id = 'studio';
    this.panel.style.cssText = 'position:fixed;top:10px;right:10px;bottom:10px;width:300px;z-index:40;padding:10px 12px;border-radius:10px;background:rgba(10,12,16,.72);color:#d8e6e0;font:11.5px/1.45 ui-monospace,Consolas,monospace;overflow:auto;pointer-events:none;display:none;backdrop-filter:blur(3px)';
    this.radar.width = 276; this.radar.height = 276;
    this.radar.style.cssText = 'display:block;width:276px;height:276px;margin:6px 0';
    this.panel.append(this.text, this.radar);
    document.body.appendChild(this.panel);
  }

  toggle(): void { this.visible = !this.visible; }

  /** Each frame while a branch plays (and once with on=false when it ends). */
  frame(ctx: CanvasRenderingContext2D, w: number, h: number, video: HTMLVideoElement, now: number, on: boolean): void {
    if (this.lastFrameAt) this.fps += (1000 / Math.max(1, now - this.lastFrameAt) - this.fps) * 0.05;
    this.lastFrameAt = now;
    this.countDrops(on);
    const show = on && this.visible;
    this.panel.style.display = show ? 'block' : 'none';
    if (!show) return;
    const b = this.session.body;
    this.overlay(ctx, w, h, video, b);
    if (now - this.lastPanel > 120) { this.lastPanel = now; this.updatePanel(b); this.drawRadar(b); }
  }

  /** The body as tracked, over the picture. */
  private overlay(g: CanvasRenderingContext2D, w: number, h: number, video: HTMLVideoElement, b: Body | null): void {
    const vw = video.videoWidth || CONFIG.camera.width, vh = video.videoHeight || CONFIG.camera.height;
    const sc = Math.max(w / vw, h / vh), dw = vw * sc, dh = vh * sc, ox = (w - dw) / 2, oy = (h - dh) / 2;
    const P = (p: { x: number; y: number }) => ({ x: ox + (1 - p.x) * dw, y: oy + p.y * dh }); // raw (unmirrored) points
    const M = (p: { x: number; y: number }) => ({ x: ox + p.x * dw, y: oy + p.y * dh }); // already mirrored
    const tr = this.tracker;
    g.save();
    g.lineCap = 'round';
    const lm = tr.landmarks;
    if (lm && tr.signals.tracking) {
      g.strokeStyle = 'rgba(127,214,164,0.75)'; g.lineWidth = 2;
      for (const [a, c] of POSE_LINKS) { const p = P(lm[a]), q = P(lm[c]); g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); }
      for (const i of [11, 12, 13, 14, 15, 16]) { const p = P(lm[i]); g.fillStyle = i >= 15 ? '#ffd166' : '#7fd6a4'; g.beginPath(); g.arc(p.x, p.y, 4, 0, Math.PI * 2); g.fill(); }
    }
    // detailed tracking: every finger of both hands, and the full face mesh (src/visuals/trackingView.ts)
    drawHands(g, tr, P);
    drawFace(g, tr, P);
    // the cup reading beside each hand
    g.font = '12px ui-monospace, Consolas, monospace';
    for (const hand of b?.hands ?? []) {
      const c = readCup(hand), pc = M(c.palm);
      g.strokeStyle = c.cup ? 'rgba(255,190,90,0.95)' : 'rgba(255,255,255,0.5)'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(pc.x, pc.y, 6, 0, Math.PI * 2); g.stroke();
      const wr = M(hand[0]);
      label(g, wr.x + 10, wr.y + 40, `${c.cup ? 'CUP' : 'open'} · open ${c.open.toFixed(2)} · palm ${c.size.toFixed(2)}`);
    }
    // the face: key points, and the head turn and lift beside the head
    const face = tr.faceReady ? tr.faceLms : null;
    if (face && face.length > 300) {
      const nose = P(face[1]), top = P(face[10]);
      if (b?.yaw != null) {
        // an arrow from the nose showing which way you are turned (screen-mirrored: your right is the screen's right)
        const len = 40, a = (b.yaw * Math.PI) / 180;
        g.strokeStyle = 'rgba(160,220,255,0.9)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(nose.x, nose.y); g.lineTo(nose.x + Math.sin(a) * len, nose.y - 6); g.stroke();
      }
      label(g, top.x + 26, top.y - 6, `turn ${b?.yaw == null ? '-' : Math.round(b.yaw) + '°'} · lift ${(b?.headLift ?? 0).toFixed(2)}`);
    }
    g.restore();
  }

  /** Counted even while the panel is hidden, so a whole run can be read at the end. */
  private countDrops(on: boolean): void {
    const st = (getCtx() as AudioContext & { playbackStats?: { underrunEvents?: number } }).playbackStats;
    const u = st?.underrunEvents;
    if (u === undefined) return;
    if (this.lastUnder !== null && u > this.lastUnder && on) {
      const k = state.part || '-';
      this.drops.set(k, (this.drops.get(k) ?? 0) + (u - this.lastUnder));
    }
    this.lastUnder = u;
  }

  private updatePanel(b: Body | null): void {
    const cur = this.session.current;
    const eng = getEngine();
    const row = (k: string, v: string) => `<div style="display:flex;gap:8px"><span style="color:#8aa;min-width:96px">${k}</span><span>${v}</span></div>`;
    const bar = (v: number) => `<span style="display:inline-block;width:90px;height:7px;background:#223;border-radius:4px;vertical-align:middle;overflow:hidden"><i style="display:block;height:100%;width:${Math.round(v * 100)}%;background:#7fd6a4"></i></span> ${v.toFixed(2)}`;
    const H = (s: string) => `<div style="margin:8px 0 3px;color:#ffd9a0;letter-spacing:.06em">${s}</div>`;
    let html = H('STAGE') + `<div>${esc(state.beat || '-')}</div>`;
    {
      const total = [...this.drops.values()].reduce((a, c) => a + c, 0);
      const per = [...this.drops.entries()].map(([k, v]) => `${esc(k)} ${v}`).join(' · ');
      const tr = this.tracker;
      html += H('AUDIO DROPOUTS') + `<div style="color:${total ? '#ff9a7a' : '#9fb'}">${total} in this run${per ? ` (${per})` : ''}</div>`;
      html += `<div style="color:#bcd">picture ${Math.round(this.fps)} fps · camera models ${tr.paused ? 'paused' : `${tr.detectMs.toFixed(0)} ms/frame`} on ${tr.delegate}</div>`;
    }
    html += H('GESTURE') + `<div>${cur ? `<b>${esc(cur.name)}</b>${cur.info ? '<br>' + esc(cur.info()) : ''}` : 'none live'}</div>`;
    for (const f of this.session.following) html += `<div style="color:#bcd">also: ${esc(f)}</div>`;
    html += row('eyes', `asked ${esc(live.eyes)} · seen ${b?.eyesClosed == null ? '-' : b.eyesClosed ? 'CLOSED' : 'open'}${b?.eyes != null ? ' (' + b.eyes.toFixed(2) + ')' : ''}`);
    html += H('BODY');
    if (b) {
      const hand = (n: string, r: Body['left']) => row(n, r.seen ? `${bar(r.h)} x ${r.x.toFixed(2)}` : 'not seen');
      html += hand('left hand', b.left) + hand('right hand', b.right);
      html += row('hands (model)', `${b.hands.length}${b.hands.map((hh) => { const c = readCup(hh); return ` · ${c.cup ? 'CUP' : 'open'} ${c.open.toFixed(2)}`; }).join('')}`);
      for (const side of ['left', 'right'] as const) {
        const d = this.tracker.fingers[side];
        html += row(`${side} fingers`, d ? FINGERS.map((n, i) => `<span style="color:${d.extended[i] ? '#ff9ad5' : '#567'}">${n[0].toUpperCase()}</span>${Math.round((1 - d.curl[i]) * 9)}`).join(' ') + ` · ${d.handed}` : 'not seen');
      }
      const fc = this.tracker.face;
      html += row('face', fc ? `eyes shut ${fc.eyeClosedL.toFixed(2)}/${fc.eyeClosedR.toFixed(2)} · mouth ${fc.jawOpen.toFixed(2)}` : 'not seen');
      if (fc) html += row('', `lips round ${fc.pucker.toFixed(2)} · smile ${fc.smile.toFixed(2)} · brows ${fc.browUp.toFixed(2)}`);
      html += row('head turn', b.yaw == null ? 'face not seen' : `${Math.round(b.yaw)}°`);
      html += row('head lift', bar(b.headLift));
      html += row('motion', b.motion.toFixed(2)) + row('spread', bar(b.spread));
      html += row('chest', `${b.chestTouch ? 'TOUCH' : '-'} · wrists ${b.wristsApart.toFixed(2)}`);
      html += row('tracking', `${b.tracking ? 'yes' : 'no'}${this.tracker.manual ? ' (stand-ins)' : ''}${this.session.replaying ? ' (replay)' : ''}`);
    } else html += '<div>no body yet</div>';
    html += H('STORY VALUES');
    for (const [k, v] of Object.entries(hooks.params)) html += row(k + (hooks.live[k as keyof typeof hooks.live] ? ' ●' : ''), bar(v));
    html += H('SPACE') + `<div>${esc(live.space || '-')}</div>`;
    html += H('SOUNDS (az ° · el ° · dist m · level dB)');
    const src = (eng?.activeSources() ?? []).sort((a, c) => c.level - a.level).slice(0, 18);
    html += src.length ? src.map((s) => `<div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:${s.bus === 'voice' ? '#e8c07a' : s.bus === 'bed' ? '#8fb8e0' : '#e0a0c8'}">${esc(s.label)} · ${fmt(s.pos.az)} · ${fmt(s.pos.el)} · ${s.pos.dist.toFixed(1)} · ${s.level > 0 ? (20 * Math.log10(s.level)).toFixed(0) : '-∞'}</div>`).join('') : '<div>none</div>';
    html += `<div style="margin-top:8px;color:#678">V hide · M stand-ins · K record</div>`;
    this.text.innerHTML = html;
  }

  /** Top-down: you in the middle facing up; distance on a log scale. */
  private drawRadar(b: Body | null): void {
    const g = this.radar.getContext('2d')!, W = this.radar.width, cx = W / 2, cy = W / 2, R = W * 0.46;
    const rOf = (d: number) => R * Math.min(1, Math.log10(1 + d) / Math.log10(41));
    g.clearRect(0, 0, W, W);
    g.strokeStyle = 'rgba(160,200,190,0.2)'; g.fillStyle = 'rgba(160,200,190,0.55)'; g.font = '10px ui-monospace, monospace';
    for (const d of [1, 3, 10, 30]) { g.beginPath(); g.arc(cx, cy, rOf(d), 0, Math.PI * 2); g.stroke(); g.fillText(`${d}m`, cx + 3, cy - rOf(d) - 2); }
    g.beginPath(); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.stroke();
    g.fillText('front', cx - 13, 10); g.fillText('L', 2, cy - 3); g.fillText('R', W - 9, cy - 3);
    // you, and which way your head is turned
    g.fillStyle = '#e8e2d0'; g.beginPath(); g.arc(cx, cy, 5, 0, Math.PI * 2); g.fill();
    if (b?.yaw != null) {
      const a = (b.yaw * Math.PI) / 180;
      g.strokeStyle = 'rgba(160,220,255,0.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(a) * 26, cy - Math.cos(a) * 26); g.stroke(); g.lineWidth = 1;
    }
    for (const s of getEngine()?.activeSources() ?? []) {
      const a = (s.pos.az * Math.PI) / 180, r = rOf(s.pos.dist) * Math.cos((s.pos.el * Math.PI) / 180);
      const x = cx + Math.sin(a) * r, y = cy - Math.cos(a) * r, lv = Math.min(1, s.level * 3);
      g.fillStyle = s.bus === 'voice' ? `rgba(232,192,122,${0.35 + 0.65 * lv})` : s.bus === 'bed' ? `rgba(143,184,224,${0.3 + 0.6 * lv})` : `rgba(224,160,200,${0.35 + 0.65 * lv})`;
      g.beginPath(); g.arc(x, y, 3 + 7 * lv, 0, Math.PI * 2); g.fill();
      if (s.pos.el > 20) { g.strokeStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(x, y, 5 + 7 * lv, 0, Math.PI * 2); g.stroke(); } // overhead
    }
  }
}

const fmt = (v: number) => `${v >= 0 ? '+' : ''}${Math.round(v)}°`;
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
function label(g: CanvasRenderingContext2D, x: number, y: number, s: string): void {
  const w = g.measureText(s).width;
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x - 4, y - 12, w + 8, 17);
  g.fillStyle = '#f2eadb'; g.fillText(s, x, y);
}
