import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, go, screen } from '../../src/app';
import type { ActivityLog, Profile, ReviewItem } from '../../src/data/types';
import { addDays, today } from '../../src/logic/dates';
import { parentUnlocked } from '../../src/logic/parentLock';

/** In-memory stand-in for the database (Blobs do not survive fake-indexeddb under happy-dom). */
const mem = vi.hoisted(() => {
  const keys: Record<string, string[]> = {
    profiles: ['id'], settings: ['profileId'], island: ['profileId'], skills: ['profileId', 'skillId'],
    reviews: ['profileId', 'itemId'], logs: ['id'], usage: ['profileId', 'date'], plans: ['profileId', 'date'],
    audio: ['clipId'],
  };
  const stores = new Map<string, Map<string, any>>();
  const s = (n: string) => {
    if (!stores.has(n)) stores.set(n, new Map());
    return stores.get(n)!;
  };
  const k = (key: unknown) => JSON.stringify(Array.isArray(key) ? key : [key]);
  const rowKey = (n: string, v: any) => k(keys[n].map((f) => v[f]));
  return { stores, s, k, rowKey, fail: { put: false } };
});
vi.mock('../../src/data/db', async (orig) => ({
  ...(await orig<typeof import('../../src/data/db')>()),
  get: vi.fn(async (n: string, key: unknown) => mem.s(n).get(mem.k(key))),
  put: vi.fn(async (n: string, v: any) => {
    if (mem.fail.put) throw new Error('disk full');
    mem.s(n).set(mem.rowKey(n, v), v);
  }),
  putMany: vi.fn(async (entries: { store: string; value: any }[]) => {
    if (mem.fail.put) throw new Error('disk full');
    for (const e of entries) mem.s(e.store).set(mem.rowKey(e.store, e.value), e.value);
  }),
  del: vi.fn(async (n: string, key: unknown) => void mem.s(n).delete(mem.k(key))),
  all: vi.fn(async (n: string) => [...mem.s(n).values()]),
  deleteProfileData: vi.fn(async (id: string) => {
    mem.s('profiles').delete(mem.k(id));
    for (const [name, store] of mem.stores) {
      if (name === 'profiles' || name === 'audio') continue;
      for (const [key, v] of store) if (v.profileId === id) store.delete(key);
    }
  }),
}));
vi.mock('../../src/audio/speech', () => ({
  speak: vi.fn(async () => {}),
  voiceStatus: vi.fn(async () => ({ en: true, ar: true })),
}));
/** A fake microphone: `micOn` is true from record() until stop(). */
const rec = vi.hoisted(() => ({ blob: null as Blob | null, micOn: false }));
vi.mock('../../src/audio/recorder', () => ({
  record: vi.fn(async () => {
    rec.micOn = true;
    return {
      stop: async () => {
        rec.micOn = false;
        return rec.blob!;
      },
    };
  }),
}));
vi.mock('../../src/data/backup', () => ({
  exportAll: vi.fn(async () => new Blob(['{}'], { type: 'application/json' })),
  importAll: vi.fn(async () => ({ ok: false, reason: 'bad-version' })),
}));

import { voiceStatus } from '../../src/audio/speech';
import { exportAll, importAll } from '../../src/data/backup';
import { defaultSettings } from '../../src/data/db';

class FakeAudio extends EventTarget {
  static last: FakeAudio | null = null;
  src = '';
  pause = vi.fn();
  constructor() {
    super();
    FakeAudio.last = this;
  }
  play() {
    queueMicrotask(() => this.dispatchEvent(new Event('ended')));
    return Promise.resolve();
  }
}

const mkProfile = (id: string, name: string): Profile => ({ id, name, photo: null, grade: 1, firstLang: 'en', createdAt: 1 });
const seed = (store: string, v: any) => mem.s(store).set(mem.rowKey(store, v), v);
const rows = (store: string) => [...mem.s(store).values()];

function seedChild(id = 'p', name = 'Lina') {
  seed('profiles', mkProfile(id, name));
  seed('settings', defaultSettings(id));
}

