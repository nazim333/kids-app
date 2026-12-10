# Stage 1 (Foundation) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An offline iPad PWA with child profiles, the growing island, the parent area, smart review, Today's plan, and the first game engines (Arabic letters, finger tracing, memory and focus, multi-step Listen and do), ready to install on the family iPad.

**Architecture:** A static single-page app (no server). Preact components render screens, plain TypeScript modules hold all logic (adaptive difficulty, spaced repetition, rewards, time limit) as pure functions so they can be unit-tested. IndexedDB (through `idb`) stores everything on the iPad. A Workbox service worker (through `vite-plugin-pwa`) precaches every file, including audio, fonts and images, so the app runs offline after the first load.

**Tech Stack:** Node 22 LTS, Vite 6, Preact 10 + `@preact/signals`, TypeScript 5 (strict), `idb` 8, `vite-plugin-pwa` 0.21, Vitest 3 + `happy-dom` + `fake-indexeddb` + `@testing-library/preact`, Playwright (WebKit, iPad viewport) for smoke tests.

**Spec:** `docs/2026-12-10-kids-learning-app-design.md`

## Global Constraints

- Works fully offline after first load. No network calls at runtime, no analytics, no ads, no accounts.
- Target: Safari on iPad (iPadOS 17+), installed with "Add to Home Screen". Landscape and portrait.
- Finger only: every tap target ≥ 60 CSS px. Tracing tolerant of finger width.
- No reading needed by the child: every child-facing control is an icon/picture plus spoken audio.
- **The app's language is English** (the children are English speakers). All menus, spoken instructions, hints and praise are English. **Arabic is a subject being learned:** Arabic lessons give instructions in English while teaching Arabic letters, sounds and words; from level 3 of each Arabic skill, a few simple Arabic phrases (أحسنت، اِسمع، اِلمس) are mixed in, always followed by the English. Bilingual games (pairs, Listen and do) default to English, with a switch to Arabic.
- Arabic: fusha, full harakat at beginner levels, RTL layout for Arabic text blocks (the surrounding UI stays left-to-right).
- **Project folder:** `F:\kids app` (outside Google Drive). In this plan `app/` means `F:\kids app\`.
- Digits: Western only (1 2 3), also inside Arabic activities.
- English voice: British (`en-GB`). Arabic voice: `ar-*` (prefer `ar-SA`).
- Isolated letter sounds and syllables come from audio clips, never from the speech synthesizer. Words and sentences may use the speech synthesizer.
- Every clip can be overridden by a parent recording.
- Wrong answers: gentle hint + retry. No harsh "wrong" sound. No visible comparison between the two children.
- No addictive mechanics: no random loot, no punishing streaks. Rewards are deterministic.
- Original content only: no AlifBee or Peppa Pig assets. Every outside asset (clip, font) is listed with its licence in `src/content/credits.ts`.
- Pictures: Apple emoji (system font) and original inline SVG. Faces are allowed. Music allowed, with a parent mute switch.
- Defaults: daily limit 30 min, warning 2 min before the end, move break every 4 activities, adaptive level up after 3 correct in a row and down after 2 wrong in a row, review intervals 1/3/7/30 days.

## Review Focus

1. **Speech voices missing or late on iPad** (`speechSynthesis.getVoices()` is empty at first, or no Arabic voice installed): the app must still work, fall back to clips where they exist, and tell the parent in Settings which voice is missing. Test in Task 4.
2. **Time running out mid-activity or the app put in the background:** time must only count while the app is visible, and the child always gets to finish the current activity. Test in Task 7.
3. **Large camera photos (12 MP HEIC/JPEG) as profile pictures:** must be downscaled to 256×256 before saving, or storage fills and the start screen gets slow. Test in Task 3.
4. **Restoring a backup from the wrong app or a damaged file:** import must refuse it and leave existing data untouched. Test in Task 2.
5. **The date changing (midnight, or the iPad clock moving):** daily usage resets by local calendar date and review items due "today" are those with `due <= today`. Test in Tasks 5 and 7.

---

## Prerequisites (done by the parent, once)

- Node.js installed (v26 confirmed). **Git for Windows** must be installed.
- Code lives in `F:\kids app`. Copy `docs/` there too so the spec and plan travel with the code.

## File Structure

```
app/
  index.html                      iPad meta tags, root div
  vite.config.ts                  Vite + Preact + PWA (precache all assets)
  public/
    icons/                        app icons 180/192/512
    fonts/                        Noto Naskh Arabic (OFL), Andika (OFL, child-friendly Latin)
    audio/clips/                  letter sounds and syllables (.mp3)
  scripts/
    build-clips.mjs               downloads/creates clips from clips.manifest.json, writes credits
    clips.manifest.json           clip id -> source (url+licence | tts text+voice)
  src/
    main.tsx, app.tsx             bootstrap, router (screen signal)
    data/
      db.ts                       IndexedDB schema + typed accessors
      types.ts                    all stored record types
      backup.ts                   export/import
    logic/
      adaptive.ts                 level up/down
      review.ts                   spaced repetition (Leitner boxes)
      rewards.ts                  pieces, stickers, plan bonus
      timeLimit.ts                daily usage and warning state
      session.ts                  activity sequence: warm-up, plan, move breaks
      dates.ts                    local-date helpers
    audio/
      speech.ts                   speechSynthesis wrapper with voice choice
      clips.ts                    clip playback with parent override
      recorder.ts                 MediaRecorder wrapper
    content/
      arabicLetters.ts            28 letters, forms, sample words
      pieces.ts                   island pieces catalog
      stickers.ts                 sticker catalog
      listenDo.ts                 multi-step instruction templates
      credits.ts                  generated licence list
      strokes/                    tracing paths (arabic.ts, latin.ts, digits.ts)
    activities/
      types.ts                    Activity interface + registry
      ArabicLetterLesson.tsx
      LetterFormsMatch.tsx
      Tracing.tsx, tracingScore.ts
      Sequence.tsx  Pairs.tsx  WhatsMissing.tsx  ListenDo.tsx  StopGo.tsx
      MoveBreak.tsx
    screens/
      WhoIsPlaying.tsx  ProfileEdit.tsx  Island.tsx  AreaPicker.tsx
      TodaysPlan.tsx  ActivityHost.tsx  SeeYouTomorrow.tsx
      parent/ ParentLock.tsx  ParentHome.tsx  Progress.tsx  ChildSettings.tsx
              RecordVoice.tsx  Backup.tsx  Credits.tsx
    ui/                           BigButton, SpeakButton, Timer (sand), Celebrate
    styles.css
  tests/                          mirrors src/ (*.test.ts / *.test.tsx)
  e2e/smoke.spec.ts               Playwright WebKit iPad
