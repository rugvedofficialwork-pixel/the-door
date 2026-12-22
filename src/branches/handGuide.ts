/**
 * (27 Nov) Hand guides: when a gesture has not been made after about 10 s, a dotted outline of the hands fades in,
 * in front of the picture, showing the shape to make. Gestures that are a movement (the snap, the pinch, opening the
 * door...) have two pictures that slowly take turns: the start, then the end. It fades out as soon as the gesture is
 * seen, or when the story moves on.
 *
 * The hands are drawn here, not from images: a small rig (palm, four fingers and a thumb, each with a direction and
 * how far each joint is curled) is turned into outline paths and drawn as soft dots. Seen as in a mirror: your right
 * hand is on the right of the screen, palm towards the screen, thumb towards the middle.
 */

export type GuideName = 'snap' | 'pinch' | 'door' | 'pocket' | 'chest' | 'heart' | 'weight' | 'up' | 'down';

// ---------------------------------------------------------------- the hand rig (local box 200 x 300, wrist at the bottom)
interface Finger { a: number; c: [number, number, number]; s?: number; b?: [number, number, number] }
export interface HandPose { thumb: Finger; index: Finger; middle: Finger; ring: Finger; little: Finger }

const BASE = {
  thumb: { at: [60, 186], len: [26, 22, 19], w: 23, a: -38 },
  index: { at: [66, 116], len: [36, 25, 21], w: 21, a: -6 },
  middle: { at: [90, 110], len: [40, 28, 22], w: 22, a: 0 },
  ring: { at: [113, 114], len: [37, 26, 21], w: 20.5, a: 5 },
  little: { at: [134, 124], len: [29, 20, 17], w: 17.5, a: 11 },
} as const;
type Key = keyof typeof BASE;
const KEYS: Key[] = ['thumb', 'index', 'middle', 'ring', 'little'];

const rad = (d: number) => (d * Math.PI) / 180;
const f1 = (n: number) => n.toFixed(1);

interface Built { d: string[]; baseL: number[]; baseR: number[] }

/** One finger as an outline: its two sides and a rounded tip; open at the base (the palm joins it there). */
function finger(k: Key, p: Finger): Built {
  const B = BASE[k];
  const s = p.s ?? 1;
  let ang = B.a + p.a; // degrees from straight up, clockwise
  let phi = 0;
  const pts: number[][] = [[B.at[0], B.at[1]]];
  let folded = false;
  let tip: number[];
  let x: number = B.at[0], y: number = B.at[1];
  for (let i = 0; i < 3; i++) {
    phi += p.c[i];
    ang += p.b?.[i] ?? 0;
    const L = B.len[i] * s * Math.cos(rad(Math.min(175, phi)));
    const nx = x + Math.sin(rad(ang)) * L, ny = y - Math.cos(rad(ang)) * L;
    if (!folded && L > 1) pts.push([nx, ny]);
    else folded = true;
    x = nx; y = ny;
  }
  tip = [x, y];
  const w = B.w;
  // offset the centre line both ways (averaged normals at the joints), narrowing a little toward the tip
  const L: number[][] = [], R: number[][] = [];
  for (let i = 0; i < pts.length; i++) {
    const a0 = pts[Math.max(0, i - 1)], a1 = pts[Math.min(pts.length - 1, i + 1)];
    let dx = a1[0] - a0[0], dy = a1[1] - a0[1];
    const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
    const hw = (w / 2) * (1 - 0.14 * (i / Math.max(1, pts.length - 1)));
    L.push([pts[i][0] + dy * hw, pts[i][1] - dx * hw]); // left of the direction of travel
    R.push([pts[i][0] - dy * hw, pts[i][1] + dx * hw]);
  }
  const d: string[] = [];
  const n = pts.length;
  if (n >= 2) {
    const hw = Math.hypot(L[n - 1][0] - R[n - 1][0], L[n - 1][1] - R[n - 1][1]) / 2;
    let path = `M${f1(L[0][0])} ${f1(L[0][1])}`;
    for (let i = 1; i < n; i++) path += ` L${f1(L[i][0])} ${f1(L[i][1])}`;
    path += ` A${f1(hw)} ${f1(hw)} 0 0 1 ${f1(R[n - 1][0])} ${f1(R[n - 1][1])}`;
    for (let i = n - 2; i >= 0; i--) path += ` L${f1(R[i][0])} ${f1(R[i][1])}`;
    d.push(path);
  } else {
    // fully curled: only the knuckle shows, a low rounded bump
    const hw = w / 2;
    d.push(`M${f1(B.at[0] - hw)} ${f1(B.at[1] + 2)} Q${f1(B.at[0])} ${f1(B.at[1] - w * 0.9)} ${f1(B.at[0] + hw)} ${f1(B.at[1] + 2)}`);
  }
  if (folded) {
    // the fingertip folded back over the palm: a short curve where it rests
    const hw = w * 0.42;
    d.push(`M${f1(tip[0] - hw)} ${f1(tip[1] - 3)} Q${f1(tip[0])} ${f1(tip[1] + hw * 0.9)} ${f1(tip[0] + hw)} ${f1(tip[1] - 3)}`);
  }
  return { d, baseL: L[0] ?? [B.at[0] - w / 2, B.at[1]], baseR: R[0] ?? [B.at[0] + w / 2, B.at[1]] };
}

