import type { Word } from './state';

/**
 * Which way the door opens onto. The field (courage, kindness): facing the world, the wind and the weight. The cave
 * (acceptance, calm): your relationship with your own mind, the echoes and the underground lake. (Calm and kindness
 * swapped routes on 25 Nov.)
 */
export type Route = 'field' | 'cave';
export function routeOf(word: Word): Route { return word === 'calm' || word === 'acceptance' ? 'cave' : 'field'; }
