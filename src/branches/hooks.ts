/**
 * Gesture hooks for the side branches. For now every hook is driven by a timer; the gesture prompt replaces the
 * timers with webcam detection without touching the branch scripts or the sounds.
 *
 * Parameters (0 to 1, smoothed by whoever sets them):
 *   lanternPos  where the lantern is held: x (0 left .. 1 right); lanternY: height
 *   stillness   how still you have been in the dark (Cave trial)
 *   portalOpen  how far the portal in front of you has opened
 *   rise        how far you have risen above the plain
 *   greySide    the grey shape: 0 in front, 1 moved to your side
 *   breath      the breath inside the body (0 out .. 1 in)
 * Events:
 *   (no events at present; the Stairway Down, which used stepDue and objectSet, was removed on 23 Nov 2026)
 *
 * A gesture module sets `live[name] = true` for what it drives, then calls set() / emit(); the timer drivers below
 * leave a live parameter alone.
 */
import { sleep, type RunHandle } from '../engine/timeline';

export type HookParam = 'lanternPos' | 'lanternY' | 'stillness' | 'portalOpen' | 'rise' | 'greySide' | 'breath';
export type HookEvent = 'stepDue' | 'objectSet'; // kept for the gesture kit's tests and any future branch

type ParamCb = (v: number) => void;
type EventCb = (detail?: unknown) => void;

export class BranchHooks {
  readonly params: Record<HookParam, number> = { lanternPos: 0.5, lanternY: 0.5, stillness: 0, portalOpen: 0, rise: 0, greySide: 0, breath: 0 };
  /** Parameters and events a gesture module is driving (the timers step aside). */
  readonly live: Partial<Record<HookParam | HookEvent, boolean>> = {};
  private paramSubs = new Map<HookParam, Set<ParamCb>>();
  private eventSubs = new Map<HookEvent, Set<EventCb>>();
  /** Every change, for the debug panel and tests. */
  readonly log: { t: number; name: string; v: unknown }[] = [];

  set(name: HookParam, v: number): void {
    const x = Math.min(1, Math.max(0, v));
    if (x === this.params[name]) return;
    this.params[name] = x;
    this.log.push({ t: performance.now(), name, v: x });
    this.paramSubs.get(name)?.forEach((cb) => cb(x));
  }

  get(name: HookParam): number { return this.params[name]; }

  onChange(name: HookParam, cb: ParamCb): () => void {
    let s = this.paramSubs.get(name);
    if (!s) this.paramSubs.set(name, (s = new Set()));
    s.add(cb);
    return () => s!.delete(cb);
  }

  emit(name: HookEvent, detail?: unknown): void {
    this.log.push({ t: performance.now(), name, v: detail ?? true });
    this.eventSubs.get(name)?.forEach((cb) => cb(detail));
  }

  on(name: HookEvent, cb: EventCb): () => void {
    let s = this.eventSubs.get(name);
    if (!s) this.eventSubs.set(name, (s = new Set()));
    s.add(cb);
    return () => s!.delete(cb);
  }

  /** Wait for an event; if no gesture drives it, the timer fires it after `timerMs`. Resolves with the event's detail. */
  waitFor(name: HookEvent, timerMs: number, handle: RunHandle, timerDetail?: unknown): Promise<unknown> {
    return new Promise((resolve) => {
      let done = false;
      const off = this.on(name, (d) => { if (!done) { done = true; off(); resolve(d); } });
      void (async () => {
        if (this.live[name]) return; // a gesture drives it: no timer (the gesture module has its own fallback)
        await sleep(timerMs, handle);
        if (!done) this.emit(name, timerDetail);
      })();
      void (async () => { while (!done && !handle.aborted) await sleep(100); if (!done) { done = true; off(); resolve(undefined); } })();
    });
  }

  /** Timer driver: move a parameter to `to` over `sec` (smooth), unless a gesture is driving it. */
  async drive(name: HookParam, to: number, sec: number, handle: RunHandle, ease: 'smooth' | 'in' = 'smooth'): Promise<void> {
    if (this.live[name]) return;
    const from = this.params[name], steps = Math.max(1, Math.round(sec * 20));
    for (let i = 1; i <= steps; i++) {
      if (handle.aborted || this.live[name]) return;
      const f = i / steps, g = Math.pow(f, 1.5), e = ease === 'in' ? g * g * (3 - 2 * g) : f * f * (3 - 2 * f); // 'in': slow, quickening, then easing to a stop (no sudden halt)
      this.set(name, from + (to - from) * e);
      await sleep((sec * 1000) / steps, handle);
    }
  }

  reset(): void {
    for (const k of Object.keys(this.params) as HookParam[]) this.params[k] = k === 'lanternPos' || k === 'lanternY' ? 0.5 : 0;
    this.paramSubs.clear();
    this.eventSubs.clear();
  }
}

export const hooks = new BranchHooks();
