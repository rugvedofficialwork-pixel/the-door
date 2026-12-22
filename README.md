# The Door

**Play it in your browser:** https://rugvedofficialwork-pixel.github.io/the-door/
Use Chrome or Edge on a laptop or desktop, wear headphones, and allow the camera when asked (the camera stays on your computer; nothing is recorded or sent).

**Or download and run it yourself:** click the green **Code** button above → **Download ZIP**, unzip it, install [Node.js](https://nodejs.org), then in that folder run:

```
npm install
npm run dev
```

and open the address it prints. (On Windows you can also double-click the `.bat` file.)

---

# The Door: full version

The whole session from `docs/session-script.md`, about 30 minutes, with the camera gestures and 3D sound for headphones.
This is a copy of Story 1 (`claude pro project`, which was not changed) with the missing story section added and the
spatial audio engine built in.

**To start:** double-click `start-the-door-full.bat`, put on headphones, click Begin, choose a word, allow the camera.
To try one part, choose it under "Start at" before choosing the word.

| Part | Eyes | Your body | New in this version |
|---|---|---|---|
| Welcome and breathing | open | one hand rises and falls with the breath | the welcome ("Over the next half hour...") |
| Witnessing (Stage 2) | closed | nothing | **all of it**, with the voice moving around you |
| Threshold, Arrival, Trial (Stage 3 A-C) | closed | nothing | **all of it**: the door, the new world, wind, water, something approaching |
| The door (D) to the return (G) | open from E | raise hands, open arms, pinch, fingertips to chest, lower hands | the 3D sound follows the gestures; the lead-in "Here's what's true, even now..." |
| Conclusion | open | the hand dims the glow | the voice back in the room |

- What you hear and where: [docs/3D-SOUND.md](docs/3D-SOUND.md)
- Recording your own voice: [docs/RECORDER-PROMPT.md](docs/RECORDER-PROMPT.md)
- **Your own voice:** put the recorder's export (`recordings/export/*`) in `public/audio-recorded/`. Every line recorded in full then plays in your voice at its natural speed; the rest stays in the generated voice. A line with a sentence missing is skipped (a warning in the console says which), so one line is never half one voice and half another. The level is `ownVoiceVolume` in `src/config.ts`. Now in your voice: the welcome (`pre.a`, `pre.b`).
- **Breathing visual:** luminous particles all around you instead of the orb. They circle you slowly on a ring: the near half passes in front of you, larger and brighter; the far half passes behind you, smaller, fading, hidden exactly at your outline (the pose model's person mask, on only during the breathing; the pose points are the fallback), so the space feels all around you. They sway slightly left and right when you have breathed in and are almost still when you have breathed out. Half of them are there at the first breath and all of them by the last. They rise and brighten as you breathe in (chin lift, or hand), each following with its own slight lag, and sink and dim as you breathe out: fully out, most rest below the screen and the rest glow faintly in the bottom fifth. Settings: `scene1.field` in `src/config.ts`. `?orb=1` brings back the original orb.
- **Experiment, breathing with the head:** on the word screen, choose "Breathe with: your head" (or add `?breath=head`). In the breathing part the orb follows your head tilt instead of your hand: chin up and the orb rises, head level and it rests low, chin down and it empties. The tilt is the head's real pitch angle in degrees, from the face model (478 points and the head's 3D rotation, loaded only for this experiment), so the orb moves evenly with the head. If the face model cannot load, it falls back to the pose's nose and ears. The opening line calibrates your level head. Four lines that mention the hand have head versions (`s1.open.head`, `s1.c1.in.head`, `s1.c1.out.head`, `s1.close.head`). The rest of the session uses the hands as before. Tuning: `head` in `src/config.ts` (`fullAtDeg` = degrees of chin lift for a full orb, 40 now; `quietDeg` = the quiet zone, 10 now, where small head movements barely change the orb; `quietPower` = how flat that zone is). The tracking points and the calculation can be shown during this part with H (hidden by default).
- `?spatial=0` plays the original stereo sound, `?debug=1` shows the debug panel.
- Port 5177, so it can run next to Story 1 (5173) and Ten Past Three (5175).
- New narration lines: `node scripts/dump-lines.mjs` then `python scripts/generate-voice.py --missing` (only lines without clips; the defaults are the approved voice settings).
- After changing the engine project: `node scripts/sync-engine.mjs`.

---

## The original README (Story 1)

### The Door: gesture interaction prototype

The gesture-driven parts of a guided meditation, with narration. Your body drives the experience:
hand height shapes the orb, raised hands trigger the effect, spread arms grow it, lowered hands release it.

Source of truth for all dialogue: [docs/session-script.md](docs/session-script.md).
(The Part G variants and the four Part D "you choose X" lines are noted at the bottom of that file.)

## Setup

Requires Node 20+ (developed on Node 24). Python is only needed to regenerate the narration.

```bash
npm install          # also downloads the pose + hand models into public/models and copies the WASM runtime
npm run dev          # http://localhost:5173
```

Open **http://localhost:5173/?debug=1** in Chrome or Edge, click **Begin**, pick a word, allow the camera.
Use headphones. `localhost` counts as a secure context, so the camera works without HTTPS.

Nothing loads from a CDN at runtime. Models are fetched once by `scripts/fetch-models.mjs`.

## The flow

| Scene | What happens | Your body |
|---|---|---|
| Pre-session | Begin, headphones note, word picker (Kindness / Strength / Courage / Calm), camera permission | none |
| 1. Box breathing | 6 cycles, 4s in / 4s hold / 4s out / 4s rest. Calibration runs during the opening line | hand height = orb size, live |
| 2. The effect | Dark lead-in (D), eyes open (E), the word's effect (F), **Taking It In (F2)**, return (G) | raise both hands to trigger, spread arms to grow, **pinch both hands, fingertips to chest**, lower hands to release |
| 3. Conclusion | One steady glow, one last breath, a soft chime, end card | optional: lower the hand to dim the glow |

Scenes flow into each other automatically. **Skip** (top right, or `S` in debug) jumps to the next part at any point.
The "Start at" option on the word picker (part 1, 2 or 3), or `?scene=2&word=courage&from=F`, jumps straight in.

### Part F2: Taking It In

1. **Pinch:** thumb to first finger on both hands. Gentle particles from the effect drift slowly toward the two pinch points and gather into small glowing orbs that follow your fingertips (even if the pinch relaxes), while the effect around you calms.
2. **Chest:** bring both index fingertips together at the centre of the chest (a deliberate gesture: pinching in front of you does not count). The orbs sink into your chest, a soft ring spreads from there, and a low tone plus chime swell play.
3. **Let it in:** the "Let it in" lines play.

The skin filter and the fingertip trace that were tried here were removed.
## Fallbacks (nothing ever blocks)

- **F2 without gestures:** hint (spoken) at ~25s; at ~45s the particles gather on their own (pinch) and the contact happens from the chest point (chest).
- **Slow frames:** if detection falls below ~22 FPS, pose and hand frames alternate instead of both running every frame. The hand model is only switched off in the eyes-closed lead-in.

- **No camera / denied:** the orb follows the breath timer; the effect starts by itself after the trigger timeout; the last breath follows a timer.
- **Effect not triggered:** subtle hint at 25s, gentle fixed-intensity effect at 45s.
- **Tracking lost while lowering hands:** slow timed fade instead of the hand-driven one.
- **Mouse / keyboard stand-ins** (also for testing): press `M`. Mouse Y = hand height, hold `Space` = both hands raised, mouse X distance from centre = spread.
- **Reduced motion:** `prefers-reduced-motion` turns off particle trails and pulsing and slows the smoothing.
- Captions are always on, and every audio gain change is ramped (no clicks).

## Tuning

Every threshold, smoothing value and timing is in [src/config.ts](src/config.ts). The ones you will touch most:

| Setting | What it does |
|---|---|
| `handHeight.raiseFraction` | arm travel needed to fill the orb (top of range auto-extends if you lift higher) |
| `handHeight.filterMinCutoff` / `filterBeta` | smoothness when still / snappiness when moving |
| `hands.pinchThreshold` / `hands.chestRadius` | how tight a pinch is, and how close to the chest the fingertips must be |
| `bothHands.holdMs` | how long both wrists must stay above the shoulders to trigger |
| `spread.min` / `spread.max` | wrist distance / shoulder width mapped to 0-1 |
| `scene1.phaseMs`, `scene1.cycles` | length of each breath phase and number of cycles |
| `speech.*` | playback rate, sentence pauses, warmth of the narration |

Press **C** (hand resting where you started) to recalibrate the baseline at any time.

## Developer tools (`?debug=1`)

- Overlay: FPS, scene/beat, effect state, every tracking signal as live bars, pose and hand landmarks, guide lines.
- Keys: `1` `2` `3` run a scene, `S` skip, `W` cycle the word, `P` (hold) = both pinched, `F` (hold) = fingertips at chest, `T` toggle 1x / 4x time (shortens waits, skips speech, shows captions only), `C` calibrate, `M` mouse mode.
- URL: `?scene=1|2|3&word=kindness|strength|courage|calm&from=D|E|F|F2|G`

## Narration

Every line goes through `speak(lineId)` (`src/speech.ts`), backed by the manifest in `src/content/lines.ts`
(exact script text). It plays recorded clips from `public/audio/` and falls back to the browser's `speechSynthesis`
if a clip is missing.

Regenerate the clips (uses Microsoft neural voices via `edge-tts`; needs internet and `pip install edge-tts`):

```bash
node scripts/dump-lines.mjs
python scripts/generate-voice.py                              # default: en-US-AndrewNeural, -22% rate, -10Hz pitch
python scripts/generate-voice.py --voice en-GB-RyanNeural --rate -25% --pitch -12Hz
python scripts/generate-voice.py --only s1.open               # one line only
```

After editing a line in `lines.ts`, run `dump-lines` and regenerate that id. Swapping in other recordings later
only needs `speak()` changed. Stage logic does not know about audio.

## Structure

```
src/
  config.ts              all tunables
  main.ts                start-up flow, scene chaining, skip, end card
  speech.ts              speak(lineId): recorded clips, TTS fallback, captions
  content/lines.ts       line manifest (id + exact script text)
  engine/timeline.ts     small beat runner (speak / wait / do / waitFor with timeout)
  tracking/              pose + hand landmarks -> clean signals (handHeight, spread, pinch, chest), stand-ins
  scenes/                scene1 (breathing), scene2 (effect) + effectLayer, scene3 (conclusion)
  visuals/               orb, the four word effects, gather orbs, palettes, the closing glow
  audio/                 drone + cues, effect sounds (all synthesised, no audio files)
scripts/                 fetch-models, dump-lines, generate-voice
```

## Later

Stage 2 (witnessing), Stage 3 Parts A-C, spatial/HRTF voice movement and ambient world beds are not built yet.
Stages are lists of beats run by `engine/timeline.ts`, and `speak()` is a single swappable function, so they slot in as more beat lists
and a spatial voice bus.

