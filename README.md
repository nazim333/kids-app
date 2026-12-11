# Learn & Play

A small app for two 6-year-olds to learn Arabic and English letters, sounds and numbers. It works on an iPad with no internet once it has been installed. Everything the children do stays on that iPad.

## Publish it (one time)

1. Create a free account at github.com.
2. Create a new **public** repository (for example `kids-app`).
3. Push this folder to it (the branch must be called `main`).
4. In the repository go to **Settings, Pages**, and under **Source** choose **GitHub Actions**.
5. Open the **Actions** tab and wait for "Deploy to GitHub Pages" to turn green (a few minutes). The app is then at `https://YOUR-NAME.github.io/REPOSITORY-NAME/`.

The tests run first. If one fails, nothing is published and the old version stays online.

## Install on the iPad

1. Open the address above in **Safari** (it must be Safari).
2. Tap **Share**, then **Add to Home Screen**.
3. Open the app from the Home Screen **once while online** and wait. A big green "Ready to use offline" note appears when it has saved everything. After that it works in airplane mode.

## Update later

Push the changes to `main`. When the iPad is online and the app is opened, it downloads the new version by itself, but only switches to it on the "Who is playing" screen (the app reloads there for a moment), never in the middle of a game. If it is downloaded while a child is playing, it switches the next time anyone goes back to "Who is playing" or opens the app. Children's data is kept.

## Parent area

On the "Who is playing" screen tap **Parents**. Answer the multiplication question (a wrong answer goes back to the children). Tabs:

- **Progress** and **Settings** (play-time limit, learning areas, which learning comes first, voice speed, levels).
- **Learning that comes first** (English first or Arabic first) does not change the app's language: menus, praise and instructions are always in English. Arabic first puts the Arabic games before the English ones in today's plan and in each area, and makes Listen and do and the memory word cards start in Arabic (the child can switch Listen and do back to English).
- **Record my voice**: replace any spoken sound with your own recording.
- **Backup**: export everything to a file (save it in Files or iCloud Drive), or import a backup. Importing replaces everything on the iPad.

New Arabic letters unlock after two correct runs of the earlier ones.

## Check the voice clips (computer only)

This needs Node.js installed on a computer. Run `npm install`, then `npm run dev`, and open `http://localhost:5173/#/dev/clips`. Listen to every clip and tick any that sound wrong. Then re-record those in the parent area (**Record my voice**). This page is not in the published app.

## Check on the iPad (airplane mode on)

- [ ] Make 2 profiles, with photos taken by the camera.
- [ ] Play one activity of each kind.
- [ ] Trace ب with a finger. Tracing feels right and the boxes are big enough.
- [ ] Arabic letter shapes join correctly in words.
- [ ] Arabic and British English voices both speak.
- [ ] Sounds, listen to each (listen-first list): a, o, u, i, th, ng, r; alif-a; and the re-taken Arabic syllables.
- [ ] Set the time limit to 3 minutes: the warning shows, then "see you tomorrow".
- [ ] The parent lock works (a wrong answer goes back).
- [ ] Export a backup to Files.
- [ ] Close the app completely and reopen it: profiles and progress are still there.
- [ ] A teacher should check Arabic stroke order (ف ق م ج ح خ ي).
