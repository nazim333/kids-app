/**
 * A downloaded new app version waits here and is switched to (a page reload) only while the
 * "Who is playing" screen is showing, never in the middle of an activity. If it arrives while a child
 * plays, it is applied the next time the app is back on that screen (or at the next launch, which
 * starts there).
 */
type Apply = (reloadPage?: boolean) => Promise<void>;

let waiting: Apply | null = null;
let current = '';

function tryApply(): void {
  if (!waiting || current !== 'who') return;
  const apply = waiting;
  waiting = null;
  apply(true).catch((err: unknown) => {
    console.error('Could not switch to the new app version; will try again on the "Who is playing" screen', err);
    waiting ??= apply;
  });
}

/** The service worker has a new version waiting; `apply` (vite-plugin-pwa's updateSW) switches to it. */
export function updateWaiting(apply: Apply): void {
  waiting = apply;
  tryApply();
}

/** Tells which screen is showing (Screen['name']). */
export function screenShown(name: string): void {
  current = name;
  tryApply();
}

/** For tests. */
export function resetAppUpdate(): void {
  waiting = null;
  current = '';
}
