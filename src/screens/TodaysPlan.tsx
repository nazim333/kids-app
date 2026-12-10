import { useEffect, useState } from 'preact/hooks';
import { go } from '../app';
import { firstLangFirst, registry, type ActivityDef } from '../activities/types';
import { say } from '../audio/clips';
import { speak } from '../audio/speech';
import { get, put } from '../data/db';
import { AREA_IDS, type DayPlan, type Lang } from '../data/types';
import { today } from '../logic/dates';
import { LoadError } from '../ui/LoadError';

const SUGGESTIONS = 6;
const PICKS = 3;

/**
 * Up to 6 activities from enabled areas, one area at a time in turn, rotated by day so each day mixes
 * differently. The child's first language's learning is put before the other language's (firstLangFirst).
 */
export function suggestPlan(areasEnabled: Record<string, boolean>, date: string, firstLang: Lang = 'en'): ActivityDef[] {
  return firstLangFirst(mixedPlan(areasEnabled, date), firstLang);
}

function mixedPlan(areasEnabled: Record<string, boolean>, date: string): ActivityDef[] {
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  const byArea = AREA_IDS.filter((a) => areasEnabled[a])
    .map((a) => Object.values(registry).filter((d) => d.area === a && !d.placement))
    .filter((list) => list.length > 0)
    .map((list) => list.map((_, i) => list[(i + day) % list.length]));
  if (byArea.length === 0) return [];
  const start = day % byArea.length;
  const areas = [...byArea.slice(start), ...byArea.slice(0, start)];
  const out: ActivityDef[] = [];
  for (let round = 0; out.length < SUGGESTIONS && areas.some((l) => l.length > round); round++) {
    for (const list of areas) if (list[round] && out.length < SUGGESTIONS) out.push(list[round]);
  }
  return out;
}

/** The child picks 3 of 6 suggested activities for today. */
export function TodaysPlan({ profileId }: { profileId: string }) {
  const [state, setState] = useState<{ options: ActivityDef[]; rate: number; existing?: DayPlan } | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const date = today();

  useEffect(() => {
    let alive = true;
    setFailed(false);
    Promise.all([get('settings', profileId), get('plans', [profileId, date]), get('profiles', profileId)])
      .then(([settings, existing, profile]) => {
        if (!alive) return;
        const enabled = settings?.areasEnabled ?? Object.fromEntries(AREA_IDS.map((a) => [a, true]));
        const rate = settings?.voiceRate ?? 0.9;
        const options = suggestPlan(enabled, date, profile?.firstLang ?? 'en');
        setState({ options, rate, existing });
        setChosen(existing?.activityIds.filter((id) => options.some((o) => o.id === id)) ?? []);
        if (options.length > 0) void speak('Pick three games for today!', 'en', { rate });
      })
      .catch((err) => {
        console.error("Could not load today's plan", err);
        if (alive) setFailed(true);
      });
    return () => { alive = false; };
  }, [profileId, attempt]);

  if (failed) return <LoadError screen="plan" onRetry={() => setAttempt((n) => n + 1)} />;
  if (!state) return <div data-screen="plan" />;

  const need = Math.min(PICKS, state.options.length);
  const toggle = (d: ActivityDef) => {
    void say(d.titleClip);
    setChosen((c) => (c.includes(d.id) ? c.filter((x) => x !== d.id) : c.length < need ? [...c, d.id] : c));
  };
  const save = async () => {
    setSaving(true);
    const done = state.existing?.doneIds.filter((id) => chosen.includes(id)) ?? [];
    const plan: DayPlan = { profileId, date, activityIds: chosen, doneIds: done, bonusGiven: state.existing?.bonusGiven ?? false };
    try {
      await put('plans', plan);
      go({ name: 'island', profileId });
    } catch (err) {
      console.error("Could not save today's plan", err);
      setSaving(false);
      setFailed(true);
    }
  };

  return (
    <div data-screen="plan" style={{ padding: '24px', minHeight: '100vh', background: '#fff7e6', textAlign: 'center' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
        <button data-back aria-label="Back to my island" onClick={() => go({ name: 'island', profileId })}
          style={{ width: '76px', height: '76px', borderRadius: '50%', border: '4px solid #fff', background: '#ffb703', fontSize: '40px' }}>
          {'\u{1F3DD}️'}
        </button>
        <span style={{ fontSize: '64px' }} aria-hidden="true">{'\u{1F4CB}'}</span>
      </div>

      {state.options.length === 0 ? (
        <button data-coming-soon aria-label="Coming soon" onClick={() => void speak('Coming soon!', 'en', { rate: state.rate })}
          style={{ display: 'block', margin: '80px auto', fontSize: '120px', background: 'none', border: 'none' }}>
          {'\u{1F6A7}\u{1F331}'}
        </button>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 170px)', gap: '28px', justifyContent: 'center', marginTop: '32px' }}>
            {state.options.map((d) => {
              const on = chosen.includes(d.id);
              return (
                <button
                  key={d.id}
                  data-suggestion={d.id}
                  data-chosen={on ? '' : undefined}
                  aria-label={d.titleClip.text}
                  onClick={() => toggle(d)}
                  style={{
                    position: 'relative', width: '170px', height: '170px', fontSize: '96px', borderRadius: '32px', cursor: 'pointer',
                    border: on ? '8px solid #2a9d8f' : '6px solid #ffb703', background: on ? '#d8f3dc' : '#fff',
                  }}
                >
                  {d.icon}
                  {on && <span style={{ position: 'absolute', right: '-10px', top: '-10px', fontSize: '44px' }}>{'✅'}</span>}
                </button>
              );
            })}
          </div>
          <div style={{ marginTop: '32px', fontSize: '56px' }} aria-hidden="true">
            {Array.from({ length: need }, (_, i) => (i < chosen.length ? '⭐' : '☆')).join(' ')}
          </div>
          {chosen.length === need && (
            <button data-plan-go aria-label="Let's go" disabled={saving} onClick={() => void save()}
              style={{ marginTop: '16px', width: '140px', height: '140px', borderRadius: '50%', fontSize: '80px', border: '6px solid #fff', background: '#2a9d8f' }}>
              {'\u{1F44D}'}
            </button>
          )}
        </>
      )}
    </div>
  );
}
