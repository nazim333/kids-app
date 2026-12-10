import { useEffect, useState } from 'preact/hooks';
import { go, screen } from '../app';
import { defaultSettings, get, put } from '../data/db';
import type { IslandState, Lang, Profile } from '../data/types';
import { Avatar } from '../ui/Avatar';
import { resizePhoto } from '../ui/photo';

export function ProfileEdit() {
  const cur = screen.value;
  const editId = cur.name === 'profileEdit' ? cur.profileId : undefined;
  const [existing, setExisting] = useState<Profile | null>(null);
  const [name, setName] = useState('');
  const [firstLang, setFirstLang] = useState<Lang>('en');
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editId) return;
    get('profiles', editId).then((p) => {
      if (!p) return;
      setExisting(p);
      setName(p.name);
      setFirstLang(p.firstLang);
      setPhoto(p.photo);
    }).catch(() => {});
  }, [editId]);

  const onFile = async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) setPhoto(await resizePhoto(f));
  };

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    const id = existing?.id ?? crypto.randomUUID();
    const profile: Profile = {
      id, name: trimmed, photo, grade: 1, firstLang, createdAt: existing?.createdAt ?? Date.now(),
    };
    await put('profiles', profile);
    if (!existing) {
      await put('settings', defaultSettings(id));
      const island: IslandState = { profileId: id, placed: [], inventory: [], stickers: [], activitiesDone: 0 };
      await put('island', island);
    }
    go({ name: 'who' });
  };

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
        First language{' '}
        <select
          value={firstLang}
          onChange={(e) => setFirstLang((e.target as HTMLSelectElement).value as Lang)}
          style={{ fontSize: '24px', minHeight: '60px' }}
        >
          <option value="en">English</option>
          <option value="ar">Arabic</option>
        </select>
      </label>
      <div style={{ display: 'flex', gap: '16px', justifyContent: 'center' }}>
        <button onClick={() => go({ name: 'who' })} style={{ fontSize: '24px' }}>Cancel</button>
        <button data-save onClick={save} style={{ fontSize: '24px', background: '#8ecae6' }}>Save</button>
      </div>
    </div>
  );
}