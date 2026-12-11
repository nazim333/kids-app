import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { go, screen } from '../../src/app';
import { all, defaultSettings, get, putMany } from '../../src/data/db';
import { register, registry, type ActivityProps } from '../../src/activities/types';
import { resetSessions } from '../../src/logic/session';
import { limit } from '../../src/logic/timeLimit';
import { today } from '../../src/logic/dates';
import { mkProfile, wipe } from '../data/helpers';

vi.mock('../../src/audio/clips', () => ({ say: vi.fn(async () => {}), unlockAudio: vi.fn(async () => true) }));
vi.mock('../../src/audio/speech', () => ({ speak: vi.fn(async () => {}) }));

import { ActivityHost } from '../../src/screens/ActivityHost';

function Dummy(p: ActivityProps) {
  const ids = p.reviewItemIds ?? ['d:new'];
  const result = () => ({ correct: ids.length, total: ids.length, itemResults: ids.map((itemId) => ({ itemId, correct: true })) });
  return (
    <div data-dummy data-lang={p.lang} data-review={(p.reviewItemIds ?? []).join(',')}>
      <button data-finish onClick={() => p.onDone(result())}>finish</button>
      <button data-double onClick={() => { p.onDone(result()); p.onDone(result()); }}>double</button>
    </div>
  );
}

