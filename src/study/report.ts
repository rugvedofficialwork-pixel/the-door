/**
 * (27 Nov) The session report, shown from the end card: how the face changed across the session.
 *
 * Only eyes-open seconds are compared (a face with closed eyes reads differently), each smoothed over 15 s.
 * The summary compares the opening breath with the closing breath, the two eyes-open stretches that frame the
 * session, measured against the person's own face, not anyone else's.
 */
import type { ExprSample } from './expression';

const C = { brow: '#3987e5', smile: '#d95926', blink: '#199e70' }; // validated together on the dark surface (dataviz)

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);

interface Series { key: 'brow' | 'smile' | 'blink'; title: string; unit: string; color: string; fmt: (v: number) => string; value: (s: ExprSample[], i: number) => number | null }

/** A rolling mean over eyes-open seconds; null where the eyes were mostly closed or no face was seen. */
function rolling(samples: ExprSample[], i: number, pick: (s: ExprSample) => number, win = 15, need = 3): number | null {
  const s = samples[i];
  if (!s.seen || s.open < 0.6) return null;
  const vals: number[] = [];
  for (let j = Math.max(0, i - win + 1); j <= i; j++) if (samples[j].seen && samples[j].open >= 0.6) vals.push(pick(samples[j]));
  return vals.length >= need ? mean(vals) : null;
}

const SERIES: Series[] = [
  { key: 'brow', title: 'Brow lowering, frowning (AU4)', unit: '', color: C.brow, fmt: (v) => v.toFixed(2), value: (s, i) => rolling(s, i, (x) => x.brow) },
  { key: 'smile', title: 'Smiling (AU12)', unit: '', color: C.smile, fmt: (v) => v.toFixed(2), value: (s, i) => rolling(s, i, (x) => x.smile) },
  { key: 'blink', title: 'Blinks per minute', unit: '/min', color: C.blink, fmt: (v) => v.toFixed(0), value: (s, i) => rolling(s, i, (x) => x.blinks * 60, 30, 15) }, // a rate needs enough seconds behind it
];

function summary(samples: ExprSample[]) {
  const open = (p: (s: ExprSample) => boolean) => samples.filter((s) => s.seen && s.open >= 0.6 && p(s));
  const first = open((s) => s.part === '1'), last = open((s) => s.part === '3');
  const pair = (pick: (s: ExprSample) => number) => ({ a: mean(first.map(pick)), b: mean(last.map(pick)) });
  return {
    n: { first: first.length, last: last.length },
    // (27 Nov) no head movement; a smile with raised cheeks (AU6 with AU12) is the more telling smile
    brow: pair((s) => s.brow), smile: pair((s) => s.smile), felt: pair((s) => Math.min(s.smile, s.cheek)), blink: pair((s) => s.blinks * 60),
  };
}

function tile(label: string, p: { a: number; b: number }, fmt: (v: number) => string, note: string): string {
  if (!Number.isFinite(p.a) || !Number.isFinite(p.b)) return `<div class="rp-tile"><span class="rp-k">${esc(label)}</span><span class="rp-v">—</span><span class="rp-d">not enough eyes-open time to compare</span></div>`;
  const ch = p.a > 1e-6 ? ((p.b - p.a) / p.a) * 100 : 0;
  const word = Math.abs(ch) < 5 ? 'about the same' : `${ch > 0 ? 'up' : 'down'} ${Math.abs(ch).toFixed(0)}%`;
  return `<div class="rp-tile"><span class="rp-k">${esc(label)}</span><span class="rp-v">${esc(fmt(p.a))} → ${esc(fmt(p.b))}</span><span class="rp-d">${esc(word)}</span><span class="rp-d">${esc(note)}</span></div>`;
}

