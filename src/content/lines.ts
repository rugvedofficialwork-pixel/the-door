// Line manifest. Text is copied verbatim from docs/session-script.md.
// `parts`: strings are spoken/captioned; numbers are extra pauses in ms.
// Swap speak() for recorded audio later by keying files on `id`.
export interface Line {
  id: string;
  parts: (string | number)[];
}

const L = (id: string, ...parts: (string | number)[]): Line => ({ id, parts });

export const LINES: Line[] = [
  // ---- Stage 1: box breathing ----
  L('s1.open', 'Rest one hand out in front of you, palm up.', 'We’re going to breathe together, and your hand is going to breathe with you.'),

  L('s1.c1.in', 'Breathe in — let your hand rise.'),
  L('s1.c1.hold', 400, 'hold it there.'),
  L('s1.c1.out', 'Now let it go — hand comes back down.'),
  L('s1.c1.rest', 400, 'and rest.'),

  L('s1.c2.in', 'Again. In, and up.'),
  L('s1.c2.hold', 'Hold.'),
  L('s1.c2.out', 'Out, and down.'),
  L('s1.c2.rest', 'Rest.'),

  L('s1.c3.in', 'In.'),
  L('s1.c3.hold', 'Hold.'),
  L('s1.c3.out', 'Out.'),
  L('s1.c3.rest', 'Rest.'),

  L('s1.c4.in', 'In...'),
  L('s1.c4.hold', 'Hold...'),
  L('s1.c4.out', 'Out...'),
  L('s1.c4.rest', 'Rest.'),

  L('s1.c5.in', 'In.'),
  L('s1.c5.hold', 'Hold.'),
  L('s1.c5.out', 'Out.'),

  L('s1.c6.one', 'One more. However it comes.'),
  L('s1.c6.good', 'Good.'),

  L('s1.close', 'Let your hand rest completely.', 'In a moment I’m going to ask you to close your eyes — you can do that now, whenever you’re ready.'),

  // ---- The cave's second half (25 Nov): the lake, the flame, the water, the way out ----
  L('lake.walk', 'Walk on, slowly. You don’t need to see where you’re going. The ground will tell you.'),
  L('lake.wet', 'The ground is changing under your feet. It’s colder. Wetter.'),
  L('lake.water', 'Water. Cold, shallow water, around your feet.'),
  L('lake.snap', 'Open your eyes. Lift one hand in front of you, and snap your fingers.'),
  L('lake.snap.h', 'Thumb and middle finger together, and snap. Or just lift your hand, and the light will come.'),
  L('lake.flame', 'A small flame lights up on the tip of your finger.'),
  L('lake.see', 'In its light you see where you are. A lake. A vast, dark lake, under the cave, inside it, reaching further than the light can go.'),
  L('lake.look', 'Look into the water.'),
  L('lake.drop', 'A drop falls from somewhere above. Rings spread out from it, wider and wider, and then they are gone. The water is still again.'),
  L('lake.all', 'No matter how dark it is down here, the water takes every drop. It doesn’t choose which ones to hold. It takes them all in, and it is still the lake.'),
  L('lake.thought', 'That is a thought. It falls, it spreads, and it settles.'),
  L('lake.you', 'And you are the water.'),
  L('lake.choose.acceptance', 'And right now, gently, you choose to accept the situation. Not giving in. Just letting what is here be here, as it is.'),
  L('lake.choose.calm', 'And right now, gently, you choose to be calm. Not because everything is settled. Because you can let it settle.'),

  // acceptance: let it move, let it be dark, and the cave lights the way
  L('acc.drops', 'Look at the water. The drops are still falling. Some are heavy. Some keep landing in the same place.'),
  L('acc.yours', 'These are your thoughts. The heavy ones, and the ones that keep coming back to the same place.'),
  L('acc.water', 'And you are not the drops. You are the water that holds them. You don’t have to stop them, or smooth the water over. Let them fall. The water holds every one of them.'),
  L('acc.peace', 'You have seen what you came here to see. Nothing in it needs solving. You can be at peace with it.'),
  L('acc.blow', 'Bring the flame close to your face. When you’re ready, blow it out.'),
  L('acc.dark', 'The dark again. And this time you let it be dark. You don’t reach for the light.'),
  L('acc.glow', 'And then, without you doing anything, the cave begins to glow. One small light, then another. On the stone, under the water, along the roof. They were always here. They needed the dark to be seen.'),
  L('acc.glow2', 'This is what letting the dark be can give you. Not the light you brought with you, but the light that was already here.'),
  L('acc.path', 'Look. The lights are making a path, off to one side. Turn towards it.'),
  L('acc.day', 'Listen. At the end of it, far off: the day. Wind, and a bird somewhere.'),
  L('acc.out', 'Follow the lights. Let the cave fall behind you. It will still be here, glowing in the dark, if you ever need to come back.'),

  // calm: still the water, feel the flow underneath, follow it out
  L('calm.hand', 'Put your hand into the water, in front of you. Feel it moving against your palm, rippling, restless.'),
  L('calm.breathe', 'Now breathe. In, slowly. And out, more slowly still. Feel what the water does.'),
  L('calm.in', 'In...'),
  L('calm.out', 'And out...'),
  L('calm.settle', 'A ripple of light goes out from your hand, across the whole lake. And then it settles. The surface goes quiet.'),
  L('calm.spread', 'Your calm doesn’t stay with you. It spreads, out from your hand, across the water, further than you can see. The whole lake is quieter because you are.'),
  L('calm.feel', 'And now that it is still, you can feel what the ripples were hiding. Under the surface, against your palm, the water is moving. Slowly, gently, all in one direction.'),
  L('calm.always', 'It was moving the whole time. You just couldn’t feel it while the surface was busy.'),
  L('calm.shows', 'That is what calm shows you. Not that nothing moves, but which way things are going, underneath the noise.'),
  L('calm.follow', 'Let your hand follow it. You don’t have to push. Turn with it, that way.'),
  L('calm.walk', 'Walk with the water. Slowly. It knows the way.'),
  L('calm.day', 'Listen. Ahead, where it goes, far off: the day. Wind, and a bird somewhere. Follow it out, and let the cave fall behind you.'),

  // Stage 4, the cave's version
  L('s4.cave.a', 'Whatever you found down there, the thought that came back softer, the dark you stood in, the water that held it all, you don’t have to hold on to the feeling to keep it. It’s already yours. It doesn’t end when the session does.'),
  L('s4.cave.turn', 'Turn around, and look back. There is no cave behind you. There never was. It was always inside you: the dark, the echoes, the water, and the light.'),

  // ---- The field (courage, kindness), 25 Nov: the open ground, the hill, the top, then each word's own ending.
  // Seated throughout: the walking is told and heard, never asked for.
  L('fd.grass', 'Grass brushes against your legs. The air smells of rain that hasn’t come yet. Somewhere to your right, water runs over stones.'),
  L('fd.room', 'Breathe it in. There is room here. More room than you have had in a long time.'),
  L('fd.walkon', 'Walk on for a while. Let the open ground carry you.'),
  L('fd.rise', 'Far ahead, the land begins to rise. A long hill, and a path that climbs it.'),
  L('fd.narrows', 'As you come closer, the path narrows.'),
  L('fd.hold', 'Bring your arms in front of you, as if you are holding it. Feel how heavy it is.'),
  L('fd.h.hold', 'Forearms forward, hands close together, as if you are carrying something.'),
  L('fd.climb', 'The path climbs. Step after step, up the hill.'),
  L('fd.level', 'The ground levels out under your feet.'),
  L('fd.top', 'You are at the top.'),
  L('fd.setdown', 'Set the weight down beside you. Just for now. Feel how light your arms are.'),
  L('fd.far', 'Look how far you can see. The path runs on, over this hill and the next, and the next, all the way into the light.'),
  L('fd.back', 'Now look back, down the way you came. The path winds all the way down to where you started, small and far below. You came all of that.'),
  L('fd.walked', 'You walked up here. With the weight in your arms and the wind against you, you walked all the way up here.'),
  L('fd.more', 'And the path keeps going. That is the good thing about a path. There is always more of it.'),
  L('fd.choose.courage', 'And right now, you choose courage. Not because the way is easy. Because there is more of it, and you want to see it.'),
  L('fd.choose.kindness', 'And right now, despite all of it, you choose to be kind. To yourself, for everything you are carrying, and everything you are doing.'),
  // courage: going on
  L('fc.parts', 'The wind meets your hands, and parts around them. The grass around you rises, and stands steady.'),
  L('fc.wider', 'The wider you open your arms, the further it goes. A path of light runs out ahead of you, down this hill, and over the next.'),
  L('fc.looks', 'This is what courage looks like: not knowing where the path ends, and wanting to walk it anyway.'),
  L('fc.breathe', 'Breathe. With every breath out, it lights a little further ahead.'),
  L('fc.behind', 'The wind is behind you now. It is going the same way you are.'),
  L('fc.gather', 'Notice the light of the path drawing in, gathering at your fingertips.'),
  L('fc.carry', 'Going on is not something you have to find each time. You carry it.'),
  L('fc.pickup', 'Pick up the weight again. It is lighter than it was.'),
  L('fc.day', 'When you walk back into your day, the path goes with you. There is always more of it, and you can always walk on.'),
  // kindness: blooming
  L('fk.look', 'Look down, by your feet. Something is opening.'),
  L('fk.bloom', 'One small flower, then another. The wider you open your arms, the further they bloom: across the top of the hill, down the slope, and over the next.'),
  L('fk.dand', 'And there, among them, dandelions. White and round, waiting for the wind.'),
  L('fk.blow', 'Bring one hand close to your mouth, and blow, gently.'),
  L('fk.seeds', 'The seeds lift off. Hundreds of them, floating up into the light, and the wind carries them away, over the hills, further than you can see.'),
  L('fk.land', 'Wherever they land, something will grow. You don’t need to see where. You only need to let them go.'),
  L('fk.looks', 'This is what kindness looks like: not the weight going away, but things blooming around you anyway.'),
  L('fk.gather', 'Notice a few seeds drifting back, settling on your fingertips.'),
  L('fk.self', 'Be as kind to yourself as you were to the hill.'),
  L('fk.pickup', 'Pick up the weight again. It is lighter, with all this around you.'),
  // Stage 4, the field's version
  L('s4.field.a', 'Whatever you found up on that hill, you don’t have to hold on to the feeling to keep it. It’s already yours. It doesn’t end when the session does.'),
  L('s4.field.courage', 'The path goes on, and so will you. A little braver this time.'),
  L('s4.field.kindness', 'Somewhere, a seed you let go of is landing. And you will go on, a little kinder this time.'),
];

