import { useEffect, useRef, useState } from 'preact/hooks';
import { type ArabicLetter, letterById, shuffle } from '../content/arabicLetters';
import { get, putMany, type StoreName } from '../data/db';
import type { ReviewItem, SkillState } from '../data/types';
import { addDays, today } from '../logic/dates';
import { INTERVALS } from '../logic/review';
import { Ar } from '../ui/ArabicText';
import { LoadError } from '../ui/LoadError';
import { atMost, choiceStyle, nameClip, nameEn, Progress, ReplayButton, useArabicSetup, useVoice, type Utt } from './arabicKit';
import type { ActivityProps } from './types';

/** 8 common letters a child may already know. */
export const PLACEMENT_LETTERS = ['alif', 'ba', 'ta', 'ra', 'sin', 'lam', 'mim', 'nun'];
export const PLACEMENT_SKILL = 'arabic.placement';
const LETTERS_SKILL = 'arabic.letters';
const LETTERS_MAX_LEVEL = 5;

const letters = PLACEMENT_LETTERS.map((id) => letterById(id)!);

/**
 * Saves the placement: letters found are seeded as box 1 reviews (never lowering a box already
 * there), the letters skill starts at level 1 (or the parent's start level) if not set yet, and
 * the `arabic.placement` skill row records that the placement ran.
 */
async function savePlacement(profileId: string, found: string[], startLevel: number | undefined): Promise<void> {
  const on = today();
  const writes: { store: StoreName; value: unknown }[] = [];
  for (const id of found) {
    const before = await get('reviews', [profileId, `ar:${id}`]);
    if (before && before.box >= 1) continue;
    const item: ReviewItem = { profileId, itemId: `ar:${id}`, box: 1, due: addDays(on, INTERVALS[0]) };
    writes.push({ store: 'reviews', value: item });
  }
  if (!(await get('skills', [profileId, LETTERS_SKILL]))) {
    const level = Math.max(1, Math.min(LETTERS_MAX_LEVEL, startLevel ?? 1));
    const s: SkillState = { profileId, skillId: LETTERS_SKILL, level, upStreak: 0, downStreak: 0 };
    writes.push({ store: 'skills', value: s });
  }
  const ran: SkillState = { profileId, skillId: PLACEMENT_SKILL, level: 1, upStreak: 0, downStreak: 0 };
  writes.push({ store: 'skills', value: ran });
  await putMany(writes);
}

/**
 * Runs once per child on the first Arabic visit. Both children start Arabic from zero, so it only
 * checks which of 8 common letters the child already recognises ("Find Ba!", or ❓ for "I don't
 * know"), with no hints and no retries, and seeds those as box 1 reviews.
 */
export function ArabicPlacement({ profileId, onDone }: ActivityProps) {
  const { setup, failed, retry } = useArabicSetup(profileId);
  const play = useVoice(setup?.rate ?? 0.9);
  const [options] = useState(() => letters.map((l) => shuffle([l, ...shuffle(letters.filter((o) => o.id !== l.id)).slice(0, 3)])));
  const [ri, setRi] = useState(0);
  const [saveFailed, setSaveFailed] = useState(false);
  const found = useRef<string[]>([]);
  const finished = useRef(false);
  /** The letter last answered: a double tap does not skip the next one. */
  const answered = useRef(-1);

  const ask = (l: ArabicLetter): Utt[] => [{ text: `Find ${nameEn(l)}!`, lang: 'en' }, nameClip(l)];

  useEffect(() => {
    if (!setup) return;
    void play([{ text: "Let's see which letters you know! If you don't know one, tap the question mark.", lang: 'en' }, ...ask(letters[0])]);
  }, [setup]);

  const save = () => {
    setSaveFailed(false);
    savePlacement(profileId, found.current, setup?.settings?.startLevels[LETTERS_SKILL])
      .then(() => onDone({ correct: found.current.length, total: letters.length, itemResults: [] }))
      .catch((err) => {
        console.error('Could not save the Arabic placement', err);
        setSaveFailed(true);
      });
  };

  if (failed) return <LoadError screen="arabic-placement" onRetry={retry} />;
  if (saveFailed) return <LoadError screen="arabic-placement" onRetry={save} />;
  if (!setup) return <div data-loading />;

  const target = letters[ri];
  const next = (said: Utt[]) => {
    if (finished.current || answered.current === ri) return;
    answered.current = ri;
    if (ri + 1 < letters.length) {
      setRi(ri + 1);
      void play([...said, ...ask(letters[ri + 1])]);
    } else {
      finished.current = true;
      // The last "Great!" / "Okay!" finishes (at most 3 s) before the placement is saved and ends.
      void atMost(play(said), 3000).then(save);
    }
  };
  const tap = (l: ArabicLetter) => {
    if (finished.current || answered.current === ri) return;
    if (l.id === target.id) {
      found.current = [...found.current, l.id];
      next([{ text: 'Great!', lang: 'en' }]);
    } else next([{ text: 'Okay!', lang: 'en' }]);
  };

  return (
    <div data-placement data-target-letter={target.id} style={{ textAlign: 'center' }}>
      <Progress n={ri + 1} total={letters.length} />
      <div style={{ margin: '16px 0' }}><ReplayButton onClick={() => void play(ask(target))} /></div>
      <div style={{ display: 'flex', gap: '24px', justifyContent: 'center', flexWrap: 'wrap' }}>
        {options[ri].map((l) => (
          <button key={l.id} data-letter={l.id} aria-label={nameEn(l)} onClick={() => tap(l)} style={choiceStyle('idle')}>
            <Ar text={l.char} size={120} />
          </button>
        ))}
        <button data-skip aria-label="I don't know" onClick={() => next([{ text: "That's okay!", lang: 'en' }])}
          style={{ ...choiceStyle('idle'), fontSize: '90px' }}>
          {'❓'}
        </button>
      </div>
    </div>
  );
}