/** A whole right hand (palm to the screen, thumb toward the middle of the screen, i.e. on its left). */
export function handPaths(p: HandPose): string[] {
  const b: Record<Key, Built> = {} as Record<Key, Built>;
  for (const k of KEYS) b[k] = finger(k, p[k]);
  const out: string[] = [];
  for (const k of KEYS) out.push(...b[k].d);
  const q = (c: number[], e: number[]) => `Q${f1(c[0])} ${f1(c[1])} ${f1(e[0])} ${f1(e[1])}`;
  // the webs between fingers
  const order: Key[] = ['index', 'middle', 'ring', 'little'];
  for (let i = 0; i < 3; i++) {
    const r = b[order[i]].baseR, l = b[order[i + 1]].baseL;
    out.push(`M${f1(r[0])} ${f1(r[1])} ${q([(r[0] + l[0]) / 2, Math.max(r[1], l[1]) + 7], l)}`);
  }
  // the outer edge, little finger to the wrist; the thumb's web; the heel of the thumb to the wrist
  const lr = b.little.baseR, il = b.index.baseL, tl = b.thumb.baseL, tr = b.thumb.baseR;
  out.push(`M${f1(lr[0])} ${f1(lr[1])} C${f1(lr[0] + 9)} 165 ${f1(lr[0] + 7)} 218 142 262 L139 296`);
  out.push(`M${f1(il[0])} ${f1(il[1])} C${f1(il[0] - 8)} 140 ${f1(tr[0] + 4)} ${f1(tr[1] - 22)} ${f1(tr[0])} ${f1(tr[1])}`);
  out.push(`M${f1(tl[0])} ${f1(tl[1])} C${f1(tl[0] - 4)} 214 64 238 70 262 L74 296`);
  return out;
}

// ---------------------------------------------------------------- poses
const F = (a: number, c0 = 0, c1 = 0, c2 = 0, extra: Partial<Finger> = {}): Finger => ({ a, c: [c0, c1, c2], ...extra });
const OPEN: HandPose = { thumb: F(0, 0, 8, 6), index: F(-4), middle: F(0), ring: F(2), little: F(4) };
const SOFT: HandPose = { thumb: F(2, 0, 10, 8), index: F(-3, 12, 10, 6), middle: F(0, 12, 10, 6), ring: F(2, 14, 12, 8), little: F(4, 16, 12, 8) };
const FIST: HandPose = { thumb: F(38, 0, 30, 20), index: F(0, 75, 80, 0), middle: F(0, 75, 80, 0), ring: F(0, 78, 80, 0), little: F(0, 80, 80, 0) };
const PINCH_OPEN: HandPose = { thumb: F(18, 0, 12, 10), index: F(-12, 30, 22, 10), middle: F(2, 40, 50, 30), ring: F(4, 55, 60, 30), little: F(6, 60, 60, 30) };
const PINCH: HandPose = { thumb: F(36, 0, 18, 14), index: F(-26, 48, 34, 16), middle: F(2, 48, 55, 30), ring: F(4, 58, 60, 30), little: F(6, 62, 60, 30) };
const SNAP_SET: HandPose = { thumb: F(40, 0, 10, 8), index: F(-6, 38, 30, 14), middle: F(-16, 52, 34, 14), ring: F(4, 70, 80, 0), little: F(6, 72, 80, 0) };
const SNAP_DONE: HandPose = { thumb: F(-8, 0, 4, 4), index: F(-4, 22, 16, 8), middle: F(0, 80, 85, 0), ring: F(4, 74, 80, 0), little: F(6, 74, 80, 0) };