// ---- Experiment: breathing with the head instead of the hand ("Breathe with: head") ----
// Only the lines that mention the hand have a head version (id + '.head'); the rest are shared.
LINES.push(
  L('s1.open.head', 'Sit comfortably, facing the screen, with your head level.', 'We’re going to breathe together. As you breathe in, let your chin lift a little. As you breathe out, let it come back down.'),
  L('s1.c1.in.head', 'Breathe in — let your chin lift.'),
  L('s1.c1.out.head', 'Now let it go — your head comes back down.'),
  L('s1.close.head', 'Let your head rest, level and easy.'),
);

// ---- Pre-session, Stage 2 (Witnessing) and Stage 3 Parts A-C (the journey) ----
// Verbatim from docs/session-script.md (same text as the spatial audio project's harness/lines.ts).
LINES.push(
  // Pre-session
  L('pre.a', 'Welcome. Over the next half hour, nothing is being asked of you except this: breathe when I say breathe, listen when I say listen, and move when I say move. There’s no right way to feel about any of it.'),
  L('pre.b', 'Get comfortable. When you’re ready, we’ll begin.'),


  // Stage 2: Witnessing. Movement 1 Arriving, 2 Noticing a thought, 3 The thought passing, 4 Stillness, 5 Acceptance, 6 Transition
  L('s2.m1.a', 'You don’t have to relax on command — just notice what’s actually here. The weight of your body. The sound of your own breath.'),
  L('s2.m1.b', 'You don’t need to change anything yet. Be comfortable.'),
  L('s2.m2.a', 'At some point in the next few minutes, a thought is going to show up. Maybe it already has.'),
  L('s2.m2.b', 'It might be about today. About someone you haven’t resolved something with. About yourself.'),
  L('s2.m2.c', 'When it comes — don’t chase it, and don’t push it out. Just see that it’s there. The way you’d notice a sound in another room. You don’t have to go check on it.'),
  L('s2.m3.a', 'Notice — it arrived from somewhere.'),
  L('s2.m3.b', 'And if you leave it alone, completely alone, it will go somewhere too.'),
  L('s2.m3.c', 'You don’t have to help it leave. You don’t have to hold the door for it either.'),
  L('s2.m3.d', 'There it goes.'),
  L('s2.m4.a', 'Notice what’s underneath, once you stop chasing the thought and stop fighting it.'),
  L('s2.m4.b', 'That underneath place — that’s not empty. That’s just you, without the argument.'),
  L('s2.m5.a', 'Whatever is actually true for you right now — the good, the unresolved, the tired, the fine — is allowed to be true. You don’t have to fix it before you’re allowed to rest in it.'),
  L('s2.m5.b', 'You are not behind. You are not late to your own life. You are exactly where you are.'),
  L('s2.m6.a', 'In a little while, there’s somewhere I’m going to ask you to go. For now — just breathe. Nothing to solve.'),
  L('s2.m6.b', 'When you hear the door, you’ll know we’re moving on. Stay exactly as you are until then.'),


  // Stage 3 Part A: Threshold, Part B: Arrival, Part C: The Trial (split where the wind cues land)
  L('s3.a.1', 'There’s a door in front of you.'),
  L('s3.a.2', 'It’s already open.'),
  L('s3.a.3', 'Step through.'),
  L('s3.a.eyes', 'Now notice.'),
  L('s3.a.g.open', 'It’s closed, and you wonder what is beyond it.', 'You grab the handles with both your hands, and slowly part them.'),
  L('s3.a.h.open', 'Bring both hands together in front of you, as if you were holding the two handles. Now let them drift apart, slowly.'),
  L('s3.a.eyes.close', 'Close your eyes.'),
  L('s3.a.cave.eyes', 'Keep your eyes open a little longer.'),
  L('s3.b.1', 'You’re somewhere else now.'),
  L('s3.b.2', 'Under your feet — soft ground, damp, cool. Somewhere close, water is moving. Above you, more sky than you’re used to seeing at once.'),
  L('s3.b.3', 'This place doesn’t need you to understand it. It just needs you to walk.'),
  L('s3.b.4', 'So walk.'),
  L('s3.c.1a', 'Ahead of you, the path narrows.'),
  L('s3.c.1b', 'And gradually the wind picks up — not dangerous, just insistent, like it’s testing you.'),
  L('s3.c.2', 'There’s a weight to carry here. Maybe it’s literal — a stone, a bag, something heavy in your arms. Maybe it’s just tiredness. Either way, it’s yours to carry.'),
  L('s3.c.3', 'And you keep walking. One step doesn’t need to know about the next one.'),
  L('s3.c.4a', 'It’s a bit harder now.'),
  L('s3.c.4b', 'The wind is louder. Your arms are tired.'),
  L('s3.c.5', 'And still — you’re still walking.'),

  // Stage 3 Part D lead-in (before the per-word line)
  L('s3.d.intro1', 'Here’s what’s true, even now, even tired, even carrying what you’re carrying:'),
  L('s3.d.intro1.cave', 'Here’s what’s true, even here, even in the dark, even with every echo you brought down with you:'),
  L('s3.d.intro2', 'You get to decide who you are in this exact moment. Not who you were an hour ago. Not who you’ll have to be tomorrow. Just now.'),
);

