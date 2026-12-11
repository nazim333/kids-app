import { useEffect, useState } from 'preact/hooks';
import { go } from '../../app';
import { registry } from '../../activities/types';
import { voiceStatus } from '../../audio/speech';
import { AREAS } from '../../content/areas';
import { all, defaultSettings, deleteProfileData, get, put, putMany, type StoreName } from '../../data/db';
import { AREA_IDS, type ChildSettings as Settings, type Lang, type Profile, type SkillState } from '../../data/types';
import { today } from '../../logic/dates';
import { btn, dangerBtn, Message, primaryBtn, Section } from './parentUi';

/** Skills the later games use; listed even before any game is registered or played. */
const KNOWN_SKILLS = ['arabic.letters', 'memory.sequence', 'memory.pairs', 'memory.missing', 'focus.stopgo', 'multistep.listen'];
const DEFAULT_MAX_LEVEL = 10;
const EXTRA_CHOICES = [5, 15, 30];
const RATES = [
  { value: 0.6, name: 'Very slow' }, { value: 0.7, name: 'Slow' }, { value: 0.8, name: 'A bit slow' },
  { value: 0.9, name: 'Normal' }, { value: 1, name: 'Fast' },
];
const VOICE_NAMES: Record<Lang, string> = { ar: 'Arabic', en: 'British English' };

/** Parent-friendly names of the skills the games use (the game's title where it has one). */
const SKILL_NAMES: Record<string, string> = {
  'arabic.letters': 'Arabic letters', 'arabic.forms': 'Arabic letter shapes', 'arabic.harakat': 'Arabic letter sounds',
  'write.arabic': 'Trace Arabic letters', 'write.latin': 'Trace English letters', 'write.digits': 'Trace numbers',
  'memory.sequence': 'Remember the order', 'memory.pairs': 'Memory pairs', 'memory.missing': "What's missing?",
  'focus.stopgo': 'Stop and go', 'multistep.listen': 'Listen and do',
};
const skillName = (skillId: string) =>
  SKILL_NAMES[skillId] ?? Object.values(registry).find((d) => d.skillId === skillId)?.titleClip.text ?? skillId;

const maxLevel = (skillId: string) =>
  Object.values(registry).find((d) => d.skillId === skillId)?.maxLevel ?? DEFAULT_MAX_LEVEL;

interface Loaded { settings: Settings; profile: Profile; skills: SkillState[]; skillIds: string[] }

async function load(profileId: string): Promise<Loaded> {
  const [settings, profile, allSkills] = await Promise.all([
    get('settings', profileId), get('profiles', profileId), all('skills'),
  ]);
  if (!profile) throw new Error(`No profile ${profileId}`);
  const s = settings ?? defaultSettings(profileId);
  const skills = allSkills.filter((x) => x.profileId === profileId);
  // A placement's skill only records that the placement ran: it has no level to set.
  const placementSkills = new Set(Object.values(registry).filter((d) => d.placement).map((d) => d.skillId));
  const skillIds = [...new Set([
    ...KNOWN_SKILLS, ...Object.values(registry).map((d) => d.skillId), ...skills.map((x) => x.skillId), ...Object.keys(s.startLevels),
  ])].filter((id) => !placementSkills.has(id)).sort();
  return { settings: s, profile, skills, skillIds };
}