/** Opens the parent area already unlocked, on the given page. */
async function openParent(tab?: string) {
  go({ name: 'parent' });
  parentUnlocked.value = true;
  const view = render(<App />);
  await waitFor(() => expect(view.container.querySelector('[data-screen="parent"]')).not.toBeNull());
  if (tab) {
    await waitFor(() => expect(view.container.querySelector(`[data-tab="${tab}"]`)).not.toBeNull());
    fireEvent.click(view.container.querySelector(`[data-tab="${tab}"]`)!);
  }
  return view;
}

beforeEach(() => {
  mem.stores.clear();
  mem.fail.put = false;
  rec.blob = null;
  rec.micOn = false;
  parentUnlocked.value = false;
  go({ name: 'who' });
  vi.stubGlobal('Audio', FakeAudio);
  FakeAudio.last = null;
  URL.createObjectURL = vi.fn(() => 'blob:fake');
  URL.revokeObjectURL = vi.fn();
  vi.mocked(voiceStatus).mockResolvedValue({ en: true, ar: true });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Reads the question from the lock and returns the right and a wrong option button. */
function lockButtons(container: Element) {
  const q = container.querySelector('[data-lock-question]') as HTMLElement;
  const answer = Number(q.dataset.a) * Number(q.dataset.b);
  const opts = [...container.querySelectorAll<HTMLButtonElement>('[data-lock-option]')];
  return {
    right: opts.find((o) => Number(o.dataset.lockOption) === answer)!,
    wrong: opts.find((o) => Number(o.dataset.lockOption) !== answer)!,
    opts,
  };
}

describe('parent lock', () => {
  it('wrong lock answer returns to the who screen', async () => {
    go({ name: 'parent' });
    const { container } = render(<App />);
    expect(container.querySelector('[data-screen="parent"]')).toBeNull();
    const { wrong, opts } = lockButtons(container);
    expect(opts).toHaveLength(4);
    fireEvent.click(wrong);
    expect(screen.value).toEqual({ name: 'who' });
    expect(parentUnlocked.value).toBe(false);
  });

  it('the right answer opens the parent area, and leaving locks it again', async () => {
    go({ name: 'parent' });
    const { container } = render(<App />);
    fireEvent.click(lockButtons(container).right);
    await waitFor(() => expect(container.querySelector('[data-screen="parent"]')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-leave]')!);
    expect(screen.value).toEqual({ name: 'who' });
    expect(parentUnlocked.value).toBe(false);
  });

  it('profile create is behind the lock too', async () => {
    go({ name: 'profileEdit' });
    const { container } = render(<App />);
    expect(container.querySelector('[data-screen="profileEdit"]')).toBeNull();
    fireEvent.click(lockButtons(container).right);
    await waitFor(() => expect(container.querySelector('[data-screen="profileEdit"]')).not.toBeNull());
  });
});

describe('progress', () => {
  it('progress shows letters known vs hard from review items and logs', async () => {
    seedChild();
    const reviews: ReviewItem[] = [
      { profileId: 'p', itemId: 'ar:ba', box: 3, due: today() },
      { profileId: 'p', itemId: 'ar:ta', box: 2, due: today() },
      { profileId: 'p', itemId: 'ar:jim', box: 1, due: today() },
      { profileId: 'q', itemId: 'ar:sin', box: 4, due: today() },
    ];
    reviews.forEach((r) => seed('reviews', r));
    const now = Date.now();
    const log = (id: string, wrong: string[], daysAgo: number): ActivityLog & { wrongItemIds: string[] } => ({
      id, profileId: 'p', activityId: 'letters', area: 'arabic', skillId: 'arabic.letters',
      startedAt: now - daysAgo * 86_400_000, durationSec: 60, correct: 3, total: 5, level: 2, wrongItemIds: wrong,
    });
    [
      log('1', ['ar:jim', 'ar:dal'], 0), log('2', ['ar:jim'], 2),
      log('3', ['ar:kha'], 10), log('4', ['ar:kha'], 12),
    ].forEach((l) => seed('logs', l));
    seed('usage', { profileId: 'p', date: today(), secondsUsed: 600, extraMin: 0 });
    seed('usage', { profileId: 'p', date: addDays(today(), -1), secondsUsed: 1200, extraMin: 0 });

    const { container } = await openParent('progress');
    await waitFor(() => expect(container.querySelector('[data-letters-known]')).not.toBeNull());
    const known = container.querySelector('[data-letters-known]')!.textContent!;
    const hard = container.querySelector('[data-letters-hard]')!.textContent!;
    expect(known).toContain('ب');
    expect(known).toContain('ت');
    expect(known).not.toContain('ج');
    expect(known).not.toContain('س');
    expect(hard).toContain('ج');
    expect(hard).not.toContain('د');
    expect(hard).not.toContain('خ');
    expect(container.querySelector('[data-minutes-today]')!.textContent).toContain('10');
    expect(container.querySelector('[data-minutes-week]')!.textContent).toContain('30');
    expect(container.querySelector('[data-area-count="arabic"]')!.textContent).toContain('4');
  });

  it('shows "not played yet" when there is no memory or letter data', async () => {
    seedChild();
    const { container } = await openParent('progress');
    await waitFor(() => expect(container.querySelector('[data-memory-sequence]')).not.toBeNull());
    expect(container.querySelector('[data-memory-sequence]')!.textContent).toMatch(/not played yet/i);
  });

  it('longest memory sequence is the highest memory.sequence level plus one', async () => {
    seedChild();
    seed('skills', { profileId: 'p', skillId: 'memory.sequence', level: 3, upStreak: 0, downStreak: 0 });
    seed('logs', {
      id: 'm', profileId: 'p', activityId: 'seq', area: 'memory', skillId: 'memory.sequence',
      startedAt: Date.now(), durationSec: 30, correct: 1, total: 1, level: 5,
    });
    const { container } = await openParent('progress');
    await waitFor(() => expect(container.querySelector('[data-memory-sequence]')!.textContent).toContain('6'));
  });
});

describe('child settings', () => {
  it('settings change of daily limit is saved', async () => {
    seedChild();
    const { container } = await openParent('settings');
    await waitFor(() => expect(container.querySelector('[data-daily-limit]')).not.toBeNull());
    fireEvent.input(container.querySelector('[data-daily-limit]')!, { target: { value: '45' } });
    fireEvent.click(container.querySelector('[data-save-settings]')!);
    await waitFor(() => expect(mem.s('settings').get(mem.k('p')).dailyLimitMin).toBe(45));
    await waitFor(() => expect(container.querySelector('[data-settings-message]')!.textContent).toMatch(/saved/i));
  });

  it('grant 15 extra minutes today', async () => {
    seedChild();
    seed('usage', { profileId: 'p', date: today(), secondsUsed: 1800, extraMin: 5 });
    const { container } = await openParent('settings');
    await waitFor(() => expect(container.querySelector('[data-extra="15"]')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-extra="15"]')!);
    await waitFor(() => expect(mem.s('usage').get(mem.k(['p', today()]))).toEqual({
      profileId: 'p', date: today(), secondsUsed: 1800, extraMin: 20,
    }));
  });

  it('grants extra minutes when nothing was played yet today', async () => {
    seedChild();
    const { container } = await openParent('settings');
    await waitFor(() => expect(container.querySelector('[data-extra="15"]')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-extra="15"]')!);
    await waitFor(() => expect(mem.s('usage').get(mem.k(['p', today()]))?.extraMin).toBe(15));
  });

  it('a failed save shows a message', async () => {
    seedChild();
    const { container } = await openParent('settings');
    await waitFor(() => expect(container.querySelector('[data-save-settings]')).not.toBeNull());
    mem.fail.put = true;
    fireEvent.click(container.querySelector('[data-save-settings]')!);
    await waitFor(() => expect(container.querySelector('[data-settings-message]')!.textContent).toMatch(/could not/i));
  });

  it('settings shows a warning when no Arabic voice is installed', async () => {
    vi.mocked(voiceStatus).mockResolvedValue({ en: true, ar: false });
    seedChild();
    const { container } = await openParent('settings');
    await waitFor(() => expect(container.querySelector('[data-voice-warning="ar"]')).not.toBeNull());
    expect(container.querySelector('[data-voice-warning="ar"]')!.textContent).toContain('Spoken Content');
    expect(container.querySelector('[data-voice-warning="en"]')).toBeNull();
  });

  it('saves areas, voice speed, first language and start level', async () => {
    seedChild();
    const { container } = await openParent('settings');
    await waitFor(() => expect(container.querySelector('[data-area="math"]')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-area="math"]')!);
    fireEvent.change(container.querySelector('[data-voice-rate]')!, { target: { value: '0.7' } });
    fireEvent.change(container.querySelector('[data-first-lang]')!, { target: { value: 'ar' } });
    fireEvent.input(container.querySelector('[data-start-level="memory.sequence"]')!, { target: { value: '3' } });
    fireEvent.click(container.querySelector('[data-save-settings]')!);
    await waitFor(() => expect(mem.s('settings').get(mem.k('p')).voiceRate).toBe(0.7));
    const s = mem.s('settings').get(mem.k('p'));
    expect(s.areasEnabled.math).toBe(false);
    expect(s.areasEnabled.arabic).toBe(true);
    expect(s.voiceRate).toBe(0.7);
    expect(s.startLevels['memory.sequence']).toBe(3);
    expect(mem.s('profiles').get(mem.k('p')).firstLang).toBe('ar');
  });

  it('has no Music switch in stage 1, and saving keeps the stored music setting', async () => {
    seed('profiles', mkProfile('p', 'Lina'));
    seed('settings', { ...defaultSettings('p'), music: false });
    const { container } = await openParent('settings');
    await waitFor(() => expect(container.querySelector('[data-save-settings]')).not.toBeNull());
    expect(container.querySelector('[data-music]')).toBeNull();
    expect(container.textContent).not.toMatch(/music/i);
    fireEvent.input(container.querySelector('[data-daily-limit]')!, { target: { value: '40' } });
    fireEvent.click(container.querySelector('[data-save-settings]')!);
    await waitFor(() => expect(mem.s('settings').get(mem.k('p')).dailyLimitMin).toBe(40));
    expect(mem.s('settings').get(mem.k('p')).music).toBe(false);
  });

  it('levels are labelled with game names, not skill ids', async () => {
    seedChild();
    const { container } = await openParent('settings');
    await waitFor(() => expect(container.querySelector('[data-start-level="multistep.listen"]')).not.toBeNull());
    const label = (id: string) => container.querySelector(`[data-start-level="${id}"]`)!.closest('label')!.textContent!;
    expect(label('multistep.listen')).toContain('Listen and do');
    expect(label('memory.sequence')).toContain('Remember the order');
    expect(label('arabic.letters')).toContain('Arabic letters');
    expect(container.querySelector('[data-settings]')!.textContent).not.toContain('multistep.listen');
  });

  it('a second save compares levels with what the first save wrote', async () => {
    seedChild();
    seed('skills', { profileId: 'p', skillId: 'memory.sequence', level: 2, upStreak: 1, downStreak: 0 });
    const { container } = await openParent('settings');
    await waitFor(() => expect(container.querySelector('[data-start-level="memory.sequence"]')).not.toBeNull());
    const level = container.querySelector('[data-start-level="memory.sequence"]')!;
    const skill = () => mem.s('skills').get(mem.k(['p', 'memory.sequence']));
    fireEvent.input(level, { target: { value: '3' } });
    fireEvent.click(container.querySelector('[data-save-settings]')!);
    await waitFor(() => expect(skill().level).toBe(3));
    await waitFor(() => expect((container.querySelector('[data-save-settings]') as HTMLButtonElement).disabled).toBe(false));
    fireEvent.input(level, { target: { value: '2' } });
    fireEvent.click(container.querySelector('[data-save-settings]')!);
    await waitFor(() => expect(skill().level).toBe(2));
  });

  it('delete profile asks twice before deleting everything of that child', async () => {
    seedChild('p', 'Lina');
    seedChild('q', 'Omar');
    seed('usage', { profileId: 'p', date: today(), secondsUsed: 10, extraMin: 0 });
    const { container } = await openParent('settings');
    await waitFor(() => expect(container.querySelector('[data-delete-profile]')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-delete-profile]')!);
    expect(rows('profiles')).toHaveLength(2);
    fireEvent.click(container.querySelector('[data-confirm-delete="1"]')!);
    expect(rows('profiles')).toHaveLength(2);
    fireEvent.click(container.querySelector('[data-confirm-delete="2"]')!);
    await waitFor(() => expect(rows('profiles').map((p) => p.id)).toEqual(['q']));
    expect(rows('usage')).toEqual([]);
    expect(rows('settings').map((s) => s.profileId)).toEqual(['q']);
  });

  it('edit profile opens the profile editor without asking for the lock again', async () => {
    seedChild();
    const { container } = await openParent('settings');
    await waitFor(() => expect(container.querySelector('[data-edit-profile]')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-edit-profile]')!);
    expect(screen.value).toEqual({ name: 'profileEdit', profileId: 'p' });
    await waitFor(() => expect(container.querySelector('[data-screen="profileEdit"]')).not.toBeNull());
  });
});

describe('record voice', () => {
  it('record voice saves an override for a clip id and play uses it', async () => {
    rec.blob = new Blob(['my voice'], { type: 'audio/mp4' });
    const { container } = await openParent('voice');
    await waitFor(() => expect(container.querySelector('[data-clip="ar-letter-ba"]')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-clip="ar-letter-ba"]')!);
    expect(container.querySelector('[data-current-clip]')!.textContent).toContain('ب');
    fireEvent.click(container.querySelector('[data-record]')!);
    await waitFor(() => expect(container.querySelector('[data-stop]')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-stop]')!);
    await waitFor(() => expect(container.querySelector('[data-save-recording]')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-save-recording]')!);
    await waitFor(() => expect(mem.s('audio').get(mem.k('ar-letter-ba'))).toEqual({ clipId: 'ar-letter-ba', blob: rec.blob }));

    vi.mocked(URL.createObjectURL).mockClear();
    fireEvent.click(container.querySelector('[data-play]')!);
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalledWith(rec.blob));
    expect(FakeAudio.last!.src).toBe('blob:fake');

    fireEvent.click(container.querySelector('[data-remove-recording]')!);
    await waitFor(() => expect(mem.s('audio').has(mem.k('ar-letter-ba'))).toBe(false));
  });

  it('leaving the page while recording turns the microphone off', async () => {
    rec.blob = new Blob(['x'], { type: 'audio/mp4' });
    const { container } = await openParent('voice');
    await waitFor(() => expect(container.querySelector('[data-record]')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-record]')!);
    await waitFor(() => expect(container.querySelector('[data-stop]')).not.toBeNull());
    expect(rec.micOn).toBe(true);
    fireEvent.click(container.querySelector('[data-leave]')!);
    expect(screen.value).toEqual({ name: 'who' });
    await waitFor(() => expect(rec.micOn).toBe(false));
  });

  it('switching tab while recording turns the microphone off', async () => {
    const { container } = await openParent('voice');
    await waitFor(() => expect(container.querySelector('[data-record]')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-record]')!);
    await waitFor(() => expect(container.querySelector('[data-stop]')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-tab="credits"]')!);
    await waitFor(() => expect(rec.micOn).toBe(false));
  });

  it('shows a message when the sound cannot play', async () => {
    FakeAudio.prototype.play = function (this: FakeAudio) {
      queueMicrotask(() => this.dispatchEvent(new Event('error')));
      return Promise.resolve();
    };
    const { container } = await openParent('voice');
    await waitFor(() => expect(container.querySelector('[data-clip="ui-well-done"]')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-clip="ui-well-done"]')!);
    fireEvent.click(container.querySelector('[data-play]')!);
    await waitFor(() => expect(container.querySelector('[data-voice-message]')!.textContent).toMatch(/could not/i));
    FakeAudio.prototype.play = function (this: FakeAudio) {
      queueMicrotask(() => this.dispatchEvent(new Event('ended')));
      return Promise.resolve();
    };
  });
});

describe('backup and credits', () => {
  const backupName = () => `kids-app-backup-${today()}.json`;
  let clicked: string[] = [];
  const origClick = HTMLAnchorElement.prototype.click;
  /** Gives navigator a share sheet (or none) for one test. */
  function stubShare(share: ((d: { files: File[] }) => Promise<void>) | null) {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: share ? () => true : undefined });
    Object.defineProperty(navigator, 'share', { configurable: true, value: share ?? undefined });
  }
  beforeEach(() => {
    vi.mocked(exportAll).mockClear();
    vi.mocked(importAll).mockClear();
    clicked = [];
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) { clicked.push(this.download); };
  });
  afterEach(() => {
    HTMLAnchorElement.prototype.click = origClick;
    stubShare(null);
  });
  async function exportNow() {
    const view = await openParent('backup');
    await waitFor(() => expect(view.container.querySelector('[data-export]')).not.toBeNull());
    fireEvent.click(view.container.querySelector('[data-export]')!);
    return view;
  }
  const message = (c: Element) => c.querySelector('[data-backup-message]')!.textContent!;

  it('export without a share sheet downloads kids-app-backup-<date>.json', async () => {
    stubShare(null);
    const { container } = await exportNow();
    await waitFor(() => expect(clicked).toEqual([backupName()]));
    expect(exportAll).toHaveBeenCalled();
    expect(message(container)).toMatch(/backup file made/i);
  });

  it('export on iPad opens the share sheet with the backup file', async () => {
    const share = vi.fn(async (_d: { files: File[] }) => {});
    stubShare(share);
    const { container } = await exportNow();
    await waitFor(() => expect(message(container)).toMatch(/backup file made/i));
    expect(share).toHaveBeenCalledTimes(1);
    expect(share.mock.calls[0][0].files[0].name).toBe(backupName());
    expect(clicked).toEqual([]);
  });

  it('closing the share sheet says the backup was not saved', async () => {
    stubShare(async () => { throw new DOMException('cancelled', 'AbortError'); });
    const { container } = await exportNow();
    await waitFor(() => expect(message(container)).toMatch(/not saved/i));
    expect(message(container)).not.toMatch(/backup file made/i);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(clicked).toEqual([]);
  });

  it('when the share sheet needs a fresh tap, a second button shares the prepared file', async () => {
    const share = vi.fn(async (_d: { files: File[] }) => {});
    share.mockRejectedValueOnce(new DOMException('no activation', 'NotAllowedError'));
    stubShare(share);
    const { container } = await exportNow();
    await waitFor(() => expect(container.querySelector('[data-share-again]')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-share-again]')!);
    await waitFor(() => expect(message(container)).toMatch(/backup file made/i));
    expect(share).toHaveBeenCalledTimes(2);
    expect(exportAll).toHaveBeenCalledTimes(1);
  });

  it('import shows the refusal reason', async () => {
    const { container } = await openParent('backup');
    await waitFor(() => expect(container.querySelector('[data-import]')).not.toBeNull());
    const file = new File(['{}'], 'b.json', { type: 'application/json' });
    fireEvent.change(container.querySelector('[data-import]')!, { target: { files: [file] } });
    await waitFor(() => expect(container.querySelector('[data-confirm-import]')).not.toBeNull());
    expect(importAll).not.toHaveBeenCalled();
    fireEvent.click(container.querySelector('[data-confirm-import]')!);
    await waitFor(() => expect(container.querySelector('[data-backup-message]')!.textContent).toMatch(/newer|older|version/i));
    expect(importAll).toHaveBeenCalledWith(file);
  });

  it('credits list the bundled fonts and their licence', async () => {
    const { container } = await openParent('credits');
    await waitFor(() => expect(container.querySelector('[data-credits]')).not.toBeNull());
    const text = container.querySelector('[data-credits]')!.textContent ?? '';
    expect(text).toContain('Noto Naskh Arabic');
    expect(text).toContain('Andika');
    expect(text).toContain('SIL Open Font License 1.1');
    expect(container.querySelector('[data-credits-empty]')).toBeNull();
  });
});
