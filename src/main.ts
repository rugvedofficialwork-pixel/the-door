import './style.css';
import { preloadDoorArt } from './branches/visuals/door';
import { setEyesClosed, setSpeakNow } from './eyesClosed';
import { hideGuide } from './branches/handGuide';
import './mist.css';
import { PoseTracker } from './tracking/pose';
import { attachStandIns } from './tracking/standins';
import { createDebug } from './debug';
import { Studio } from './branches/studio';
import { CONFIG } from './config';
import { Drone, getCtx, getMaster, initAudio } from './audio/drone';
import { Orb } from './visuals/orb';
import { Glow } from './visuals/glow';
import { HeadDebug } from './visuals/headDebug';
import { bodyShape } from './visuals/body';
import { initSpeech, cancelSpeech, speechStats, setVoiceCrisp } from './speech';
import { runScene1 } from './scenes/scene1';
import { runScene2, SCENE2_PARTS, type Scene2Part } from './scenes/scene2';
import { runScene3 } from './scenes/scene3';
import { runJourney, type JourneyPart } from './scenes/journey';
import { getEngine, initSpatial, stopAllSpatial } from './audio/spatial';
import { EffectLayer } from './scenes/effectLayer';
import { hideCaption, hideHint, captionsEnabled, setCaptionsOn } from './captions';
import { stageFx } from './stagefx';
import type { RunHandle } from './engine/timeline';
import { prefersReducedMotion, state, WORDS, type Word } from './state';
import { caveStageIds, endGestures, prepareBranches, runCave } from './branches/run';
import { fieldStageIds, resetFieldArt, runField } from './branches/field';
import { liquid } from './branches/visuals/lakeFx';
import { ExpressionLog } from './study/expression';
import { showReport } from './study/report';
import { routeOf } from './route';
import { JUMPS, jumpWord, fillJumpSelect } from './jumps';
import { hooks as branchHooks } from './branches/hooks';
import { GestureSession } from './branches/gestures/session';
import { standInKeys as branchKeys } from './branches/gestures/body';

const params = new URLSearchParams(location.search);
const debugOn = params.get('debug') === '1';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const video = $<HTMLVideoElement>('video');
const canvas = $<HTMLCanvasElement>('canvas');
const stage = $('stage');
const startEl = $('start');
const beginBtn = $<HTMLButtonElement>('begin');
const statusEl = $('status');
const pickerEl = $('picker');
const pickStatus = $('pickstatus');
const againBtn = $<HTMLButtonElement>('again');
const endCard = $('endcard');
const skipBtn = $<HTMLButtonElement>('skip');
/** 'K1' / 'K2': the cave route's two halves (kindness, acceptance), before and after Parts D to G at the lake. */
/** 'F': the field route (courage, kindness), after the door. */
type SceneId = 1 | 'J' | 'K1' | 'K2' | 'F' | 2 | 3;
const startAtChoice = (): { n: SceneId; from: Scene2Part | JourneyPart | string } => {
  // (27 Nov) every interaction, from the list in jumps.ts; a part that needs another word plays with that word
  const j = JUMPS.find((x) => x.id === (document.querySelector<HTMLSelectElement>('#startsel')?.value ?? '1')) ?? JUMPS[0];
  useWord(jumpWord(j, state.word, routeOf));
  return { n: j.n, from: j.from };
};
/** Play with this word from now on (its route, effect and sounds). */
function useWord(w: Word): void {
  if (state.word === w) return;
  state.word = w;
  getEngine()?.setWord(w);
}
const debugPanel = $('debug');
const ctx = canvas.getContext('2d')!;

