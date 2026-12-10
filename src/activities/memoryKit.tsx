import { useEffect, useMemo, useRef } from 'preact/hooks';
import { atMost, type Utt } from './arabicKit';
import type { ActivityProps, ActivityResult } from './types';

/** The memory games take an injectable random source so tests are deterministic. */
export type GameProps = ActivityProps & { rand?: () => number };

export const WELL_DONE: Utt = { clipId: 'ui-well-done', text: 'Well done!', lang: 'en' };
export const en = (text: string): Utt => ({ text, lang: 'en' });

export interface Timers {
  /** Runs `fn` after `ms`, unless the game has been closed by then. */
  later(fn: () => void, ms: number): void;
  /**
   * Runs `fn` once, when `p` has settled and at least `minMs` have passed, or after `maxMs` at the
   * latest (speech on iPad sometimes never reports its end); never after the game was closed.
   */
  after(p: Promise<unknown>, maxMs: number, fn: () => void, minMs?: number): void;
}

/** Game timers: every one of them is cleared when the game closes (unmounts). */
export function useTimers(): Timers {
  const ids = useRef(new Set<ReturnType<typeof setTimeout>>());
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    const pending = ids.current;
    return () => {
      alive.current = false;
      for (const id of pending) clearTimeout(id);
      pending.clear();
    };
  }, []);
  return useMemo(() => {
    const later = (fn: () => void, ms: number) => {
      if (!alive.current) return;
      const id = setTimeout(() => {
        ids.current.delete(id);
        if (alive.current) fn();
      }, ms);
      ids.current.add(id);
    };
    const after = (p: Promise<unknown>, maxMs: number, fn: () => void, minMs = 0) => {
      let ran = false;
      let settled = false;
      let waited = minMs <= 0;
      const run = () => {
        if (ran || !alive.current) return;
        ran = true;
        fn();
      };
      const maybe = () => { if (settled && waited) run(); };
      p.catch((err) => console.error('A memory game sound failed', err)).finally(() => { settled = true; maybe(); });
      if (!waited) later(() => { waited = true; maybe(); }, minMs);
      later(run, maxMs);
    };
    return { later, after };
  }, []);
}

/** Ends the game: waits for the last words (3 s at most), then always reports. */
export function finishAfter(p: Promise<void>, onDone: (r: ActivityResult) => void, r: ActivityResult): void {
  void atMost(p, 3000)
    .catch((err) => console.error('A memory game sound failed', err))
    .finally(() => onDone(r));
}

/** A small "1 / 5"-style band of dots: done rounds filled. */
export function RoundDots({ n, total }: { n: number; total: number }) {
  return (
    <div data-progress aria-label={`${n} / ${total}`} style={{ display: 'flex', gap: '10px', justifyContent: 'center', margin: '8px 0' }}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} aria-hidden="true"
          style={{ width: '22px', height: '22px', borderRadius: '50%', border: '3px solid #7f5539', background: i < n ? '#ffb703' : '#fff' }} />
      ))}
    </div>
  );
}