describe('activity host', () => {
  beforeEach(async () => {
    await wipe();
    resetSessions();
    limit.value = null;
    go({ name: 'activity', profileId: 'p', activityId: 'dummy' });
    register({
      id: 'dummy', area: 'math', skillId: 'math.dummy', maxLevel: 3, icon: '\u{1F3B2}',
      titleClip: { text: 'Dummy game', lang: 'en' }, reviewPrefix: 'd:', component: Dummy,
    });
  });
  afterEach(() => {
    cleanup();
    delete registry.dummy;
    delete registry.dummy2;
  });

  it('onDone called twice in the same tick counts once, in the warm-up and in the activity', async () => {
    register({ ...registry.dummy, id: 'dummy2', skillId: 'math.dummy2', reviewPrefix: 'e:' });
    await putMany([
      { store: 'settings', value: defaultSettings('p') },
      { store: 'reviews', value: { profileId: 'p', itemId: 'd:1', box: 0, due: '2000-01-01' } },
      { store: 'reviews', value: { profileId: 'p', itemId: 'e:1', box: 0, due: '2000-01-01' } },
    ]);
    const { container } = render(<ActivityHost profileId="p" activityId="dummy" />);
    await waitFor(() => expect(container.querySelector('[data-warmup]')).not.toBeNull());
    expect(container.querySelector('[data-dummy]')!.getAttribute('data-review')).toBe('d:1');

    fireEvent.click(container.querySelector('[data-double]')!);
    // The second warm-up group is shown, not skipped.
    await waitFor(() => expect(container.querySelector('[data-dummy]')!.getAttribute('data-review')).toBe('e:1'));
    expect(container.querySelector('[data-warmup]')).not.toBeNull();
    fireEvent.click(container.querySelector('[data-finish]')!);

    await waitFor(() => expect(container.querySelector('[data-warmup]')).toBeNull());
    fireEvent.click(container.querySelector('[data-double]')!);
    await waitFor(() => expect(container.querySelector('[data-celebrate]')).not.toBeNull());
    await new Promise((r) => setTimeout(r, 50));

    expect((await all('logs')).length).toBe(1);
    expect((await get('island', 'p'))?.activitiesDone).toBe(1);
    expect(await get('skills', ['p', 'math.dummy'])).toMatchObject({ upStreak: 1 });
    expect((await get('reviews', ['p', 'd:1']))?.box).toBe(1);
    expect((await get('reviews', ['p', 'e:1']))?.box).toBe(1);
  });

  it('activity host shows the warm-up first when review items are due, then the chosen activity, then the celebration with piece choices', async () => {
    await putMany([
      { store: 'settings', value: defaultSettings('p') },
      { store: 'reviews', value: { profileId: 'p', itemId: 'd:1', box: 0, due: '2000-01-01' } },
      { store: 'reviews', value: { profileId: 'p', itemId: 'zz:1', box: 0, due: '2000-01-01' } },
    ]);
    const { container } = render(<ActivityHost profileId="p" activityId="dummy" />);

    await waitFor(() => expect(container.querySelector('[data-warmup]')).not.toBeNull());
    expect(container.querySelector('[data-dummy]')!.getAttribute('data-review')).toBe('d:1');
    fireEvent.click(container.querySelector('[data-finish]')!);

    await waitFor(() => expect(container.querySelector('[data-warmup]')).toBeNull());
    expect(container.querySelector('[data-dummy]')!.getAttribute('data-review')).toBe('');
    fireEvent.click(container.querySelector('[data-finish]')!);

    await waitFor(() => expect(container.querySelector('[data-celebrate]')).not.toBeNull());
    const choices = container.querySelectorAll('[data-choice]');
    expect(choices.length).toBe(3);
    expect((await get('reviews', ['p', 'd:1']))?.box).toBe(1);
    expect((await get('island', 'p'))?.activitiesDone).toBe(1);

    const picked = choices[0].getAttribute('data-choice')!;
    fireEvent.click(choices[0]);
    await waitFor(() => expect(screen.value).toEqual({ name: 'island', profileId: 'p' }));
    expect((await get('island', 'p'))?.inventory).toEqual([picked]);
  });

  it('goes straight to the activity when nothing is due, and shows a move break after the 4th', async () => {
    await putMany([{ store: 'settings', value: defaultSettings('p') }]);
    for (let n = 1; n <= 4; n++) {
      const { container, unmount } = render(<ActivityHost profileId="p" activityId="dummy" />);
      await waitFor(() => expect(container.querySelector('[data-dummy]')).not.toBeNull());
      expect(container.querySelector('[data-warmup]')).toBeNull();
      fireEvent.click(container.querySelector('[data-finish]')!);
      await waitFor(() => expect(container.querySelector('[data-choice]')).not.toBeNull());
      fireEvent.click(container.querySelector('[data-choice]')!);
      if (n < 4) {
        await waitFor(() => expect(screen.value.name).toBe('island'));
        go({ name: 'activity', profileId: 'p', activityId: 'dummy' });
      } else {
        await waitFor(() => expect(container.querySelector('[data-move-break]')).not.toBeNull());
      }
      unmount();
    }
  });

  it('when time is over during an activity, the host lets it finish and then shows see-you-tomorrow', async () => {
    await putMany([{ store: 'settings', value: defaultSettings('p') }]);
    const { container } = render(<ActivityHost profileId="p" activityId="dummy" />);
    await waitFor(() => expect(container.querySelector('[data-dummy]')).not.toBeNull());
    limit.value = { profileId: 'p', state: 'over' };
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.value.name).toBe('activity');
    expect(container.querySelector('[data-dummy]')).not.toBeNull();
    fireEvent.click(container.querySelector('[data-finish]')!);
    await waitFor(() => expect(container.querySelector('[data-choice]')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-choice]')!);
    await waitFor(() => expect(screen.value).toEqual({ name: 'tomorrow', profileId: 'p' }));
  });

  it('when already over at load, goes straight to tomorrow without starting', async () => {
    await putMany([
      { store: 'settings', value: defaultSettings('p') },
      { store: 'usage', value: { profileId: 'p', date: today(), secondsUsed: 99999, extraMin: 0 } },
    ]);
    const { container } = render(<ActivityHost profileId="p" activityId="dummy" />);
    await waitFor(() => expect(screen.value).toEqual({ name: 'tomorrow', profileId: 'p' }));
    expect(container.querySelector('[data-dummy]')).toBeNull();
  });

  it("passes the child's first language as lang to an activity marked followsFirstLang, warm-up included", async () => {
    registry.dummy.followsFirstLang = true;
    await putMany([
      { store: 'settings', value: defaultSettings('p') },
      { store: 'profiles', value: { ...mkProfile('p'), firstLang: 'ar' } },
      { store: 'reviews', value: { profileId: 'p', itemId: 'd:1', box: 0, due: '2000-01-01' } },
    ]);
    const { container } = render(<ActivityHost profileId="p" activityId="dummy" />);
    await waitFor(() => expect(container.querySelector('[data-warmup] [data-dummy]')).not.toBeNull());
    expect(container.querySelector('[data-dummy]')!.getAttribute('data-lang')).toBe('ar');
    fireEvent.click(container.querySelector('[data-finish]')!);
    await waitFor(() => expect(container.querySelector('[data-warmup]')).toBeNull());
    expect(container.querySelector('[data-dummy]')!.getAttribute('data-lang')).toBe('ar');
  });

  it('an activity without followsFirstLang gets lang "en" even for an Arabic-first child, warm-up included', async () => {
    await putMany([
      { store: 'settings', value: defaultSettings('p') },
      { store: 'profiles', value: { ...mkProfile('p'), firstLang: 'ar' } },
      { store: 'reviews', value: { profileId: 'p', itemId: 'd:1', box: 0, due: '2000-01-01' } },
    ]);
    const { container } = render(<ActivityHost profileId="p" activityId="dummy" />);
    await waitFor(() => expect(container.querySelector('[data-warmup] [data-dummy]')).not.toBeNull());
    expect(container.querySelector('[data-dummy]')!.getAttribute('data-lang')).toBe('en');
    fireEvent.click(container.querySelector('[data-finish]')!);
    await waitFor(() => expect(container.querySelector('[data-warmup]')).toBeNull());
    expect(container.querySelector('[data-dummy]')!.getAttribute('data-lang')).toBe('en');
  });

  it('only Listen and do follows the first language among the real activities', async () => {
    await import('../../src/activities');
    const flagged = Object.values(registry).filter((d) => d.followsFirstLang).map((d) => d.id);
    expect(flagged).toEqual(['memory.listendo']);
  });

  it('lang is English for a child with English first (or no profile row)', async () => {
    await putMany([{ store: 'settings', value: defaultSettings('p') }, { store: 'profiles', value: mkProfile('p') }]);
    const { container } = render(<ActivityHost profileId="p" activityId="dummy" />);
    await waitFor(() => expect(container.querySelector('[data-dummy]')).not.toBeNull());
    expect(container.querySelector('[data-dummy]')!.getAttribute('data-lang')).toBe('en');
  });

  it('an unknown activity shows "ask a grown-up"', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = render(<ActivityHost profileId="p" activityId="nope" />);
    await waitFor(() => expect(container.querySelector('[data-error]')).not.toBeNull());
    err.mockRestore();
  });
});