interface Placed { pose: HandPose; x: number; y: number; r?: number; s?: number; mirror?: boolean; sx?: number }
interface Frame { hands: Placed[]; extra?: string }
interface Guide { frames: Frame[]; words: string; imgs?: string[] }

// scene: 640 x 400; a hand is ~200 x 300 at scale 1, placed by its wrist (100, 296)
// shoulders and neck, the chest's centre at about (320, 235), marked by a small dotted ring
const torso = `<path d="M296 30 C298 60 296 90 290 112 C250 128 190 136 150 160 C122 178 114 220 112 300 M344 30 C342 60 344 90 350 112 C390 128 450 136 490 160 C518 178 526 220 528 300"/><circle cx="320" cy="235" r="16"/>`;
const arrow = (x1: number, y1: number, x2: number, y2: number) => {
  const a = Math.atan2(y2 - y1, x2 - x1), h = 12;
  return `<path d="M${x1} ${y1} L${x2} ${y2} M${f1(x2 - h * Math.cos(a - 0.5))} ${f1(y2 - h * Math.sin(a - 0.5))} L${x2} ${y2} L${f1(x2 - h * Math.cos(a + 0.5))} ${f1(y2 - h * Math.sin(a + 0.5))}"/>`;
};

const GUIDES: Record<GuideName, Guide> = {
  snap: {
    words: 'Press your thumb and middle finger together, then snap',
    imgs: ['./ui/guides/snap-1.png', './ui/guides/snap-2.png'], // (27 Nov) drawn for this in Figma (file "The Door - gesture guides"): ready, then the snap
    frames: [
      { hands: [{ pose: SNAP_SET, x: 330, y: 405, s: 1.35, r: -8 }] },
      { hands: [{ pose: SNAP_DONE, x: 330, y: 405, s: 1.35, r: -8 }], extra: `<path d="M236 120 l-18 -12 M230 142 l-22 0 M236 164 l-18 12"/>` },
    ],
  },
  pinch: {
    words: 'With both hands, bring your thumb and first finger together',
    frames: [
      { hands: [{ pose: PINCH_OPEN, x: 470, y: 400, s: 0.95, r: -4 }, { pose: PINCH_OPEN, x: 170, y: 400, s: 0.95, r: 4, mirror: true }] },
      { hands: [{ pose: PINCH, x: 470, y: 400, s: 0.95, r: -4 }, { pose: PINCH, x: 170, y: 400, s: 0.95, r: 4, mirror: true }] },
    ],
  },
  door: {
    words: 'Hold both handles, then draw your hands apart',
    frames: [
      { hands: [{ pose: FIST, x: 405, y: 390, s: 0.85, r: -6 }, { pose: FIST, x: 235, y: 390, s: 0.85, r: 6, mirror: true }] },
      { hands: [{ pose: FIST, x: 520, y: 380, s: 0.85, r: -14 }, { pose: FIST, x: 120, y: 380, s: 0.85, r: 14, mirror: true }], extra: arrow(380, 210, 450, 210) + arrow(260, 210, 190, 210) },
    ],
  },
  pocket: {
    words: 'Hold a pocket of air between your hands, and let your arms open wider',
    frames: [
      { hands: [{ pose: SOFT, x: 410, y: 400, s: 0.95, r: -10, sx: 0.62 }, { pose: SOFT, x: 230, y: 400, s: 0.95, r: 10, sx: 0.62, mirror: true }], extra: `<ellipse cx="320" cy="200" rx="52" ry="62"/>` },
      { hands: [{ pose: SOFT, x: 510, y: 400, s: 0.95, r: -16, sx: 0.62 }, { pose: SOFT, x: 130, y: 400, s: 0.95, r: 16, sx: 0.62, mirror: true }], extra: `<ellipse cx="320" cy="200" rx="128" ry="92"/>` },
    ],
  },
  chest: {
    words: 'Bring your fingertips to the centre of your chest',
    frames: [
      { hands: [{ pose: PINCH, x: 470, y: 420, s: 0.6, r: -8 }, { pose: PINCH, x: 170, y: 420, s: 0.6, r: 8, mirror: true }], extra: torso },
      { hands: [{ pose: PINCH, x: 425, y: 372, s: 0.62, r: -40 }, { pose: PINCH, x: 215, y: 372, s: 0.62, r: 40, mirror: true }], extra: torso },
    ],
  },
  heart: {
    words: 'Rest one hand on the centre of your chest',
    frames: [
      { hands: [{ pose: OPEN, x: 480, y: 420, s: 0.58, r: -10 }], extra: torso },
      { hands: [{ pose: OPEN, x: 448, y: 282, s: 0.58, r: -76 }], extra: torso },
    ],
  },
  weight: {
    words: 'Hold your hands in front of you, palms up, as if carrying something',
    frames: [
      { hands: [{ pose: SOFT, x: 545, y: 300, s: 0.62, r: -84 }, { pose: SOFT, x: 95, y: 300, s: 0.62, r: 84, mirror: true }], extra: `<ellipse cx="320" cy="262" rx="66" ry="30"/>` },
    ],
  },
  up: {
    words: 'Raise both hands',
    frames: [
      { hands: [{ pose: OPEN, x: 460, y: 440, s: 0.8, r: -8 }, { pose: OPEN, x: 180, y: 440, s: 0.8, r: 8, mirror: true }] },
      { hands: [{ pose: OPEN, x: 480, y: 320, s: 0.8, r: -14 }, { pose: OPEN, x: 160, y: 320, s: 0.8, r: 14, mirror: true }], extra: arrow(320, 260, 320, 150) },
    ],
  },
  down: {
    words: 'Let your hands come down',
    frames: [
      { hands: [{ pose: SOFT, x: 470, y: 330, s: 0.8, r: -8 }, { pose: SOFT, x: 170, y: 330, s: 0.8, r: 8, mirror: true }] },
      { hands: [{ pose: SOFT, x: 470, y: 470, s: 0.8, r: -4 }, { pose: SOFT, x: 170, y: 470, s: 0.8, r: 4, mirror: true }], extra: arrow(320, 140, 320, 250) },
    ],
  },
};

