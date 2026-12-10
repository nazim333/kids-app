import { useEffect, useRef, useState } from 'preact/hooks';
import { LoadError } from '../ui/LoadError';
import { ReplayButton, useArabicSetup, useVoice } from './arabicKit';
import { sequenceConfig } from './levels';
import { en, finishAfter, type GameProps, RoundDots, useTimers, WELL_DONE } from './memoryKit';

/** Sequences remembered in one game (4 of 5 right moves the level up). */
export const SEQUENCE_ROUNDS = 5;
/** Dark time between two lights. */
const GAP_MS = 300;
/** Pause before the first light, so the child is looking. */
const LEAD_MS = 700;
/** How long a pad glows under the finger. */
const FLASH_MS = 250;

/** Each pad has its own colour and its own shape, so colour-blind children can play too. */
const PADS = [
  { shape: 'circle', symbol: '●', name: 'red circle', color: '#d62828', light: '#ffc9c9' },
  { shape: 'square', symbol: '■', name: 'blue square', color: '#1d4ed8', light: '#c7d6ff' },
  { shape: 'triangle', symbol: '▲', name: 'green triangle', color: '#2a9d8f', light: '#c4efe7' },
  { shape: 'star', symbol: '★', name: 'yellow star', color: '#e0a100', light: '#fff1b8' },
  { shape: 'heart', symbol: '♥︎', name: 'purple heart', color: '#8e44ad', light: '#ead7f3' },
  { shape: 'diamond', symbol: '◆', name: 'orange diamond', color: '#e76f51', light: '#ffdccf' },
];

/** `length` random pads out of `pads`, never the same pad twice in a row (a double flash is hard to see). */
export function makeSequence(length: number, pads: number, rand: () => number = Math.random): number[] {
  if (pads < 2) throw new Error(`A sequence needs at least 2 pads, got ${pads}`);
  const out: number[] = [];
  while (out.length < length) {
    const p = Math.floor(rand() * pads);
    if (p !== out[out.length - 1]) out.push(p);
  }
  return out;
}

type Phase = 'intro' | 'show' | 'input' | 'feedback' | 'answer' | 'done';

const INTRO = [en('Watch the lights, then tap them in the same order!')];

/**
 * Remember the order: pads light up one by one, then the child taps them in the same order. A miss
 * shows the same order once more; a second miss shows the order and the game goes on (the round
 * counts as missed). Reports one result per round.
 */
export function Sequence({ profileId, level, onDone, rand = Math.random }: GameProps) {
  const { setup, failed, retry } = useArabicSetup(profileId, 'the sequence game');
  const play = useVoice(setup?.rate ?? 0.9);
  const timers = useTimers();
  const cfg = sequenceConfig(level);
  const [seqs] = useState(() => Array.from({ length: SEQUENCE_ROUNDS }, () => makeSequence(cfg.length, cfg.pads, rand)));
  const [phase, setPhaseState] = useState<Phase>('intro');
  const [lit, setLit] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  const [attempt, setAttempt] = useState(0);
  /** Game state read by timer callbacks (state values in old closures would be stale). */
  const g = useRef({ phase: 'intro' as Phase, round: 0, attempt: 0, pos: 0, correct: 0 });
  const finished = useRef(false);
  const started = useRef(false);

  const setPhase = (p: Phase) => {
    g.current.phase = p;
    setPhaseState(p);
  };

  /** Lights the pads of `seq` one by one, then calls `then`. */
  const showSeq = (seq: number[], p: 'show' | 'answer', then: () => void) => {
    setPhase(p);
    setLit(null);
    const step = cfg.showMs + GAP_MS;
    seq.forEach((pad, k) => {
      timers.later(() => setLit(pad), LEAD_MS + k * step);
      timers.later(() => setLit(null), LEAD_MS + k * step + cfg.showMs);
    });
    timers.later(then, LEAD_MS + seq.length * step);
  };

  const toInput = () => {
    g.current.pos = 0;
    setPhase('input');
  };

  const startRound = (r: number) => {
    Object.assign(g.current, { round: r, attempt: 0, pos: 0 });
    setRound(r);
    setAttempt(0);
    showSeq(seqs[r], 'show', toInput);
  };

  useEffect(() => {
    if (!setup || started.current) return;
    started.current = true;
    timers.after(play(INTRO), 6000, () => startRound(0));
  }, [setup]);

  if (failed) return <LoadError screen="memory-sequence" onRetry={retry} />;
  if (!setup) return <div data-loading />;

  const roundDone = (ok: boolean) => {
    const s = g.current;
    if (ok) s.correct += 1;
    const next = s.round + 1;
    if (next < SEQUENCE_ROUNDS) {
      setPhase('feedback');
      timers.after(play(ok ? [WELL_DONE] : [en("Let's try a new one!")]), 3000, () => startRound(next), 600);
      return;
    }
    finished.current = true;
    setPhase('done');
    finishAfter(play([WELL_DONE]), onDone, { correct: s.correct, total: SEQUENCE_ROUNDS, itemResults: [] });
  };

  const tap = (i: number) => {
    const s = g.current;
    if (finished.current || s.phase !== 'input') return;
    setLit(i);
    timers.later(() => setLit((l) => (l === i ? null : l)), FLASH_MS);
    const seq = seqs[s.round];
    if (i === seq[s.pos]) {
      s.pos += 1;
      if (s.pos === seq.length) roundDone(true);
      return;
    }
    setPhase('feedback');
    if (s.attempt === 0) {
      s.attempt = 1;
      setAttempt(1);
      timers.after(play([en('Oops! Watch again.')]), 3000, () => showSeq(seq, 'show', toInput), 600);
    } else {
      // Gentle: show the right order, then move on.
      timers.after(play([en('Nice try! Here is the order.')]), 3000, () => showSeq(seq, 'answer', () => roundDone(false)), 600);
    }
  };

  const pads = PADS.slice(0, cfg.pads);
  const cue = phase === 'input' ? '\u{1F446}' : phase === 'show' || phase === 'answer' ? '\u{1F440}' : '\u{1F642}';
  return (
    <div data-sequence data-phase={phase} data-round={round} data-attempt={attempt}
      style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
      <RoundDots n={round} total={SEQUENCE_ROUNDS} />
      <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
        <ReplayButton onClick={() => void play(INTRO)} />
        <span aria-hidden="true" style={{ fontSize: '64px' }}>{cue}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cfg.pads === 6 ? 3 : 2}, auto)`, gap: '24px' }}>
        {pads.map((p, i) => {
          const on = lit === i;
          return (
            <button key={p.shape} data-pad={i} data-shape={p.shape} data-lit={on ? '' : undefined} aria-label={p.name}
              onClick={() => tap(i)}
              style={{
                width: '170px', height: '170px', borderRadius: '32px', cursor: 'pointer', fontSize: '96px', lineHeight: 1,
                border: on ? '8px solid #fff' : `8px solid ${p.color}`,
                background: on ? p.color : p.light,
                color: on ? '#fff' : p.color,
                boxShadow: on ? `0 0 36px 12px ${p.color}` : 'none',
                transform: on ? 'scale(1.08)' : 'none',
                transition: 'transform 80ms, box-shadow 80ms',
              }}>
              {p.symbol}
            </button>
          );
        })}
      </div>
    </div>
  );
}
