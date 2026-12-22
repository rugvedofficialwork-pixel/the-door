/**
 * (27 Nov) Every interaction of the Door, as somewhere to jump straight to: from the picker's "Start from"
 * menu before the session, and from the "Jump to" menu in the bar while it plays.
 * `word` picks the word the part needs (its route and its effect); `route` alone keeps the chosen word if it is
 * already on that route, and otherwise uses the route's first word.
 */
import type { Word } from './state';

export interface Jump {
  id: string;
  group: string;
  label: string;
  /** The scene to play (as main.ts's playScene takes it) and the part to start from. */
  n: 1 | 'J' | 'K1' | 2 | 3;
  from: string;
  word?: Word;
  route?: 'field' | 'cave';
}

export const JUMPS: Jump[] = [
  { id: '1', group: 'Every word', label: 'The beginning: breathing with the light', n: 1, from: 'D' },
  { id: 'w', group: 'Every word', label: 'Settling in, eyes closed', n: 'J', from: 'W' },
  { id: 'a', group: 'Every word', label: 'Opening the door with your hands', n: 'J', from: 'A' },

  { id: 'c', group: 'The field (courage, kindness)', label: 'The walk into the wind', n: 'J', from: 'C', route: 'field' },
  { id: 'cg', group: 'The field (courage, kindness)', label: 'Courage: open your arms, the wind parts', n: 2, from: 'F', word: 'courage' },
  { id: 'cp', group: 'The field (courage, kindness)', label: 'Courage: the pinch, then fingertips to the chest', n: 2, from: 'F2', word: 'courage' },
  { id: 'kh', group: 'The field (courage, kindness)', label: 'Kindness: a hand on your heart, the flowers', n: 2, from: 'E', word: 'kindness' },

  { id: 'cave', group: 'The cave (acceptance, calm)', label: 'The mouth of the cave', n: 'K1', from: 'mouth', route: 'cave' },
  { id: 'echo', group: 'The cave (acceptance, calm)', label: 'Speaking into the echo chamber', n: 'K1', from: 'echoes', route: 'cave' },
  { id: 'dark', group: 'The cave (acceptance, calm)', label: 'The lantern goes out', n: 'K1', from: 'dark', route: 'cave' },
  { id: 'lake', group: 'The cave (acceptance, calm)', label: 'The lake: walking into the water', n: 'K1', from: 'lake', route: 'cave' },
  { id: 'snap', group: 'The cave (acceptance, calm)', label: 'The lake: snap to light the flame', n: 'K1', from: 'snap', route: 'cave' },
  { id: 'letgo', group: 'The cave (acceptance, calm)', label: 'Acceptance: the drops, and letting go', n: 'K1', from: 'letgo', word: 'acceptance' },
  { id: 'glow', group: 'The cave (acceptance, calm)', label: 'Acceptance: turn towards the cave lights', n: 'K1', from: 'glow', word: 'acceptance' },
  { id: 'still', group: 'The cave (acceptance, calm)', label: 'Calm: your hand in the water', n: 'K1', from: 'still', word: 'calm' },
  { id: 'flow', group: 'The cave (acceptance, calm)', label: 'Calm: the flow underneath, and out', n: 'K1', from: 'flow', word: 'calm' },

  { id: '3', group: 'The end', label: 'The closing breath', n: 3, from: 'D' },
];

/** The word a jump plays with, given the word chosen now. */
export function jumpWord(j: Jump, current: Word, routeOf: (w: Word) => 'field' | 'cave'): Word {
  if (j.word) return j.word;
  if (j.route && routeOf(current) !== j.route) return j.route === 'cave' ? 'acceptance' : 'courage';
  return current;
}

/** Fill a <select> with the jumps, grouped; `placeholder` adds a first, empty choice. */
export function fillJumpSelect(sel: HTMLSelectElement, placeholder?: string, selected?: string): void {
  sel.replaceChildren();
  if (placeholder) sel.append(new Option(placeholder, '', true, true));
  const groups = new Map<string, HTMLOptGroupElement>();
  for (const j of JUMPS) {
    let g = groups.get(j.group);
    if (!g) { g = document.createElement('optgroup'); g.label = j.group; groups.set(j.group, g); sel.append(g); }
    g.append(new Option(j.label, j.id, false, j.id === selected));
  }
}
