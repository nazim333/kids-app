import { useEffect, useRef, useState } from 'preact/hooks';
import {
  ARABIC_LETTERS, type ArabicLetter, letterById, shuffle, spokenWord, unlockedLetterIds,
} from '../content/arabicLetters';
import type { Lang } from '../data/types';
import { Ar } from '../ui/ArabicText';
import { LoadError } from '../ui/LoadError';
import { nameClip, nameEn, ReplayButton, useArabicSetup, useVoice, type Utt } from './arabicKit';
import { pairsConfig } from './levels';
import { en, finishAfter, type GameProps, useTimers, WELL_DONE } from './memoryKit';

/** How long two different cards stay face up before they turn back. */
const FLIP_BACK_MS = 1300;

export interface Picture { id: string; emoji: string; en: string; ar: string }

const PICTURE_WORDS = [
  'cat', 'dog', 'fish', 'apple', 'sun', 'star', 'car', 'ball', 'duck', 'cow', 'house', 'lion', 'bear', 'bee', 'tree',
  'moon', 'book', 'key', 'frog', 'banana', 'rabbit', 'camel', 'horse', 'whale', 'rocket', 'elephant', 'butterfly',
  'grapes', 'turtle', 'drum',
];

/** Simple picture words, with their Arabic from the letter lessons (one picture each). */
export const PICTURES: Picture[] = PICTURE_WORDS.map((w) => {
  const found = ARABIC_LETTERS.flatMap((l) => l.words).find((x) => x.meaningEn === w);
  if (!found) throw new Error(`No picture word "${w}"`);
  return { id: w, emoji: found.emoji, en: w, ar: found.word };
});

export type CardFace =
  | { kind: 'picture'; pic: Picture }
  | { kind: 'word'; pic: Picture }
  | { kind: 'letter'; letter: ArabicLetter };
export interface Card { pair: string; face: CardFace }

/**
 * The cards for a level: pairs of the same picture (levels 1–3), of an Arabic letter the child has
 * met (4–6; picture pairs fill in while few letters are open) or a word and its picture (7–10).
 */
export function makeCards(level: number, openLetters: ArabicLetter[], rand: () => number = Math.random): Card[] {
  const { pairs, kind } = pairsConfig(level);
  const letters = kind === 'letter' ? shuffle(openLetters, rand).slice(0, pairs) : [];
  const pics = shuffle(PICTURES, rand).slice(0, pairs - letters.length);
  const out: Card[] = [];
  for (const l of letters) {
    const face: CardFace = { kind: 'letter', letter: l };
    out.push({ pair: `letter-${l.id}`, face }, { pair: `letter-${l.id}`, face });
  }
  for (const pic of pics) {
    const pair = `pic-${pic.id}`;
    out.push({ pair, face: { kind: 'picture', pic } }, { pair, face: { kind: kind === 'word-picture' ? 'word' : 'picture', pic } });
  }
  return shuffle(out, rand);
}

/** What a card says when turned over: a letter its name, a word itself, a picture its name (not when matched to a word). */
function cardUtt(c: Card, lang: Lang, wordGame: boolean): Utt | null {
  const f = c.face;
  if (f.kind === 'letter') return nameClip(f.letter);
  if (f.kind === 'picture' && wordGame) return null;
  return lang === 'ar' ? { text: spokenWord(f.pic.ar), lang: 'ar' } : en(f.pic.en);
}

function CardContent({ face, lang }: { face: CardFace; lang: Lang }) {
  if (face.kind === 'letter') return <Ar text={face.letter.char} size={72} />;
  if (face.kind === 'picture') return <span aria-hidden="true" style={{ fontSize: '64px', lineHeight: 1 }}>{face.pic.emoji}</span>;
  return lang === 'ar'
    ? <Ar text={face.pic.ar} size={34} />
    : <span style={{ fontSize: '30px', fontWeight: 'bold', color: '#1d3557' }}>{face.pic.en}</span>;
}

