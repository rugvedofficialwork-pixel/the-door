/**
 * The side branches' sound lab (branches-lab.html): every branch cue with a play button, its live controls, and a
 * top-down map of where each sound is right now. "Measure levels" plays each cue (silently, into a meter) and
 * compares its loudness with a narrator sentence, against the target in cues.json.
 */
import cuesJson from '../spatial-engine/cues.json';
import { Engine } from '../spatial-engine/src/engine';
import { BRANCH_ASSETS, loadAsset } from '../spatial-engine/src/cues/branches';
import type { CueFile, CueHandle } from '../spatial-engine/src/types';

const CUES = cuesJson as unknown as CueFile & { branchSpaces: Record<string, { seconds: number; preDelayMs: number; damping: number; level: number }> };
type Def = { label?: string; db?: number; knockDb?: number; [k: string]: unknown };

/** Lab entries: which cue, with which options, which live control (a 0..1 slider) and how long to measure. */
interface Entry { id: string; title: string; opts?: Record<string, unknown>; control?: { name: string; map?: (v: number) => unknown }; sec: number; targetDb?: number; space?: string }
const ECHO_WALLS = [
  { az: -60, el: 5, dist: 8, db: -10, delay: 0.45 },
  { az: 70, el: 0, dist: 14, db: -16, delay: 1.1, lp: 3000 },
  { az: 10, el: 10, dist: 22, db: -24, delay: 1.9, lp: 1500 },
];
const GROUPS: { name: string; entries: Entry[] }[] = [
  { name: 'The Cave of Echoes', entries: [
    { id: 'br.cave.outside', title: 'The day behind you (slider = walking in)', control: { name: 'in' }, sec: 6, space: 'cave.outside' },
    { id: 'br.cave.step', title: 'A step with its reply', opts: { i: 2 }, sec: 1.2, space: 'cave.passage' },
    { id: 'br.cave.lantern', title: 'The lantern (slider = where the hand is)', control: { name: 'pos', map: (v) => ({ x: v, y: 0.5 }) }, sec: 6, space: 'cave.passage' },
    { id: 'br.cave.drips', title: 'Drips (slider = stillness)', control: { name: 'stillness' }, sec: 14, space: 'cave.chamber' },
    { id: 'br.cave.air', title: 'The chamber\'s stillness', sec: 8, space: 'cave.chamber' },
    { id: 'br.cave.out', title: 'The lantern goes out', sec: 2.5, space: 'cave.chamber' },
    { id: 'br.cave.echo', title: 'A thought, echoed', opts: { walls: ECHO_WALLS }, sec: 6, targetDb: -10, space: 'cave.chamber' },
    { id: 'br.cave.daylight', title: 'Daylight far ahead', sec: 8, space: 'cave.chamber' },
    { id: 'br.cave.return', title: 'Out into the air', sec: 8, space: 'cave.outside' },
  ] },
  { name: 'The Portals', entries: [
    { id: 'br.portal.hum', title: 'Portal 1 (slider = open)', opts: { n: 1 }, control: { name: 'open' }, sec: 6, targetDb: -16, space: 'port.room' },
    { id: 'br.portal.hum', title: 'Portal 2 (slider = open)', opts: { n: 2 }, control: { name: 'open' }, sec: 6, targetDb: -16, space: 'port.room' },
    { id: 'br.portal.hum', title: 'Portal 3, overhead (slider = open)', opts: { n: 3 }, control: { name: 'open' }, sec: 6, targetDb: -18, space: 'port.plain' },
    { id: 'br.body.wind', title: 'Breath as wind (slider = breath)', control: { name: 'breath' }, sec: 6, space: 'port.body' },
    { id: 'br.body.heart', title: 'Your heart', sec: 6, space: 'port.body' },
    { id: 'br.plain.cloud', title: 'The heavy cloud', sec: 8, space: 'port.plain' },
    { id: 'br.plain.gust', title: 'The gust that comes back', sec: 6, space: 'port.plain' },
    { id: 'br.plain.sun', title: 'The bright patch', sec: 6, space: 'port.plain' },
    { id: 'br.above.wind', title: 'Wind, above', sec: 8, space: 'port.above' },
    { id: 'br.above.below', title: 'The weather far below (slider = rise)', control: { name: 'rise' }, sec: 8, space: 'port.above' },
    { id: 'br.trial.grey', title: 'The grey shape (slider = move it to your side)', control: { name: 'side', map: () => -1 }, sec: 8, targetDb: -8, space: 'port.plain' },
    { id: 'br.trial.ahead', title: 'The way ahead opening', sec: 8, space: 'port.plain' },
    { id: 'br.portal.close', title: 'A portal closing', opts: { n: 1 }, sec: 3, space: 'port.plain' },
    { id: 'br.voice.memory', title: 'A memory from below (optional)', sec: 5, space: 'port.above' },
  ] },
];