const reduced = prefersReducedMotion();
const tracker = new PoseTracker();
const standIns = attachStandIns(tracker, stage);
const orb = new Orb(tracker, reduced);
const glow = new Glow();
orb.bodyProvider = (w, h) => (cameraOn ? bodyShape(tracker, video, w, h) : null); // particles pass behind you
const headDebug = new HeadDebug(); // experiment: the head-tilt tracking and its math, during the breathing
const layer = new EffectLayer(tracker, reduced);
const branchGestures = new GestureSession(tracker); // the door's and the cave's gestures (and their pictures)
/** A session is playing (from Begin until the end card): the gestures are read and their pictures drawn. */
let sessionOn = false;
// ?overlay=0 (with ?debug=1): the debug tools without their drawings on the picture, for clean screenshots
const drawDebug = debugOn && params.get('overlay') !== '0' ? createDebug(debugPanel, tracker) : null;
// Handy for poking at things from the console in debug mode
if (debugOn) (window as unknown as { __cfg: object }).__cfg = CONFIG.scene1;
if (debugOn) (window as unknown as { __door: object }).__door = { state, tracker, layer, stageFx, get engine() { return getEngine(); }, get master() { return getMaster(); }, orbRef: orb, speechStats, skip: () => skip(), branchHooks, branchGestures, standIns, branchKeys, playScene: (n: SceneId, from?: string) => playScene(n, from) };
let drone = new Drone();
let runHandle: RunHandle = { aborted: false };
/** (27 Nov) The study's expression log: numbers only, kept on this computer. */
const exprLog = new ExpressionLog(tracker);
let cameraOn = false;

const wordParam = params.get('word');
if (wordParam && (WORDS as readonly string[]).includes(wordParam)) state.word = wordParam as Word;

function resizeCanvas() {
  const r = stage.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(r.width * dpr);
  canvas.height = Math.round(r.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

async function startCamera(): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: CONFIG.camera.width, height: CONFIG.camera.height, facingMode: 'user' },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();
    return true;
  } catch {
    return false;
  }
}

let lastFrame = 0;
function loop(now: number) {
  const dt = lastFrame ? Math.min(100, now - lastFrame) : 16;
  lastFrame = now;
  tracker.update(now, cameraOn ? video : null);
  const r = stage.getBoundingClientRect();
  ctx.clearRect(0, 0, r.width, r.height);
  orb.draw(ctx, r.width, r.height, now);
  if (sessionOn) exprLog.tick(now); // (27 Nov) the study's expression log
  if (state.scene === 1 && state.part === '1') drone.follow(orb.level); // (26 Nov) the hum rises and falls with your breath
  layer.update(now, dt, r.width, r.height);
  layer.draw(ctx, r.width, r.height);
  glow.draw(ctx, r.width, r.height, now);
  if (sessionOn) {
    branchGestures.frame(now, dt);
    branchGestures.draw(ctx, r.width, r.height, now);
    if (brDebug) brDebug.textContent = branchGestures.info();
  }
  studio.frame(ctx, r.width, r.height, video, now, sessionOn);
  if (state.breath === 'head' && state.scene === 1 && state.part === '1') headDebug.draw(ctx, r.width, r.height, tracker, video);

  // webcam visibility: scene 1 follows the orb's dimming, later scenes ease to a target
  const target = state.scene === 1 ? 0.4 * (1 - orb.darkAmt) : stageFx.videoTarget;
  stageFx.video += (target - stageFx.video) * (1 - Math.exp(-dt / stageFx.tauMs));
  video.style.opacity = String(stageFx.video);

  drawDebug?.(now, ctx, r.width, r.height);
  requestAnimationFrame(loop);
}

// ------------------------------------------------------------------ running scenes
/** keepEffect: the running word effect carries on (skipping F -> F2 -> G). keepWorld: the 3D world sound carries on (a part flowing into the next). */
function resetRun(keepEffect = false, keepWorld = false) {
  if (state.paused) setPaused(false); // moving to another part always plays
  runHandle.aborted = true;
  cancelSpeech();
  runHandle = { aborted: false };
  endCard.classList.add('gone');
  hideCaption();
  hideHint();
  setEyesClosed(false); setSpeakNow(false); hideGuide(); // (27 Nov) the part that starts sets them again
  setVoiceCrisp(false);
  if (!keepEffect) layer.stop();
  if (!keepEffect && !keepWorld) { stopAllSpatial(0.4); branchGestures.set(null); branchGestures.clearScenery(); liquid.off(); resetFieldArt(); }
  tracker.handsEnabled = true;
  orb.reset();
  glow.reset();
  drone.fadeOut(0.3);
  drone = new Drone();
  stageFx.tauMs = 700;
}

