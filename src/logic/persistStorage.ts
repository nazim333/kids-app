/**
 * Asks the browser to keep this app's storage (progress, photos, recordings) even when the device is
 * short of space. Called once at start-up. Never throws: a refusal is logged, an error is reported.
 */
export async function requestPersistentStorage(): Promise<boolean | undefined> {
  try {
    const storage = typeof navigator === 'undefined' ? undefined : navigator.storage;
    if (typeof storage?.persist !== 'function') return undefined;
    const granted = await storage.persist();
    if (!granted) console.warn('The browser did not grant persistent storage; keep regular backups');
    return granted;
  } catch (err) {
    console.error('Could not ask the browser to keep the app data', err);
    return undefined;
  }
}
