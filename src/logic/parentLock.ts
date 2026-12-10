import { signal } from '@preact/signals';

export interface LockQuestion { a: number; b: number; options: number[]; answer: number }

/** True once a grown-up answered the lock; cleared when they go back to the who screen (see `go`). */
export const parentUnlocked = signal(false);

const pick = (rand: () => number, n: number) => Math.min(n - 1, Math.floor(rand() * n));

/** A grown-up times-table question (a, b in 6..9) with 4 distinct answers to tap, one of them right. */
export function makeLockQuestion(rand: () => number = Math.random): LockQuestion {
  const a = 6 + pick(rand, 4);
  const b = 6 + pick(rand, 4);
  const answer = a * b;
  // Near misses a hurried child cannot tell apart from the answer; all distinct and positive.
  const pool = [...new Set([answer + a, answer - a, answer + b, answer - b, answer + 1, answer - 1, answer + 10, answer - 10])]
    .filter((n) => n !== answer && n > 0);
  const options = [answer];
  while (options.length < 4) options.push(pool.splice(pick(rand, pool.length), 1)[0]);
  // Shuffle (Fisher–Yates) so the answer is not always first.
  for (let i = options.length - 1; i > 0; i--) {
    const j = pick(rand, i + 1);
    [options[i], options[j]] = [options[j], options[i]];
  }
  return { a, b, options, answer };
}