```

---

### Task 1: Project setup, offline shell and installability

**Files:**
- Create: `app/package.json`, `app/vite.config.ts`, `app/tsconfig.json`, `app/index.html`, `app/src/main.tsx`, `app/src/app.tsx`, `app/src/styles.css`, `app/public/icons/*`, `app/.gitignore`, `app/vitest.config.ts`, `app/e2e/smoke.spec.ts`, `app/playwright.config.ts`
- Test: `app/tests/app.test.tsx`

**Interfaces:**
- Produces: `screen` signal in `src/app.tsx`: `type Screen = { name: 'who' } | { name: 'island', profileId: string } | { name: 'area', profileId: string } | { name: 'activity', profileId: string, activityId: string } | { name: 'plan', profileId: string } | { name: 'tomorrow', profileId: string } | { name: 'parent' } | { name: 'profileEdit', profileId?: string }` and `go(s: Screen): void`.

- [ ] **Step 1:** `git init` in `app/`; scaffold Vite Preact TS; add deps listed in Tech Stack. `.gitignore` covers `node_modules`, `dist`, `test-results`.
- [ ] **Step 2: Write the failing test** `app renders the who-is-playing screen first`: render `<App/>`, assert an element with `data-screen="who"` exists.
- [ ] **Step 3:** Run `npx vitest run tests/app.test.tsx` → FAIL.
- [ ] **Step 4:** Implement `App` with the `screen` signal and `go()`; each screen is a placeholder `<div data-screen=...>`.
- [ ] **Step 5:** Configure `vite-plugin-pwa`: `registerType: 'autoUpdate'`, manifest (`name: "Learn & Play"`, `display: 'standalone'`, `orientation: 'any'`, icons), workbox `globPatterns: ['**/*.{js,css,html,svg,png,woff2,mp3,json}']`, `maximumFileSizeToCacheInBytes: 10_000_000`. `index.html`: `apple-mobile-web-app-capable`, `apple-touch-icon`, `viewport` with `viewport-fit=cover, user-scalable=no`. CSS: `touch-action: manipulation`, `-webkit-user-select: none`, safe-area padding.
- [ ] **Step 6:** Playwright smoke test `e2e/smoke.spec.ts` (WebKit, iPad Pro 11 device): open preview build, see `data-screen="who"`, then `context.setOffline(true)`, reload, still see `data-screen="who"`.
- [ ] **Step 7:** Run `npx vitest run` and `npm run build && npx playwright test` → PASS.
- [ ] **Step 8:** Commit `feat: offline PWA shell`.

