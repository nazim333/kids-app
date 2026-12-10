import { useEffect } from 'preact/hooks';
import { go } from '../app';
import { speak } from '../audio/speech';
import { get } from '../data/db';

/** The friendly end of the day: a picture, a spoken goodbye, and a way back so the other child can play. */
export function SeeYouTomorrow({ profileId }: { profileId: string }) {
  useEffect(() => {
    let alive = true;
    get('settings', profileId)
      .then((s) => alive && void speak('Great work today! See you tomorrow!', 'en', { rate: s?.voiceRate ?? 0.9 }))
      .catch((err) => {
        console.error('Could not load settings', err);
        if (alive) void speak('Great work today! See you tomorrow!', 'en', { rate: 0.9 });
      });
    return () => { alive = false; };
  }, [profileId]);

  return (
    <div data-screen="tomorrow" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '32px', background: '#ffd6a5' }}>
      <div aria-hidden="true" style={{ fontSize: '160px' }}>{'\u{1F31F}\u{1F319}\u{1F634}'}</div>
      <div style={{ fontSize: '48px', fontWeight: 700, color: '#7f5539' }}>See you tomorrow!</div>
      <button data-who aria-label="Who is playing" onClick={() => go({ name: 'who' })}
        style={{ width: '120px', height: '120px', borderRadius: '50%', border: '6px solid #fff', background: '#ffb703', fontSize: '64px', cursor: 'pointer' }}>
        {'\u{1F44B}'}
      </button>
    </div>
  );
}