const SKIP_LABELS: Record<string, string> = {
  '1': 'Skip ▸', '2W': 'Skip ▸', '2A': 'Skip ▸', '2C': 'Skip ▸', '2D': 'Skip ▸', '2E': 'Skip ▸', '2F': 'Skip ▸', '2F2': 'Skip ▸',
  '2G': 'Skip to part 3 ▸', '3': 'Skip to end ▸',
};
setInterval(() => {
  if (!skipBtn.classList.contains('gone')) skipBtn.textContent = SKIP_LABELS[state.part] ?? 'Skip ▸';
}, 200);

/**
 * Plays a scene, then flows on: 1 (welcome, breathing) -> J (witnessing, threshold, arrival, trial, eyes closed)
 * -> 2 (the door, gestures) -> 3 (conclusion) -> end card. `flowing`: reached by the session itself, not a skip,
 * so the 3D world (wind, water, the trial's pulse) carries straight on into the next part.
 */
async function playScene(n: SceneId, from: Scene2Part | JourneyPart | string = n === 'J' ? 'W' : 'D', flowing = false) {
  sessionOn = true;
  if (!exprLog.running) exprLog.start(performance.now()); // from the start of the session to the end card
  const cave = routeOf(state.word) === 'cave';
  // Skipping forward through F -> F2 -> G keeps the running effect so it can be released naturally
  resetRun(n === 2 && (from === 'F2' || from === 'G') && layer.active, flowing);
  const handle = runHandle;
  skipBtn.classList.remove('gone');
  if (n === 1) {
    stageFx.videoTarget = 0.4;
    await runScene1({ tracker, orb, drone }, handle);
    if (!handle.aborted) void playScene('J', 'W', true);
  } else if (n === 'J') {
    stageFx.videoTarget = 0;
    await runJourney({ tracker, handle, gestures: branchGestures }, from as JourneyPart);
    if (!handle.aborted) void (cave ? playScene('K1', undefined, true) : playScene(2, 'D', true));
  } else if (n === 'F') {
    const r = await runField({ tracker, handle, gestures: branchGestures }, from === 'D' ? undefined : from);
    if (r === 'done' && !handle.aborted) void playScene(3, 'D', true);
  } else if (n === 'K1' || n === 'K2') {
    const r = await runCave(n === 'K1' ? 'before' : 'after', { tracker, handle, gestures: branchGestures }, from === 'D' ? undefined : from);
    // the cave's lake ends the cave (no Parts D to G or way back any more): on to the closing breath
    if (r === 'done' && !handle.aborted) void playScene(3, 'D', true);
  } else if (n === 2) {
    await runScene2({ tracker, layer, handle, gestures: branchGestures }, from as Scene2Part);
    if (!handle.aborted) void (cave ? playScene('K2', undefined, true) : playScene(3, 'D', true));
  } else {
    liquid.off();
    endGestures(tracker); // the closing breath reads the head again, nothing else
    branchGestures.set(null);
    await runScene3({ tracker, glow, drone, handle });
    if (!handle.aborted) showEndCard();
  }
}

function showEndCard() {
  exprLog.stop();
  skipBtn.classList.add('gone');
  state.scene = 3; state.part = 'end';
  stageFx.videoTarget = 0; stageFx.tauMs = 2500;
  hideCaption();
  setEyesClosed(false); setSpeakNow(false); hideGuide();
  endCard.classList.remove('gone');
}

