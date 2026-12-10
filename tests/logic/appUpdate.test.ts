import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAppUpdate, screenShown, updateWaiting } from '../../src/logic/appUpdate';
import { requestPersistentStorage } from '../../src/logic/persistStorage';

describe('app update', () => {
  beforeEach(resetAppUpdate);
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('a new version that arrives during an activity waits, then switches on the "Who is playing" screen', () => {
    const apply = vi.fn(async () => {});
    screenShown('activity');
    updateWaiting(apply);
    expect(apply).not.toHaveBeenCalled();
    for (const s of ['island', 'area', 'plan', 'activity', 'tomorrow', 'parent', 'profileEdit']) screenShown(s);
    expect(apply).not.toHaveBeenCalled();
    screenShown('who');
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith(true);
    screenShown('island');
    screenShown('who');
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('a new version found while on the "Who is playing" screen (e.g. at launch) switches at once', () => {
    const apply = vi.fn(async () => {});
    screenShown('who');
    updateWaiting(apply);
    expect(apply).toHaveBeenCalledWith(true);
  });

  it('a failed switch is logged and tried again next time on the "Who is playing" screen', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const apply = vi.fn().mockRejectedValueOnce(new Error('nope')).mockResolvedValue(undefined);
    screenShown('who');
    updateWaiting(apply);
    await Promise.resolve();
    await Promise.resolve();
    expect(err).toHaveBeenCalled();
    screenShown('island');
    expect(apply).toHaveBeenCalledTimes(1);
    screenShown('who');
    expect(apply).toHaveBeenCalledTimes(2);
  });
});

describe('persistent storage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('asks once and reports the answer', async () => {
    const persist = vi.fn(async () => true);
    vi.stubGlobal('navigator', { storage: { persist } });
    expect(await requestPersistentStorage()).toBe(true);
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('is skipped where the browser has no persist(), and logs a refusal or an error', async () => {
    vi.stubGlobal('navigator', {});
    expect(await requestPersistentStorage()).toBeUndefined();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('navigator', { storage: { persist: async () => false } });
    expect(await requestPersistentStorage()).toBe(false);
    expect(warn).toHaveBeenCalled();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('navigator', { storage: { persist: async () => { throw new Error('denied'); } } });
    expect(await requestPersistentStorage()).toBeUndefined();
    expect(error).toHaveBeenCalled();
  });
});
