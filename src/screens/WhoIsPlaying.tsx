import { useEffect, useState } from 'preact/hooks';
import { go } from '../app';
import { all } from '../data/db';
import type { Profile } from '../data/types';
import { unlockAudio } from '../audio/clips';
import { Avatar } from '../ui/Avatar';

export function WhoIsPlaying() {
  const [profiles, setProfiles] = useState<Profile[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    all('profiles')
      .then((p) => alive && setProfiles(p.sort((a, b) => a.createdAt - b.createdAt)))
      .catch((err) => {
        console.error('Could not load profiles', err);
        if (alive) setFailed(true);
      });
    return () => { alive = false; };
  }, [attempt]);

  if (failed) {
    return (
      <div data-screen="who" data-error style={{ padding: '24px', textAlign: 'center' }}>
        <h1 style={{ fontSize: '36px' }}>Something went wrong. Please ask a grown-up.</h1>
        <button data-retry onClick={() => setAttempt((n) => n + 1)} style={{ fontSize: '28px' }}>
          Try again
        </button>
      </div>
    );
  }
  if (profiles === null) return <div data-screen="who" />;

  const addChild = () => go({ name: 'profileEdit' });

  return (
    <div data-screen="who" onClick={() => void unlockAudio()} style={{ padding: '24px', textAlign: 'center' }}>
      <h1 style={{ fontSize: '44px', margin: '16px 0 32px' }}>Who is playing?</h1>
      <div style={{ display: 'flex', gap: '32px', justifyContent: 'center', flexWrap: 'wrap' }}>
        {profiles.map((p) => (
          <button
            key={p.id}
            data-profile={p.id}
            onClick={() => go({ name: 'island', profileId: p.id })}
            style={{
              width: '260px', padding: '20px', borderRadius: '32px', border: '6px solid #ffb703',
              background: '#fff', fontSize: '36px', fontWeight: 700, cursor: 'pointer',
            }}
          >
            <Avatar photo={p.photo} size={200} />
            <div>{p.name}</div>
          </button>
        ))}
        {profiles.length === 0 && (
          <button
            data-add-profile
            aria-label="Add a child"
            onClick={addChild}
            style={{
              width: '260px', height: '260px', borderRadius: '32px', border: '6px dashed #ffb703',
              background: '#fff', fontSize: '120px', cursor: 'pointer',
            }}
          >
            +
          </button>
        )}
      </div>
      <div style={{ position: 'fixed', right: '16px', bottom: '16px', display: 'flex', gap: '12px' }}>
        {profiles.length > 0 && (
          <button data-add-profile aria-label="Add a child" onClick={addChild} style={{ fontSize: '28px' }}>
            +
          </button>
        )}
        <button data-parent-button aria-label="Parents" onClick={() => go({ name: 'parent' })} style={{ fontSize: '28px' }}>
          Parents
        </button>
      </div>
    </div>
  );
}