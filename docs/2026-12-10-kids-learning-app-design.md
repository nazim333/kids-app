# Kids Learning App: Design

Date: 2026-12-10
Status: draft, waiting for parent approval

## 1. Intent and the why

A learning app for two 6-year-old children (Grade 1) who share one iPad. Its job is to **replace ordinary screen time with something good**: learning, creating and thinking games that are fun enough to compete with cartoons and games, and big enough that they don't finish it quickly or get bored.

- **English:** the children are already good at it, so English content starts at Grade 1 level (phonics, spelling, reading).
- **Arabic:** the children are complete beginners, so Arabic starts from zero (letters, then sounds, then joining letters, then words). Lessons cover the same ground as apps like AlifBee, written as **original content**. Nothing is copied from AlifBee or any other app.
- **The children are English speakers. The app's own language is English**: menus, spoken instructions, praise, hints, stories and every non-Arabic area (math, logic, memory, culture, and so on) speak English. **Arabic is a subject they learn**, not the app's language.
- Inside Arabic lessons, instructions are spoken in English ("Find the letter…", "Which picture starts with…") while the letters, sounds and words being taught are Arabic. As the child's Arabic level grows, a few very simple Arabic instructions are mixed in (أحسنت, اِسمع, اِلمس) with English support, so they slowly learn classroom Arabic too.
- Games that work in both languages (memory pairs, Listen and do, jobs vocabulary) use English by default; the child can switch that game to Arabic for extra practice.

## 2. Goals

1. Works **fully offline on the iPad** once installed.
2. **Rich:** many kinds of activity, each with lots of content and levels that get harder on their own.
3. Builds **thinking skills**: focus and attention, multi-step activities, short- and long-term memory, time management and problem solving (section 7.4).
4. Covers: Arabic from zero, English phonics and spelling, writing and tracing, math and logic, coloring, memory and focus training, Islamic content (short surahs, duas, manners), general culture, jobs, and stories with a lesson.
5. Fun, with a motivating reward system: **a growing world**.
6. A profile for each child, plus a parent area with progress and a daily time limit.

## 3. Non-goals

- No App Store release and no native app for now (it could be wrapped later; see Approaches).
- No accounts, no cloud, no internet needed after installing, no analytics, no ads.
- No multiplayer and no online features.
- Not a full replacement for the school curriculum. It supports it.

## 4. Anti-goals (failure even if it "works")

- **Addictive mechanics:** no loot boxes, no streaks that punish, no "one more" pressure, no endless scrolling. The reward system should feel like building something, not like a slot machine.
- **Comparing the two children** in a way they can see: no shared leaderboard, no "your brother is ahead".
- **Copyrighted material:** no Peppa Pig characters or looks, no AlifBee art, text or sounds.
- **A computer voice reciting Quran.** Surahs use real recordings of Al-Husary only.
- **Abrupt cut-offs** when time runs out (they lead to tears). Always a warning first, then let the child finish the current activity.
- Text-heavy screens a 6-year-old can't use alone. Everything must work by picture plus spoken audio.

## 5. Constraints

- **Device:** an iPad, used by finger only (no Apple Pencil). Tap targets sized for a child's fingers (at least about 60 px), and tracing tolerant of finger width.
- **Offline:** a Progressive Web App (PWA) installed with Safari "Add to Home Screen". A service worker caches every file. The app must be served once over HTTPS (free static hosting: GitHub Pages or Netlify), then works offline.
- **Storage:** all progress stays on the iPad (IndexedDB). A parent **export/import backup** file protects against data loss.
- **Voice:** spoken text uses the iPad's built-in offline voices (Web Speech API): an Arabic voice for fusha and a British English voice (en-GB, clear and "academic"). The design must let us swap in **recorded audio files** for any word or sentence later, without code changes.
- **Sound audio (letters, phonics, syllables):** built-in voices read whole words and sentences well but isolated sounds badly (they say "ess" not "sss", and mangle بَ / بِ / بُ, sukun, shadda). So isolated sounds use **audio clips**, in this order of preference:
  1. Free clips with a licence that allows reuse (for example the Freesound "English Phonemes" pack and Wikimedia Commons Arabic recordings). Each clip's licence is checked and recorded in a credits file.
  2. For gaps (most Arabic syllables with harakat): clips generated once during the build with a good quality neural text-to-speech voice, then saved as files in the app, and checked by ear.
  3. A **"record my voice" screen in the parent area**, where the parent can replace any clip that sounds wrong by recording it on the iPad.
