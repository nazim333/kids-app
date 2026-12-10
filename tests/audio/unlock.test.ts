import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../src/data/db', () => ({ get: vi.fn(), put: vi.fn() }));
vi.mock('../../src/audio/speech', () => ({ speak: vi.fn() }));

import { unlockAudio } from '../../src/audio/clips';

const plays: Array<() => Promise<void>> = [];
class FakeAudio extends EventTarget {
  src = '';
  play = () => plays.shift()!();
}

beforeEach(() => {
  plays.length = 0;
  vi.stubGlobal('Audio', FakeAudio);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('unlockAudio retry', () => {
  it('stays re-armed after a blocked attempt, then succeeds and stops retrying', async () => {
    plays.push(() => Promise.reject(new Error('NotAllowedError')), () => Promise.resolve());
    expect(await unlockAudio()).toBe(false);
    expect(console.warn).toHaveBeenCalled();
    expect(await unlockAudio()).toBe(true);
    expect(plays.length).toBe(0);
    expect(await unlockAudio()).toBe(true); // no further play() needed
  });
});