import { get } from '../data/db';
import type { Lang } from '../data/types';
import { speak } from './speech';

let audio: HTMLAudioElement | null = null;
/** Settles the clip currently playing (resolves it), so a new sound can take over. */
let stopCurrent: (() => void) | null = null;

function el(): HTMLAudioElement {
  audio ??= new Audio();
  return audio;
}

/**
 * Plays a clip: the parent's recording if stored, else /audio/clips/<clipId>.mp3.
 * Stops any current sound first (the stopped one resolves). Resolves when playback ends.
 * REJECTS (never hangs) if the file cannot load or play, including iOS autoplay blocks.
 */
export async function playClip(clipId: string): Promise<void> {
  const override = await get('audio', clipId);
  stopCurrent?.();
  const a = el();
  const url = override ? URL.createObjectURL(override.blob) : `/audio/clips/${clipId}.mp3`;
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

/** Clip if `clipId` (falling back to speech with a logged warning if it fails), else speech. Never throws. */
export async function say(item: { clipId?: string; text?: string; lang: Lang }): Promise<void> {
  if (item.clipId) {
    try {
      await playClip(item.clipId);
      return;
    } catch (err) {
      console.warn(`Clip "${item.clipId}" failed`, err);
    }
  }
  if (item.text) await speak(item.text, item.lang);
}

const SILENT_WAV =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
let unlocked = false;

/** Call from the first user tap: iOS only allows sound after a gesture. Safe to call repeatedly. */
export function unlockAudio(): void {
  if (unlocked) return;
  unlocked = true;
  try {
    const a = el();
    a.src = SILENT_WAV;
    void a.play()?.catch((e) => console.warn('Audio unlock was blocked', e));
    if (typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined') {
      const u = new SpeechSynthesisUtterance('');
      u.volume = 0;
      speechSynthesis.speak(u);
    }
  } catch (e) {
    console.warn('Audio unlock failed', e);
  }
}