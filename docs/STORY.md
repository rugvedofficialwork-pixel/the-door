# The Door: one story, two ways through

(24 Nov 2026. The side branches are gone: the Cave is now part of the story, and the Portals' ideas live in it.
The old Portals branch is in the git history.)

Everyone chooses a word, breathes (Stage 1) and watches a thought pass (Stage 2, eyes closed). Then:

## The door (everyone)
Eyes open. A closed door of warm light stands in front of you. You open it by raising both hands close together and
slowly parting them (it opens by itself after a while if not). Through the gap you glimpse what is beyond: a pale sky
(the field) or a cool dark (the cave). "Step through": the engine's portal sound, the tone opening into a whoosh all
around you.

## The field: courage, kindness (facing the world)
Eyes closed again. The original Parts B and C (the field, the wind and the weight), then Parts D to G, then Stage 4.
(25 Nov: kindness moved here from the cave; its field version, setting the weight down, is still to be written.)

## The cave: acceptance, calm (your own mind)
| Part | What happens | Eyes | Gesture |
| --- | --- | --- | --- |
| The mouth | The cave in front, the day behind, a gentle wind from inside. A lantern, imagined in your hand. | closed (from the door) | |
| Walking in | Footsteps and late replies, the day fading behind you, water dripping deep inside. | closed | |
| The echo chamber | Two thoughts come back off the walls, smaller each time. | closed | |
| Your own voice | Say something out loud: it comes back from four far walls for 15 s (the microphone). | closed | your voice |
| The lantern goes out | The dark, with slow dark music. Stay still and the drips come closer. | closed | stillness |
| Into the water | Walking on, the ground turns to shallow water. | closed | |
| The flame | A snap lights a flame on your index fingertip. | open | snap your fingers |
| The lake | A vast dark lake, under a liquid-glass filter. A drop is a thought; you are the water. Then the choice. | open | |
| Acceptance | The drops keep falling and you let them. You blow the flame out and let it be dark. The cave lights up by itself, and its lights make a path to one side; turn, hear the day, follow it out. | open, closed in the dark | blow (microphone), turn your head |
| Calm | Your hand in the rippling water; slow breaths still it, and your calm spreads across the lake. Then you feel the flow underneath, against your palm; follow it, and the day appears ahead. | open | palm in the water, turn your head |
| Stage 4 | The cave's own first line, then: turn round, there is no cave; it was always inside you. One more breath. | open | |


## Sound and the head (26 Nov)
The 3D sound does not turn with your head: keeping the world in place as you turn re-aimed every sound 20 times a
second and is the likely cause of the crackle. Turning your head is still read as a gesture (towards the path or the
flow at the lake); it only no longer moves the sound.

## Where things are
- The story's order: `src/main.ts` (`playScene`: 1, J, then K1 for the cave or 2 for the field, then 3).
- The door: `src/scenes/journey.ts` (Part A). Which way it opens: `src/route.ts`.
- The cave: `src/branches/cave.ts` (the whole cave, from the mouth to the way out of the lake), run by `src/branches/run.ts`. The lake's gestures: `gestures/lake.ts`; its pictures: `visuals/lakeFx.ts` (the liquid-glass filter, the cave lighting up, the flow).
- Parts D to G: `src/scenes/scene2.ts` (the cave's own lines and sound world when the word is kindness or acceptance).
- The pictures: `src/branches/visuals/` (`portal.ts` the door and the ring, `lake.ts` the lake, `caveEffects.ts` the
  glowing cave and the still water, `flame.ts`, `ripples.ts`, `grey.ts`).
- The lake's sound: `br.lake.water` in `src/spatial-engine/src/cues/branches.ts`.
- Testing: `?debug=1` (studio panel and stand-ins; V hides the panel), `?mic=0` (no live echo), Skip moves through
  every part (in the cave, stage by stage).