### Task 2: Storage and backup

**Files:**
- Create: `app/src/data/types.ts`, `app/src/data/db.ts`, `app/src/data/backup.ts`
- Test: `app/tests/data/db.test.ts`, `app/tests/data/backup.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  - `type Lang = 'en' | 'ar'`; `type AreaId = 'arabic' | 'english' | 'math' | 'logic' | 'memory' | 'write' | 'color' | 'quran' | 'discover' | 'stories'`
  - `Profile { id: string; name: string; photo: Blob | null; grade: 1; firstLang: Lang; createdAt: number }`
  - `ChildSettings { profileId: string; dailyLimitMin: number /*30*/; areasEnabled: Record<AreaId, boolean>; voiceRate: number /*0.9*/; music: boolean /*true*/; startLevels: Partial<Record<string, number>> }`
  - `SkillState { profileId: string; skillId: string; level: number; upStreak: number; downStreak: number }`
  - `ReviewItem { profileId: string; itemId: string; box: 0|1|2|3|4; due: string /*YYYY-MM-DD*/ }`
  - `ActivityLog { id: string; profileId: string; activityId: string; area: AreaId; skillId: string; startedAt: number; durationSec: number; correct: number; total: number; level: number }`
  - `IslandState { profileId: string; placed: { pieceId: string; x: number; y: number }[]; inventory: string[]; stickers: string[]; activitiesDone: number }`
  - `UsageDay { profileId: string; date: string; secondsUsed: number; extraMin: number }`
  - `DayPlan { profileId: string; date: string; activityIds: string[]; doneIds: string[]; bonusGiven: boolean }`
  - `AudioOverride { clipId: string; blob: Blob }`
- Produces (`db.ts`): `openDb(): Promise<IDBPDatabase<KidsDb>>` (DB name `kids-app`, version 1, stores keyed: `profiles` by `id`; `settings`, `island` by `profileId`; `skills` by `[profileId, skillId]`; `reviews` by `[profileId, itemId]` with index `byDue` on `[profileId, due]`; `logs` by `id` with index `byProfile`; `usage` by `[profileId, date]`; `plans` by `[profileId, date]`; `audio` by `clipId`). Typed helpers: `get<S>(store, key)`, `put<S>(store, value)`, `del(store, key)`, `all<S>(store)`, `deleteProfileData(profileId): Promise<void>`, `defaultSettings(profileId): ChildSettings`.
- Produces (`backup.ts`): `exportAll(): Promise<Blob>` (JSON, Blobs as base64 data URLs, `{ app: 'kids-app', version: 1, exportedAt, stores: {...} }`), `importAll(file: Blob): Promise<{ ok: true } | { ok: false; reason: 'not-our-file' | 'bad-version' | 'damaged' }>`.

- [ ] **Step 1: Write failing tests** (use `fake-indexeddb/auto`):
  - `put then get returns the profile`
  - `deleteProfileData removes rows from every store for that profile only`
  - `defaultSettings gives 30 min, all areas on, rate 0.9, music on`
  - `export then import into an empty db restores profiles including photo bytes`
  - `import refuses a JSON without app:"kids-app" and leaves data untouched` (Review Focus 4)
  - `import refuses truncated JSON with reason "damaged" and leaves data untouched`
- [ ] **Step 2:** Run `npx vitest run tests/data` → FAIL.
- [ ] **Step 3:** Implement. Import validates the whole file before clearing anything, then writes all stores in one transaction.
- [ ] **Step 4:** Run → PASS. **Step 5:** Commit `feat: storage and backup`.

### Task 3: Profiles (who's playing, create/edit with photo)

**Files:**
- Create: `app/src/screens/WhoIsPlaying.tsx`, `app/src/screens/ProfileEdit.tsx`, `app/src/ui/photo.ts`
- Test: `app/tests/ui/photo.test.ts`, `app/tests/screens/profiles.test.tsx`

**Interfaces:**
- Consumes: `db.ts` helpers, `go()`.
- Produces: `resizePhoto(file: Blob, size = 256): Promise<Blob>` (centre-crop square, JPEG quality 0.85, uses `createImageBitmap` + `OffscreenCanvas` with `<canvas>` fallback).

- [ ] **Step 1: Failing tests:**
  - `resizePhoto returns a 256x256 jpeg for a 4000x3000 input` (mock canvas in happy-dom; assert drawImage called with crop 3000×3000 at x=500) (Review Focus 3)
  - `who screen shows one card per profile with its photo and name, and a parent button`
  - `tapping a card goes to the island of that profile`
  - `profile edit saves name, firstLang and resized photo, then returns to who screen`
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Photo input: `<input type="file" accept="image/*">` (iPad offers camera or library). With no profiles, the who screen shows only a big "+" that goes through the parent lock (Task 8) to ProfileEdit. Creating a profile also writes `defaultSettings` and an empty `IslandState`.
- [ ] **Step 4:** Run → PASS. **Step 5:** Commit `feat: child profiles with photo`.

### Task 4: Speech, clips and recording

**Files:**
- Create: `app/src/audio/speech.ts`, `app/src/audio/clips.ts`, `app/src/audio/recorder.ts`, `app/src/ui/SpeakButton.tsx`
- Test: `app/tests/audio/speech.test.ts`, `app/tests/audio/clips.test.ts`

**Interfaces:**
- Produces:
  - `pickVoice(voices: SpeechSynthesisVoice[], lang: Lang): SpeechSynthesisVoice | null` — en: prefer `lang === 'en-GB'` (Siri/"Daniel"/"Serena" ordering not required), else any `en-*`; ar: prefer `ar-SA`, else any `ar-*`.
  - `speak(text: string, lang: Lang, opts?: { rate?: number }): Promise<void>` — resolves on `end`; waits up to 2 s for `voiceschanged` if voices are empty; resolves immediately (no throw) if no voice.
  - `voiceStatus(): Promise<{ en: boolean; ar: boolean }>` for the parent Settings warning.
  - `playClip(clipId: string): Promise<void>` — uses `AudioOverride` from IndexedDB if present, else `/audio/clips/<clipId>.mp3`; one shared `HTMLAudioElement`, stops any current sound first.
  - `say(item: { clipId?: string; text?: string; lang: Lang }): Promise<void>` — clip if `clipId`, else `speak`.
  - `record(): Promise<{ stop(): Promise<Blob> }>` via `MediaRecorder` (`audio/mp4` on Safari).
- [ ] **Step 1: Failing tests:**
  - `pickVoice prefers en-GB over en-US`
  - `pickVoice returns null when no Arabic voice exists`
  - `speak resolves without throwing when no voices ever load` (Review Focus 1)
  - `playClip uses the parent override blob when one is stored`
  - `say uses the clip, not speech, when clipId is given`
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. iOS needs a user gesture before the first sound: `unlockAudio()` is called from the first tap on the who screen. **Step 4:** Run → PASS. **Step 5:** Commit `feat: speech and audio clips`.

### Task 5: Core logic — adaptive difficulty, smart review, dates

**Files:**
- Create: `app/src/logic/dates.ts`, `app/src/logic/adaptive.ts`, `app/src/logic/review.ts`
- Test: `app/tests/logic/adaptive.test.ts`, `app/tests/logic/review.test.ts`, `app/tests/logic/dates.test.ts`

**Interfaces:**
- Produces:
  - `today(now = new Date()): string` (local `YYYY-MM-DD`), `addDays(date: string, n: number): string`
  - `nextSkill(s: SkillState, correct: boolean, maxLevel: number): SkillState` — up after 3 correct in a row, down after 2 wrong in a row, clamp to 1..maxLevel, streaks reset on level change and on the opposite result.
  - `INTERVALS = [1, 3, 7, 30]`
  - `scheduleReview(item: ReviewItem | undefined, profileId: string, itemId: string, correct: boolean, on: string): ReviewItem` — new item → box 0, due +1 day. Correct → box+1 (max 4), due + INTERVALS[min(box,3)]. Wrong → box 0, due +1 day.
  - `dueItems(items: ReviewItem[], on: string, limit: number): ReviewItem[]` — `due <= on`, lowest box first, then oldest due.
- [ ] **Step 1: Failing tests:**
  - `level goes up after exactly 3 correct in a row`, `goes down after 2 wrong in a row`, `never below 1 or above max`, `a wrong answer resets the up streak`
  - `new review item is due tomorrow`, `correct answers walk the intervals 1,3,7,30`, `wrong answer sends the item back to tomorrow`
  - `dueItems includes items overdue from past days and excludes tomorrow` (Review Focus 5)
  - `today uses local date at 23:59 and 00:01` (Review Focus 5)
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit `feat: adaptive levels and spaced review`.

### Task 6: Activity framework, session flow, rewards and island

**Files:**
- Create: `app/src/activities/types.ts`, `app/src/logic/session.ts`, `app/src/logic/rewards.ts`, `app/src/content/pieces.ts`, `app/src/content/stickers.ts`, `app/src/screens/Island.tsx`, `app/src/screens/AreaPicker.tsx`, `app/src/screens/TodaysPlan.tsx`, `app/src/screens/ActivityHost.tsx`, `app/src/activities/MoveBreak.tsx`, `app/src/ui/Celebrate.tsx`
- Test: `app/tests/logic/session.test.ts`, `app/tests/logic/rewards.test.ts`, `app/tests/screens/island.test.tsx`, `app/tests/screens/activityHost.test.tsx`

**Interfaces:**
- Produces (`activities/types.ts`):
  ```ts
  interface ActivityProps { profileId: string; level: number; lang: Lang; reviewItemIds?: string[]; onDone(r: ActivityResult): void }
  interface ActivityResult { correct: number; total: number; itemResults: { itemId: string; correct: boolean }[] }
  interface ActivityDef { id: string; area: AreaId; skillId: string; maxLevel: number; icon: string; titleClip: { clipId?: string; text: string; lang: Lang }; component: FunctionComponent<ActivityProps> }
  const registry: Record<string, ActivityDef>; function register(def: ActivityDef): void
  ```
- Produces (`session.ts`): `completeActivity(profileId: string, def: ActivityDef, r: ActivityResult, startedAt: number, now: number): Promise<{ newPieceChoices: string[]; stickers: string[]; planBonus: boolean }>` — writes ActivityLog, updates SkillState per result (`correct/total >= 0.8` counts as correct for `nextSkill`), updates review items for each `itemResults` entry, increments `activitiesDone`, calls rewards. `needsMoveBreak(activitiesThisSession: number): boolean` (true every 4th). `warmUpItems(profileId, on): Promise<ReviewItem[]>` (up to 3 due items).
- Produces (`rewards.ts`): `pieceChoices(island: IslandState, catalog: Piece[]): string[]` — 3 pieces from the lowest unlocked tier not yet owned, in catalog order (deterministic). `stickersEarned(before: IslandState, after: IslandState, event: { masteredItemId?: string }): string[]` — a sticker every 5th activity and when an item reaches box 4. `planBonus(plan: DayPlan): boolean` — all 3 done and not yet given.
- Produces (`pieces.ts`): `Piece { id: string; emoji: string; tier: number; label: { en: string; ar: string } }` — at least 60 pieces over 5 tiers (plants, animals, houses, buildings incl. mosque and school, boats and landmarks incl. Algerian ones such as the Maqam Echahid as an original SVG).
- [ ] **Step 1: Failing tests:**
  - `completeActivity logs, levels up after 3 good results, and returns 3 piece choices`
  - `pieceChoices never offers a piece already owned and is the same for the same state`
  - `a sticker is earned on the 5th, 10th activity`
  - `planBonus is true once when all 3 plan activities are done`
  - `needsMoveBreak is true after the 4th and 8th activity only`
  - `island shows placed pieces at their x,y and saves a dragged piece position` (pointer events)
  - `activity host shows the warm-up first when review items are due, then the chosen activity, then the celebration with piece choices`
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Island: full-screen SVG sea + island, pieces as draggable emoji (`pointerdown/move/up`, positions in % of island box), inventory tray at the bottom, a sticker-book button that opens a grid of earned stickers (unearned shown as grey outlines). Area signs on the island open `AreaPicker` (activities in that area as big icons, each speaks its title). TodaysPlan: shows 6 suggested activities (enabled areas, mixed), child taps 3, plan bar shows on the island. MoveBreak: 3 random moves from a list of 12 (jump, stretch, balance on one foot, touch toes…) each shown with an emoji, spoken, with a 20 s sand timer.
- [ ] **Step 4:** Run → PASS. **Step 5:** Commit `feat: island, rewards, session flow`.

### Task 7: Daily time limit

**Files:**
- Create: `app/src/logic/timeLimit.ts`, `app/src/screens/SeeYouTomorrow.tsx`, `app/src/ui/Timer.tsx`
- Modify: `app/src/screens/ActivityHost.tsx`
- Test: `app/tests/logic/timeLimit.test.ts`

**Interfaces:**
- Produces: `limitState(usage: UsageDay, settings: ChildSettings): 'ok' | 'warning' | 'finish-current' | 'over'` — `warning` when remaining ≤ 120 s, `over` when remaining ≤ 0 (`limit = dailyLimitMin + extraMin`). `startUsageClock(profileId): () => void` — adds elapsed seconds to today's `UsageDay` every 10 s **only while `document.visibilityState === 'visible'`**; returns stop fn.
- [ ] **Step 1: Failing tests:**
  - `warning at 2 minutes left`, `over at 0`, `extraMin extends the limit`
  - `clock does not count while hidden` (Review Focus 2)
  - `a new local date starts at 0 seconds` (Review Focus 5)
  - `when time is over during an activity, the host lets it finish and then shows see-you-tomorrow` (Review Focus 2)
- [ ] **Step 2–4:** FAIL → implement (spoken warning once; on `over` the host blocks starting new activities) → PASS. **Step 5:** Commit `feat: daily time limit`.

### Task 8: Parent area

**Files:**
- Create: `app/src/screens/parent/*.tsx` (ParentLock, ParentHome, Progress, ChildSettings, RecordVoice, Backup, Credits), `app/src/logic/parentLock.ts`
- Test: `app/tests/logic/parentLock.test.ts`, `app/tests/screens/parent.test.tsx`

**Interfaces:**
- Produces: `makeLockQuestion(rand = Math.random): { a: number; b: number; options: number[]; answer: number }` — a, b in 6..9, 4 distinct options including `a*b`.
- Progress page per child: minutes today and last 7 days (from `usage`), activities per area (from `logs`), per-skill level (from `skills`), Arabic letters known (items in box ≥ 2) vs hard (wrong ≥ 2 times in last 7 days), longest memory sequence (max level of `memory.sequence`), review items remembered, plans completed.
- [ ] **Step 1: Failing tests:**
  - `lock question has 4 distinct options containing the answer`
  - `wrong lock answer returns to the who screen`
  - `progress shows letters known vs hard from review items and logs`
  - `settings change of daily limit is saved`, `grant 15 extra minutes today`
  - `settings shows a warning when no Arabic voice is installed` (Review Focus 1)
  - `record voice saves an override for a clip id and play uses it`
- [ ] **Step 2–4:** FAIL → implement → PASS. ChildSettings also covers: areas on/off, first language, voice speed, music on/off, start level per skill, edit/delete profile (confirm twice). Backup: Export (download `kids-app-backup-YYYY-MM-DD.json`) and Import (file input, shows refusal reason). Credits lists `credits.ts`. **Step 5:** Commit `feat: parent area`.

### Task 9: Audio clips and fonts

**Files:**
- Create: `app/scripts/clips.manifest.json`, `app/scripts/build-clips.mjs`, `app/src/content/credits.ts` (generated), `app/public/audio/clips/*.mp3`, `app/public/fonts/*`
- Test: `app/tests/content/clips.test.ts`

**Interfaces:**
- Produces clip ids: `ar-letter-<name>` (letter name, e.g. `ar-letter-ba`), `ar-sound-<name>-<a|i|u|sukun>` (e.g. `ar-sound-ba-a` = بَ), `en-sound-<grapheme>` for 26 letters + `sh ch th ng ck`, `ui-*` praise and instruction clips ("Well done!", "Try again", "أحسنت", "حاول مرة أخرى").
- [ ] **Step 1: Failing test** `every clip id referenced in content exists in the manifest and in public/audio/clips`.
- [ ] **Step 2:** Build the manifest. Each entry: `{ id, source: 'url', url, licence, author }` or `{ id, source: 'tts', text, voice }`. Use freely licensed clips (Freesound, Wikimedia Commons) only where the licence page says CC0 / CC-BY / CC-BY-SA, and record it. Fill gaps with neural TTS generated once on the PC (voices `ar-SA-HamedNeural` for Arabic, `en-GB-SoniaNeural` for English), syllables written with harakat. **Ask the parent before downloading** (list sources and total size).
- [ ] **Step 3:** `node scripts/build-clips.mjs` writes mp3s (mono, 64 kbps) and `credits.ts`.
- [ ] **Step 4:** Listen check: a checklist page `/#/dev/clips` (dev build only) plays every clip; parent marks bad ones for re-recording.
- [ ] **Step 5:** Fonts: Noto Naskh Arabic and Andika (both SIL OFL) as woff2 in `public/fonts`, `@font-face` in `styles.css`, listed in credits.
- [ ] **Step 6:** Run test → PASS. Commit `feat: audio clips and fonts`.

### Task 10: Arabic letters content, lessons, forms matching and placement

**Files:**
- Create: `app/src/content/arabicLetters.ts`, `app/src/activities/ArabicLetterLesson.tsx`, `app/src/activities/LetterFormsMatch.tsx`, `app/src/activities/ArabicPlacement.tsx`
- Test: `app/tests/content/arabicLetters.test.ts`, `app/tests/activities/arabic.test.tsx`

**Interfaces:**
- Produces: `ArabicLetter { id: string /*'ba'*/; char: string /*'ب'*/; forms: { isolated: string; initial: string; medial: string; final: string }; connectsLeft: boolean; group: number /*shape family*/; words: { word: string /*with harakat*/; emoji: string; meaningEn: string }[] }` and `ARABIC_LETTERS: ArabicLetter[]` (28, alphabetical order, ≥ 3 words each, each word's emoji a single picture). Forms built with ZWJ (`‍`) for display.
- Activities (all registered, `area: 'arabic'`):
  - `arabic.lesson` (skill `arabic.letters`): one letter per run — see it big, hear name clip and the 3 short-vowel clips, tap the picture whose word starts with it (3 choices), find the letter among 4. Instructions spoken in English ("This is Ba. Which picture starts with Ba?"); each Arabic word is spoken in Arabic and its English meaning shown with the picture. `itemResults` id = `ar:<letterId>` (feeds review).
  - `arabic.forms` (skill `arabic.forms`): match isolated form to initial/medial/final form, levels: 1 = 2 pairs of known letters … 5 = 6 pairs incl. look-alikes (ب ت ث ن ي).
  - `arabic.sounds` (skill `arabic.harakat`): hear بَ/بِ/بُ, tap the matching written syllable.
  - `arabic.placement`: runs once per child on first Arabic visit; since both start from zero it sets level 1 but records which letters the child already recognises (shows 8 common letters) and seeds those as box 1 reviews.
- Letters unlock in order: the next letter unlocks when the previous one reaches box ≥ 1 (reviewed correctly once).
- [ ] **Step 1: Failing tests:**
  - `there are 28 letters, each with 4 forms and at least 3 words with harakat`
  - `non-connecting letters (ا د ذ ر ز و) have connectsLeft false`
  - `lesson reports ar:<id> item results`, `wrong answer speaks a hint and allows retry`
  - `forms match at level 5 includes at least one look-alike pair`
  - `Arabic text blocks render dir="rtl" and digits as 1 2 3`
  - `lesson instructions are spoken in English at level 1-2, and include one Arabic phrase followed by English from level 3`
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit `feat: Arabic letters`.

### Task 11: Finger tracing engine (Arabic letters, English letters, digits)

**Files:**
- Create: `app/src/activities/tracingScore.ts`, `app/src/activities/Tracing.tsx`, `app/src/content/strokes/arabic.ts`, `app/src/content/strokes/latin.ts`, `app/src/content/strokes/digits.ts`
- Test: `app/tests/activities/tracingScore.test.ts`, `app/tests/content/strokes.test.ts`

**Interfaces:**
- Produces: `StrokeGlyph { id: string; strokes: { points: [number, number][] }[] /* 0..100 box, in writing order and direction */; dots?: [number, number][] }`; `ARABIC_STROKES` (28 isolated forms), `LATIN_STROKES` (a–z, A–Z), `DIGIT_STROKES` (0–9).
- `scoreStroke(guide: [number, number][], drawn: [number, number][], tolerance: number): { coverage: number; onPath: number; rightDirection: boolean }` — coverage = share of guide samples (resampled every 2 units) within `tolerance` of the drawn path; onPath = share of drawn samples within `tolerance` of guide; rightDirection = drawn start is nearer guide start than guide end.
- `strokePasses(s, level): boolean` — level 1: tolerance 12, coverage ≥ 0.7, onPath ≥ 0.6; level 5: tolerance 6, coverage ≥ 0.85, onPath ≥ 0.8, direction required from level 2.
- `Tracing` activity (`write.trace`, skill `write.<script>`): shows the glyph in the font, faded guide, green start dot, animated arrow per stroke; child traces stroke by stroke; failed stroke fades and replays the demo; after all strokes, praise + one free-writing try with no guide (not scored at level 1–2). Dots (ب ت ث…) are tapped, not traced.
- [ ] **Step 1: Failing tests:**
  - `perfect copy of the guide scores coverage 1 and onPath 1`
  - `a stroke drawn backwards has rightDirection false`
  - `a wobbly finger line within 10 units passes level 1 but not level 5`
  - `a scribble across the whole box fails onPath`
  - `every Arabic letter, Latin letter and digit has at least one stroke, points inside 0..100`
- [ ] **Step 2–4:** FAIL → implement → PASS. Stroke data is hand-authored against the bundled fonts' shapes; check each glyph visually on the dev page `/#/dev/strokes` (guide drawn over the font glyph). **Step 5:** Commit `feat: finger tracing`.

