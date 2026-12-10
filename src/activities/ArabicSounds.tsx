import { useEffect, useRef, useState } from 'preact/hooks';
import { type ArabicLetter, type Haraka, practiceLetters, shuffle, syllable } from '../content/arabicLetters';
import { Ar } from '../ui/ArabicText';
import { LoadError } from '../ui/LoadError';
import { atMost, choiceStyle, instruction, praise, Progress, ReplayButton, useArabicSetup, useVoice, type Utt } from './arabicKit';
import type { ActivityProps } from './types';

export const SOUNDS_MAX_LEVEL = 3;
const ROUNDS = 4;
const HARAKAT: Haraka[] = ['a', 'i', 'u'];

interface Syl { letter: ArabicLetter; h: Haraka }
interface Round { target: Syl; options: Syl[] }

const key = (s: Syl) => `${s.letter.id}-${s.h}`;
const clip = (s: Syl): Utt => ({ clipId: `ar-sound-${key(s)}`, text: syllable(s.letter.id, s.h), lang: 'ar' });

/**
 * Level 1: the heard syllable and one other vowel on the same letter (بَ / بِ);
 * level 2: all three (بَ بِ بُ); level 3: also the same vowel on another letter.
 */
function makeRounds(letters: ArabicLetter[], level: number): Round[] {
  return Array.from({ length: ROUNDS }, () => {
    const letter = shuffle(letters)[0];
    const h = shuffle(HARAKAT)[0];
    const target = { letter, h };
    const same = HARAKAT.filter((x) => x !== h).map((x) => ({ letter, h: x }));
    let options: Syl[] = level <= 1 ? [target, shuffle(same)[0]] : [target, ...same];
    const other = letters.find((l) => l.id !== letter.id);
    if (level >= 3 && other) options = [...options, { letter: other, h }];
    return { target, options: shuffle(options) };
  });
}

/** Hear بَ / بِ / بُ and tap the matching written syllable. */
export function ArabicSounds({ profileId, level, onDone }: ActivityProps) {
  const { setup, failed, retry } = useArabicSetup(profileId);
  const play = useVoice(setup?.rate ?? 0.9);
  const [rounds, setRounds] = useState<Round[] | null>(null);
  const [ri, setRi] = useState(0);
  const [wrong, setWrong] = useState<string[]>([]);
  const firstTry = useRef(0);
  const finished = useRef(false);
  /** The round last answered right: a double tap on it is ignored. */
  const answered = useRef(-1);

  const ask = (r: Round): Utt[] => [...instruction(level, 'listen', 'Tap the sound you hear.', setup?.gender), clip(r.target)];

  useEffect(() => {
    if (!setup || rounds) return;
    const made = makeRounds(practiceLetters(setup.boxes, 3), level);
    setRounds(made);
    void play(ask(made[0]));
  }, [setup]);

  if (failed) return <LoadError screen="arabic-sounds" onRetry={retry} />;
  if (!setup || !rounds) return <div data-loading />;
  const round = rounds[ri];

  const tap = (s: Syl) => {
    if (finished.current || answered.current === ri) return;
    if (key(s) !== key(round.target)) {
      setWrong((w) => [...w, key(s)]);
      void play([{ text: 'Listen again, and try again!', lang: 'en' }, clip(round.target)]);
      return;
    }
    answered.current = ri;
    if (wrong.length === 0) firstTry.current += 1;
    setWrong([]);
    if (ri + 1 < rounds.length) {
      setRi(ri + 1);
      void play([clip(s), ...praise(level, setup.gender), ...ask(rounds[ri + 1])]);
      return;
    }
    finished.current = true;
    void atMost(play([clip(s), ...praise(level, setup.gender)]), 3000).then(() =>
      onDone({ correct: firstTry.current, total: rounds.length, itemResults: [] }));
  };

  return (
    <div data-sounds data-round={ri} data-target={key(round.target)} style={{ textAlign: 'center' }}>
      <Progress n={ri + 1} total={rounds.length} />
      <div style={{ margin: '16px 0' }}><ReplayButton onClick={() => void play([clip(round.target)])} /></div>
      <div style={{ display: 'flex', gap: '24px', justifyContent: 'center', flexWrap: 'wrap' }}>
        {round.options.map((s) => {
          const off = wrong.includes(key(s));
          return (
            <button key={key(s)} data-syl={key(s)} aria-label={`sound ${key(s)}`} disabled={off} onClick={() => tap(s)}
              style={choiceStyle(off ? 'wrong' : 'idle')}>
              <Ar text={syllable(s.letter.id, s.h)} size={110} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
