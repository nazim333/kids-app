import { signal } from '@preact/signals';
import { speak } from '../audio/speech';
import { get, put } from '../data/db';
import type { ChildSettings, UsageDay } from '../data/types';
import { today } from './dates';

export type LimitState = 'ok' | 'warning' | 'finish-current' | 'over';

const WARNING_SEC = 120;
const TICK_MS = 10_000;
/** One tick never adds more than this, so a suspended iPad or a clock change cannot add hours. */
const MAX_TICK_SEC = TICK_MS / 1000 + 2;

/** The latest limit state of the child whose clock is running (null when no clock runs). */
export const limit = signal<{ profileId: string; state: LimitState } | null>(null);

export function limitState(usage: UsageDay, settings: ChildSettings): LimitState {
  const remaining = (settings.dailyLimitMin + usage.extraMin) * 60 - usage.secondsUsed;
  if (remaining <= 0) return 'over';
  if (remaining <= WARNING_SEC) return 'warning';
  return 'ok';
}

const emptyUsage = (profileId: string, date: string): UsageDay => ({ profileId, date, secondsUsed: 0, extraMin: 0 });

/** Today's state, always computed from what is stored (so extra minutes from a parent take effect at once). */
export async function loadLimitState(profileId: string): Promise<LimitState> {
  const [settings, usage] = await Promise.all([get('settings', profileId), get('usage', [profileId, today()])]);
  if (!settings) return 'ok';
  return limitState(usage ?? emptyUsage(profileId, today()), settings);
}

const warnedKey = (profileId: string) => `kids.warned.${profileId}.${today()}`;

/** Spoken once per child per day; remembered in localStorage so a reload does not repeat it (memory if storage fails). */
const warnedMemory = new Set<string>();
function warnOnce(profileId: string, rate: number): void {
  const key = warnedKey(profileId);
  if (warnedMemory.has(key)) return;
  warnedMemory.add(key);
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
  } catch (err) {
    console.error('Could not remember the time warning', err);
  }
  void speak('Two more minutes, then we will finish.', 'en', { rate });
}

/** Test helper: forget the in-memory part of the warning dedupe (as after an app reload). */
export function resetWarned(): void {
  warnedMemory.clear();
}

/** Adds the time that passed to today's usage every 10 s, counting only the time the page was visible. Returns the stop function. */
export function startUsageClock(profileId: string): () => void {
  let last = Date.now();
  let wasVisible = document.visibilityState === 'visible';
  let stopped = false;
  let chain: Promise<void> = Promise.resolve();

  const evaluate = async (usage: UsageDay | undefined) => {
    const settings = await get('settings', profileId);
    if (stopped || !settings) return;
    const state = limitState(usage ?? emptyUsage(profileId, today()), settings);
    limit.value = { profileId, state };
    if (state === 'warning') warnOnce(profileId, settings.voiceRate);
  };

  /** Seconds of visible time since the last call (capped), then notes the page's current visibility. */
  const account = (): { sec: number; date: string } => {
    const now = Date.now();
    const sec = wasVisible ? Math.min(Math.max((now - last) / 1000, 0), MAX_TICK_SEC) : 0;
    last = now;
    wasVisible = document.visibilityState === 'visible';
    return { sec, date: today(new Date(now)) };
  };

  const record = ({ sec, date }: { sec: number; date: string }) => {
    chain = chain.then(async () => {
      let usage = await get('usage', [profileId, date]);
      if (stopped) return;
      if (sec > 0) {
        usage = { ...(usage ?? emptyUsage(profileId, date)), secondsUsed: (usage?.secondsUsed ?? 0) + sec };
        await put('usage', usage);
      }
      await evaluate(usage);
    }).catch((err) => console.error('Could not record play time', err));
  };

  chain = chain.then(async () => evaluate(await get('usage', [profileId, today()])))
    .catch((err) => console.error('Could not read play time', err));
  const timer = setInterval(() => record(account()), TICK_MS);
  // Credit the time up to the moment the page was shown or hidden, so only visible time counts.
  const onVisibility = () => record(account());
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    stopped = true;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}