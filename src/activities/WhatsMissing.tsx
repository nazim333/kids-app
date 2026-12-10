import { useEffect, useRef, useState } from 'preact/hooks';
import { shuffle } from '../content/arabicLetters';
import { LoadError } from '../ui/LoadError';
import { ReplayButton, useArabicSetup, useVoice } from './arabicKit';
import { type MissingConfig, missingConfig } from './levels';
import { en, finishAfter, type GameProps, RoundDots, useTimers, WELL_DONE } from './memoryKit';

/** Scenes in one game (4 of 5 right moves the level up). */
export const MISSING_ROUNDS = 5;
/** The curtain between looking and finding. */
const COVER_MS = 1200;
/** Answer choices that were never in the scene. */
const DISTRACTORS = 3;
/** The right answer stays on screen at least this long after a wrong choice. */
const REVEAL_MS = 2500;

export interface Thing { id: string; emoji: string; name: string }

export const THINGS: Thing[] = [
  { id: 'apple', emoji: '🍎', name: 'apple' },
  { id: 'car', emoji: '🚗', name: 'car' },
  { id: 'ball', emoji: '⚽', name: 'ball' },
  { id: 'cat', emoji: '🐱', name: 'cat' },
  { id: 'dog', emoji: '🐶', name: 'dog' },
  { id: 'star', emoji: '⭐', name: 'star' },
  { id: 'balloon', emoji: '🎈', name: 'balloon' },
  { id: 'teddy', emoji: '🧸', name: 'teddy bear' },
  { id: 'banana', emoji: '🍌', name: 'banana' },
  { id: 'fish', emoji: '🐟', name: 'fish' },
  { id: 'flower', emoji: '🌸', name: 'flower' },
  { id: 'key', emoji: '🔑', name: 'key' },
  { id: 'book', emoji: '📖', name: 'book' },
  { id: 'present', emoji: '🎁', name: 'present' },
  { id: 'turtle', emoji: '🐢', name: 'turtle' },
  { id: 'butterfly', emoji: '🦋', name: 'butterfly' },
  { id: 'strawberry', emoji: '🍓', name: 'strawberry' },
  { id: 'rocket', emoji: '🚀', name: 'rocket' },
  { id: 'umbrella', emoji: '☂️', name: 'umbrella' },
  { id: 'duck', emoji: '🦆', name: 'duck' },
];

export interface MissingRound { scene: Thing[]; removed: Thing[]; after: Thing[]; options: Thing[] }

/** A scene of `objects` things, `removed` of them taken away; the choices are those plus things never shown. */
export function makeMissingRound(cfg: MissingConfig, rand: () => number = Math.random): MissingRound {
  const things = shuffle(THINGS, rand);
  const scene = things.slice(0, cfg.objects);
  const removed = shuffle(scene, rand).slice(0, cfg.removed);
  const after = shuffle(scene.filter((t) => !removed.includes(t)), rand);
  const others = things.slice(cfg.objects, cfg.objects + DISTRACTORS);
  return { scene, removed, after, options: shuffle([...removed, ...others], rand) };
}

type Phase = 'intro' | 'look' | 'cover' | 'choose' | 'feedback' | 'reveal' | 'done';

const INTRO = [en('Look at all the things and remember them!')];
const names = (ts: Thing[]) => ts.map((t) => `the ${t.name}`).join(' and ');

/**
 * What's missing? Look at a scene, a curtain falls, then something is gone: tap what is missing.
 * A wrong choice gently shows what was missing and the game goes on. One result per scene.
 */
