import { useEffect, useState } from 'preact/hooks';
import { go } from '../../app';
import { all } from '../../data/db';
import type { Profile } from '../../data/types';
import { Backup } from './Backup';
import { ChildSettings } from './ChildSettings';
import { Credits } from './Credits';
import { btn, Message, primaryBtn } from './parentUi';
import { Progress } from './Progress';
import { RecordVoice } from './RecordVoice';

type Tab = 'progress' | 'settings' | 'voice' | 'backup' | 'credits';
const TABS: { id: Tab; name: string }[] = [
  { id: 'progress', name: 'Progress' },
  { id: 'settings', name: 'Settings' },
  { id: 'voice', name: 'Record my voice' },
  { id: 'backup', name: 'Backup' },
  { id: 'credits', name: 'Credits' },
];

/** The grown-up area (behind the lock): pages per child plus app-wide sound, backup and credits. */
export function ParentHome() {
  const [tab, setTab] = useState<Tab>('progress');
  const [profiles, setProfiles] = useState<Profile[] | null>(null);
  const [childId, setChildId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    all('profiles')
      .then((ps) => {
        if (!alive) return;
        const sorted = ps.sort((a, b) => a.createdAt - b.createdAt);
        setProfiles(sorted);
        setError('');
        setChildId((cur) => (sorted.some((p) => p.id === cur) ? cur : sorted[0]?.id ?? null));
      })
      .catch((err) => {
        console.error('Could not load profiles', err);
        if (alive) setError('Could not load the children’s profiles.');
      });
    return () => { alive = false; };
  }, [reload]);

  const refresh = () => setReload((n) => n + 1);
  const perChild = tab === 'progress' || tab === 'settings';

  return (
    <div data-screen="parent" style={{ padding: '16px 24px', maxWidth: '900px', margin: '0 auto', fontFamily: 'system-ui, sans-serif', fontSize: '18px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
        <h1 style={{ fontSize: '28px' }}>Parent area</h1>
        <button data-leave onClick={() => go({ name: 'who' })} style={btn}>Back to the children</button>
      </div>
      <nav style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px' }}>
        {TABS.map((t) => (
          <button key={t.id} data-tab={t.id} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}
            style={tab === t.id ? primaryBtn : btn}>
            {t.name}
          </button>
        ))}
      </nav>
      <Message attr="data-parent-error" text={error} error />
      {error && <button data-retry onClick={refresh} style={btn}>Try again</button>}

      {perChild && profiles && (
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap' }}>
          {profiles.length > 0 && (
            <label>
              Child{' '}
              <select data-child-select value={childId ?? ''} onChange={(e) => setChildId((e.target as HTMLSelectElement).value)}
                style={{ fontSize: '20px', minHeight: '48px' }}>
                {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          )}
          <button data-add-child onClick={() => go({ name: 'profileEdit' })} style={btn}>Add a child</button>
        </div>
      )}
      {perChild && profiles?.length === 0 && <p data-no-children>No children yet. Add a child to get started.</p>}

      {tab === 'progress' && childId && <Progress key={childId} profileId={childId} />}
      {tab === 'settings' && childId && <ChildSettings key={childId} profileId={childId} onDeleted={refresh} />}
      {tab === 'voice' && <RecordVoice />}
      {tab === 'backup' && <Backup onImported={refresh} />}
      {tab === 'credits' && <Credits />}
    </div>
  );
}
