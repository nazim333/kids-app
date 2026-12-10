import { useEffect, useRef, useState } from 'preact/hooks';
import {
  ARABIC_LETTERS, type ArabicLetter, type ArabicWord, type Haraka, letterById, nextLessonLetter, shuffle,
  spokenWord, syllable,
} from '../content/arabicLetters';
import { Ar } from '../ui/ArabicText';
import { LoadError } from '../ui/LoadError';
import {
  atMost, choiceStyle, instruction, nameClip, nameEn, nextStyle, praise, Progress, ReplayButton, useArabicSetup,
  useVoice, type Utt,
} from './arabicKit';
import type { Gender } from '../data/types';
import type { ActivityProps, ActivityResult } from './types';

export const LESSON_MAX_LEVEL = 5;
/** From this level the letters to find include look-alikes (same shape family). */
const LOOK_ALIKES_FROM = 4;
const HARAKAT: Haraka[] = ['a', 'i', 'u'];

type Question =
  | { k: 'pic'; letter: ArabicLetter; options: { letter: ArabicLetter; word: ArabicWord }[] }
  | { k: 'find'; letter: ArabicLetter; options: ArabicLetter[] };

/** 3 other letters to tell apart from `l`; look-alikes first from level 4. */
function findOptions(l: ArabicLetter, level: number): ArabicLetter[] {
  const others = shuffle(ARABIC_LETTERS.filter((o) => o.id !== l.id));
  const alike = others.filter((o) => o.group === l.group);
  const unlike = others.filter((o) => o.group !== l.group);
  const pool = level >= LOOK_ALIKES_FROM ? [...alike, ...unlike] : unlike;
  return shuffle([l, ...pool.slice(0, 3)]);
}

/** A word of `l` and 2 words of other letters (different first letters, so only one answer is right). */
function picOptions(l: ArabicLetter, word: ArabicWord): { letter: ArabicLetter; word: ArabicWord }[] {
  const others = shuffle(ARABIC_LETTERS.filter((o) => o.id !== l.id && o.group !== l.group)).slice(0, 2);
  return shuffle([{ letter: l, word }, ...others.map((o) => ({ letter: o, word: shuffle(o.words)[0] }))]);
}

function newLessonQuestions(l: ArabicLetter, level: number): Question[] {
  const words = shuffle(l.words).slice(0, level >= 2 ? 2 : 1);
  return [
    ...words.map((w): Question => ({ k: 'pic', letter: l, options: picOptions(l, w) })),
    { k: 'find', letter: l, options: findOptions(l, level) },
  ];
}

function questionIntro(q: Question, level: number, g?: Gender): Utt[] {
  const name = nameEn(q.letter);
  return q.k === 'pic'
    ? [...instruction(level, 'touch', `Which picture starts with ${name}?`, g), nameClip(q.letter)]
    : [...instruction(level, 'touch', `Find ${name}!`, g), nameClip(q.letter)];
}

function letterIntro(l: ArabicLetter, level: number, g?: Gender): Utt[] {
  return [
    ...instruction(level, 'listen', `This is ${nameEn(l)}.`, g),
    nameClip(l),
    ...HARAKAT.map((h): Utt => ({ clipId: `ar-sound-${l.id}-${h}`, text: syllable(l.id, h), lang: 'ar' })),
  ];
}

const wordUtt = (w: ArabicWord): Utt => ({ text: spokenWord(w.word), lang: 'ar' });

/**
 * One letter per run: see it big, hear its name and its three short-vowel sounds, tap the picture
 * whose word starts with it, then find it among 4 letters. With `reviewItemIds` (warm-up) it only
 * asks to find each of those letters. Reports one `ar:<id>` result per letter: right only if
 * every question about it was answered at the first try.
 */
