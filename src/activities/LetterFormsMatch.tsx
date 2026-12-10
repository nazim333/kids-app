import { useEffect, useRef, useState } from 'preact/hooks';
import {
  ARABIC_LETTERS, type ArabicLetter, type LetterBoxes, practiceLetters, shuffle,
} from '../content/arabicLetters';
import { Ar } from '../ui/ArabicText';
import { LoadError } from '../ui/LoadError';
import { atMost, choiceStyle, instruction, nameClip, nameEn, praise, ReplayButton, useArabicSetup, useVoice, type Utt } from './arabicKit';
import type { ActivityProps } from './types';

export const FORMS_MAX_LEVEL = 5;
/** From this level the letters include at least one look-alike pair (same shape family, e.g. ب ت ث ن ي). */
const LOOK_ALIKES_FROM = 5;

export type FormKind = 'initial' | 'medial' | 'final';
export interface FormPair { letter: ArabicLetter; kind: FormKind }

const sameGroupPair = (ls: ArabicLetter[]) => new Set(ls.map((l) => l.group)).size < ls.length;
const siblings = (l: ArabicLetter) => ARABIC_LETTERS.filter((o) => o.group === l.group && o.id !== l.id);

/**
 * Level 1 = 2 pairs of known letters … level 5 = 6 pairs including look-alikes. Each pair is a
 * letter's isolated form and one of its joined forms (letters that never join to the left only
 * have a different final form, so they use that).
 */
export function pickFormPairs(level: number, boxes: LetterBoxes, rand: () => number = Math.random): FormPair[] {
  const n = Math.max(2, Math.min(6, level + 1));
  const chosen = practiceLetters(boxes, n, rand);
  if (level >= LOOK_ALIKES_FROM && !sameGroupPair(chosen)) {
    const anchor = chosen.find((l) => siblings(l).length > 0) ?? ARABIC_LETTERS.find((l) => l.id === 'ba')!;
    const sibling = shuffle(siblings(anchor), rand)[0];
    const at = chosen.findIndex((l) => l.id !== anchor.id);
    if (!chosen.includes(anchor)) chosen[chosen.length - 1] = anchor;
    chosen[at] = sibling;
  }
  return chosen.map((letter) => {
    const kinds: FormKind[] = letter.connectsLeft ? ['initial', 'medial', 'final'] : ['final'];
    return { letter, kind: kinds[Math.floor(rand() * kinds.length)] };
  });
}

/** Tap a letter (top row), then the same letter as it looks inside a word (bottom row). */
export function LetterFormsMatch({ profileId, level, onDone }: ActivityProps) {
  const { setup, failed, retry } = useArabicSetup(profileId);
  const play = useVoice(setup?.rate ?? 0.9);
  const [game, setGame] = useState<{ pairs: FormPair[]; top: FormPair[]; bottom: FormPair[] } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const missed = useRef(new Set<string>());
  const finished = useRef(false);

  const intro = (): Utt[] => instruction(level, 'touch', 'Touch a letter, then touch the same letter inside a word.', setup?.gender);

  useEffect(() => {
    if (!setup || game) return;
    const pairs = pickFormPairs(level, setup.boxes);
    setGame({ pairs, top: shuffle(pairs), bottom: shuffle(pairs) });
    void play(intro());
  }, [setup]);

  if (failed) return <LoadError screen="arabic-forms" onRetry={retry} />;
  if (!setup || !game) return <div data-loading />;

  const pickTop = (p: FormPair) => {
    if (matched.includes(p.letter.id)) return;
    setSelected(p.letter.id);
    void play([nameClip(p.letter)]);
  };

  const pickBottom = (p: FormPair) => {
    if (finished.current || matched.includes(p.letter.id)) return;
    if (!selected) {
      void play([{ text: 'First touch a letter at the top.', lang: 'en' }]);
      return;
    }
    const sel = game.pairs.find((x) => x.letter.id === selected)!;
    if (p.letter.id !== selected) {
      missed.current.add(selected);
      setSelected(null);
      void play([{ text: `Not that one. Look at the shape and the dots of ${nameEn(sel.letter)}, and try again!`, lang: 'en' }, nameClip(sel.letter)]);
      return;
    }
    const now = [...matched, p.letter.id];
    setMatched(now);
    setSelected(null);
    if (now.length < game.pairs.length) {
      void play([nameClip(p.letter)]);
      return;
    }
    finished.current = true;
    const total = game.pairs.length;
    void atMost(play([nameClip(p.letter), ...praise(level, setup.gender)]), 3000).then(() =>
      onDone({ correct: total - missed.current.size, total, itemResults: [] }));
  };

  const row = (items: FormPair[], attr: 'data-iso' | 'data-form', text: (p: FormPair) => string, onTap: (p: FormPair) => void) => (
    <div style={{ display: 'flex', gap: '20px', justifyContent: 'center', flexWrap: 'wrap' }}>
      {items.map((p) => {
        const done = matched.includes(p.letter.id);
        const state = done ? 'right' : attr === 'data-iso' && selected === p.letter.id ? 'selected' : 'idle';
        return (
          <button key={p.letter.id} {...{ [attr]: p.letter.id }} aria-label={nameEn(p.letter)} onClick={() => onTap(p)}
            style={{ ...choiceStyle(state), minWidth: '130px', minHeight: '130px' }}>
            <Ar text={text(p)} size={96} />
          </button>
        );
      })}
    </div>
  );

  return (
    <div data-forms style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '28px', alignItems: 'center' }}>
      <ReplayButton onClick={() => void play(intro())} />
      {row(game.top, 'data-iso', (p) => p.letter.forms.isolated, pickTop)}
      <div aria-hidden="true" style={{ fontSize: '48px' }}>{'⬇️'}</div>
      {row(game.bottom, 'data-form', (p) => p.letter.forms[p.kind], pickBottom)}
    </div>
  );
}
