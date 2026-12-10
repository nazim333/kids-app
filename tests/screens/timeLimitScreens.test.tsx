import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, go, screen } from '../../src/app';
import { register, registry, type ActivityProps } from '../../src/activities/types';
import { speak } from '../../src/audio/speech';
import { defaultSettings, putMany } from '../../src/data/db';
import { today } from '../../src/logic/dates';
import { resetSessions } from '../../src/logic/session';
import { limit, resetWarned, startUsageClock } from '../../src/logic/timeLimit';
import { SeeYouTomorrow } from '../../src/screens/SeeYouTomorrow';
import { wipe } from '../data/helpers';

vi.mock('../../src/audio/clips', () => ({ say: vi.fn(async () => {}), unlockAudio: vi.fn(async () => true) }));
vi.mock('../../src/audio/speech', () => ({ speak: vi.fn(async () => {}) }));
vi.mock('../../src/screens/Island', () => ({ Island: () => <div data-screen="island" /> }));
vi.mock('../../src/screens/AreaPicker', () => ({ AreaPicker: () => <div data-screen="area" /> }));
vi.mock('../../src/screens/TodaysPlan', () => ({ TodaysPlan: () => <div data-screen="plan" /> }));

import { ActivityHost } from '../../src/screens/ActivityHost';

/** happy-dom's localStorage is unavailable here, so use a small in-memory one. */
function stubStorage() {
  const m = new Map<string, string>();
  const s = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  };
  vi.stubGlobal('localStorage', s);
  return s;
}
const seedUsage = async (secondsUsed: number) => putMany([
  { store: 'settings', value: { ...defaultSettings('p'), dailyLimitMin: 30 } },
  { store: 'usage', value: { profileId: 'p', date: today(), secondsUsed, extraMin: 0 } },
]);

beforeEach(async () => {
  await wipe();
  stubStorage();
  resetWarned();
  resetSessions();
  limit.value = null;
  go({ name: 'who' });
  vi.mocked(speak).mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('SeeYouTomorrow', () => {
  it('shows a picture, speaks the goodbye, and the button goes back to who', async () => {
    await putMany([{ store: 'settings', value: { ...defaultSettings('p'), voiceRate: 0.8 } }]);
    const { container } = render(<SeeYouTomorrow profileId="p" />);
    expect(container.querySelector('[data-screen="tomorrow"]')).not.toBeNull();
    expect(container.textContent).toContain('See you tomorrow');
    await waitFor(() => expect(speak).toHaveBeenCalledWith('Great work today! See you tomorrow!', 'en', { rate: 0.8 }));
    fireEvent.click(container.querySelector('[data-who]')!);
    expect(screen.value).toEqual({ name: 'who' });
  });
});

describe('App wiring', () => {
  it('starts the clock on a child screen and stops it on who', async () => {
    await seedUsage(0);
    go({ name: 'island', profileId: 'p' });
    render(<App />);
    await waitFor(() => expect(limit.value).toEqual({ profileId: 'p', state: 'ok' }));
    go({ name: 'who' });
    await waitFor(() => expect(limit.value).toBeNull());
  });

  it('shows the sand timer at warning, not before', async () => {
    await seedUsage(1800 - 100);
    go({ name: 'island', profileId: 'p' });
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelector('[data-timer]')).not.toBeNull());
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('shows no timer when plenty of time is left', async () => {
    await seedUsage(0);
    go({ name: 'island', profileId: 'p' });
    const { container } = render(<App />);
    await waitFor(() => expect(limit.value?.state).toBe('ok'));
    expect(container.querySelector('[data-timer]')).toBeNull();
  });

  for (const s of [
    { name: 'island', profileId: 'p' },
    { name: 'area', profileId: 'p', areaId: 'math' },
    { name: 'plan', profileId: 'p' },
  ] as const) {
    it(`goes to tomorrow from the ${s.name} screen when time is over`, async () => {
      await seedUsage(1800);
      go(s);
      render(<App />);
      await waitFor(() => expect(screen.value).toEqual({ name: 'tomorrow', profileId: 'p' }));
    });
  }

  it('does not run the clock on the parent screen', async () => {
    await seedUsage(1800);
    go({ name: 'parent' });
    render(<App />);
    await new Promise((r) => setTimeout(r, 50));
    expect(limit.value).toBeNull();
    expect(screen.value).toEqual({ name: 'parent' });
  });
});

describe('time running out during an activity (real clock)', () => {
  function Dummy(p: ActivityProps) {
    const r = { correct: 1, total: 1, itemResults: [{ itemId: 'd:new', correct: true }] };
    return <button data-finish onClick={() => p.onDone(r)}>finish</button>;
  }
  beforeEach(() => {
    register({
      id: 'dummy', area: 'math', skillId: 'math.dummy', maxLevel: 3, icon: '\u{1F3B2}',
      titleClip: { text: 'Dummy game', lang: 'en' }, reviewPrefix: 'd:', component: Dummy,
    });
  });
  afterEach(() => { delete registry.dummy; });

  it('lets the activity finish, then shows see-you-tomorrow', async () => {
    await seedUsage(1800 - 25);
    go({ name: 'activity', profileId: 'p', activityId: 'dummy' });
    const { container } = render(<ActivityHost profileId="p" activityId="dummy" />);
    await waitFor(() => expect(container.querySelector('[data-finish]')).not.toBeNull());

    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const stop = startUsageClock('p');
    for (let i = 0; i < 4; i++) {
      await vi.advanceTimersByTimeAsync(10_000);
      await new Promise((r) => setTimeout(r, 40));
    }
    stop();
    vi.useRealTimers();
    expect(limit.value?.state).toBe('over');

    expect(screen.value.name).toBe('activity');
    expect(container.querySelector('[data-finish]')).not.toBeNull();
    fireEvent.click(container.querySelector('[data-finish]')!);
    await waitFor(() => expect(container.querySelector('[data-choice]')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-choice]')!);
    await waitFor(() => expect(screen.value).toEqual({ name: 'tomorrow', profileId: 'p' }));
  });
});