- **Quran audio:** Al-Husary, teaching version (المصحف المعلم), verse by verse, bundled with the app so it works offline. Source to use: everyayah.com files (reported as public domain; to be confirmed before download).
- **Pictures and sound (parent decision):** people and animals may be drawn with faces. Background music and jingles are fine (with a mute option in the parent area).
- **Religious content check (parent decision):** duas come from Hisn al-Muslim. The parent reviews duas and manners content before each stage goes to the children.
- **Curriculum (parent decision):** the children follow the **Abu Dhabi / UAE Ministry of Education** curriculum, Grade 1. Topic order for math, English and Arabic follows that curriculum as closely as possible.
- **Arabic:** fusha, written with full harakat at first beginner levels. Right-to-left layout for Arabic activities.
- **Numbers:** Western digits only (1 2 3), also inside Arabic activities.
- **Culture:** Islamic content, general knowledge, jobs, and Algeria (flag, places, food, traditions).

## 6. Approaches considered

| Approach | Trade-offs | Decision |
|---|---|---|
| **1. PWA on the home screen** | Free, no Mac needed, works offline, easy updates, can be wrapped as native later. Needs one-time free hosting. | **Chosen by parent** |
| 2. Native iPad app (the same web code wrapped with Capacitor) | Feels most native, sturdier storage. Needs a Mac with Xcode and $99/year, otherwise the app expires every 7 days. | Possible later |
| 3. Game engine (Godot or similar) | Nicer animation, but Arabic shaping and tracing are harder and content is slower to add. Needs a Mac. | Rejected |

## 7. The experience

### 7.1 Start screen: who's playing?
- One large card per child, showing the photo the child picked (from the camera or gallery) and their name.
- Below the cards: a small parent button behind a lock (see 7.6).