export function WhatsMissing({ profileId, level, onDone, rand = Math.random }: GameProps) {
  const { setup, failed, retry } = useArabicSetup(profileId, "the what's missing game");
  const play = useVoice(setup?.rate ?? 0.9);
  const timers = useTimers();
  const cfg = missingConfig(level);
  const [rounds] = useState(() => Array.from({ length: MISSING_ROUNDS }, () => makeMissingRound(cfg, rand)));
  const [, setDraw] = useState(0);
  const redraw = () => setDraw((n) => n + 1);
  const g = useRef({ phase: 'intro' as Phase, round: 0, found: [] as string[], correct: 0 });
  const finished = useRef(false);
  const started = useRef(false);

  const setPhase = (p: Phase) => {
    g.current.phase = p;
    redraw();
  };
  const ask = () => [en(cfg.removed === 1 ? "What's missing?" : 'Which two things are missing?')];

  const startRound = (r: number) => {
    Object.assign(g.current, { round: r, found: [] });
    setPhase('look');
    timers.later(() => {
      setPhase('cover');
      timers.later(() => {
        setPhase('choose');
        void play(ask());
      }, COVER_MS);
    }, cfg.viewMs);
  };

  useEffect(() => {
    if (!setup || started.current) return;
    started.current = true;
    timers.after(play(INTRO), 6000, () => startRound(0));
  }, [setup]);

  if (failed) return <LoadError screen="memory-missing" onRetry={retry} />;
  if (!setup) return <div data-loading />;

  const s = g.current;
  const rd = rounds[s.round];

  const next = (p: Promise<void>, minMs: number) => {
    const n = s.round + 1;
    if (n < MISSING_ROUNDS) {
      timers.after(p, 5000, () => startRound(n), minMs);
      return;
    }
    finished.current = true;
    finishAfter(p, onDone, { correct: s.correct, total: MISSING_ROUNDS, itemResults: [] });
  };

  const pick = (t: Thing) => {
    if (finished.current || s.phase !== 'choose' || s.found.includes(t.id)) return;
    if (rd.removed.includes(t)) {
      s.found = [...s.found, t.id];
      if (s.found.length < rd.removed.length) {
        redraw();
        void play([en(`Yes, the ${t.name}! One more.`)]);
        return;
      }
      s.correct += 1;
      setPhase('feedback');
      next(play([en(`Yes, ${names(rd.removed)}!`), WELL_DONE]), 800);
      return;
    }
    setPhase('reveal');
    next(play([en(`Nice try! It was ${names(rd.removed)}.`)]), REVEAL_MS);
  };

  const ph = s.phase;
  const showScene = ph === 'look' || ph === 'choose' || ph === 'feedback' || ph === 'reveal' || ph === 'done';
  const back = ph === 'reveal' || ph === 'feedback' || ph === 'done'
    ? rd.removed
    : rd.removed.filter((t) => s.found.includes(t.id));
  const scene = ph === 'look' || ph === 'intro' ? rd.scene : [...rd.after, ...back];
  const answering = ph === 'choose' || ph === 'feedback' || ph === 'reveal';

  return (
    <div data-missing data-phase={ph} style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
      <RoundDots n={s.round} total={MISSING_ROUNDS} />
      <ReplayButton onClick={() => void play(ph === 'choose' ? ask() : INTRO)} />
      <div style={{ minHeight: '270px', maxWidth: '720px', display: 'flex', flexWrap: 'wrap', gap: '18px', justifyContent: 'center', alignItems: 'center', padding: '16px', borderRadius: '28px', background: '#fff7e6', border: '6px solid #ffb703' }}>
        {ph === 'cover' && (
          <div data-curtain aria-label="Close your eyes!" style={{ fontSize: '120px' }}>{'\u{1F648}'}</div>
        )}
        {showScene && scene.map((t) => {
          const isBack = rd.removed.includes(t) && ph !== 'look';
          return (
            <div key={t.id} data-obj={t.id} data-reveal={isBack && ph === 'reveal' ? '' : undefined} aria-label={t.name}
              style={{
                width: '110px', height: '110px', fontSize: '76px', lineHeight: '110px', borderRadius: '24px',
                border: isBack ? '6px dashed #2a9d8f' : '6px solid transparent', background: isBack ? '#d8f3dc' : 'transparent',
              }}>
              {t.emoji}
            </div>
          );
        })}
      </div>
      {answering && (
        <div data-options style={{ display: 'flex', gap: '20px', justifyContent: 'center', flexWrap: 'wrap' }}>
          {rd.options.map((t) => {
            const right = rd.removed.includes(t) && (s.found.includes(t.id) || ph !== 'choose');
            return (
              <button key={t.id} data-option={t.id} aria-label={t.name} onClick={() => pick(t)}
                style={{
                  width: '130px', height: '130px', fontSize: '80px', borderRadius: '28px', cursor: 'pointer',
                  border: right ? '8px solid #2a9d8f' : '6px solid #ffb703', background: right ? '#d8f3dc' : '#fff',
                }}>
                {t.emoji}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
