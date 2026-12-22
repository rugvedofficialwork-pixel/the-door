# The Cave of Echoes: cue sheet

Play it: `http://localhost:5177/?branch=cave` (add `&quick=1` to skip the two breaths). Hear each sound alone: `http://localhost:5177/branches-lab.html`.

The narrator is centred and close; its reverb stays low (0.06 to 0.1) even in the chamber. The two example thoughts are said once by the narrator, then come back off the walls as a separate voice layer. The echoes may overlap each other but never the narrator: the next line waits for the last tail plus 600 ms. Positions: azimuth in degrees (0 front, + right, - left), elevation (+ up), distance in metres. Levels are relative to the narrator (`trimDb` in `cues.json` holds the measured trims).

| Trigger (line or moment) | Cue | Where | Level | Space |
| --- | --- | --- | --- | --- |
| start of Stage 2 | `br.cave.outside`: open air and a far bird | az +150 and -150, el +5, 6 m (far, behind; nothing close behind) | -26 dB | `cave.outside` (0.4 s) |
| after the first line (`br.cave.s2.a`) | `br.cave.lantern`: a small flame in your hand (follows the hand once a gesture drives `lanternPos`) | az 0, el -10, 0.4 m | -20 dB | |
| "Walk in." (`br.cave.s2.c`) | `br.cave.step` every 0.78 s, each with a soft late reply (180 to 260 ms) off a side wall; `br.cave.outside` control `in` narrows and dulls the day behind you | steps az 0, el -50, 0.8 m; replies az +80 / -80, 6 m | steps -16 dB, replies -26 dB; the day falls 10 dB and is occluded | `cave.passage` (2.2 s, 25 ms) |
| before "Listen to the cave." (`br.cave.s2.e`) | `br.cave.drips`: single drips, each placed | az 40, 70, -70, -40 (never behind); el -10 to +20; 6 to 15 m; every 4 to 9 s | -22 dB | |
| Stage 3 A starts | `br.cave.air`: the chamber's stillness; the day behind you fades out | az -60 and +60, el +10, 4 m | -34 dB | `cave.chamber` (4.5 s, 60 ms) |
| after `br.cave.echo1` "I should have said something." | `br.cave.echo`: three returns | az -60, el +5, 8 m, -10 dB, 0.45 s later; az +70, 14 m, -16 dB, 1.1 s, lowpass 3 kHz; az +10, el +10, 22 m, -24 dB, 1.9 s, lowpass 1.5 kHz | as listed | |
| after `br.cave.echo2` "What if it all goes wrong?" | `br.cave.echo`: three returns off other walls | az +45, 8 m; az -70, 14 m; az -20, 22 m (same levels and delays) | as listed | |
| "And goes out." (`br.cave.c.2`) | `br.cave.out`: the flame gutters and stops; the lantern cue ends with it; then 4 s of near silence | az 0, el -10, 0.4 m | -18 dB | |
| from "You don't have to answer it." (`br.cave.c.5`) | `br.cave.drips` control `stillness` (0 to 1 over 30 s, or by your stillness): the drips come closer (35% nearer), louder (+4 dB) and clearer (lowpass 3 to 7 kHz); at 0.5 the walls come nearer | around, never behind | -22 to -18 dB | `cave.near` (pre-delay 60 to 35 ms) |
| after "(...long pause...)" | 8 s of the cave only | | | |
| after "It is possible to stand in the dark and be all right." | 4 s of silence | | | |
| the lead-in (`br.cave.lead`) | `br.cave.daylight`: a thin bright air and far birds, lowpassed | az 0, 30 m | -30 dB | |
| after the return line (`br.cave.return`) | `br.cave.return`: the outdoor air opens from in front and spreads around you, then fades; a few steps out | from az 0 out to az -80 and +80 | -24 dB, fading over 12 s | `cave.outside` |
| end | `br.end` | | | |

Gestures: see gestures.md (each has a fallback, so the branch also runs without a camera).