// ---------------------------------------------------------------- engine
let ctx: AudioContext | null = null;
let eng: Engine | null = null;
let meter: AnalyserNode | null = null;
let clipCache: Record<string, AudioBuffer[]> = {};

async function clips(id: string): Promise<AudioBuffer[]> {
  if (clipCache[id]) return clipCache[id];
  const m = await (await fetch('./audio/manifest.json')).json() as Record<string, string[]>;
  const out: AudioBuffer[] = [];
  for (const f of m[id] ?? []) out.push(await ctx!.decodeAudioData(await (await fetch(`./audio/${f}`)).arrayBuffer()));
  return (clipCache[id] = out);
}

async function start(): Promise<Engine> {
  if (eng) return eng;
  ctx = new AudioContext({ latencyHint: 'interactive' });
  await ctx.resume();
  const out = new GainNode(ctx, { gain: 1 });
  meter = new AnalyserNode(ctx, { fftSize: 2048 });
  const listen = new GainNode(ctx, { gain: 0.5 }); // the app's master level
  out.connect(meter);
  out.connect(listen).connect(ctx.destination);
  eng = new Engine({ context: ctx, cues: CUES, word: 'calm', assetsBaseUrl: './spatial/', destination: out });
  void eng.voice;
  eng.setFeature('branches', true);
  await eng.preloadAssets();
  await Promise.all(BRANCH_ASSETS.map((a) => loadAsset(eng!, a)));
  (window as unknown as { __lab: object }).__lab = { eng, measureAll, playEntry };
  return eng;
}

const running = new Map<string, CueHandle>();
async function optsFor(e: Entry): Promise<Record<string, unknown>> {
  const o = { ...(e.opts ?? {}) };
  if (e.id === 'br.cave.echo') o.buffers = await clips('br.cave.echo1');
  if (e.id === 'br.voice.memory') o.buffers = (await clips('br.port.s2.d')).slice(0, 1);
  return o;
}
async function playEntry(e: Entry): Promise<CueHandle> {
  const en = await start();
  if (e.space) en.setSpace(CUES.branchSpaces[e.space], 0.5);
  const h = en.cue(e.id, await optsFor(e));
  running.set(e.title, h);
  return h;
}

// ---------------------------------------------------------------- levels
function rmsNow(): number {
  const buf = new Float32Array(meter!.fftSize);
  meter!.getFloatTimeDomainData(buf);
  let s = 0; for (const v of buf) s += v * v;
  return s / buf.length;
}
/** Loudest stretch (mean square) while `sec` of sound plays: 1 s for steady sounds, 0.32 s for short ones. */
async function loudest(sec: number, w = 25): Promise<number> {
  const hops: number[] = [];
  const t0 = performance.now();
  while (performance.now() - t0 < sec * 1000) { hops.push(rmsNow()); await new Promise((r) => setTimeout(r, 40)); }
  let best = 0;
  for (let i = 0; i + w <= hops.length; i++) best = Math.max(best, hops.slice(i, i + w).reduce((a, b) => a + b, 0) / w);
  if (hops.length < w) best = hops.reduce((a, b) => a + b, 0) / Math.max(1, hops.length);
  return best;
}
const dB = (ms: number) => 10 * Math.log10(ms + 1e-12);

async function measureAll(): Promise<{ id: string; title: string; target: number | null; measured: number }[]> {
  const en = await start();
  // the narrator, as the app plays it (generated voice, clip volume 1 through the voice bus)
  const ref = await clips('s3.b.1'); // a main-session sentence in the same generated voice
  const voiceDone = (async () => { for (const b of ref) await en.playVoice(b, { gain: 2 }); })();
  // the narrator's speaking level: the median 0.32 s stretch of its active speech
  const hops: number[] = [];
  const t0 = performance.now(), len = Math.min(9, ref.reduce((a, b) => a + b.duration, 0) / 0.95);
  while (performance.now() - t0 < len * 1000) { hops.push(rmsNow()); await new Promise((r) => setTimeout(r, 40)); }
  const wins: number[] = [];
  for (let i = 0; i + 8 <= hops.length; i += 4) wins.push(hops.slice(i, i + 8).reduce((a, b) => a + b, 0) / 8);
  const top = Math.max(...wins);
  const active = wins.filter((v) => v > top * 0.1).sort((a, b) => a - b);
  const narr = active[Math.floor(active.length / 2)] ?? top;
  await voiceDone;
  await new Promise((r) => setTimeout(r, 1500));
  const rows: { id: string; title: string; target: number | null; measured: number }[] = [];
  for (const g of GROUPS) {
    for (const e of g.entries) {
      const def = (CUES.cues[e.id] ?? {}) as Def;
      const h = await playEntry(e);
      const short = e.sec <= 3 || e.id === 'br.cave.echo' || e.id === 'br.voice.memory';
      const m = await loudest(e.sec, short ? 8 : 25);
      h.stop(0.3);
      await new Promise((r) => setTimeout(r, 1200));
      const target = e.targetDb ?? (typeof def.db === 'number' ? def.db : typeof def.knockDb === 'number' ? def.knockDb : null);
      rows.push({ id: e.id, title: e.title, target, measured: Math.round((dB(m) - dB(narr)) * 10) / 10 });
      render(rows);
    }
  }
  return rows;
}