/**
 * Memory pairs: turn two cards; the same pair stays face up, two different cards turn back. A pair
 * counts as missed when the child turned one card of it while its partner had already been seen
 * and then picked a different card (a memory slip, not a first guess).
 */
export function Pairs({ profileId, level, lang, onDone, rand = Math.random }: GameProps) {
  const { setup, failed, retry } = useArabicSetup(profileId, 'the pairs game');
  const play = useVoice(setup?.rate ?? 0.9);
  const timers = useTimers();
  const [cards, setCards] = useState<Card[] | null>(null);
  const [, setDraw] = useState(0);
  const redraw = () => setDraw((n) => n + 1);
  const g = useRef({ up: [] as number[], matched: new Set<string>(), seen: new Set<number>(), missed: new Set<string>() });
  const finished = useRef(false);
  const { kind } = pairsConfig(level);
  const wordGame = kind === 'word-picture';
  const intro = [en(wordGame ? 'Find the pairs! Match each word to its picture.' : 'Find the pairs! Tap two cards that are the same.')];

  useEffect(() => {
    if (!setup || cards) return;
    const open = unlockedLetterIds(setup.boxes).map((id) => letterById(id)!);
    setCards(makeCards(level, open, rand));
    void play(intro);
  }, [setup]);

  if (failed) return <LoadError screen="memory-pairs" onRetry={retry} />;
  if (!setup || !cards) return <div data-loading />;

  const total = cards.length / 2;

  const flip = (i: number) => {
    const s = g.current;
    if (finished.current || s.up.length >= 2 || s.up.includes(i) || s.matched.has(cards[i].pair)) return;
    const said = cardUtt(cards[i], lang, wordGame);
    const words: Utt[] = said ? [said] : [];
    s.up = [...s.up, i];
    if (s.up.length === 2) {
      const [a, b] = s.up;
      if (cards[a].pair === cards[b].pair) {
        s.matched.add(cards[a].pair);
        s.up = [];
        if (s.matched.size === total) {
          finished.current = true;
          finishAfter(play([...words, WELL_DONE]), onDone, { correct: total - s.missed.size, total, itemResults: [] });
        } else void play([...words, en('A pair!')]);
      } else {
        const partner = cards.findIndex((c, k) => k !== a && c.pair === cards[a].pair);
        if (s.seen.has(partner)) s.missed.add(cards[a].pair);
        void play(words);
        timers.later(() => {
          g.current.up = [];
          redraw();
        }, FLIP_BACK_MS);
      }
    } else void play(words);
    s.seen.add(i);
    redraw();
  };

  const n = cards.length;
  const cols = n <= 6 ? 3 : n <= 12 ? 4 : 5;
  const size = n <= 8 ? 150 : n <= 12 ? 130 : 112;
  const { up, matched } = g.current;
  return (
    <div data-pairs style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
      <ReplayButton onClick={() => void play(intro)} />
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, ${size}px)`, gap: '14px' }}>
        {cards.map((c, i) => {
          const done = matched.has(c.pair);
          const faceUp = done || up.includes(i);
          const label = !faceUp ? `Card ${i + 1}`
            : c.face.kind === 'letter' ? nameEn(c.face.letter) : c.face.pic.en;
          return (
            <button key={i} data-card={i} data-pair={c.pair} data-kind={c.face.kind}
              data-letter={c.face.kind === 'letter' ? c.face.letter.id : undefined}
              data-face={faceUp ? 'up' : 'down'} data-matched={done ? '' : undefined}
              aria-label={label} onClick={() => flip(i)}
              style={{
                width: `${size}px`, height: `${size}px`, borderRadius: '22px', cursor: 'pointer', padding: '4px',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: done ? '6px solid #2a9d8f' : '6px solid #ffb703',
                background: !faceUp ? '#2a9d8f' : done ? '#d8f3dc' : '#fff',
              }}>
              {faceUp
                ? <CardContent face={c.face} lang={lang} />
                : <span aria-hidden="true" style={{ fontSize: '56px', color: '#fff' }}>{'★'}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
