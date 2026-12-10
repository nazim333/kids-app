import { get } from '../data/db';
import type { Lang } from '../data/types';
import { speak } from './speech';
import { registerStopper, stopAll } from './stop';

let audio: HTMLAudioElement | null = null;
/** Where a bundled clip lives; follows the site's base path (e.g. /kids-app/ on GitHub Pages). */
export function clipUrl(clipId: string): string {
  return `${import.meta.env.BASE_URL}audio/clips/${clipId}.mp3`;
}

/** Settles the clip currently playing (resolves it), so a new sound can take over. */
let stopCurrent: (() => void) | null = null;

function el(): HTMLAudioElement {
  audio ??= new Audio();
  return audio;
}

registerStopper(() => stopCurrent?.());

/**
 * Plays a clip: the parent's recording if stored, else the bundled clipUrl(clipId).
 * Stops any current sound first (the stopped one resolves). Resolves when playback ends.
 * REJECTS (never hangs) if the file cannot load or play, including iOS autoplay blocks.
 */
export async function playClip(clipId: string): Promise<void> {
  const override = await get('audio', clipId);
  stopAll(); // stops the current clip and any speech
  const a = el();
  const url = override ? URL.createObjectURL(override.blob) : clipUrl(clipId);
  return new Promise<void>((resolve, reject) => {
    let finished = false;
    const finish = (err?: Error) => {
      if (finished) return;
      finished = true;
      a.removeEventListener('ended', onEnded);
      a.removeEventListener('error', onError);
      if (stopCurrent === stop) stopCurrent = null;
      if (override) URL.revokeObjectURL(url);
      if (err) reject(err);
      else resolve();
    };
    const onEnded = () => finish();
    const onError = () => finish(new Error(`Could not load clip "${clipId}"`));
    const stop = () => {
      a.pause();
      finish();
    };
    stopCurrent = stop;
    a.addEventListener('ended', onEnded);
    a.addEventListener('error', onError);
    a.src = url;
    let p: Promise<void> | undefined;
    try {
      p = a.play();
    } catch (e) {
      finish(e instanceof Error ? e : new Error(String(e)));
      return;
    }
    p?.catch((e) => finish(e instanceof Error ? e : new Error(String(e))));
  });
}

/**
 * Clip if `clipId` (falling back to speech with a logged warning if it fails), else speech. Never throws.
 * `rate` (the child's voice speed) applies to the speech.
 */
export async function say(item: { clipId?: string; text?: string; lang: Lang; rate?: number }): Promise<void> {
  if (item.clipId) {
    try {
      await playClip(item.clipId);
      return;
    } catch (err) {
      console.warn(`Clip "${item.clipId}" failed`, err);
    }
  }
  if (!item.text) return;
  if (item.rate === undefined) await speak(item.text, item.lang);
  else await speak(item.text, item.lang, { rate: item.rate });
}

const SILENT_WAV =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
let unlocked = false;
let unlocking: Promise<boolean> | null = null;

/**
 * Call from a tap's click handler (iOS only grants audio permission on click/touchend, not pointerdown).
 * Uses its own throwaway element so it never interferes with real playback.
 * Resolves true once unlocked. Stays re-armed (can be retried by the next tap) if it was blocked.
 */
export function unlockAudio(): Promise<boolean> {
  if (unlocked) return Promise.resolve(true);
  if (unlocking) return unlocking;
  // iOS only lets speech start from a speak() made inside the tap itself, so this silent one is
  // issued synchronously, before anything is awaited.
  try {
    if (typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined') {
      const u = new SpeechSynthesisUtterance('');
      u.volume = 0;
      speechSynthesis.speak(u);
    }
  } catch (e) {
    console.warn('Could not prime speech; it may stay silent until the next tap', e);
  }
  unlocking = (async () => {
    try {
      const a = new Audio();
      a.src = SILENT_WAV;
      await a.play();
      unlocked = true;
    } catch (e) {
      console.warn('Audio unlock was blocked; will retry on the next tap', e);
    } finally {
      unlocking = null;
    }
    return unlocked;
  })();
  return unlocking;
}
