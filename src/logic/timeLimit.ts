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

const warned = new Set<string>();

/** Spoken once per child per day (until the app is reloaded). */
function warnOnce(profileId: string, rate: number): void {
  const key = `${profileId}|${today()}`;
  if (warned.has(key)) return;
  warned.add(key);
  void speak('Two more minutes, then we will finish.', 'en', { rate });
}

/** Adds the time that passed to today's usage every 10 s, only while the page is visible. Returns the stop function. */
export function startUsageClock(profileId: string): () => void {
  let last = Date.now();
  let stopped = false;
  let chain: Promise<void> = Promise.resolve();

  const evaluate = async (usage: UsageDay | undefined) => {
    const settings = await get('settings', profileId);
    if (stopped || !settings) return;
    const state = limitState(usage ?? emptyUsage(profileId, today()), settings);
    limit.value = { profileId, state };
    if (state === 'warning') warnOnce(profileId, settings.voiceRate);
  };

  const tick = async () => {
    const now = Date.now();
    const elapsed = Math.min(Math.max((now - last) / 1000, 0), MAX_TICK_SEC);
    last = now;
    const date = today(new Date(now));
    let usage = await get('usage', [profileId, date]);
    if (document.visibilityState === 'visible' && elapsed > 0) {
      usage = { ...(usage ?? emptyUsage(profileId, date)), secondsUsed: (usage?.secondsUsed ?? 0) + elapsed };
      await put('usage', usage);
    }
    await evaluate(usage);
  };

  const run = () => {
    chain = chain.then(tick).catch((err) => console.error('Could not record play time', err));
  };

  chain = chain.then(async () => evaluate(await get('usage', [profileId, today()])))
    .catch((err) => console.error('Could not read play time', err));
  const timer = setInterval(run, TICK_MS);
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}