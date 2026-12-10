import { useEffect, useRef, useState } from 'preact/hooks';
import { playClip } from '../../audio/clips';
import { record } from '../../audio/recorder';
import { stopAll } from '../../audio/stop';
import { CLIP_GROUP_NAMES, CLIP_IDS, type ClipGroup } from '../../content/clipIds';
import { all, del, put } from '../../data/db';
import { btn, dangerBtn, Message, primaryBtn } from './parentUi';

const GROUPS = Object.keys(CLIP_GROUP_NAMES) as ClipGroup[];

/** Stops a recording only to turn the microphone off; the audio is thrown away. */
function releaseMic(r: { stop(): Promise<Blob> } | null): void {
  r?.stop().catch((err) => console.error('Could not stop the recording', err));
}

/** Replace any sound clip with the parent's own recording (stored as an AudioOverride). */
export function RecordVoice() {
  const [overrides, setOverrides] = useState<Set<string> | null>(null);
  const [current, setCurrent] = useState(CLIP_IDS[0].id);
  const [recording, setRecording] = useState<{ stop(): Promise<Blob> } | null>(null);
  const [pending, setPending] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean }>({ text: '' });
  const listenUrl = useRef<string | null>(null);
  const listenAudio = useRef<HTMLAudioElement | null>(null);
  /** The live recording, so leaving the page can always turn the microphone off. */
  const recRef = useRef<{ stop(): Promise<Blob> } | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    let alive = true;
    mounted.current = true;
    all('audio')
      .then((rows) => alive && setOverrides(new Set(rows.map((r) => r.clipId))))
      .catch((err) => {
        console.error('Could not load recordings', err);
        if (alive) setMsg({ text: 'Could not load your recordings.', error: true });
      });
    return () => {
      alive = false;
      mounted.current = false;
      releaseMic(recRef.current);
      recRef.current = null;
      listenAudio.current?.pause();
      if (listenUrl.current) URL.revokeObjectURL(listenUrl.current);
    };
  }, []);

  const clip = CLIP_IDS.find((c) => c.id === current)!;
  const fail = (text: string, err: unknown) => {
    console.error(text, err);
    setMsg({ text, error: true });
  };

  const choose = (id: string) => {
    if (recording) return;
    setCurrent(id);
    setPending(null);
    setMsg({ text: '' });
  };

  const play = async () => {
    setMsg({ text: '' });
    try {
      await playClip(current);
    } catch (err) {
      fail('Could not play this sound (there may be no file for it yet). You can record it.', err);
    }
  };

  const start = async () => {
    setMsg({ text: '' });
    try {
      const r = await record();
      if (!mounted.current) {
        releaseMic(r); // the page was left while the microphone was starting
        return;
      }
      recRef.current = r;
      setRecording(r);
    } catch (err) {
      fail('Could not start recording. Please allow the microphone for this app.', err);
    }
  };

  const stop = async () => {
    const r = recording;
    recRef.current = null;
    setRecording(null);
    if (!r) return;
    try {
      setPending(await r.stop());
    } catch (err) {
      fail('The recording failed. Please try again.', err);
    }
  };

  const listen = async () => {
    if (!pending) return;
    stopAll();
    if (listenUrl.current) URL.revokeObjectURL(listenUrl.current);
    listenUrl.current = URL.createObjectURL(pending);
    listenAudio.current?.pause();
    listenAudio.current = new Audio(listenUrl.current);
    try {
      await listenAudio.current.play();
    } catch (err) {
      fail('Could not play the recording back.', err);
    }
  };

  const save = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await put('audio', { clipId: current, blob: pending });
      setOverrides(new Set([...(overrides ?? []), current]));
      setPending(null);
      setMsg({ text: 'Saved. The app now uses your voice for this sound.' });
    } catch (err) {
      fail('Could not save the recording. Please try again.', err);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await del('audio', current);
      const next = new Set(overrides);
      next.delete(current);
      setOverrides(next);
      setMsg({ text: 'Removed. The app uses the normal sound again.' });
    } catch (err) {
      fail('Could not remove the recording. Please try again.', err);
    } finally {
      setBusy(false);
    }
  };

  const mine = overrides?.has(current) ?? false;

  return (
    <div data-record-voice>
      <div style={{ position: 'sticky', top: 0, background: '#f1faee', padding: '12px', borderRadius: '12px', marginBottom: '16px', zIndex: 1 }}>
        <p data-current-clip style={{ fontSize: '26px', margin: '0 0 8px' }}>
          {clip.label} {mine && <small>(your voice)</small>}
        </p>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button data-play disabled={!!recording} onClick={() => void play()} style={btn}>Play current sound</button>
          {recording
            ? <button data-stop onClick={() => void stop()} style={dangerBtn}>Stop recording</button>
            : <button data-record disabled={busy} onClick={() => void start()} style={btn}>Record</button>}
          {pending && !recording && (
            <>
              <button data-listen onClick={() => void listen()} style={btn}>Listen back</button>
              <button data-save-recording disabled={busy} onClick={() => void save()} style={primaryBtn}>Save my recording</button>
            </>
          )}
          {mine && !recording && (
            <button data-remove-recording disabled={busy} onClick={() => void remove()} style={btn}>Remove my recording</button>
          )}
        </div>
        <div data-voice-message><Message attr="data-voice-text" text={msg.text} error={msg.error} /></div>
      </div>

      {GROUPS.map((g, i) => (
        <details key={g} open={i === 0} style={{ marginBottom: '12px' }}>
          <summary style={{ fontSize: '20px', minHeight: '44px' }}>{CLIP_GROUP_NAMES[g]}</summary>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {CLIP_IDS.filter((c) => c.group === g).map((c) => (
              <button key={c.id} data-clip={c.id} aria-pressed={c.id === current} disabled={!!recording} onClick={() => choose(c.id)}
                style={c.id === current ? primaryBtn : btn}>
                {c.label}{overrides?.has(c.id) ? ' ●' : ''}
              </button>
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}