// ------------------------------------------------------------------ the door's and the cave's gestures
/** Debug: the live gesture and what the body reads, under the debug panel. */
const brDebug = debugOn ? Object.assign(document.createElement('div'), { id: 'brdebug' }) : null;
if (brDebug) { brDebug.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:50;max-width:70vw;padding:6px 10px;border-radius:8px;background:rgba(0,0,0,.55);color:#dfe;font:12px/1.4 ui-monospace,monospace;pointer-events:none'; document.body.appendChild(brDebug); }
// ?replay=<url>: drive the gestures from a recording (made with the K key) instead of the camera
const replayUrl = params.get('replay');
if (replayUrl) void branchGestures.reader.loadReplay(replayUrl).then(() => { branchGestures.replaying = true; });
/** The studio view while the session plays: tracking drawn on the picture, and a side panel of what is read and heard (V toggles). */
const studio = new Studio(tracker, branchGestures);

/** Skip: jump to the next part of the interaction. */
function skip() {
  const part = state.part;
  const cave = routeOf(state.word) === 'cave';
  if (part.startsWith('K:')) {
    // the cave: on to its next stage (the world keeps sounding), or on to Parts D to G / the closing
    const id = part.slice(2);
    const half = caveStageIds('before').includes(id) ? 'before' : 'after';
    const ids = caveStageIds(half);
    const next = ids[ids.indexOf(id) + 1];
    if (next) return void playScene(half === 'before' ? 'K1' : 'K2', next, true);
    return void playScene(3);
  }
  if (part.startsWith('F:')) {
    // the field: on to its next stage (the world keeps sounding), or on to the closing
    const ids = fieldStageIds(tracker);
    const next = ids[ids.indexOf(part.slice(2)) + 1];
    return void (next ? playScene('F', next, true) : playScene(3));
  }
  if (part === '1') return void playScene('J', 'W');
  if (part === '2W') return void playScene('J', 'A');
  if (part === '2A') return void (cave ? playScene('K1') : playScene('J', 'C'));
  if (part === '2C') return void playScene(2, 'D');
  if (part === '2D') return void playScene(2, 'E');
  if (part === '2E') return void playScene(2, 'F');
  if (part === '2F') return void playScene(2, 'F2');
  if (part === '2F2') return void playScene(2, 'G');
  if (part === '2G') return void (cave ? playScene('K2') : playScene(3));
  resetRun();
  showEndCard();
}
skipBtn.addEventListener('click', skip);

// ------------------------------------------------------------------ the bar along the bottom (26 Nov, as in The Far Hill)
const barEl = $('bar');
const backBtn = $<HTMLButtonElement>('back');
const pauseBtn = $<HTMLButtonElement>('pause');
const whereEl = $('where');
const PART_NAMES: Record<string, string> = {
  '1': 'Breathing', '2W': 'Witnessing', '2A': 'The threshold', '2C': 'Arriving', '2D': 'The path opens', '2E': 'Raising your hands',
  '2F': 'Your word', '2F2': 'Taking it in', '2G': 'Coming back', '3': 'The closing breath', end: 'The end',
};
const nice = (id: string) => id.replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase());
function partName(p: string): string {
  if (p.startsWith('K:')) return `The cave · ${nice(p.slice(2))}`;
  if (p.startsWith('F:')) return `The field · ${nice(p.slice(2))}`;
  return PART_NAMES[p] ?? p;
}
/** Where state.part says you are, as something playScene can start again. */
function partTarget(p: string): [SceneId, string] | null {
  if (p.startsWith('K:')) { const id = p.slice(2); return [caveStageIds('before').includes(id) ? 'K1' : 'K2', id]; }
  if (p.startsWith('F:')) return ['F', p.slice(2)];
  const map: Record<string, [SceneId, string]> = { '1': [1, 'D'], '2W': ['J', 'W'], '2A': ['J', 'A'], '2C': ['J', 'C'], '3': [3, 'D'] };
  if (map[p]) return map[p];
  if (/^2(D|E|F|F2|G)$/.test(p)) return [2, p.slice(1)];
  return null;
}
const visited: { part: string; at: number }[] = [];
setInterval(() => {
  const p = state.part;
  if (p && p !== visited[visited.length - 1]?.part) visited.push({ part: p, at: performance.now() });
  whereEl.textContent = partName(p);
}, 200);
/** Back: start this part again; pressed again within 4 s of its start, the part before. */
function back(): void {
  const cur = visited[visited.length - 1];
  if (!cur) return;
  let target = partTarget(cur.part);
  if (performance.now() - cur.at < 4000 && visited.length > 1) {
    visited.pop();
    target = partTarget(visited[visited.length - 1].part) ?? target;
  }
  visited[visited.length - 1].at = performance.now();
  if (target) void playScene(target[0], target[1]);
}
backBtn.addEventListener('click', back);
// (27 Nov) Jump to: any interaction, straight away, while the session plays
const jumpSel = $<HTMLSelectElement>('jumpsel');
fillJumpSelect(jumpSel, 'Jump to…');
jumpSel.addEventListener('change', () => {
  const j = JUMPS.find((x) => x.id === jumpSel.value);
  jumpSel.value = '';
  jumpSel.blur(); // so the space bar pauses again, not this menu
  if (!j) return;
  useWord(jumpWord(j, state.word, routeOf));
  void playScene(j.n, j.from);
});
fillJumpSelect(document.querySelector<HTMLSelectElement>('#startsel')!, undefined, '1');
/** Pause: the session's waits hold, and every sound (voice, 3D world) is suspended. */
function setPaused(on: boolean): void {
  state.paused = on;
  try { void (on ? getCtx().suspend() : getCtx().resume()); } catch { /* no audio yet */ }
  if ('speechSynthesis' in window) { if (on) speechSynthesis.pause(); else speechSynthesis.resume(); }
  pauseBtn.innerHTML = on ? '&#x25B6;' : '&#x23F8;';
  pauseBtn.title = on ? 'Play (space)' : 'Pause (space)';
  barEl.classList.toggle('paused', on);
}
pauseBtn.addEventListener('click', () => setPaused(!state.paused));
// (27 Nov) the session report, from the end card
$('reportbtn').addEventListener('click', () => {
  showReport(exprLog.samples, partName, { word: state.word }, () => {}, {
    csv: () => exprLog.toCSV(),
    json: () => JSON.stringify({ word: state.word, savedAt: new Date().toISOString(), samples: exprLog.samples }),
  });
});
// let go of focus after a click, so the space bar only ever pauses (it would press the focused button too)
for (const b of [backBtn, pauseBtn, skipBtn]) b.addEventListener('click', () => b.blur());
// the bar fades away while you are still, and comes back when the mouse moves
let idleTimer = 0;
const wake = () => { barEl.classList.remove('idle'); clearTimeout(idleTimer); idleTimer = window.setTimeout(() => barEl.classList.add('idle'), 3500); };
for (const ev of ['mousemove', 'pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, wake, { passive: true });
wake();
window.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || e.repeat || skipBtn.classList.contains('gone')) return;
  if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
  e.preventDefault();
  setPaused(!state.paused);
});

