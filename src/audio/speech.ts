import type { Lang } from '../data/types';
import { registerStopper, stopAll } from './stop';

/** en: prefer British (en-GB), else any en-*. ar: prefer ar-SA, else any ar-*. */
export function pickVoice(voices: SpeechSynthesisVoice[], lang: Lang): SpeechSynthesisVoice | null {
  const norm = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-');
  const preferred = lang === 'en' ? 'en-GB' : 'ar-SA';
  const exact = voices.find((v) => norm(v) === preferred);
  if (exact) return exact;
  const prefix = `${lang}-`;
  return voices.find((v) => norm(v).startsWith(prefix) || norm(v) === lang) ?? null;
}

const VOICE_WAIT_MS = 2000;

/** Current voices; if none yet, waits up to 2 s for `voiceschanged`. May return []. */
async function loadVoices(synth: SpeechSynthesis): Promise<SpeechSynthesisVoice[]> {
  const now = synth.getVoices();
  if (now.length > 0) return now;
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout>;
    const done = () => {
      clearTimeout(timer);
      synth.removeEventListener?.('voiceschanged', done);
      resolve(synth.getVoices());
    };
    timer = setTimeout(done, VOICE_WAIT_MS);
    synth.addEventListener?.('voiceschanged', done);
  });
}

function getSynth(): SpeechSynthesis | null {
  return typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
}

registerStopper(() => getSynth()?.cancel());

/** Resolves when speech ends. Never throws: with no voice it logs and resolves immediately. */
export async function speak(text: string, lang: Lang, opts: { rate?: number } = {}): Promise<void> {
  const synth = getSynth();
  if (!synth) {
    console.warn('Speech synthesis is not available');
    return;
  }
  const voice = pickVoice(await loadVoices(synth), lang);
  if (!voice) {
    console.warn(`No ${lang} voice available; skipping speech`);
    return;
  }
  await new Promise<void>((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = opts.rate ?? 0.9;
    u.onend = () => resolve();
    u.onerror = (e) => {
      const reason = (e as { error?: string }).error;
      if (reason !== 'canceled' && reason !== 'interrupted') console.warn('Speech error', e);
      resolve();
    };
    stopAll(); // silences any playing clip and cancels earlier speech
    synth.speak(u);
  });
}

/** Which languages have a usable voice (for the parent Settings warning). */
export async function voiceStatus(): Promise<{ en: boolean; ar: boolean }> {
  const synth = getSynth();
  if (!synth) return { en: false, ar: false };
  const voices = await loadVoices(synth);
  return { en: pickVoice(voices, 'en') !== null, ar: pickVoice(voices, 'ar') !== null };
}