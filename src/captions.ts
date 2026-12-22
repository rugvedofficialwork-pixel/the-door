const el = () => document.getElementById('caption') as HTMLElement;
let token = 0;

/** (27 Nov) Words on screen are off unless turned on (the Aa button on the bar, or C). */
let captionsOn = false;
export function captionsEnabled(): boolean { return captionsOn; }
export function setCaptionsOn(on: boolean): void {
  captionsOn = on;
  if (!on) el().classList.remove('on');
  else if (el().textContent) el().classList.add('on');
  document.getElementById('capsbtn')?.classList.toggle('off', !on);
  document.getElementById('capsbtn')?.setAttribute('aria-pressed', String(on));
}

/** Large, soft captions. Returns nothing; later calls replace earlier ones. */
export function showCaption(text: string): number {
  const e = el();
  e.textContent = text;
  if (captionsOn) e.classList.add('on');
  return ++token;
}

/** Subtle on-screen nudge (e.g. "raise both hands"). */
export function showHint(text: string): void {
  const e = document.getElementById('hint') as HTMLElement;
  e.textContent = text;
  e.classList.add('on');
}
export function hideHint(): void {
  document.getElementById('hint')?.classList.remove('on');
}

export function hideCaption(after = 0, forToken?: number): void {
  setTimeout(() => {
    if (forToken !== undefined && forToken !== token) return;
    el().classList.remove('on');
  }, after);
}