// ---------------------------------------------------------------- page
const $ = (s: string) => document.querySelector(s) as HTMLElement;
function render(rows: { title: string; target: number | null; measured: number }[]): void {
  $('#levels').innerHTML = '<tr><th>Cue</th><th>Target</th><th>Measured</th><th></th></tr>' + rows.map((r) => {
    const off = r.target === null ? 0 : r.measured - r.target;
    const ok = Math.abs(off) <= 4;
    return `<tr><td>${r.title}</td><td>${r.target ?? '-'} dB</td><td>${r.measured} dB</td><td class="${ok ? 'ok' : 'off'}">${r.target === null ? '' : ok ? 'within 4 dB' : `${off > 0 ? '+' : ''}${off.toFixed(1)} dB`}</td></tr>`;
  }).join('');
}

function build(): void {
  const list = $('#list');
  for (const g of GROUPS) {
    const h = document.createElement('h2'); h.textContent = g.name; list.appendChild(h);
    for (const e of g.entries) {
      const row = document.createElement('div'); row.className = 'row';
      const def = (CUES.cues[e.id] ?? {}) as Def;
      row.innerHTML = `<button class="play">Play</button><button class="stop">Stop</button><div class="t"><b>${e.title}</b><small>${e.id} · ${def.label ?? ''}</small></div>`;
      if (e.control) {
        const s = document.createElement('input'); s.type = 'range'; s.min = '0'; s.max = '1'; s.step = '0.01'; s.value = '0';
        s.addEventListener('input', () => eng?.cueControl(e.id, e.control!.name, e.control!.map ? e.control!.map(Number(s.value)) : Number(s.value)));
        row.appendChild(s);
      }
      row.querySelector('.play')!.addEventListener('click', () => void playEntry(e));
      row.querySelector('.stop')!.addEventListener('click', () => { running.get(e.title)?.stop(0.5); });
      list.appendChild(row);
    }
  }
  $('#measure').addEventListener('click', async () => { ($('#measure') as HTMLButtonElement).disabled = true; await measureAll(); ($('#measure') as HTMLButtonElement).disabled = false; });
  $('#stopall').addEventListener('click', () => eng?.stopAll({ fadeSec: 0.5 }));
  drawMap();
}

/** Top-down map: you in the middle facing up; distance on a log scale (rings at 1, 3, 10 and 30 m). */
function drawMap(): void {
  const cv = $('#map') as HTMLCanvasElement, g = cv.getContext('2d')!;
  const W = cv.width, H = cv.height, cx = W / 2, cy = H / 2, R = W * 0.46;
  const rOf = (d: number) => R * Math.min(1, Math.log10(1 + d) / Math.log10(41));
  const frame = () => {
    g.clearRect(0, 0, W, H);
    g.strokeStyle = 'rgba(60,60,80,0.18)'; g.fillStyle = 'rgba(60,60,80,0.55)'; g.font = '11px Manrope, sans-serif';
    for (const d of [1, 3, 10, 30]) { g.beginPath(); g.arc(cx, cy, rOf(d), 0, Math.PI * 2); g.stroke(); g.fillText(`${d} m`, cx + 3, cy - rOf(d) - 3); }
    g.fillText('front', cx - 14, 12); g.fillText('behind', cx - 18, H - 4); g.fillText('left', 4, cy - 4); g.fillText('right', W - 30, cy - 4);
    g.fillStyle = '#2c2b33'; g.beginPath(); g.arc(cx, cy, 6, 0, Math.PI * 2); g.fill();
    for (const s of eng?.activeSources() ?? []) {
      const a = (s.pos.az * Math.PI) / 180, r = rOf(s.pos.dist) * Math.cos((s.pos.el * Math.PI) / 180);
      const x = cx + Math.sin(a) * r, y = cy - Math.cos(a) * r;
      const lv = Math.min(1, s.level);
      g.fillStyle = s.bus === 'voice' ? `rgba(184,134,47,${0.3 + 0.7 * lv})` : s.bus === 'bed' ? `rgba(70,120,170,${0.25 + 0.6 * lv})` : `rgba(150,70,120,${0.3 + 0.7 * lv})`;
      g.beginPath(); g.arc(x, y, 4 + 10 * lv, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(40,40,50,0.8)'; g.fillText(`${s.label} (el ${Math.round(s.pos.el)})`, x + 8, y + 3);
    }
    requestAnimationFrame(frame);
  };
  frame();
}

build();
