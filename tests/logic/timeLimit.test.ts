import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings, get, put } from '../../src/data/db';
import { today } from '../../src/logic/dates';
import { limit, limitState, startUsageClock } from '../../src/logic/timeLimit';
import type { UsageDay } from '../../src/data/types';
import { wipe } from '../data/helpers';

vi.mock('../../src/audio/speech', () => ({ speak: vi.fn(async () => {}) }));

const settings = { ...defaultSettings('p'), dailyLimitMin: 30 };
const usage = (secondsUsed: number, extraMin = 0): UsageDay => ({ profileId: 'p', date: '2026-01-01', secondsUsed, extraMin });

let visibility = 'visible';
/** Advance fake time one tick at a time, letting the (real, async) database writes finish in between. */
async function run(ms: number) {
  for (let t = 0; t < ms; t += 10_000) {
    await vi.advanceTimersByTimeAsync(Math.min(10_000, ms - t));
    await new Promise((r) => setTimeout(r, 40));
  }
}

describe('limitState', () => {
  it('warning at 2 minutes left', () => {
    expect(limitState(usage(1800 - 121), settings)).toBe('ok');
    expect(limitState(usage(1800 - 120), settings)).toBe('warning');
  });
  it('over at 0', () => {
    expect(limitState(usage(1799), settings)).toBe('warning');
    expect(limitState(usage(1800), settings)).toBe('over');
  });
  it('extraMin extends the limit', () => {
    expect(limitState(usage(1800, 10), settings)).toBe('ok');
    expect(limitState(usage(1800 + 600 - 60, 10), settings)).toBe('warning');
  });
});

describe('usage clock', () => {
  beforeEach(async () => {
    await wipe();
    await put('settings', settings);
    visibility = 'visible';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    limit.value = null;
  });
  afterEach(() => vi.useRealTimers());

  it('counts visible time', async () => {
    const stop = startUsageClock('p');
    await run(30_000);
    stop();
    const u = await get('usage', ['p', today()]);
    expect(u?.secondsUsed).toBeGreaterThanOrEqual(29);
    expect(u?.secondsUsed).toBeLessThanOrEqual(31);
  });

  it('clock does not count while hidden', async () => {
    visibility = 'hidden';
    const stop = startUsageClock('p');
    await run(60_000);
    stop();
    expect((await get('usage', ['p', today()]))?.secondsUsed ?? 0).toBe(0);
  });

  it('a long suspend adds at most one tick', async () => {
    const stop = startUsageClock('p');
    await run(10_000);
    vi.setSystemTime(Date.now() + 3 * 3600_000);
    await run(10_000);
    stop();
    expect((await get('usage', ['p', today()]))!.secondsUsed).toBeLessThan(40);
  });

  it('a new local date starts at 0 seconds', async () => {
    vi.setSystemTime(new Date(2026, 0, 1, 23, 59, 40));
    await put('usage', { profileId: 'p', date: '2026-01-01', secondsUsed: 500, extraMin: 0 });
    const stop = startUsageClock('p');
    await run(30_000);
    stop();
    expect((await get('usage', ['p', '2026-01-01']))!.secondsUsed).toBeLessThan(530);
    const next = await get('usage', ['p', '2026-01-02']);
    expect(next!.secondsUsed).toBeGreaterThan(0);
    expect(next!.secondsUsed).toBeLessThan(30);
  });
});