/** Lets speech and clips silence each other without importing one another. */
const stoppers = new Set<() => void>();

export function registerStopper(fn: () => void): void {
  stoppers.add(fn);
}

/** Stops every sound currently playing (clip and speech). */
export function stopAll(): void {
  for (const fn of stoppers) fn();
}