// ---- Stage 3: the effect (Part D lead-in, E, F, G) ----
// Part D: the script gives Kindness in full; the appendix variants start at "...you choose X", so they
// reuse the same opening clause "And right now — despite the wind, despite the weight —".
const D_OPEN = 'And right now — despite the wind, despite the weight — ';

LINES.push(
  L('s3.d.kindness', D_OPEN + 'even with all this, you choose to be kind. Because you hold up what is good in you.'),
  // Acceptance replaced Strength (written for this copy, from acceptance and commitment therapy's "making room":
  // willingness to let what is here be here, without approving of it or fighting it).
  L('s3.d.acceptance', D_OPEN + 'you choose acceptance. Not giving up, and not pretending it’s easy — just letting what’s here be here, and walking on with it.'),
  L('s3.d.courage', D_OPEN + 'you choose courage. Not the absence of the wind — just deciding to walk into it anyway.'),
  L('s3.d.calm', D_OPEN + 'you choose calm. Not because everything’s resolved — because you’re allowed to rest before it is.'),
  L('s3.d.open', 'The path ahead of you opens.'),
  L('s3.d.open.cave', 'The dark opens around you.'),

  L('s3.e.open', 'Open your eyes when you’re ready.'),
  L('s3.e.raise', 'Raise your hands. Let’s see what happens.'),
  // Acceptance's own gesture: arms low and open, palms forward, on a breath out (making room, not reaching)
  L('s3.e.raise.acceptance', 'Let your arms hang low, and open them out to your sides, palms facing forward. Breathe out as they open. Let’s see what happens.'),

  L('s3.f.kindness',
    'Something’s happening above you.', 900, 'One small light, then another. Across the roof of the cave, warm points of light are waking, like glow-worms.', 900, 'The wider you open your arms, the further they spread, until the whole dark is lit, and the lake beneath you holds every one of them.', 900, 'This is what kindness looks like: not the dark going away, but the dark being lit, softly, from the inside.'),
  L('s3.f.acceptance',
    'Look at the water. It’s moving: everything that fell into it today is still rippling across it, crossing, breaking.', 900, 'Keep your arms open, and be still. You don’t have to calm it. Just let it be as it is.', 900, 'And watch. It settles. The rings grow wider and fainter, until the surface is so still that it holds an image.', 900, 'Look. That’s you. Not the ripples. The one the water shows you when it’s still.'),
  // (26 Nov) a clearer instruction: the hands first, then what it means
  L('s3.f.courage',
    'Bring both hands up in front of your chest, palms facing each other, as if you were holding a ball of air between them.', 1600,
    'Feel it there. The wind keeps moving all around you, but between your hands the air is still: a small pocket of calm, and you are the one holding it.', 1600,
    'Now, slowly, open your arms wider, and let the pocket grow with them, until the still air reaches all the way around you.', 2200,
    'This is what courage looks like: not a fearless place, just a held one.'),
  L('s3.f.calm',
    'The wind around you slows first, then the water sound, then even your own heartbeat feels less urgent. The wider you open your arms, the further out the stillness spreads — like you’re the center of it, not the target of it. This is what calm looks like when it isn’t forced. It just spreads, because you stopped fighting it.'),

  L('s3.g.1', 'Let your hands come down, slowly, whenever you’re ready.'),
  L('s3.g.1.acceptance', 'Let your arms come back to your sides, slowly, whenever you’re ready.'),
  // Kindness keeps the original flowers line. The other words, and every closing line, were written to fit
  // the word (no flowers outside Kindness, and no mention of the door).
  L('s3.g.2.kindness', 'The flowers don’t need your hands to keep them open. They are already blooming.'),
  // kindness in the field (26 Nov): your hand on your heart, a flower opening there, then flowers all around you
  L('kind.chest', 'Place your hand on your chest, over your heart.'),
  L('kind.chest.h', 'Just rest your hand there, at the centre of your chest.'),
  L('kind.bloom', 'Feel it, under your hand.', 1200, 'Something is opening there. A flower, over your heart.'),
  L('kind.spread', 'Now take your hand away, slowly, and open both hands out in front of you.', 900, 'Wherever they go, let the flowers follow.'),
  L('kind.around', 'They open all around you now. On every side.'),
  L('kind.looks', 'This is what kindness does. It begins in you, and it grows wherever you let it go.'),
  L('s3.g.2.acceptance', 'You don’t have to keep your arms open for the water to stay still. It was always still, underneath.'),
  L('s3.g.2.courage', 'You don’t have to keep your arms open to hold the calm you made. It’s already yours, and it moves with you.'),
  L('s3.g.2.calm', 'The stillness doesn’t need your arms held wide to stay. It has already settled, and it’s already yours.'),
  L('s3.g.3.kindness', 'When you walk out of here and back into your day, the kindness goes with you. It doesn’t need anything from you to stay.'),
  L('s3.g.3.acceptance', 'When you walk out of here and back into your day, this room goes with you. Whatever arrives, there will be space for it.'),
  L('s3.g.3.courage', 'When you walk out of here and back into your day, this held place goes with you. You can find it again whenever you need it.'),
  L('s3.g.3.calm', 'When you walk out of here and back into your day, the stillness goes with you. It will still be there when you need it.'),
);

