import { useEffect, useState } from 'preact/hooks';
import { go, screen } from '../app';
import { defaultSettings, get, putMany } from '../data/db';
import type { Gender, IslandState, Lang, Profile } from '../data/types';
import { Avatar } from '../ui/Avatar';
import { resizePhoto } from '../ui/photo';

export function ProfileEdit() {
  const cur = screen.value;
  const editId = cur.name === 'profileEdit' ? cur.profileId : undefined;
  const [existing, setExisting] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(!!editId);
  const [loadFailed, setLoadFailed] = useState(false);
  const [name, setName] = useState('');
  const [firstLang, setFirstLang] = useState<Lang>('en');
  const [gender, setGender] = useState<Gender | undefined>(undefined);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!editId) return;
    let alive = true;
    setLoading(true);
    setLoadFailed(false);
    get('profiles', editId)
      .then((p) => {
        if (!alive) return;
        if (!p) { setLoadFailed(true); return; }
        setExisting(p);
        setName(p.name);
        setFirstLang(p.firstLang);
        setGender(p.gender);
        setPhoto(p.photo);
      })
      .catch((err) => {
        console.error('Could not load profile', err);
        if (alive) setLoadFailed(true);
      })
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [editId]);

  const onFile = async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    try {
      setPhoto(await resizePhoto(f));
      setMessage('');
    } catch (err) {
      console.error('Could not process photo', err);
      setMessage('That photo did not work. Please try another one.');
    }
  };

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed || saving || loading || loadFailed) return;
    setSaving(true);
    setMessage('');
    try {
      const id = existing?.id ?? crypto.randomUUID();
      const profile: Profile = {
        id, name: trimmed, photo, grade: 1, firstLang, createdAt: existing?.createdAt ?? Date.now(),
        ...(gender ? { gender } : {}),
      };
      const entries: { store: 'profiles' | 'settings' | 'island'; value: unknown }[] = [
        { store: 'profiles', value: profile },
      ];
      if (!existing) {
        const island: IslandState = { profileId: id, placed: [], inventory: [], stickers: [], activitiesDone: 0 };
        entries.push({ store: 'settings', value: defaultSettings(id) }, { store: 'island', value: island });
      }
      await putMany(entries);
      go({ name: 'who' });
    } catch (err) {
      console.error('Could not save profile', err);
      setMessage('Could not save. Please ask a grown-up.');
      setSaving(false);
    }
  };

  if (loadFailed) {
    return (
      <div data-screen="profileEdit" data-error style={{ padding: '24px', textAlign: 'center' }}>
        <h1 style={{ fontSize: '36px' }}>Something went wrong. Please ask a grown-up.</h1>
        <button onClick={() => go({ name: 'who' })} style={{ fontSize: '24px' }}>Back</button>
      </div>
    );
  }

  return (
    <div data-screen="profileEdit" style={{ padding: '24px', maxWidth: '520px', margin: '0 auto', textAlign: 'center' }}>
      <Avatar photo={photo} size={200} />
      <label style={{ display: 'block', margin: '16px 0', fontSize: '24px' }}>
        <span style={{ display: 'inline-block', padding: '16px 24px', background: '#ffb703', borderRadius: '16px' }}>
          Take or choose a photo
        </span>
        <input type="file" accept="image/*" onChange={onFile} style={{ display: 'none' }} />
      </label>
      <input
        type="text"
        placeholder="Name"
        value={name}
        onInput={(e) => setName((e.target as HTMLInputElement).value)}
        style={{ width: '100%', fontSize: '32px', padding: '12px', borderRadius: '12px', border: '3px solid #ccc' }}
      />
      <label style={{ display: 'block', margin: '16px 0', fontSize: '24px' }}>
        Learning that comes first{' '}
        <select
          value={firstLang}
          onChange={(e) => setFirstLang((e.target as HTMLSelectElement).value as Lang)}
          style={{ fontSize: '24px', minHeight: '60px' }}
        >
          <option value="en">English first</option>
          <option value="ar">Arabic first</option>
        </select>
        <span style={{ display: 'block', fontSize: '16px', color: '#555' }}>
          Puts this language&apos;s games first in today&apos;s plan and in each area, and is the language Listen and do and the
          memory word cards start in. The app itself still speaks English.
        </span>
      </label>
      <div role="group" aria-label="Boy or girl" style={{ display: 'flex', gap: '24px', justifyContent: 'center', margin: '16px 0' }}>
        {([['boy', '\u{1F466}', 'Boy'], ['girl', '\u{1F467}', 'Girl']] as const).map(([g, emoji, label]) => (
          <button key={g} type="button" data-gender={g} aria-label={label} aria-pressed={gender === g} onClick={() => setGender(g)}
            style={{
              width: '110px', height: '110px', fontSize: '64px', borderRadius: '24px', cursor: 'pointer',
              border: gender === g ? '8px solid #2a9d8f' : '4px solid #ccc', background: gender === g ? '#d8f3dc' : '#fff',
            }}>
            {emoji}
          </button>
        ))}
      </div>
      {message && <p data-message role="alert" style={{ fontSize: '24px', color: '#b00020' }}>{message}</p>}
      <div style={{ display: 'flex', gap: '16px', justifyContent: 'center' }}>
        <button data-cancel onClick={() => go({ name: 'who' })} style={{ fontSize: '24px' }}>Cancel</button>
        <button data-save disabled={saving || loading} onClick={save} style={{ fontSize: '24px', background: '#8ecae6' }}>
          Save
        </button>
      </div>
    </div>
  );
}