function placed(h: Placed): string {
  const s = h.s ?? 1;
  const sx = (h.sx ?? 1) * s * (h.mirror ? -1 : 1);
  const t = `translate(${h.x} ${h.y}) rotate(${h.r ?? 0}) scale(${f1(sx)} ${f1(s)}) translate(-100 -296)`;
  return `<g transform="${t}" vector-effect="non-scaling-stroke">${handPaths(h.pose).map((d) => `<path d="${d}"/>`).join('')}</g>`;
}

export function guideSvg(name: GuideName, frame: number): string {
  const g = GUIDES[name];
  const fr = g.frames[Math.min(frame, g.frames.length - 1)];
  return fr.hands.map(placed).join('') + (fr.extra ?? '');
}

// ---------------------------------------------------------------- on screen
let root: HTMLDivElement | null = null;
let showing: GuideName | null = null;
let timer = 0;

function ensure(): HTMLDivElement {
  if (root) return root;
  const style = document.createElement('style');
  style.textContent = `
#handguide { position: fixed; left: 50%; top: 44%; transform: translate(-50%, -50%); z-index: 4; pointer-events: none; width: min(70vw, 620px);
  display: flex; flex-direction: column; align-items: center; gap: 0.6rem; opacity: 0; transition: opacity 1.6s ease-in-out; }
#handguide.on { opacity: 1; }
#handguide .stage { position: relative; width: 100%; aspect-ratio: 640 / 400; }
#handguide svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; fill: none; stroke: rgba(250, 246, 234, 0.92);
  stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 0.1 7.5;
  filter: drop-shadow(0 0 3px rgba(255, 248, 225, 0.55)) drop-shadow(0 0 1px rgba(0, 0, 0, 0.9)); transition: opacity 1s ease-in-out; }
#handguide svg path, #handguide svg ellipse { vector-effect: non-scaling-stroke; }
#handguide svg.off, #handguide img.off { opacity: 0; }
#handguide .stage.pics { aspect-ratio: auto; height: min(52vh, 460px); }
#handguide img { position: absolute; top: 0; left: 50%; height: 100%; width: auto; transform: translateX(-50%); opacity: 0.92; transition: opacity 1s ease-in-out;
  filter: drop-shadow(0 0 4px rgba(255, 248, 225, 0.35)) drop-shadow(0 0 1px rgba(0, 0, 0, 0.9)); }
#handguide .words { margin: 0; text-align: center; color: rgba(250, 246, 234, 0.9); font: 400 clamp(0.9rem, 1.5vw, 1.1rem)/1.4 'Manrope', 'Jost', system-ui, sans-serif;
  letter-spacing: 0.04em; text-shadow: 0 0 10px rgba(0, 0, 0, 0.95), 0 1px 3px rgba(0, 0, 0, 0.9); }`;
  document.head.appendChild(style);
  root = document.createElement('div');
  root.id = 'handguide';
  root.setAttribute('role', 'status');
  root.innerHTML = '<div class="stage"></div><p class="words"></p>';
  document.body.appendChild(root);
  return root;
}