### 7.2 Profile creation (done by the parent)
- Name, photo (camera or gallery through the standard file input with `capture`), and age/grade.
- Language that comes first for this child (default: English first, Arabic next to it).
- **Starting level per area** (parent decision: the two children have different strengths; one is stronger at reading and writing, the other at counting and logic). Each child gets a **short placement game** on their first visit to an area, which sets the starting level. The parent can also move the level up or down. Starting points: English begins at known-words / CVC-word level (they know some words but can't read sentences yet); Arabic begins at zero for both.

### 7.3 Home: the child's island (the growing world)
- Each child has their **own island**, which starts nearly empty.
- Finishing activities earns **building pieces** (trees, flowers, animals, houses, a mosque, a school, a boat, a lighthouse, Algerian landmarks and so on).
- The child **places pieces wherever they like** (drag and drop), so each island is unique and shows their progress.
- **Stickers** appear now and then as bonus surprises, collected in a sticker book.
- From the island the child opens the **learning areas**, for example as buildings or signs on the island: Arabic, English, Math, Logic, Memory and Focus, Write and Trace, Coloring, Quran and Manners, Discover (culture, jobs, space), Stories.

### 7.4 Learning areas and game types

The app is built from **reusable game engines**. Each engine is filled with lots of content data, which is how the app gets rich without writing a new game for every lesson.

**Arabic (from zero)**
- Letter lessons: each of the 28 letters, with its name, sound, a picture word, and listen-and-tap.
- Letter forms: isolated, start, middle and end of a word. Matching games.
- Harakat: fatha, kasra, damma, sukun, tanween, shadda, long vowels. Read short syllables.
- Tracing every letter (with stroke order and direction).
- Blend letters into syllables, then into words. Build-a-word games.
- First words by topic (family, animals, colors, body, food, school), with picture plus audio.
- Short reading sentences, at the very end of the path.

**English (Grade 1)**
- Phonics: letter sounds, digraphs (sh, ch, th), CVC words, blends, word families.
- Spelling: build the word from letter tiles, fill in the missing letter, picture-to-word matching.
- Sight words (high-frequency words).
- Tracing upper- and lower-case letters and numbers.
- Short read-aloud sentences and comprehension questions.

**Math**
- Counting, number recognition and tracing 0–100, comparing (more/less), addition and subtraction within 20, number bonds, simple shapes, patterns, measuring (longer/shorter), clock (o'clock / half past), money basics (generic coins).

**Logic**
- What comes next (patterns), odd one out, sorting and classifying, simple mazes, shape puzzles (tangram-like), sudoku 4×4 with pictures, "if-then" puzzles, path coding (arrows that move a character).

**Memory and focus** (based on the research, section 8)
- **Remember the order:** cards light up in a sequence and the child repeats it. Gets longer on success.
- **Memory pairs:** letters, words, pictures, in both languages.
- **What's missing?** Look at a scene, it changes, say what's gone.
- **Listen and do:** spoken instructions that get longer ("tap the red fish, then the star").
- **Stop and go:** tap some targets, hold back on others (self-control).
- **Spot the difference** and **find the hidden object**.
- Every game here **adjusts difficulty on its own**: harder after success, easier after repeated failure.

**Thinking skills** (parent priority: focus, attention, multi-step activities, short- and long-term memory, time management, problem solving)

*Focus and attention*
- **Sustained attention:** "Count the fish": things pass by for 30–90 seconds and the child counts only one kind. The duration grows with skill.
- **Selective attention:** find all the ب on a busy page, or every red triangle among many shapes (visual search with more and more distractors).
- **Day–Night game (Stroop for kids):** see a sun and tap the "night" button, see a moon and tap "day". The rules switch mid-game (switching attention).
- **Stop and go** (see Memory and focus): hold back on the wrong target.

*Multi-step activities*
- **Follow the recipe:** make a sandwich or a cake by doing 3–6 steps in the right order, then serve it.
- **Listen and do,** with growing chains: "First color the hat blue, then put the cat on the chair, then tap the door."
- **Build it:** follow a picture plan to build a house, robot or boat from parts, step by step.
- **Multi-step word problems** in math ("Sara had 5 apples, bought 3, gave 2 away").
- **Island missions:** small quests made of several activities ("Help the farmer: 1) count the sheep, 2) fix the fence puzzle, 3) learn the word خروف"), finished over one or more days.

*Short-term memory:* sequences, pairs, What's missing?, Listen and do (see Memory and focus).

*Long-term memory*
- **Smart review:** letters, words, surahs and facts the child learned come back for review after 1 day, 3 days, 1 week, then 1 month (spaced repetition). Items the child struggles with come back sooner.
- **"Remember yesterday?":** each session starts with a quick 3-question warm-up on what was learned in the past days.
- **Story recall:** after a story, and again the next day, questions about what happened and in which order.

*Time management (at a 6-year-old's level)*
- **Visual timer:** a sand-timer or shrinking-circle timer appears for timed activities, so children learn to feel how long 1, 3 and 5 minutes are.
- **Beat the timer:** finish a tidy-up or sorting task before the sand runs out (calm, no harsh failure).
- **My day:** put daily routine pictures in order (wake up, pray, breakfast, school, play, sleep), plan "first, then, last", and link to the clock lessons in math.
- **How long does it take?** Guess whether brushing teeth takes about 2 minutes or 2 hours (estimating time).
- **Today's plan:** at the start of the session the child picks 3 activities and sees a little plan bar; finishing all 3 gives an island bonus. This teaches planning and finishing what you start.

*Problem solving*
- Mazes and path-finding with growing difficulty.
- **Fix it puzzles:** build a bridge so the car can cross, route water to the flower, using a limited set of pieces.
- **Small Tower of Hanoi** (3 discs, later 4) and sliding puzzles: thinking ahead.
- **River crossing** and simple riddles with pictures.
- **Coding paths:** arrow cards that move a character, then loops ("repeat 3 times").
- **Detective cases:** "Who ate the cake?" with picture clues (simple deduction).
- **More than one answer:** open challenges ("make 10 in different ways", "build a tower with these blocks").

The parent progress page shows these skills too: attention time, longest sequence remembered, review items remembered, missions and plans completed.

**Write and trace**
- A finger-tracing engine for Arabic letters, English letters and digits: dotted guide, start dot, arrows for direction, tolerant to finger width, praise when done, and free writing practice afterwards.

**Coloring**
- Coloring pages (line art) with tap-to-fill and free brush, a palette sized for children, and the finished drawing saved to a gallery in the profile.

**Quran and manners**
- Short surahs from Juz' Amma (Al-Fatiha, An-Nas, Al-Falaq, Al-Ikhlas, Al-Masad, An-Nasr, Al-Kafirun, Al-Kawthar, Al-Ma'un, Quraysh, Al-Fil, Al-Humaza, Al-'Asr, At-Takathur, Al-Qari'a, and so on), in Al-Husary's voice.
- Learn verse by verse: listen, repeat (using the teaching recording's pauses), put the verses in order, which verse comes next.
- Verse text is shown in Quran script (an openly licensed Quran font, such as Amiri Quran), and each verse lights up while it's recited. Children don't need to read it, since games work by listening.
- Daily duas (eating, sleeping, waking up, entering the house, travel, and so on) and adab (manners).

**Discover (culture)**
- "Did you know?" cards followed by quizzes: famous firsts (Yuri Gagarin, Moon landing, inventors), space, animals, human body, seasons and weather, countries and flags.
- **Algeria:** flag, cities, places, food, traditions.
- **Jobs:** "Who helps us?" Match a job to its tools and to its workplace (doctor, firefighter, pilot, farmer, engineer, teacher, and so on), in both languages.

**Stories with a lesson**
- Original short illustrated stories, read aloud, with page turning. After the story, a question ("What should Sami have done?"). Themes: honesty, sharing, patience, kindness, being brave, helping parents.

### 7.5 Session flow
- After every few activities, a **move break**: a short "copy these moves" activity off the screen (jump, stretch, balance), taken from the finding that movement helps focus.
- Feedback is positive and spoken. Wrong answers get a gentle hint and a retry, never a harsh "wrong" sound.

### 7.6 Parent area
- **Lock:** a grown-up math question (for example "7 × 8 = ?") with a random choice of answers to tap. No PIN to forget.
- **Daily time limit per child.** 2-minute warning, the child finishes the current activity, then a friendly "See you tomorrow!" screen. The parent can grant extra time.
- **Progress per child:** minutes per day/week, areas used, Arabic letters known versus hard, phonics level, memory sequence length, surahs learned. It highlights struggles, not just scores.
- **Settings per child:** turn areas on/off, which language comes first, voice speed, starting level per area.
- **Sound settings:** music on/off, and the "record my voice" screen for replacing any sound clip.
- **Backup:** export all data to a file and import it back.
- Edit and delete profiles.

## 8. Research basis for memory and focus

- Working-memory training in 6–7-year-old first graders gave lasting gains in working-memory capacity, with some spillover to geometry and self-control (Berger, Fehr, Hermes et al.).
- Reviews are more cautious about broad transfer: gains are biggest on tasks similar to the training (Zuber et al. 2022).
- Diamond and Lee (Science, 2011) and Diamond (2012): executive functions improve with **repeated practice** and **steadily increasing challenge**. Movement-based activities show some of the strongest results, which is why the app has move breaks.
- Design consequences: adaptive difficulty in every memory and focus game, short daily practice, and variety, but not a promise of "making kids smarter".

## 9. Content volume target (so it doesn't run out)

Rough targets for the finished app (built in stages):

- Arabic: 28 letters × (lesson + forms + tracing + games), harakat units, 200+ picture words, 50+ short sentences.
- English: 40+ phonics units, 300+ spelling words, 100 sight words.
- Math: 15+ topics, each with generated questions (practically unlimited).
- Logic and memory: 10+ game types, each with adaptive levels (practically unlimited).
- Coloring: 40+ pages.
- Quran: 15+ surahs, 20+ duas.
- Culture and jobs: 150+ fact cards, 30+ jobs.
- Stories: 20+ stories.

## 10. Build stages

1. **Foundation:** PWA shell and offline caching, profiles with photo, island with pieces, parent area (lock, time limit, progress, backup), smart review (spaced repetition) and "Today's plan", a first set of engines: Arabic letters, tracing, memory and focus games, and multi-step "Listen and do".
2. **English and math:** phonics, spelling, sight words, math, logic.
3. **Create and discover:** coloring, Quran and duas, stories, culture, jobs, Algeria.
4. **Depth:** more levels, more content in every engine, polish.

Each stage is installed on the iPad so the children can use it while the next stage is built.

## 11. Left to the builder (decisions made by Claude, open to correction)

- **Tech:** a static web app built with Vite and a light UI framework (decided during planning), IndexedDB for storage, service worker for offline use, Canvas or SVG for tracing and coloring. No server.
- **Art:** pictures are original SVG illustrations plus the iPad's built-in Apple emoji (offline, high quality, familiar to children). No outside image sets that need licensing.
- **Arabic text:** shown with a child-friendly Arabic font bundled into the app (an open-licence font such as one from Google Fonts), so it looks the same offline.
- **Difficulty adaptation:** a simple rule (for example up after 3 successes in a row, down after 2 failures), tuned during testing.
- **Hosting:** GitHub Pages or Netlify, set up together with the parent.
- **Language for the interface (buttons, menus):** icons plus spoken words, so no reading is needed.
- **Letter and phonics order:** follow the UAE MoE Grade 1 order where it can be found. Otherwise, Arabic in alphabetical order grouped by letter shape (ب ت ث together), and English in a standard UK phonics order (s a t p i n first).
- **Credits:** a credits screen (in the parent area) lists every outside clip, font and recording with its licence.
