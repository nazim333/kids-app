import 'fake-indexeddb/auto';
import { cleanup, render, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings, putMany } from '../../src/data/db';
import { mkProfile, wipe } from '../data/helpers';

vi.mock('../../src/audio/clips', () => ({ say: vi.fn(async () => {}), unlockAudio: vi.fn(async () => true) }));
vi.mock('../../src/audio/speech', () => ({ speak: vi.fn(async () => {}) }));

import '../../src/activities';
import { firstLangFirst, registry, teaches, type ActivityDef } from '../../src/activities/types';
import { AREA_IDS, type Lang } from '../../src/data/types';
import { AreaPicker } from '../../src/screens/AreaPicker';
import { suggestPlan, TodaysPlan } from '../../src/screens/TodaysPlan';

const allOn = Object.fromEntries(AREA_IDS.map((a) => [a, true]));
const fake = (id: string, area: ActivityDef['area'], t?: Lang): ActivityDef => ({
  id, area, skillId: id, maxLevel: 1, icon: '?', titleClip: { text: id, lang: 'en' }, teaches: t, component: () => null,
});

/** Every Arabic-learning activity comes before every English-learning one (or the other way round). */
function langFirst(ids: string[], first: Lang): boolean {
  const langs = ids.map((id) => teaches(registry[id])).filter(Boolean);
  const firstOther = langs.findIndex((l) => l !== first);
  return firstOther === -1 || langs.slice(firstOther).every((l) => l !== first);
}

describe("the child's first language puts that language's learning first", () => {
  beforeEach(wipe);
  afterEach(cleanup);

  it('firstLangFirst swaps only the language-learning places; other games keep theirs', () => {
    const defs = [fake('en1', 'english'), fake('m1', 'memory'), fake('ar1', 'arabic'), fake('tl', 'write', 'en'), fake('ta', 'write', 'ar'), fake('d', 'write')];
    expect(firstLangFirst(defs, 'ar').map((d) => d.id)).toEqual(['ar1', 'm1', 'ta', 'en1', 'tl', 'd']);
    expect(firstLangFirst(defs, 'en').map((d) => d.id)).toEqual(['en1', 'm1', 'tl', 'ar1', 'ta', 'd']);
  });

  it("today's plan suggestions: Arabic learning before English when Arabic comes first, and the reverse", () => {
    let mixed = 0;
    for (let d = 1; d <= 28; d++) {
      const date = `2026-12-${String(d).padStart(2, '0')}`;
      const ar = suggestPlan(allOn, date, 'ar').map((x) => x.id);
      const en = suggestPlan(allOn, date, 'en').map((x) => x.id);
      expect(langFirst(ar, 'ar'), `${date} ar: ${ar}`).toBe(true);
      expect(langFirst(en, 'en'), `${date} en: ${en}`).toBe(true);
      expect([...ar].sort()).toEqual([...en].sort()); // the same games, only in another order
      const ls = new Set(ar.map((id) => teaches(registry[id])));
      if (ls.has('ar') && ls.has('en')) mixed++;
    }
    expect(mixed).toBeGreaterThan(0); // some days really mix both languages
  });

  it("the plan screen orders its suggestions by the child's profile", async () => {
    let date = '';
    for (let d = 1; d <= 28 && !date; d++) {
      const day = `2026-12-${String(d).padStart(2, '0')}`;
      if (suggestPlan(allOn, day, 'ar').map((x) => x.id).join() !== suggestPlan(allOn, day, 'en').map((x) => x.id).join()) date = day;
    }
    expect(date).not.toBe('');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${date}T12:00:00`));
    try {
      await putMany([{ store: 'settings', value: defaultSettings('p') }, { store: 'profiles', value: { ...mkProfile('p'), firstLang: 'ar' } }]);
      const { container } = render(<TodaysPlan profileId="p" />);
      await waitFor(() => expect(container.querySelector('[data-suggestion]')).not.toBeNull());
      const shown = Array.from(container.querySelectorAll('[data-suggestion]')).map((b) => b.getAttribute('data-suggestion'));
      expect(shown).toEqual(suggestPlan(allOn, date, 'ar').map((x) => x.id));
    } finally {
      vi.useRealTimers();
    }
  });

  it('in the Writing area, Arabic tracing comes first for an Arabic-first child, English tracing otherwise', async () => {
    const order = async (firstLang: Lang) => {
      await putMany([{ store: 'settings', value: defaultSettings('p') }, { store: 'profiles', value: { ...mkProfile('p'), firstLang } }]);
      const { container, unmount } = render(<AreaPicker profileId="p" areaId="write" />);
      await waitFor(() => expect(container.querySelector('[data-activity]')).not.toBeNull());
      const ids = Array.from(container.querySelectorAll('[data-activity]')).map((b) => b.getAttribute('data-activity'));
      unmount();
      return ids.filter((id) => id === 'write.trace.arabic' || id === 'write.trace.latin');
    };
    expect(await order('ar')).toEqual(['write.trace.arabic', 'write.trace.latin']);
    expect(await order('en')).toEqual(['write.trace.latin', 'write.trace.arabic']);
  });
});