// ---- Stage 3, Part F2: Taking It In (after Part F's last line) ----
LINES.push(
  // Beat 1: pinch
  L('s3.f2.a', 'Now, gently, bring the tip of your thumb to the tip of your first finger. On both hands.'),
  L('s3.f2.word.kindness', 'Notice the small lights drifting toward your fingertips.'),
  L('s3.f2.word.acceptance', 'Notice the stillness of the water drawing in, gathering at your fingertips.'),
  L('s3.f2.word.courage', 'Notice the stillness around you drawing in, gathering at your fingertips.'),
  L('s3.f2.word.calm', 'Notice the quiet around you drawing in, gathering at your fingertips.'),
  L('s3.f2.b', 'You don’t have to reach for it. It already knows where you are.', 1800, 'Hold it there, at your fingertips. Small. Yours.'),
  L('s3.f2.hint1', 'Thumb to first finger. There’s no wrong way to do it.'),
  L('s3.f2.timeout1', 'That’s alright. It’s gathering anyway.'),
  // Beat 2: chest
  L('s3.f2.chest', 'Now bring your fingertips to the center of your chest.'),
  L('s3.f2.hint2', 'Just the fingertips, resting at the center of your chest.'),
  L('s3.f2.timeout2', 'That’s alright. It finds its way in.'),
  // Beat 3: let it in
  L('s3.f2.letin', 'Let it in.', 2200, 'It was never only around you. It was always this: something you carry, not something you visit.'),
  // Part G addition (between the per-word line and the closing line)
  L('s3.g.look', 'And look: what went in, stayed.'),
);

