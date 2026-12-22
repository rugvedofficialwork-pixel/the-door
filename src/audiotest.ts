/**
 * ?audiotest=1 — finding the crackle. One narration line is played five ways, one after another or one at a time:
 *
 *   A  the clip alone, straight to the speakers (no voice processing, no 3D engine, no limiter)
 *   B  the same line through the 3D engine, as in the story
 *   C  B, with the three camera models running (body, hands, face)
 *   D  C, with the microphone open as the cave's live echo opens it
 *   E  D, with the cave's background sounds playing
 *   F  E, with the sound turning with your head (the cave's followHead): every 3D sound re-aimed 20 times a second
 *
 * A dropout counter runs all the time: Chrome's own count of audio underruns (AudioContext.playbackStats), or, where
 * that is missing, an estimate from the sound clock falling behind the wall clock. The camera models' time per frame and where they run (GPU or
 * CPU) are shown beside it. Listen at your usual volume and note which versions crackle.
 */
import { CONFIG } from './config';
import { cue, stopCue } from './audio/spatial';
import { getCtx } from './audio/drone';
import { lineClips, speak } from './speech';
import type { PoseTracker } from './tracking/pose';
import { followHead, stopFollowingHead } from './branches/run';

const LINES: [string, string][] = [
  ['br.cave.live.2', 'Cave: “Your own voice goes out into the stone…”'],
  ['acc.glow', 'Acceptance: “And then, without you doing anything, the cave begins to glow…”'],
  ['s2.m5.a', 'Stage 2: “Whatever is actually true for you right now…”'],
  ['s3.d.intro2', 'Field: “You get to decide who you are in this exact moment…”'],
];
const BEDS = ['br.cave.air', 'br.cave.drips', 'br.lake.water'];
type Mode = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
const MODES: [Mode, string][] = [
  ['A', 'The clip alone (straight to the speakers)'],
  ['B', 'Through the 3D engine, as in the story'],
  ['C', 'B + the three camera models running'],
  ['D', 'C + the microphone open (as in the cave)'],
  ['E', 'D + the cave’s background sounds'],
  ['F', 'E + the sound turning with your head, as in the cave (turn your head slowly while it plays)'],
];