/** Start again: back to the word picker with everything reset. */
function startAgain() {
  exprLog.stop();
  resetRun();
  sessionOn = false;
  endGestures(tracker);
  branchHooks.reset();
  skipBtn.classList.add('gone');
  state.scene = 0; state.part = ''; state.phase = 'idle'; state.beat = '';
  stageFx.videoTarget = 0; stageFx.video = 0;
  pickStatus.textContent = '';
  pickerEl.querySelectorAll('button').forEach((x) => ((x as HTMLButtonElement).disabled = false));
  pickerEl.classList.remove('gone');
}
againBtn.addEventListener('click', startAgain);

// ------------------------------------------------------------------ start-up flow
async function afterWordChosen(word: Word) {
  state.word = word;
  state.breath = 'head'; // the breathing is always with the head now (the hand option was removed, 22 Nov 2026)
  getEngine()?.setWord(word);
  if (!cameraOn) {
    pickStatus.textContent = 'Asking for your camera…';
    cameraOn = await startCamera();
    if (cameraOn && !tracker.ready) {
      pickStatus.textContent = 'Loading pose model…';
      try {
        await tracker.init();
      } catch (err) {
        console.error(err);
        cameraOn = false; // everything falls back to timers
      }
    }
  }
  if (cameraOn && tracker.ready && !tracker.faceReady) { // detailed tracking: the face mesh is used all through
    pickStatus.textContent = 'Loading face model…';
    await tracker.initFace();
  }
  pickerEl.classList.add('gone');
  const fromParam = (params.get('from') ?? 'D').toUpperCase() as Scene2Part;
  const sceneParam = params.get('scene');
  const choice = startAtChoice();
  const startAt: SceneId = sceneParam === '3' ? 3 : sceneParam === '2' ? 2 : sceneParam === 'j' ? 'J' : sceneParam === 'f' ? 'F' : choice.n;
  const from = sceneParam === 'f' ? ((params.get('from') ?? 'D') as Scene2Part) : sceneParam === 'j' ? ((['W', 'A', 'C'].includes(fromParam) ? fromParam : 'W') as JourneyPart)
    : sceneParam ? (SCENE2_PARTS.includes(fromParam) ? fromParam : 'D') : choice.from;
  void playScene(startAt, from);
}