// ---- Stage 4: conclusion ----
LINES.push(
  L('s4.a',
    'Whatever you noticed today — the thought you watched without chasing it, the thing you chose to carry it anyway and keep walking — you don’t have to hold onto the feeling to keep what you learned from it.', 900,
    'It’s already yours. It doesn’t expire when the session ends.'),
  L('s4.b', 'One more breath.', 'In...'),
  L('s4.c', '...and out.'),
  L('s4.e', 'You don’t need to see it to have it.'),
  L('s4.d', 'That’s it for today.'),
);

// ---- Side branches (experimental, standalone; text from the doc "The Door: Three New Branches") ----
// Lines are split where a sound or a gesture has to land on a word; the (...) pauses are in the branch scripts
// (src/branches). The "Lead-in to Part D" lines lose their last clause, since the branches have no Part D.
LINES.push(

  // Branch 2: The Cave of Echoes
  L('br.cave.s2.a', 'You’re standing at the mouth of a cave. Behind you, the day: wind, a bird somewhere, the ordinary noise of being outside. In front of you, cool air, and a quiet that has been there much longer than you have.'),
  L('br.cave.s2.b', 'In your hand there is a small lantern. It gives enough light for the next few steps. That is all the light you need.'),
  L('br.cave.s2.c', 'Walk in.'),
  L('br.cave.s2.d', 'The light behind you gets smaller with every step, until it is only a bright shape at your back.'),
  L('br.cave.s2.e', 'Pay attention to the sounds of the cave. Water dripping, somewhere deep. Your own footsteps, coming back to you.'),
  L('br.cave.a.1', 'As you go on, you find yourself in a wide chamber. You can’t see the far wall, but you can hear it.'),
  L('br.cave.a.2', 'At this place, take a moment to notice what your mind is saying. There is always something. A worry. A plan. A sentence about yourself that you’ve heard many times before.'),
  L('br.cave.a.3', 'When one comes, let it be spoken into the cave, like this.'),
  L('br.cave.echo1', 'I should have said something.'),
  L('br.cave.b.1', 'Hear it come back from the walls. It’s a thought, but it doesn’t sound like the truth any more. It’s like an echo. Smaller. Further away.'),
  L('br.cave.b.2', 'And listen: it is going. Each time it comes back, it is quieter. You don’t have to make it leave. Stone does that by itself.'),
  L('br.cave.b.3', 'Here’s another one.'),
  L('br.cave.echo2', 'These things seem to never end.'),
  L('br.cave.b.4', 'Let it go into the dark, and listen to it come back, and fade.'),
  L('br.cave.live.1', 'Now it’s your turn. Say what’s on your mind, out loud. Then listen to where it goes.'),
  L('br.cave.live.2', 'Your own voice goes out into the darkness and comes back, softer each time... until the cave keeps it.'),
  L('br.cave.b.5', 'This is how thoughts are. They arrive, they sound, they come back, and they fade. What stays is the cave, and you, listening.'),
  L('br.cave.c.1', 'Soon your lantern flickers.'),
  L('br.cave.c.2', 'And goes out.'),
  L('br.cave.c.3', 'It is completely dark. You can’t see your hands. You don’t know how big this place is, or what is in it.'),
  L('br.cave.c.4', 'Notice what your mind does now. It wants to know. It wants a plan. It starts to make up what could be out there.'),
  L('br.cave.c.5', 'You don’t have to answer it. You don’t have to know. Be still. Feel the ground under your feet. It is still there. It was always there; the light only showed it to you.'),
  L('br.cave.c.6', 'Listen. The water is still dripping. The cave is still around you. Nothing has changed except that you can’t see it. And you’re still here, and breathing.'),
  L('br.cave.c.7', 'It is possible to stand in the dark and be all right.'),
  L('br.cave.lead', 'Somewhere off to one side, far away, a thin line of daylight. You didn’t need it to stand here. But it’s there.'),
  L('br.cave.return', 'The echoes have gone quiet. Walk towards the light, and let the cave fall behind you. It will still be here, still and dark and patient, if you ever need to come back and listen.'),
  L('br.cave.eyes.close1', 'Now close your eyes, and keep the lantern in your hand. From here on, the cave is something you hear.'),
  L('br.cave.eyes.open1', 'Open your eyes for a moment, and look at the small flame.'),
  L('br.cave.eyes.close2', 'Close your eyes again. In the dark, it makes no difference.'),
  L('cave.ring.1', 'Somewhere in the dark in front of you, there is a faint ring of light, set into the rock. It wasn’t there before. Or you couldn’t see it before.'),
  L('cave.ring.eyes', 'Open your eyes, and look at it.'),
  L('cave.ring.2', 'It goes deeper. Below the echoes, below the chamber, to where the thoughts come from.'),
  L('cave.ring.g.open', 'Open it the way you opened the door: hands together in front of you, then slowly apart.'),
  L('cave.ring.3', 'Go through.'),
  L('cave.ring.eyes.close', 'Close your eyes.'),
  L('cave.lake.1', 'You’re standing at the edge of an underground lake. The air is still. The water is so dark and so still that you can’t tell where it begins.'),
  L('cave.lake.2',
    'Every so often, a drop falls from the roof into the water. Listen.', 2500, 'A small sound. Rings spreading out across the surface. And then the water is still again. Nobody had to calm it.'),
  L('cave.lake.3', 'This is how thoughts move down here. Up in the chamber they were echoes. Down here, each one is only a drop: it lands, it spreads, and it settles.'),
  L('cave.lake.4', 'You are not the drop. You are not even the rings. You are the water: the whole of it, still underneath, holding every drop that falls.'),
  L('cave.lake.kindness', 'Far above you, in the chamber, you can still hear someone saying it. Listen to them the way you would listen to a friend who is hurting. Not to argue with them. Just to hear them.'),
  L('cave.lake.acceptance', 'Some drops are heavy. Some keep falling in the same place. The water takes every one of them. It doesn’t choose which ones it will hold.'),
  L('cave.back.1', 'Now turn back towards the ring of light, and go up through it, the way you came.'),
  L('cave.back.2', 'As you come up into the chamber, notice: one of the thoughts has come up with you. It’s close, a grey shape walking next to you, and it keeps trying to get in front of you, so that you have to look through it to see anything else.'),
  L('cave.back.5', 'It’s still there, walking with you. And you can still see the way ahead.'),
  L('cave.light.1', 'Hold one hand in front of you, loosely cupped, as if you were carrying the lantern.'),
  L('cave.light.2', 'It’s lit again. It was never the lantern’s light. You brought it up with you.'),

  // Branch 3: The Portals
  L('br.port.s2.a', 'In front of you, a gate of soft light, standing upright, about the height of a door. On the other side, you can just make out a wide, pale sky.'),
  L('br.port.s2.b', 'Step through.'),
  L('br.port.a.2', 'You’re inside your own mind now. It’s an open plain under a wide sky, and the sky is full of weather. These are your impressions: the things today left on you.'),
  L('br.port.a.3', 'Look. That one is a low grey cloud, sitting heavy over the hills.'),
  L('br.port.a.4', 'That one is a gust that keeps coming back.'),
  L('br.port.a.5', 'Somewhere, a small, bright patch where the sun gets through.'),
  L('br.port.a.6', 'They’re not you. They are weather, and you are the plain they move over.'),
  L('br.port.b.1', 'There’s one more portal. It isn’t ahead of you this time. It’s above. Let yourself rise through it, slowly, the way a breath rises.'),
  L('br.port.b.2', 'Now you’re high above the plain. Look down. There you are: a small person, standing in an open field, with weather moving over them.'),
  L('br.port.b.3', 'Look at that person kindly, the way you’d look at a friend from a distance. They’ve had a long day. Some of the weather is heavy. What would you want them to know?'),
  L('br.port.b.4', 'From up here, you can see that the clouds are moving. All of them. Even the heavy one. From down there, it looked like it would stay for ever.'),
  L('br.port.c.1', 'Now go back down, through the portal, to the plain. To the person standing there. Be them again.'),
  L('br.port.c.2', 'And as you land, notice: one of the clouds has come down with you. It’s at ground level now, a grey shape walking next to you. And it keeps trying to get in front of you, to walk where you’re walking, so that you have to look through it to see anything else.'),
  L('br.port.c.3', 'Let it walk beside you instead. Not in front. Beside.'),
  L('br.port.c.4', 'You don’t have to make it leave. You don’t have to like it. Just keep it to one side, where you can see it and still see the way ahead.'),
  L('br.port.c.5', 'It’s still there, walking with you. And you can still see the hills.'),
  L('br.port.lead', 'You’ve been inside, and you’ve been above, and now you’re back on your own two feet with the weather walking beside you.'),
  L('br.port.return', 'Open your eyes now. It’s time to come back, the way you came, one portal at a time.'),
  L('br.port.eyes.close1', 'Close your eyes now. You won’t need them in here.'),
  L('br.port.eyes.open1', 'Open your eyes, and look up.'),
  L('br.port.eyes.close2', 'Close your eyes again.'),
  L('br.port.eyes.open2', 'Open your eyes for a moment.'),
  L('br.port.eyes.close3', 'Now close your eyes, and walk on with it beside you.'),

  // Shared close for every branch
  L('br.end', 'Take a slow breath. And when you’re ready, open your eyes.'),

  // Gestures: one plain sentence to teach each, and one gentle hint if it is not seen
  L('br.cave.g.lantern', 'Imagine holding it in your hand as you go on.'),
  L('br.cave.g.reach', 'When a thought comes, open your hand and reach slowly out into the dark.'),
  L('br.cave.h.reach', 'Let your hand move slowly away from you, out into the dark, and let the thought go with it.'),
  L('br.cave.g.still', 'Let yourself relax. And stay still.'),
  L('br.cave.g.turn', 'Turn your head a little, towards the line of daylight.'),
  L('br.port.g.open', 'Raise both hands in front of you, close together. Then slowly part them, like opening a curtain.'),
  L('br.port.h.open', 'Hands together in front of you, a little above your chest. Now let them drift apart, slowly.'),
  L('br.port.g.rise', 'Lift your chin, and let your arms float up a little.'),
  L('br.port.h.rise', 'Let your chin lift, and your hands rise, as slowly as a breath.'),
  L('br.port.g.sweep', 'With one hand, slowly move the grey shape from in front of you to your side.'),
  L('br.port.h.sweep', 'Raise one hand in front of your chest, and slowly move it to one side.'),
  L('br.port.h.slow', 'Slowly. Let it go at its own pace.'),
  L('br.port.exit.1', 'Above you, the opening you rose through is still there. Bring your palms together at your chest, slowly, and let it close.'),
  L('br.port.exit.2', 'And in front of you, the gate you came in by. Palms together once more, and let it close.'),
  L('br.port.exit.3', 'Both are closed. Let your eyes close for a moment. You’re back in the room, on your own two feet. You don’t have to go back through them to keep the view from above. You can always rise a little and look down kindly.'),
  L('br.port.h.palms', 'Bring your palms together at your chest, and hold them there for a moment.'),
);

export const LINE_MAP = new Map(LINES.map((l) => [l.id, l]));

export function lineText(id: string): string {
  const l = LINE_MAP.get(id);
  if (!l) throw new Error(`Unknown line: ${id}`);
  return l.parts.filter((p): p is string => typeof p === 'string').join(' ');
}