export function showReport(samples: ExprSample[], partName: (p: string) => string, meta: { word: string }, onClose: () => void, files: { json: () => string; csv: () => string }): void {
  document.getElementById('report')?.remove();
  const el = document.createElement('div');
  el.id = 'report';
  const sum = summary(samples);
  const dur = samples.length ? samples[samples.length - 1].t + 1 : 0;
  const seenPct = samples.length ? Math.round((samples.filter((s) => s.seen).length / samples.length) * 100) : 0;
  el.innerHTML = `
  <div class="rp-in">
    <div class="rp-head">
      <div><p class="rp-eyebrow">Session report · ${esc(meta.word)}</p><h2>How the face changed</h2>
      <p class="rp-note">${Math.round(dur / 60)} min recorded, face seen ${seenPct}% of the time. The opening breath (${sum.n.first} s with eyes open) is compared with the closing breath (${sum.n.last} s). Numbers only; no pictures were kept.</p></div>
      <button class="rp-close" id="rp-close">Close</button>
    </div>
    <div class="rp-tiles">
      ${tile('Brow lowering (AU4)', sum.brow, (v) => v.toFixed(2), 'the clearest sign: lower goes with less negative feeling')}
      ${tile('Smiling (AU12)', sum.smile, (v) => v.toFixed(2), 'a weaker, more social sign')}
      ${tile('Smile with raised cheeks (AU6 + AU12)', sum.felt, (v) => v.toFixed(2), 'the smile more often felt')}
      ${tile('Blinks per minute', sum.blink, (v) => v.toFixed(0), 'follows arousal; mixed evidence')}
    </div>
    <div class="rp-charts" id="rp-charts"></div>
    <div class="rp-foot">
      <button id="rp-csv">Save the data (CSV)</button><button id="rp-json">Save the data (JSON)</button>
      <span class="rp-note">Scores run 0 to 1 (MediaPipe's expression scores, which correspond loosely to the action units named). Lines show eyes-open seconds only, averaged over 15 s (blinks over 30 s). Gaps are eyes closed or no face seen. These are facial movements, not feelings: read them beside what the person reports (Barrett et al., 2019).</span>
    </div>
  </div>`;
  document.body.appendChild(el);
  el.querySelector('#rp-close')!.addEventListener('click', () => { el.remove(); onClose(); });
  const save = (name: string, data: string, type: string) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  el.querySelector('#rp-csv')!.addEventListener('click', () => save(`door-expressions-${stamp}.csv`, files.csv(), 'text/csv'));
  el.querySelector('#rp-json')!.addEventListener('click', () => save(`door-expressions-${stamp}.json`, files.json(), 'application/json'));
  drawCharts(el.querySelector('#rp-charts')!, samples, partName, dur);
}

