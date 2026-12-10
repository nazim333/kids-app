import { useState } from 'preact/hooks';
import { exportAll, importAll } from '../../data/backup';
import { today } from '../../logic/dates';
import { btn, dangerBtn, Message, primaryBtn, Section } from './parentUi';

const REASONS: Record<'not-our-file' | 'bad-version' | 'damaged', string> = {
  'not-our-file': 'That file is not a backup from this app. Nothing was changed.',
  'bad-version': 'That backup is from a newer or older version of the app and cannot be read. Nothing was changed.',
  damaged: 'That backup file is damaged and cannot be read. Nothing was changed.',
};

/** Export all data to a file, and import it back (replacing everything on this iPad). */
export function Backup({ onImported }: { onImported(): void }) {
  const [msg, setMsg] = useState<{ text: string; error?: boolean }>({ text: '' });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const doExport = async () => {
    setBusy(true);
    setMsg({ text: '' });
    try {
      const url = URL.createObjectURL(await exportAll());
      const a = document.createElement('a');
      a.href = url;
      a.download = `kids-app-backup-${today()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setMsg({ text: 'Backup file made. Keep it somewhere safe (for example in Files or iCloud Drive).' });
    } catch (err) {
      console.error('Could not export', err);
      setMsg({ text: 'Could not make the backup file. Please try again.', error: true });
    } finally {
      setBusy(false);
    }
  };

  const doImport = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await importAll(file);
      if (r.ok) {
        setMsg({ text: 'Backup restored.' });
        onImported();
      } else {
        setMsg({ text: REASONS[r.reason], error: true });
      }
    } catch (err) {
      console.error('Could not import', err);
      setMsg({ text: 'Could not restore the backup. Nothing was changed.', error: true });
    } finally {
      setFile(null);
      setBusy(false);
    }
  };

  return (
    <div data-backup>
      <Section title="Export">
        <p style={{ marginTop: 0 }}>Saves all profiles, progress, islands and your recordings into one file.</p>
        <button data-export disabled={busy} onClick={() => void doExport()} style={primaryBtn}>Export backup</button>
      </Section>
      <Section title="Import">
        <p style={{ marginTop: 0 }}>Restoring a backup replaces everything on this iPad with what is in the file.</p>
        <input data-import type="file" accept="application/json,.json" disabled={busy}
          onChange={(e) => {
            const input = e.target as HTMLInputElement;
            setFile(input.files?.[0] ?? null);
            setMsg({ text: '' });
            input.value = '';
          }} style={{ fontSize: '18px' }} />
        {file && (
          <div>
            <p>Replace everything on this iPad with “{file.name}”?</p>
            <button data-confirm-import disabled={busy} onClick={() => void doImport()} style={dangerBtn}>Yes, restore it</button>{' '}
            <button data-cancel-import onClick={() => setFile(null)} style={btn}>Cancel</button>
          </div>
        )}
      </Section>
      <div data-backup-message><Message attr="data-backup-text" text={msg.text} error={msg.error} /></div>
    </div>
  );
}