beginBtn.addEventListener('click', async () => {
  beginBtn.disabled = true;
  initAudio(); // needs this user gesture
  statusEl.textContent = 'Getting the voice ready…';
  await initSpatial(state.word); // the 3D sound (off with ?spatial=0)
  await initSpeech();
  statusEl.textContent = 'Loading the sounds…';
  await prepareBranches(); // the cave's recordings and its cues
  branchHooks.reset();
  startEl.classList.add('gone');
  requestAnimationFrame(loop);

  if (params.has('audiotest')) {
    // ?audiotest=1: the crackle test (src/audiotest.ts), with the camera models loaded as in the story
    statusEl.textContent = '';
    cameraOn = await startCamera();
    if (cameraOn) { try { await tracker.init(); await tracker.initFace(); } catch (err) { console.error(err); cameraOn = false; } }
    const { runAudioTest } = await import('./audiotest');
    runAudioTest(tracker, cameraOn);
    return;
  }

  if (params.has('scene')) {
    void afterWordChosen(state.word);
  } else {
    pickerEl.classList.remove('gone');
  }
});

pickerEl.querySelectorAll<HTMLButtonElement>('button[data-word]').forEach((b) =>
  b.addEventListener('click', () => {
    pickerEl.querySelectorAll('button').forEach((x) => ((x as HTMLButtonElement).disabled = true));
    void afterWordChosen(b.dataset.word as Word);
  }),
);

// ------------------------------------------------------------------ keys
const standInKeys = () => debugOn || !!tracker.manual || !cameraOn;
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'p') tracker.overrides.bothPinched = false;
  if (k === 'f') tracker.overrides.fingertipsAtChest = false;
});
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  {
    const kk = e.key.toLowerCase();
    if (standInKeys() && kk === 'p') tracker.overrides.bothPinched = true;
    if (standInKeys() && kk === 'f') tracker.overrides.fingertipsAtChest = true;
  }
  const k = e.key.toLowerCase();
  if (k === 'c') void tracker.calibrate();
  if (k === 'm') standIns.toggle();
  if (k === 'h') headDebug.visible = !headDebug.visible;
  if (k === 'v' && sessionOn) studio.toggle();
  if (k === 'k' && sessionOn) console.info('[branches] gesture recording', branchGestures.reader.toggleRecording() ? 'started' : 'saved');
  if (!debugOn) return;
  if (k === 't') {
    const i = CONFIG.timeScales.indexOf(state.timeScale as never);
    state.timeScale = CONFIG.timeScales[(i + 1) % CONFIG.timeScales.length];
  }
  if (k === 'w') state.word = WORDS[(WORDS.indexOf(state.word) + 1) % WORDS.length];
  const running = startEl.classList.contains('gone') && pickerEl.classList.contains('gone');
  if (running) {
    if (k === '1') void playScene(1);
    if (k === '2') void playScene(2);
    if (k === '3') void playScene(3);
    if (k === 's') skip();
  }
});

// (27 Nov) words on screen: off by default, the Aa button on the bar turns them on and off
document.getElementById('capsbtn')?.addEventListener('click', (e) => { setCaptionsOn(!captionsEnabled()); (e.currentTarget as HTMLElement).blur(); });

// (27 Nov) the door's pictures, prepared in the background soon after the page loads (not when the door appears)
window.setTimeout(() => { const run = () => preloadDoorArt(); 'requestIdleCallback' in window ? (window as Window & { requestIdleCallback: (f: () => void) => void }).requestIdleCallback(run) : run(); }, 2500);
