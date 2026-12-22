/**
 * (27 Nov) "Eyes closed now": whenever the narrator asks you to close your eyes, the screen slowly darkens and a quiet
 * line drawing of two shut eyes appears, with the words under it. When you are asked to open them, it slowly lifts.
 * (27 Nov) The pictures are the reference drawings shared for this, as light lines (public/ui/guides).
 * Nothing is sudden: the dark comes over about 3 s and the drawing follows a moment later; it leaves the same way.
 *
 * It listens to the narrator's sentences (cue() is called as each one starts), so it follows the script as written:
 * only "your eyes" instructions count, never a rabbit or a crow closing its eyes.
 */

const CLOSE = /\b(close your eyes|eyes closed now|let your eyes close|your eyes can close|close them again|close your eyes again)\b/i;
const OPEN = /\b(open your eyes|let your eyes open|keep your eyes open|your eyes open)\b/i;

let root: HTMLDivElement | null = null;
let shown = false;
let speaking = false;

/** Called with each sentence as the narrator starts it. */
export function eyesCue(sentence: string): void {
  if (OPEN.test(sentence)) setEyesClosed(false);
  else if (CLOSE.test(sentence)) setEyesClosed(true);
}

export function setEyesClosed(on: boolean): void {
  if (on === shown) return;
  shown = on;
  update();
}

/** (27 Nov) "Speak now": an open mouth on the same dark screen while the microphone listens (the cave's echo). */
export function setSpeakNow(on: boolean): void {
  if (on === speaking) return;
  speaking = on;
  update();
}

function update(): void {
  const el = ensure();
  // one frame later, so the first showing also fades rather than appearing
  requestAnimationFrame(() => {
    el.classList.toggle('on', shown || speaking);
    el.classList.toggle('speak', speaking);
  });
}

function ensure(): HTMLDivElement {
  if (root) return root;
  const style = document.createElement('style');
  style.textContent = `
#eyesclosed { position: fixed; inset: 0; z-index: 5; pointer-events: none; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2.2rem;
  background: rgba(3, 3, 5, 0.7); /* (27 Nov) 70% */ opacity: 0; transition: opacity 3.2s ease-in-out 0.6s; }
#eyesclosed.on { opacity: 1; transition: opacity 3.2s ease-in-out; }
#eyesclosed .panel { position: absolute; display: flex; flex-direction: column; align-items: center; gap: 2.2rem; transition: opacity 1.8s ease-in-out; }
#eyesclosed .panel.mouth { opacity: 0; }
#eyesclosed .panel.mouth .art { width: min(40vw, 300px); }
#eyesclosed.speak .panel.mouth { opacity: 1; transition-delay: 1.2s; }
#eyesclosed.speak .panel.eyes { opacity: 0; }
#eyesclosed .art { width: min(78vw, 560px); opacity: 0; transform: translateY(6px); transition: opacity 2.4s ease-in-out, transform 2.4s ease-in-out; }
#eyesclosed.on .art { opacity: 0.82; transform: none; transition: opacity 3s ease-in-out 1.6s, transform 3s ease-in-out 1.6s; }
#eyesclosed .art img { width: 100%; height: auto; display: block; }
#eyesclosed .words { margin: 0; color: rgba(226, 221, 210, 0.7); font: 300 clamp(0.85rem, 1.6vw, 1.15rem) 'Jost', system-ui, sans-serif; letter-spacing: 0.42em; text-transform: uppercase;
  opacity: 0; transition: opacity 2s ease-in-out; }
#eyesclosed.on .words { opacity: 1; transition: opacity 3s ease-in-out 2.6s; }
#eyesclosed.on .art { animation: eyesbreathe 9s ease-in-out 5s infinite; }
@keyframes eyesbreathe { 0%, 100% { opacity: 0.82; } 50% { opacity: 0.6; } }
@media (prefers-reduced-motion: reduce) { #eyesclosed.on .art { animation: none; } }`;
  document.head.appendChild(style);
  root = document.createElement('div');
  root.id = 'eyesclosed';
  root.setAttribute('role', 'status');
  root.setAttribute('aria-live', 'polite');
  root.innerHTML = `<div class="panel eyes"><div class="art" aria-hidden="true"><img src="./ui/guides/eyes-closed.png" alt=""></div><p class="words">Eyes closed now</p></div>`
    + `<div class="panel mouth"><div class="art" aria-hidden="true"><img src="./ui/guides/mouth-open.png" alt=""></div><p class="words">Speak now</p></div>`;
  document.body.appendChild(root);
  return root;
}