### Task 12: Memory and focus games

**Files:**
- Create: `app/src/activities/Sequence.tsx`, `app/src/activities/Pairs.tsx`, `app/src/activities/WhatsMissing.tsx`, `app/src/activities/StopGo.tsx`, `app/src/activities/levels.ts`
- Test: `app/tests/activities/levels.test.ts`, `app/tests/activities/memory.test.tsx`

**Interfaces:**
- Produces (`levels.ts`, pure, one function per game, levels 1..10):
  - `sequenceConfig(level): { length: number /* level+1, so 2..11 */; pads: number /* 4, 6 from level 6 */; showMs: number /* 800 → 500 */ }`
  - `pairsConfig(level): { pairs: number /* 3..10 */; kind: 'picture' | 'letter' | 'word-picture' }`
  - `missingConfig(level): { objects: number /* 3..9 */; removed: number /* 1, 2 from level 6 */; viewMs: number /* 5000 → 3000 */ }`
  - `stopGoConfig(level): { durationSec: number /* 30..90 */; goRatio: number /* 0.75 → 0.6 */; speedMs: number /* 1400 → 700 */ }`
- Activities (area `memory`): `memory.sequence`, `memory.pairs` (uses Arabic letters the child has met + English words), `memory.missing`, `focus.stopgo` (tap the awake animal, don't tap the sleeping one; result = hits and correct holds). Each reports results so `nextSkill` adapts level.
- [ ] **Step 1: Failing tests:**
  - `sequence length grows by one per level and is 2 at level 1`
  - `stop-go gets faster and shorter go-ratio with level`
  - `sequence game: repeating the shown order correctly reports correct=total`
  - `pairs at level 1 has 3 pairs; flipping a matched pair keeps them face up`
  - `what's missing: choosing the removed object is correct`
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit `feat: memory and focus games`.

### Task 13: Listen and do (multi-step instructions)

**Files:**
- Create: `app/src/content/listenDo.ts`, `app/src/activities/ListenDo.tsx`
- Test: `app/tests/content/listenDo.test.ts`, `app/tests/activities/listenDo.test.tsx`

**Interfaces:**
- Produces: `Step = { verb: 'tap' | 'color' | 'move'; target: SceneObjectId; color?: ColorId; to?: SceneObjectId }`; `makeInstruction(level: number, scene: Scene, lang: Lang, rand): { steps: Step[]; spoken: string }` — steps = 1 at level 1 up to 5 at level 9–10; spoken uses "first… then… then…" (en) / "أولاً… ثم… ثم…" (ar). Scene: a room with 8–12 objects (cat, chair, hat, ball, door, fish, star, box…) as emoji/SVG, colorable ones as SVG.
- Activity `memory.listendo` (skill `multistep.listen`): speak once (a replay button is available at levels 1–3 only), child performs steps; correct only if all steps done in order. English by default; a language switch on the activity lets the child play it in Arabic.
- [ ] **Step 1: Failing tests:**
  - `level 1 gives 1 step and level 10 gives 5 steps`
  - `spoken text in Arabic uses أولاً and ثم and names each object`
  - `doing the steps out of order is not correct`
  - `replay button is hidden from level 4`
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit `feat: listen and do`.

### Task 14: Deploy and install on the iPad

**Files:**
- Create: `app/.github/workflows/deploy.yml` (or Netlify config), `app/README.md` (install steps for the parent)

- [ ] **Step 1:** With the parent: create a free GitHub (or Netlify) account and repository (the parent does sign-up and password). Push `app/`.
- [ ] **Step 2:** Workflow: on push to `main`, `npm ci && npm test && npm run build`, publish `dist/` to GitHub Pages; Vite `base` set to the repo path.
- [ ] **Step 3:** On the iPad: open the URL in Safari → Share → Add to Home Screen. Open it once online, wait for "Ready to use offline" toast (shown when the service worker finishes precaching).
- [ ] **Step 4: Manual iPad check (airplane mode on):** create 2 profiles with camera photos; play one of each activity; trace ب with a finger; check Arabic and en-GB voices speak; time limit set to 3 min shows the warning and see-you-tomorrow; parent lock; export backup to Files; kill and reopen app — data still there.
- [ ] **Step 5:** Commit and tag `v0.1-stage1`.
