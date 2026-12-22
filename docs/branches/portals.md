# The Three Portals: cue sheet

Play it: `http://localhost:5177/?branch=portals` (add `&quick=1` to skip the two breaths, `&memory=1` to hear the optional memory). Hear each sound alone: `http://localhost:5177/branches-lab.html`.

The narrator is centred. Inside the body the voice gets a little warmer (low shelf +2 dB, no reverb); above, the voice stays the same and the world below changes instead. Positions: azimuth in degrees (0 front, + right, - left), elevation (+ up), distance in metres. Levels are relative to the narrator (`trimDb` in `cues.json` holds the measured trims).

| Trigger (line or moment) | Cue | Where | Level | Space |
| --- | --- | --- | --- | --- |
| start of Stage 2 | `br.portal.hum` n 1: a low, wide hum (D2 with A2) | az 0, el 0, 1.5 m (four parts, close together) | -16 dB (-22 dB until it opens) | `port.room` (0.6 s) |
| "Step through." (`br.port.s2.b`) | control `open` (hook `portalOpen`, 0 to 1 over 6 s): its parts open out to az -30, +30, -90, +90; at 0.9 it blooms, then fades over 4 s; 3 s of silence | around you | -16 dB | `port.body` (0.3 s, very dry) |
| after the silence | `br.body.wind`: your breath as a slow wind (filtered noise, not a breath sound), passing left to right and back with the breath (hook `breath`) | az -50 to +50, 1.2 m | -22 dB | |
| with it | `br.body.heart`: a deep, soft heartbeat, 58 a minute (45 Hz with its 90 Hz overtone) | az 0, el -20, 0.3 m | -16 dB | |
| "...Go through." (`br.port.a.1`) | `br.portal.hum` n 2: a fifth higher (A2), brighter; opens the same way; the body sounds fade | az 0, 1.5 m | -16 dB | `port.plain` (0.8 s) |
| after `br.port.a.2` | `br.plain.cloud`: a low, slow, soft rumble, drifting | az -60, el +15, 30 m | -24 dB | |
| after "...over the hills." (`br.port.a.3`) | `br.plain.gust`: a gust that keeps coming back, every 12 to 18 s | az +70, el +5, 10 m | -22 dB | |
| after "...keeps coming back." (`br.port.a.4`) | `br.plain.sun`: a faint, high, airy shimmer | az +30, el +30, 12 m | -28 dB | |
| `br.port.b.1` | `br.portal.hum` n 3: a shimmering hum (D4 with A4) overhead; `rise` (0 to 1 over 12 s) lifts it and pushes the world below further away | el +60, rising | -18 dB | `port.above` (1.5 s, almost no reflections) |
| through the third portal | `br.above.wind`: open, gentle wind all around (never directly behind); `br.above.below`: the plain's weather, small and far, drifting left to right | wind az -100, 0, +100, 3 m; below el -50 to -70, 40 to 70 m | -24 dB; -26 dB | |
| optional, `?memory=1`, in the gap after `br.port.b.3` | `br.voice.memory`: a faint memory of "Walk for a moment." from below | az 0, el -60, 12 m, lowpass 2 kHz | -24 dB | |
| `br.port.c.1` | the high sounds fade; `br.plain.cloud` returns | | | `port.plain` |
| after `br.port.c.2` | `br.trial.grey`: a low, grainy rumble moves from your left side to in front of you, close | az -70, 1.5 m to az 0, 0.8 m over 6 s | peaks at -8 dB | |
| "Let it walk beside you instead." (`br.port.c.3`) | control `side` (hook `greySide`): it slides to your left and stays | az -90, 1.2 m over 4 s | -14 dB | |
| then | `br.trial.ahead`: the way ahead opening, a soft bright air | az 0, el +5, 20 m | -26 dB | |
| after "And you can still see the hills." | 4 s of silence | | | |
| after the return line (`br.port.return`) | `br.portal.close` x3: each portal closing, nearer and drier, ending in the room | 3 m, 2 m, 1 m; reverb 0.3, 0.15, 0.05 | -16 dB | `port.plain`, `port.body`, `port.room` |
| end | `br.end` | | | |

Gestures: see gestures.md (each has a fallback, so the branch also runs without a camera).