export function ChildSettings({ profileId, onDeleted }: { profileId: string; onDeleted(): void }) {
  const [data, setData] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [limitText, setLimitText] = useState('');
  const [firstLang, setFirstLang] = useState<Lang>('en');
  const [levels, setLevels] = useState<Record<string, string>>({});
  const [voices, setVoices] = useState<{ en: boolean; ar: boolean } | null>(null);
  const [voiceError, setVoiceError] = useState('');
  const [msg, setMsg] = useState<{ text: string; error?: boolean }>({ text: '' });
  const [busy, setBusy] = useState(false);
  const [confirmStep, setConfirmStep] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoadError('');
    load(profileId)
      .then((d) => {
        if (!alive) return;
        setData(d);
        setDraft(d.settings);
        setLimitText(String(d.settings.dailyLimitMin));
        setFirstLang(d.profile.firstLang);
        setLevels(Object.fromEntries(d.skillIds.map((id) => [id, String(
          d.skills.find((x) => x.skillId === id)?.level ?? d.settings.startLevels[id] ?? 1,
        )])));
      })
      .catch((err) => {
        console.error('Could not load settings', err);
        if (alive) setLoadError('Could not load this child’s settings.');
      });
    voiceStatus()
      .then((v) => alive && setVoices(v))
      .catch((err) => {
        console.error('Could not check voices', err);
        if (alive) setVoiceError('Could not check which voices are installed.');
      });
    return () => { alive = false; };
  }, [profileId, attempt]);

  if (loadError) {
    return (
      <div data-settings>
        <Message attr="data-settings-error" text={loadError} error />
        <button data-retry onClick={() => setAttempt((n) => n + 1)} style={btn}>Try again</button>
      </div>
    );
  }
  if (!data || !draft) return <p data-settings>Loading…</p>;
  const name = data.profile.name;

  const save = async () => {
    const limitMin = Number(limitText);
    if (!Number.isInteger(limitMin) || limitMin < 5 || limitMin > 240) {
      setMsg({ text: 'The daily limit must be a whole number of minutes from 5 to 240.', error: true });
      return;
    }
    const startLevels: Settings['startLevels'] = { ...draft.startLevels };
    const writes: { store: StoreName; value: unknown }[] = [];
    const skills = [...data.skills];
    for (const id of data.skillIds) {
      const lv = Number(levels[id]);
      if (!Number.isInteger(lv) || lv < 1 || lv > maxLevel(id)) {
        setMsg({ text: `The level for ${skillName(id)} must be from 1 to ${maxLevel(id)}.`, error: true });
        return;
      }
      const saved = data.skills.find((x) => x.skillId === id);
      if (saved) {
        // Already playing: move the current level (and start fresh streaks).
        if (saved.level !== lv) {
          const moved: SkillState = { ...saved, level: lv, upStreak: 0, downStreak: 0 };
          writes.push({ store: 'skills', value: moved });
          skills[skills.indexOf(saved)] = moved;
        }
      } else if (lv !== 1 || startLevels[id] !== undefined) {
        startLevels[id] = lv;
      }
    }
    const settings: Settings = { ...draft, dailyLimitMin: limitMin, startLevels };
    writes.push({ store: 'settings', value: settings });
    if (firstLang !== data.profile.firstLang) writes.push({ store: 'profiles', value: { ...data.profile, firstLang } });
    setBusy(true);
    try {
      await putMany(writes);
      // Keep what was just saved (skills too), so the next save compares with it, not with the old rows.
      setData({ ...data, settings, skills, profile: { ...data.profile, firstLang } });
      setMsg({ text: 'Saved.' });
    } catch (err) {
      console.error('Could not save settings', err);
      setMsg({ text: 'Could not save the settings. Please try again.', error: true });
    } finally {
      setBusy(false);
    }
  };

  const grantExtra = async (min: number) => {
    setBusy(true);
    try {
      const date = today();
      const usage = (await get('usage', [profileId, date])) ?? { profileId, date, secondsUsed: 0, extraMin: 0 };
      await put('usage', { ...usage, extraMin: usage.extraMin + min });
      setMsg({ text: `Added ${min} extra minutes for ${name} today.` });
    } catch (err) {
      console.error('Could not add extra time', err);
      setMsg({ text: 'Could not add the extra time. Please try again.', error: true });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await deleteProfileData(profileId); // removes the profile row and all of the child's data
      onDeleted();
    } catch (err) {
      console.error('Could not delete profile', err);
      setMsg({ text: 'Could not delete the profile. Nothing was removed.', error: true });
      setConfirmStep(0);
      setBusy(false);
    }
  };

  const missing = voices ? (['ar', 'en'] as Lang[]).filter((l) => !voices[l]) : [];

  return (
    <div data-settings>
      {missing.map((l) => (
        <p key={l} data-voice-warning={l} role="alert"
          style={{ padding: '12px', background: '#fff3bf', border: '2px solid #f08c00', borderRadius: '10px' }}>
          The {VOICE_NAMES[l]} voice is not installed on this iPad, so {VOICE_NAMES[l]} words cannot be spoken.
          To add it: Settings → Accessibility → Spoken Content → Voices → {l === 'ar' ? 'Arabic' : 'English → British'}, then download a voice.
        </p>
      ))}
      <Message attr="data-voice-error" text={voiceError} error />

      <Section title={`Time for ${name}`}>
        <label>
          Daily limit (minutes){' '}
          <input data-daily-limit type="number" min={5} max={240} value={limitText}
            onInput={(e) => setLimitText((e.target as HTMLInputElement).value)} style={{ fontSize: '20px', width: '100px' }} />
        </label>
        <p>Extra time today:</p>
        <div style={{ display: 'flex', gap: '8px' }}>
          {EXTRA_CHOICES.map((m) => (
            <button key={m} data-extra={m} disabled={busy} onClick={() => void grantExtra(m)} style={btn}>+{m} min</button>
          ))}
        </div>
      </Section>

      <Section title="Learning areas">
        {AREA_IDS.map((a) => (
          <label key={a} style={{ display: 'block', margin: '6px 0' }}>
            <input data-area={a} type="checkbox" checked={draft.areasEnabled[a]} style={{ width: '24px', height: '24px' }}
              onChange={(e) => setDraft({ ...draft, areasEnabled: { ...draft.areasEnabled, [a]: (e.target as HTMLInputElement).checked } })} />
            {' '}{AREAS[a].name}
          </label>
        ))}
      </Section>

      <Section title="Language and sound">
        <label style={{ display: 'block', margin: '6px 0' }}>
          Learning that comes first{' '}
          <select data-first-lang value={firstLang} onChange={(e) => setFirstLang((e.target as HTMLSelectElement).value as Lang)}
            style={{ fontSize: '20px', minHeight: '44px' }}>
            <option value="en">English first</option>
            <option value="ar">Arabic first</option>
          </select>
        </label>
        <p data-first-lang-hint style={{ margin: '0 0 8px', fontSize: '16px', color: '#555' }}>
          Arabic first puts the Arabic games (letters, sounds, Arabic tracing) before the English ones in today&apos;s
          plan and in each area, and starts Listen and do and Memory pairs&apos; word cards in Arabic (the child can
          switch Listen and do back). Menus, praise and instructions stay in English either way.
        </p>
        <label style={{ display: 'block', margin: '6px 0' }}>
          Voice speed{' '}
          <select data-voice-rate value={String(draft.voiceRate)}
            onChange={(e) => setDraft({ ...draft, voiceRate: Number((e.target as HTMLSelectElement).value) })}
            style={{ fontSize: '20px', minHeight: '44px' }}>
            {RATES.map((r) => <option key={r.value} value={String(r.value)}>{r.name}</option>)}
          </select>
        </label>
        {/* Stage 1 has no music, so its on/off switch is hidden; `music` stays in the settings data for later. */}
      </Section>

      <Section title="Levels">
        <p style={{ marginTop: 0 }}>The level a game starts at (or is at now, once played). Games still move it up and down on their own.</p>
        {data.skillIds.map((id) => (
          <label key={id} style={{ display: 'block', margin: '6px 0' }}>
            {skillName(id)}{' '}
            <input data-start-level={id} type="number" min={1} max={maxLevel(id)} value={levels[id]}
              onInput={(e) => setLevels({ ...levels, [id]: (e.target as HTMLInputElement).value })}
              style={{ fontSize: '20px', width: '80px' }} />
          </label>
        ))}
      </Section>

      <div style={{ display: 'flex', gap: '12px', marginBottom: '8px' }}>
        <button data-save-settings disabled={busy} onClick={() => void save()} style={primaryBtn}>Save settings</button>
      </div>
      <div data-settings-message aria-live="polite">
        <Message attr="data-settings-text" text={msg.text} error={msg.error} />
      </div>

      <Section title="Profile">
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <button data-edit-profile onClick={() => go({ name: 'profileEdit', profileId })} style={btn}>Edit name and photo</button>
          {confirmStep === 0 && (
            <button data-delete-profile onClick={() => setConfirmStep(1)} style={dangerBtn}>Delete profile</button>
          )}
        </div>
        {confirmStep === 1 && (
          <div data-delete-confirm>
            <p>Delete {name}’s profile, progress and island?</p>
            <button data-confirm-delete="1" onClick={() => setConfirmStep(2)} style={dangerBtn}>Yes, delete {name}</button>{' '}
            <button data-cancel-delete onClick={() => setConfirmStep(0)} style={btn}>Cancel</button>
          </div>
        )}
        {confirmStep === 2 && (
          <div data-delete-confirm>
            <p><strong>This cannot be undone</strong> (unless you have a backup). Really delete {name}?</p>
            <button data-confirm-delete="2" disabled={busy} onClick={() => void remove()} style={dangerBtn}>Delete for ever</button>{' '}
            <button data-cancel-delete onClick={() => setConfirmStep(0)} style={btn}>Cancel</button>
          </div>
        )}
      </Section>
    </div>
  );
}