export function ArabicLetterLesson({ profileId, level, reviewItemIds, onDone }: ActivityProps) {
  const { setup, failed, retry } = useArabicSetup(profileId);
  const play = useVoice(setup?.rate ?? 0.9);
  const [plan, setPlan] = useState<{ letter: ArabicLetter | null; questions: Question[] } | null>(null);
  /** -1 = looking at the new letter; otherwise the question shown. */
  const [qi, setQi] = useState(-1);
  const [wrong, setWrong] = useState<string[]>([]);
  const missed = useRef(new Set<string>());
  const firstTry = useRef(0);
  const finished = useRef(false);
  /** The question last answered right: further taps on it (a double tap) are ignored. */
  const answered = useRef(-2);

  useEffect(() => {
    if (!setup || plan) return;
    if (reviewItemIds) {
      const review = reviewItemIds
        .map((id) => letterById(id.replace(/^ar:/, '')))
        .filter((l): l is ArabicLetter => !!l);
      if (review.length !== reviewItemIds.length) console.error('Unknown Arabic review items', reviewItemIds);
      const questions = review.map((l): Question => ({ k: 'find', letter: l, options: findOptions(l, level) }));
      setPlan({ letter: null, questions });
      setQi(0);
      if (questions.length > 0) void play(questionIntro(questions[0], level, setup.gender));
    } else {
      const l = nextLessonLetter(setup.boxes);
      setPlan({ letter: l, questions: newLessonQuestions(l, level) });
      void play(letterIntro(l, level, setup.gender));
    }
  }, [setup]);

  const report = () => {
    if (!plan) return;
    const ids: string[] = [];
    for (const q of plan.questions) if (!ids.includes(q.letter.id)) ids.push(q.letter.id);
    const r: ActivityResult = {
      correct: firstTry.current,
      total: plan.questions.length,
      itemResults: ids.map((id) => ({ itemId: `ar:${id}`, correct: !missed.current.has(id) })),
    };
    onDone(r);
  };

  // A warm-up asked to review nothing (or only unknown ids) ends at once.
  useEffect(() => {
    if (plan && plan.questions.length === 0 && !finished.current) {
      finished.current = true;
      report();
    }
  }, [plan]);

  if (failed) return <LoadError screen="arabic-lesson" onRetry={retry} />;
  if (!setup || !plan) return <div data-loading />;
  const g = setup.gender;

  const goTo = (next: number, before: Utt[]) => {
    setWrong([]);
    if (next < plan.questions.length) {
      setQi(next);
      void play([...before, ...questionIntro(plan.questions[next], level, g)]);
    } else {
      finished.current = true;
      void atMost(play(before), 3000).then(report);
    }
  };

  const answer = (q: Question, pickedId: string, said: Utt) => {
    if (finished.current || answered.current === qi) return;
    if (pickedId === q.letter.id) {
      answered.current = qi;
      if (wrong.length === 0) firstTry.current += 1;
      goTo(qi + 1, [said, ...praise(level, g)]);
      return;
    }
    missed.current.add(q.letter.id);
    setWrong((w) => (w.includes(pickedId) ? w : [...w, pickedId]));
    // The hint names the tapped letter in Arabic (its name clip), not only in English.
    const other = letterById(pickedId)!;
    const hint: Utt[] = q.k === 'pic'
      ? [said, { text: 'Nice try! That one starts with', lang: 'en' }, nameClip(other),
        { text: `Try again! Which picture starts with ${nameEn(q.letter)}?`, lang: 'en' }, nameClip(q.letter)]
      : [{ text: 'Nice try! That one is', lang: 'en' }, nameClip(other),
        { text: `Try again! Find ${nameEn(q.letter)}!`, lang: 'en' }, nameClip(q.letter)];
    void play(hint);
  };

  if (qi < 0 && plan.letter) {
    const l = plan.letter;
    return (
      <div data-lesson style={{ textAlign: 'center' }}>
        <button data-big-letter={l.id} aria-label={nameEn(l)} onClick={() => void play([nameClip(l)])}
          style={{ ...choiceStyle('idle'), minWidth: '220px', minHeight: '220px' }}>
          <Ar text={l.char} size={150} />
        </button>
        <div style={{ display: 'flex', gap: '24px', justifyContent: 'center', marginTop: '24px' }}>
          {HARAKAT.map((h) => (
            <button key={h} data-sound={h} aria-label={`${nameEn(l)} sound ${h}`}
              onClick={() => void play([{ clipId: `ar-sound-${l.id}-${h}`, text: syllable(l.id, h), lang: 'ar' }])}
              style={choiceStyle('idle')}>
              <Ar text={syllable(l.id, h)} size={84} />
            </button>
          ))}
        </div>
        <div style={{ marginTop: '24px', display: 'flex', gap: '24px', justifyContent: 'center' }}>
          <ReplayButton onClick={() => void play(letterIntro(l, level, g))} />
          <button data-next aria-label="Next" style={nextStyle} onClick={() => goTo(0, [])}>{'▶️'}</button>
        </div>
      </div>
    );
  }

  const q = plan.questions[qi];
  if (!q) return <div data-lesson />;
  const replay = () => void play(questionIntro(q, level, g));

  return (
    <div data-lesson style={{ textAlign: 'center' }}>
      <Progress n={qi + 1} total={plan.questions.length} />
      <div style={{ margin: '12px 0' }}><ReplayButton onClick={replay} /></div>
      {q.k === 'pic' ? (
        <div data-question="pic" data-target-letter={q.letter.id} style={{ display: 'flex', gap: '24px', justifyContent: 'center', flexWrap: 'wrap' }}>
          {q.options.map((o) => {
            const off = wrong.includes(o.letter.id);
            return (
              <button key={o.letter.id} data-pic={o.letter.id} aria-label={o.word.meaningEn} disabled={off}
                onClick={() => answer(q, o.letter.id, wordUtt(o.word))}
                style={{ ...choiceStyle(off ? 'wrong' : 'idle'), width: '220px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                <span aria-hidden="true" style={{ fontSize: '90px', lineHeight: 1.1 }}>{o.word.emoji}</span>
                <Ar text={o.word.word} size={44} />
                <span style={{ fontSize: '24px', color: '#555' }}>{o.word.meaningEn}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div data-question="find" data-target-letter={q.letter.id} style={{ display: 'flex', gap: '24px', justifyContent: 'center', flexWrap: 'wrap' }}>
          {q.options.map((o) => {
            const off = wrong.includes(o.id);
            return (
              <button key={o.id} data-letter={o.id} aria-label={nameEn(o)} disabled={off}
                onClick={() => answer(q, o.id, nameClip(o))}
                style={choiceStyle(off ? 'wrong' : 'idle')}>
                <Ar text={o.char} size={120} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