export function runAudioTest(tracker: PoseTracker, cameraOn: boolean): void {
  const ctx = getCtx();
  const panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;inset:24px;z-index:60;max-width:760px;margin:auto;overflow:auto;padding:22px 26px;border-radius:14px;background:rgba(14,16,20,.94);color:#e8e2d0;font:14px/1.5 system-ui,sans-serif';
  document.body.appendChild(panel);

  // ---- the dropout counter: steps in (wall clock - sound clock)
  let drops = 0, worst = 0, base: number | null = null;
  const stats = (ctx as AudioContext & { playbackStats?: { underrunEvents?: number } }).playbackStats;
  const watch = () => {
    const ts = ctx.getOutputTimestamp();
    if (ts.performanceTime && ts.contextTime !== undefined && ctx.state === 'running') {
      const lag = ts.performanceTime / 1000 - ts.contextTime;
      if (base === null) base = lag;
      const step = lag - base;
      if (step > 0.008) { drops++; worst = Math.max(worst, step * 1000); base = lag; }
      else if (step < 0) base = lag; // jitter downwards: follow it
    }
    requestAnimationFrame(watch);
  };
  watch();

  // ---- what runs for each mode
  let mic: MediaStream | null = null;
  const setLoad = async (m: Mode) => {
    tracker.paused = m === 'A' || m === 'B';
    tracker.faceAlways = !tracker.paused; tracker.handsEnabled = !tracker.paused; tracker.breathSource = 'hand';
    const wantMic = m === 'D' || m === 'E' || m === 'F';
    if (wantMic && !mic) {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).catch(() => null);
      if (mic) { const a = ctx.createAnalyser(); ctx.createMediaStreamSource(mic).connect(a); } // listened to, never played
    }
    if (!wantMic && mic) { mic.getTracks().forEach((t) => t.stop()); mic = null; }
    for (const b of BEDS) (m === 'E' || m === 'F' ? cue(b) : stopCue(b, 0.5));
    if (m === 'F') followHead(tracker, true); else stopFollowingHead();
  };

  const playAlone = async (id: string) => {
    const bufs = await lineClips(id);
    for (const buf of bufs) {
      await new Promise<void>((res) => {
        const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = CONFIG.speech.playbackRate;
        s.connect(ctx.destination); s.onended = () => res(); s.start();
      });
      await new Promise((r) => setTimeout(r, 600));
    }
  };

  const results: Partial<Record<Mode, string>> = {};
  let busy = false;
  const play = async (m: Mode) => {
    if (busy) return;
    busy = true; render(m);
    await setLoad(m);
    await new Promise((r) => setTimeout(r, 1500)); // let the models warm up
    drops = 0; worst = 0; base = null;
    const under0 = stats?.underrunEvents ?? 0;
    let modelMax = 0;
    const t = setInterval(() => { modelMax = Math.max(modelMax, tracker.detectMs); }, 200);
    const id = lineSel.value;
    if (m === 'A') await playAlone(id); else await speak(id);
    clearInterval(t);
    // Chrome's own count of audio underruns when it has one; otherwise the clock estimate
    const gaps = stats?.underrunEvents !== undefined ? `${stats.underrunEvents - under0} dropouts` : `about ${drops} dropouts (estimated)${drops ? `, worst ${worst.toFixed(0)} ms` : ''}`;
    results[m] = `${gaps}${m >= 'C' ? ` · models up to ${modelMax.toFixed(0)} ms/frame` : ''}`;
    if (m === 'F') stopFollowingHead();
    busy = false; render(null);
  };

  const lineSel = document.createElement('select');
  lineSel.style.cssText = 'font:inherit;padding:4px 6px;margin:4px 0 12px;max-width:100%';
  for (const [id, label] of LINES) lineSel.append(new Option(label, id));

  const body = document.createElement('div');
  panel.innerHTML = `<h2 style="margin:0 0 6px;font-weight:500">Finding the crackle</h2>
    <p style="margin:0 0 10px;color:#b9b2a0">Use your in-ear monitors at your usual volume (24). Play each version and note which ones crackle.
    “Play all” runs A to F with a short gap. Camera: ${cameraOn ? 'on' : '<b>off</b> (C to E then test nothing extra)'}.</p>`;
  panel.append(lineSel, body);
  const live = document.createElement('div');
  live.style.cssText = 'margin-top:14px;color:#9fb;font:12px ui-monospace,Consolas,monospace';
  panel.append(live);
  setInterval(() => {
    const l = tracker.lastMs;
    live.textContent = `now: ${stats?.underrunEvents !== undefined ? `dropouts ${stats.underrunEvents}` : `about ${drops} dropouts (estimated)`} · camera models on ${tracker.delegate} · ${tracker.paused ? 'paused' : `${tracker.detectMs.toFixed(1)} ms/frame (pose ${l.pose.toFixed(0)}, hands ${l.hands.toFixed(0)}, face ${l.face.toFixed(0)})`} · mic ${mic ? 'open' : 'closed'} · audio buffer ${(ctx.baseLatency * 1000).toFixed(0)} ms`;
  }, 300);

  function render(playing: Mode | null): void {
    body.innerHTML = '';
    for (const [m, label] of MODES) {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:12px;align-items:center;padding:7px 0;border-top:1px solid #2a2d33';
      const b = document.createElement('button');
      b.textContent = playing === m ? 'Playing…' : `Play ${m}`;
      b.disabled = playing !== null;
      b.style.cssText = 'font:inherit;min-width:96px;padding:5px 10px;border-radius:8px;border:1px solid #5a5446;background:#2a2620;color:#f2e6c8;cursor:pointer';
      b.onclick = () => void play(m);
      const t = document.createElement('div');
      t.innerHTML = `<div>${label}</div><div style="color:#9fb;font-size:12px">${results[m] ?? ''}</div>`;
      row.append(b, t);
      body.append(row);
    }
    const all = document.createElement('button');
    all.textContent = 'Play all, A to F';
    all.disabled = playing !== null;
    all.style.cssText = 'font:inherit;margin-top:12px;padding:6px 14px;border-radius:8px;border:1px solid #7a6a46;background:#3a3020;color:#f2e6c8;cursor:pointer';
    all.onclick = async () => { for (const [m] of MODES) { await play(m); await new Promise((r) => setTimeout(r, 1200)); } };
    body.append(all);
  }
  render(null);
}
