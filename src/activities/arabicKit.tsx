import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { say } from '../audio/clips';
import { type ArabicLetter, englishName, type LetterBoxes } from '../content/arabicLetters';
import { all, get } from '../data/db';
import type { ChildSettings, Lang } from '../data/types';

/** One thing to say: a clip (with text as the speech fallback) or plain speech. */
export interface Utt { clipId?: string; text: string; lang: Lang }

/** From this level of an Arabic skill, instructions start with one simple Arabic phrase, then the English. */
export const ARABIC_PHRASES_FROM = 3;
const PHRASES = {
  listen: { ar: 'اِسْمَعْ', en: 'Listen!' },
  touch: { ar: 'اِلْمِسْ', en: 'Touch!' },
};

/** An English instruction; from level 3 it starts with اِسْمَعْ / اِلْمِسْ and its English ("Listen! …"). */
export function instruction(level: number, kind: keyof typeof PHRASES, en: string): Utt[] {
  if (level < ARABIC_PHRASES_FROM) return [{ text: en, lang: 'en' }];
  const p = PHRASES[kind];
  return [{ text: p.ar, lang: 'ar' }, { text: `${p.en} ${en}`, lang: 'en' }];
}

/** "Well done!"; from level 3 أَحْسَنْتَ first, then "Well done!". */
export function praise(level: number): Utt[] {
  const en: Utt = { clipId: 'ui-well-done', text: 'Well done!', lang: 'en' };
  return level < ARABIC_PHRASES_FROM ? [en] : [{ clipId: 'ui-ahsanta', text: 'أَحْسَنْتَ', lang: 'ar' }, en];
}

/** The letter's name in Arabic (recorded clip, else Arabic speech). */
export const nameClip = (l: ArabicLetter): Utt => ({ clipId: `ar-letter-${l.id}`, text: l.nameAr, lang: 'ar' });

export const nameEn = englishName;

/**
 * Says a sequence of utterances in order. Starting a new sequence (or unmounting) abandons the
 * one before after its current utterance; each new sound also stops the one playing.
 */
export function useVoice(rate: number): (seq: Utt[]) => Promise<void> {
  const token = useRef(0);
  useEffect(() => () => { token.current++; }, []);
  return useCallback(async (seq: Utt[]) => {
    const mine = ++token.current;
    for (const u of seq) {
      if (token.current !== mine) return;
      await say({ ...u, rate });
    }
  }, [rate]);
}

/** Waits for `p`, but no longer than `ms` (speech on iPad sometimes never reports its end). */
export function atMost(p: Promise<void>, ms: number): Promise<void> {
  return Promise.race([p, new Promise<void>((r) => setTimeout(r, ms))]);
}

export interface ArabicSetup { rate: number; boxes: LetterBoxes; settings: ChildSettings | undefined }

/** The child's voice speed and letter boxes (from review items `ar:<id>`). */
export async function loadArabicSetup(profileId: string): Promise<ArabicSetup> {
  const [settings, reviews] = await Promise.all([get('settings', profileId), all('reviews')]);
  const boxes: LetterBoxes = new Map(
    reviews.filter((r) => r.profileId === profileId && r.itemId.startsWith('ar:')).map((r) => [r.itemId.slice(3), r.box]),
  );
  return { rate: settings?.voiceRate ?? 0.9, boxes, settings };
}

/** Loads the setup once; on failure logs it and reports `failed` so the activity can offer a retry. */
export function useArabicSetup(profileId: string): { setup: ArabicSetup | null; failed: boolean; retry(): void } {
  const [setup, setSetup] = useState<ArabicSetup | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setFailed(false);
    loadArabicSetup(profileId)
      .then((s) => alive && setSetup(s))
      .catch((err) => {
        console.error('Could not load the Arabic lesson', err);
        if (alive) setFailed(true);
      });
    return () => { alive = false; };
  }, [profileId, attempt]);
  return { setup, failed, retry: () => setAttempt((n) => n + 1) };
}

/** Question counter, in Western digits ("1 / 3"). */
export function Progress({ n, total }: { n: number; total: number }) {
  return (
    <div data-progress dir="ltr" style={{ textAlign: 'center', fontSize: '28px', color: '#7f5539', fontWeight: 'bold' }}>
      {`${n} / ${total}`}
    </div>
  );
}

/** A round speaker button that repeats the current question. */
export function ReplayButton({ onClick }: { onClick(): void }) {
  return (
    <button data-replay aria-label="Hear it again" onClick={onClick}
      style={{ width: '96px', height: '96px', borderRadius: '50%', border: '5px solid #ffb703', background: '#fff', fontSize: '48px', cursor: 'pointer' }}>
      {'\u{1F50A}'}
    </button>
  );
}

export const choiceStyle = (state: 'idle' | 'wrong' | 'right' | 'selected') => ({
  minWidth: '150px', minHeight: '150px', padding: '8px 16px', borderRadius: '28px', cursor: 'pointer',
  border: state === 'selected' ? '8px solid #2a9d8f' : state === 'right' ? '6px solid #2a9d8f' : '6px solid #ffb703',
  background: state === 'right' ? '#d8f3dc' : '#fff',
  opacity: state === 'wrong' ? 0.35 : 1,
});

export const nextStyle = {
  width: '120px', height: '120px', borderRadius: '50%', border: '6px solid #fff', background: '#2a9d8f', fontSize: '64px', cursor: 'pointer',
};
