import { useEffect, useRef, useState } from 'preact/hooks';
import { CLIP_GROUP_NAMES, CLIP_IDS, type ClipGroup } from '../content/clipIds';

/**
 * Dev-only page (`/#/dev/clips`): plays every bundled clip file so a parent can listen to them all, tick the
 * ones that sound wrong (kept in localStorage) and then re-record those in the parent area. Not in the
 * production build (main.tsx only imports it when `import.meta.env.DEV`).
 */
const STORE_KEY = 'dev.clips.soundsWrong';

interface ReportClip { id: string; text: string; voice: string; seconds: number; flags: string[] }
// The build script's report (texts, voices and length flags), read at dev time only.
const reports = import.meta.glob('../../scripts/clips.report.json', { eager: true, import: 'default' });
const REPORT = new Map(
  ((Object.values(reports)[0] as { clips?: ReportClip[] } | undefined)?.clips ?? []).map((c) => [c.id, c]),
);

function loadTicked(): string[] {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const v: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch (err) {
    console.error('Could not read the ticked clips', err);
    return [];
  }
}

function saveTicked(ids: string[]) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(ids));
  } catch (err) {
    console.error('Could not save the ticked clips', err);
  }
}

export function DevClips() {
  const [ticked, setTicked] = useState<string[]>(loadTicked);
  const [playing, setPlaying] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const run = useRef(0);

  useEffect(() => () => audio.current?.pause(), []);

  const playOne = (id: string) => new Promise<void>((resolve, reject) => {
    audio.current?.pause();
    const a = new Audio(`/audio/clips/${id}.mp3`);
    audio.current = a;
    a.onended = () => resolve();
    a.onpause = () => resolve();
    a.onerror = () => reject(new Error(`Could not load /audio/clips/${id}.mp3`));
    a.play().catch(reject);
  });

  async function play(ids: string[]) {
    const me = ++run.current;
    setError(null);
    try {
      for (const id of ids) {
        if (run.current !== me) return;
        setPlaying(id);
        await playOne(id);
        await new Promise((r) => setTimeout(r, 250));
      }
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (run.current === me) setPlaying(null);
    }
  }

  function toggle(id: string) {
    const next = ticked.includes(id) ? ticked.filter((x) => x !== id) : [...ticked, id];
    setTicked(next);
    saveTicked(next);
  }

  const groups = Object.keys(CLIP_GROUP_NAMES) as ClipGroup[];
  return (
    <main style={{ padding: 16, fontFamily: 'system-ui, sans-serif', background: '#fff', minHeight: '100vh' }}>
      <h1 style={{ margin: '0 0 8px' }}>Clip check ({CLIP_IDS.length} clips)</h1>
      <p style={{ margin: '0 0 12px' }}>
        Play each clip and tick "sounds wrong" for any that are wrong. Re-record the ticked ones in the parent area
        (Record my voice).
      </p>
      <section style={{ position: 'sticky', top: 0, background: '#fff7e6', padding: 8, border: '1px solid #e0c080', zIndex: 1 }}>
        <strong>Sounds wrong ({ticked.length}):</strong>{' '}
        {ticked.length ? ticked.join(', ') : 'none yet'}
        {ticked.length > 0 && (
          <button type="button" style={{ marginLeft: 8 }} onClick={() => { setTicked([]); saveTicked([]); }}>Clear</button>
        )}
        {playing && <span style={{ marginLeft: 12 }}>Playing {playing}…</span>}
        {error && <div role="alert" style={{ color: '#b00020' }}>{error}</div>}
      </section>
      {groups.map((g) => {
        const clips = CLIP_IDS.filter((c) => c.group === g);
        return (
          <section key={g} data-group={g}>
            <h2>
              {CLIP_GROUP_NAMES[g]} ({clips.length}){' '}
              <button type="button" onClick={() => void play(clips.map((c) => c.id))}>Play all</button>{' '}
              <button type="button" onClick={() => { run.current++; audio.current?.pause(); }}>Stop</button>
            </h2>
            <table style={{ borderCollapse: 'collapse' }}>
              <tbody>
                {clips.map((c) => {
                  const r = REPORT.get(c.id);
                  const bad = ticked.includes(c.id);
                  return (
                    <tr key={c.id} data-clip={c.id} style={{ background: playing === c.id ? '#fff3b0' : bad ? '#ffe0e0' : undefined }}>
                      <td style={{ padding: 4 }}>
                        <button type="button" aria-label={`Play ${c.id}`} onClick={() => void play([c.id])}>▶</button>
                      </td>
                      <td style={{ padding: 4, fontSize: 22 }} dir="auto">{c.label}</td>
                      <td style={{ padding: 4, color: '#555' }}>
                        {c.id}
                        {r && <> · <span dir="auto">“{r.text}”</span> · {r.voice.replace(/Neural$/, '')} · {r.seconds.toFixed(2)} s</>}
                        {r?.flags.length ? <strong style={{ color: '#b45309' }}> · check: {r.flags.join('; ')}</strong> : null}
                      </td>
                      <td style={{ padding: 4 }}>
                        <label>
                          <input type="checkbox" checked={bad} onChange={() => toggle(c.id)} /> sounds wrong
                        </label>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}
    </main>
  );
}