function drawCharts(host: HTMLElement, samples: ExprSample[], partName: (p: string) => string, dur: number): void {
  const W = 900, H = 150, L = 44, R = 12, T = 22, B = 22;
  const x = (t: number) => L + (t / Math.max(1, dur)) * (W - L - R);
  // the parts, as bands behind every chart
  const bands: { a: number; b: number; part: string }[] = [];
  for (const s of samples) {
    const last = bands[bands.length - 1];
    if (last && last.part === s.part) last.b = s.t + 1; else bands.push({ a: s.t, b: s.t + 1, part: s.part });
  }
  const values = SERIES.map((se) => samples.map((_, i) => se.value(samples, i)));
  host.innerHTML = SERIES.map((se, k) => {
    const vs = values[k].filter((v): v is number => v !== null);
    const max = vs.length ? Math.max(...vs) : 1;
    const top = se.key === 'blink' ? Math.max(10, Math.ceil(max / 10) * 10) : Math.max(0.1, Math.ceil(max * 10) / 10);
    const y = (v: number) => T + (1 - v / top) * (H - T - B);
    // the line, broken where there is no value
    let d = '', pen = false;
    values[k].forEach((v, i) => { if (v === null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(samples[i].t).toFixed(1)},${y(v).toFixed(1)}`; pen = true; });
    const ticks = [0, top / 2, top];
    const band = bands.map((b, i) => `<rect x="${x(b.a).toFixed(1)}" y="${T}" width="${Math.max(0, x(b.b) - x(b.a)).toFixed(1)}" height="${H - T - B}" fill="var(--rp-band${i % 2})"/>`).join('');
    const labels = k === 0 ? bands.filter((b) => x(b.b) - x(b.a) > 60).map((b) => `<text x="${(x(b.a) + 4).toFixed(1)}" y="${T - 6}" class="rp-part">${esc(partName(b.part))}</text>`).join('') : '';
    return `<figure class="rp-fig"><figcaption><span class="rp-swatch" style="background:${se.color}"></span>${esc(se.title)}</figcaption>
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" data-k="${k}" role="img" aria-label="${esc(se.title)} over the session">
        ${band}${labels}
        ${ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="rp-grid"/><text x="${L - 6}" y="${y(v) + 4}" class="rp-tick" text-anchor="end">${se.key === 'blink' ? v.toFixed(0) : v.toFixed(2)}</text>`).join('')}
        <path d="${d}" fill="none" stroke="${se.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
        <line class="rp-cross" x1="0" x2="0" y1="${T}" y2="${H - B}" visibility="hidden"/>
        <circle class="rp-dot" r="4" fill="${se.color}" stroke="var(--rp-surface)" stroke-width="2" visibility="hidden"/>
        ${k === SERIES.length - 1 ? [0, dur / 2, dur].map((t) => `<text x="${x(t)}" y="${H - 6}" class="rp-tick" text-anchor="${t === 0 ? 'start' : t === dur ? 'end' : 'middle'}">${Math.round(t / 60)} min</text>`).join('') : ''}
      </svg></figure>`;
  }).join('') + '<div class="rp-tip" id="rp-tip" hidden></div>';
  // hover: one crosshair across all three charts, with the values at that moment
  const tip = host.querySelector<HTMLElement>('#rp-tip')!;
  const svgs = [...host.querySelectorAll<SVGSVGElement>('svg')];
  const at = (clientX: number, svg: SVGSVGElement) => {
    const r = svg.getBoundingClientRect(), px = ((clientX - r.left) / r.width) * W;
    const t = ((px - L) / (W - L - R)) * dur;
    let i = samples.findIndex((s) => s.t >= t); if (i < 0) i = samples.length - 1;
    return Math.max(0, i);
  };
  const move = (e: PointerEvent) => {
    if (!samples.length) return;
    const i = at(e.clientX, e.currentTarget as SVGSVGElement), s = samples[i];
    svgs.forEach((svg, k) => {
      const v = values[k][i], cx = x(s.t);
      const cross = svg.querySelector('.rp-cross')!, dot = svg.querySelector('.rp-dot')!;
      cross.setAttribute('x1', String(cx)); cross.setAttribute('x2', String(cx)); cross.setAttribute('visibility', 'visible');
      if (v === null) dot.setAttribute('visibility', 'hidden');
      else {
        const vs = values[k].filter((q): q is number => q !== null), max = vs.length ? Math.max(...vs) : 1;
        const top = SERIES[k].key === 'blink' ? Math.max(10, Math.ceil(max / 10) * 10) : Math.max(0.1, Math.ceil(max * 10) / 10);
        dot.setAttribute('cx', String(cx)); dot.setAttribute('cy', String(T + (1 - v / top) * (H - T - B))); dot.setAttribute('visibility', 'visible');
      }
    });
    tip.hidden = false;
    tip.innerHTML = `<b>${Math.floor(s.t / 60)}:${String(Math.floor(s.t % 60)).padStart(2, '0')}</b> · ${esc(partName(s.part))}${s.open < 0.6 ? ' · eyes closed' : ''}<br>` +
      SERIES.map((se, k) => `<span class="rp-swatch" style="background:${se.color}"></span>${esc(se.title)}: ${values[k][i] === null ? '—' : esc(se.fmt(values[k][i]!))}`).join('<br>');
    const hr = host.getBoundingClientRect();
    tip.style.left = `${Math.min(hr.width - 260, Math.max(0, e.clientX - hr.left + 14))}px`;
    tip.style.top = `${e.clientY - hr.top + 14}px`;
  };
  const leave = () => { tip.hidden = true; svgs.forEach((svg) => { svg.querySelector('.rp-cross')!.setAttribute('visibility', 'hidden'); svg.querySelector('.rp-dot')!.setAttribute('visibility', 'hidden'); }); };
  svgs.forEach((svg) => { svg.addEventListener('pointermove', move); svg.addEventListener('pointerleave', leave); });
}
