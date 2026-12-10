import { signal } from '@preact/signals';

/** How long the "Ready to use offline" toast stays on screen. */
export const OFFLINE_TOAST_MS = 6000;

/** True while the "Ready to use offline" toast should be showing. */
export const offlineReadyToast = signal(false);

let timer: ReturnType<typeof setTimeout> | undefined;

/** Called once the service worker has finished saving the whole app for offline use. Shows the toast, then hides it. */
export function notifyOfflineReady(): void {
  offlineReadyToast.value = true;
  clearTimeout(timer);
  timer = setTimeout(() => {
    offlineReadyToast.value = false;
  }, OFFLINE_TOAST_MS);
}