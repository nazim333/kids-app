import { useEffect, useState } from 'preact/hooks';
import { go } from '../app';
import { firstLangFirst, registry } from '../activities/types';
import { say } from '../audio/clips';
import { speak } from '../audio/speech';
import { AREAS } from '../content/areas';
import { get } from '../data/db';
import type { AreaId, Lang } from '../data/types';
import { LoadError } from '../ui/LoadError';

const round = { width: '76px', height: '76px', borderRadius: '50%', border: '4px solid #fff', background: '#ffb703', fontSize: '40px', cursor: 'pointer' };

/** The activities of one learning area as big pictures; each speaks its title and opens it. */
export function AreaPicker({ profileId, areaId }: { profileId: string; areaId: AreaId }) {
  const [rate, setRate] = useState<number | null>(null);
  const [firstLang, setFirstLang] = useState<Lang>('en');
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    // The area's placement game opens by itself on the first visit (until its skill is recorded).
    const placement = Object.values(registry).find((d) => d.area === areaId && d.placement);
    Promise.all([
      get('settings', profileId), placement ? get('skills', [profileId, placement.skillId]) : null, get('profiles', profileId),
    ])
      .then(([s, placed, profile]) => {
        if (!alive) return;
        if (placement && !placed) go({ name: 'activity', profileId, activityId: placement.id });
        else {
          setFirstLang(profile?.firstLang ?? 'en');
          setRate(s?.voiceRate ?? 0.9);
        }
      })
      .catch((err) => {
        console.error('Could not load settings', err);
        if (alive) setFailed(true);
      });
    return () => { alive = false; };
  }, [profileId, attempt]);

  if (failed) return <LoadError screen="area" onRetry={() => setAttempt((n) => n + 1)} />;
  if (rate === null) return <div data-screen="area" />;

  const area = AREAS[areaId];
  // e.g. in Writing, "Trace Arabic letters" comes before "Trace English letters" when Arabic comes first.
  const defs = firstLangFirst(Object.values(registry).filter((d) => d.area === areaId && !d.placement), firstLang);
  const talk = (text: string) => void speak(text, 'en', { rate });

  return (
    <div data-screen="area" style={{ padding: '24px', minHeight: '100vh', background: '#caf0f8' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
        <button data-back aria-label="Back to my island" onClick={() => go({ name: 'island', profileId })} style={round}>
          {'\u{1F3DD}️'}
        </button>
        <button data-area-title aria-label={area.name} onClick={() => talk(area.name)}
          style={{ ...round, width: '96px', height: '96px', fontSize: '52px', background: '#ddb892', borderRadius: '18px', border: '5px solid #7f5539' }}>
          {area.emoji}
        </button>
      </div>

      {defs.length === 0 ? (
        <button
          data-coming-soon
          aria-label="Coming soon"
          onClick={() => talk('Coming soon!')}
          style={{ display: 'block', margin: '80px auto', fontSize: '120px', background: 'none', border: 'none', cursor: 'pointer' }}
        >
          {'\u{1F6A7}\u{1F331}'}
        </button>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '28px', justifyContent: 'center', marginTop: '48px' }}>
          {defs.map((d) => (
            <button
              key={d.id}
              data-activity={d.id}
              aria-label={d.titleClip.text}
              onClick={() => {
                void say(d.titleClip);
                go({ name: 'activity', profileId, activityId: d.id });
              }}
              style={{ width: '160px', height: '160px', fontSize: '96px', borderRadius: '32px', border: '6px solid #ffb703', background: '#fff', cursor: 'pointer' }}
            >
              {d.icon}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