/** Show the guide for a gesture (fades in; a two-picture guide takes turns every ~2.4 s). */
export function showGuide(name: GuideName): void {
  if (showing === name) return;
  const el = ensure();
  const g = GUIDES[name];
  showing = name;
  window.clearInterval(timer);
  const stage = el.querySelector('.stage') as HTMLDivElement;
  stage.classList.toggle('pics', !!g.imgs);
  stage.innerHTML = g.imgs
    ? g.imgs.map((src, i) => `<img src="${src}" alt="" class="${i ? 'off' : ''}">`).join('')
    : g.frames.map((_, i) => `<svg viewBox="0 0 640 400" class="${i ? 'off' : ''}">${guideSvg(name, i)}</svg>`).join('');
  (el.querySelector('.words') as HTMLParagraphElement).textContent = g.words;
  requestAnimationFrame(() => el.classList.add('on'));
  if ((g.imgs ?? g.frames).length > 1) {
    let k = 0;
    const svgs = [...stage.querySelectorAll('svg, img')];
    timer = window.setInterval(() => { svgs[k].classList.add('off'); k = (k + 1) % svgs.length; svgs[k].classList.remove('off'); }, 2400);
  }
}

export function hideGuide(): void {
  if (!showing || !root) return;
  showing = null;
  root.classList.remove('on');
  const el = root;
  window.setTimeout(() => { if (!showing) { window.clearInterval(timer); (el.querySelector('.stage') as HTMLDivElement).innerHTML = ''; } }, 1700);
}

/**
 * Show `name` if `done()` is still false after `afterMs` (10 s by default), and hide it as soon as it turns true
 * or `alive()` turns false. Returns a stop function.
 */
export function guideUnless(name: GuideName, done: () => boolean, alive: () => boolean, afterMs = 10000): () => void {
  let stopped = false;
  const t0 = performance.now();
  const tick = () => {
    if (stopped) return;
    if (!alive() || done()) { if (showing === name) hideGuide(); stopped = true; return; }
    if (performance.now() - t0 >= afterMs) showGuide(name);
    window.setTimeout(tick, 150);
  };
  tick();
  return () => { stopped = true; if (showing === name) hideGuide(); };
}
export const POSES: Record<string, HandPose> = { OPEN, SOFT, FIST, PINCH_OPEN, PINCH, SNAP_SET, SNAP_DONE }; // (for the guide test sheet)
