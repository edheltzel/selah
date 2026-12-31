# Selah

A Bible reader for daily study. Readers can open the verse in context, build a sequence of readings and revisit their notes.

The daily page draws on the paper, illustrations and diary in [Cajal](https://x.com/akiffpremjee/status/2134387574672183567). The brief pairs “studying bible scripture” with “custom plans” and “verse of the day.” Keep the experience quiet, tactile and personal.

Today leads to the reader. Plans manage the reading sequence. The diary records real reading activity. Notes bring saved verses and reflections together. Use a single warm paper theme across phone and desktop. Keep the phone's bottom navigation within reach. On wider screens move it to the masthead and use the space alongside the reading list for the diary. Derive progress from the reader’s actions. Readers requested NLT, including offline reading. A standalone licensed NLT source has not been supplied.
## Design

Use Source Serif 4 for scripture and headings and DM Sans for controls and dates. Keep the paper background, green ink and muted rules in style.css. Use 4 px as the spacing unit. Cap the home page at 1,112 px and text pages at 740 px. At 760 px and below move navigation to the bottom and show just the current week on Today.

The open book and sunrise mark echoes the daily reading. The pastoral image stays behind the text on a wide display and moves under it on phones. Crop covers from the nine-tile sheet into circles for plans and squares for readings. Only opened readings appear as illustrations in the diary. See [artwork prompts](Artwork.md). Use short, sentence-case controls. Motion is limited to interaction feedback and honors reduced motion.

## Scripture and storage

Choose **Bible → Read NLT offline** or open the same guide from reading settings. The desktop QR and phone button open [YouVersion’s NLT download](https://app.bible.com/zReCb3dxvQ). The QR contains only the public link. Confirm downloads in the signed-in mobile app using the [iOS instructions](https://help.youversion.com/l/en/article/e3fjtnsoil-download-offline-bible-ios) or [Android instructions](https://help.youversion.com/l/en/article/nt30evl62u-offline-bible).

Choose NLT, NIV, CEV or KJV in Bible, the chapter reader or Reading settings. The preference stays on that browser. When the preferred edition is unavailable, Today and the reader label KJV and link to the requested reading on YouVersion. Following a link leaves plan completion under the reader’s control in Selah. No mobile download status is visible to the web app.

- Hosted NLT, NIV and CEV use the same-origin `/api/scripture/{version}/{book.chapter}` endpoint. The [catalog](https://api.bible/bibles) identifies English NLT as `d6e14a625393b4da-01`, NIV11 as `78a9f6124f344018-01` and American Bible Society CEV as `555fef9a6cb31151-01`. NIV11 requires a separate noncommercial license. Confirm all three grants in the [API.Bible dashboard](https://api.bible/) before use.
- Keep the original key in a password manager. For local use, supply `API_BIBLE_KEY` in the server environment and restart. The ignored project-root `.dev.vars` is an optional plaintext fallback. Use a Worker secret for an authorized deployment. Never use a VITE-prefixed key or distribute secrets with Selah.html. The Worker limits requests to 30 per minute per IP. Node uses the same limit per process. Provider quotas apply separately.
- A combined verse range has text at its first verse and its starting verse number in each continuation. Omitted verses are null. Display and speak each range once.
- Keep one online chapter in memory for up to five minutes of reuse. Never store licensed content or include it in builds. The reader and daily verse link credits to the publisher and API.Bible. Sharing uses a reference and link for API.Bible text. [FUMS](https://docs.api.bible/guides/fair-use/) receives the view token and random device and session IDs. Do not include usernames, notes, account IDs or referrers.
- The standalone reader and servers without a configured key may still request NLT from [Tyndale](https://api.nlt.to/Documentation) until January 1, 2027 at 00:00 UTC. This text cannot use the API.Bible speech grant. A configured API.Bible failure falls back to KJV. Full offline NLT remains [available in YouVersion](https://blog.youversion.com/2018/10/nlt-now-available-offline-plus-many-others/).
- Selah saves the last passage opened and the verse at the top of the reader after a one-second pause or when the page is hidden. Scrolling back up to the page header keeps the saved verse. **Continue** on Today or Bible returns there. Opening the same chapter again also resumes. Opening a specific verse goes to that verse. Only the most recent passage keeps a place. **Mark chapter read** ticks the chapter list and moves Continue to the next chapter. Reopening the finished chapter leaves Continue on the next one. Completing a whole-chapter plan day also marks that chapter.
- Bookmarks and highlights store references. Preexisting KJV excerpts remain readable. Keyword search and previews use the local KJV.
- [Bible-API.com](https://bible-api.com/) supplies KJV chapters by ID. The app caches successful reads in memory and falls back to the local text on unavailability or rate limits.
- The [Open Bibles KJV source](https://github.com/seven1m/open-bibles/blob/master/eng-kjv.osis.xml) supplies local search and fallback. Use the API's 66-book order, with each verse's text normalized for whitespace and OSIS tags removed. The local copy contains 1,189 chapters and 31,102 verses.
- The daily reading follows the local calendar through 61 selections. Plans advance when a reader marks a day complete. The five starter plans begin with zero progress.

## Listening

Ed approved Heart and Michael (US) and Emma and George (UK) as Selah’s four Kokoro voices on December 22, 2026.

Choose **Listen** in a chapter. **Hands-free with YouVersion** links to a recording in [NLT](https://www.bible.com/audio-bible/116/PSA.23.NLT), [NIV](https://www.bible.com/audio-bible/111/PSA.23.NIV), [CEV](https://www.bible.com/audio-bible/392/PSA.23.CEV) or [KJV](https://www.bible.com/audio-bible/1/PSA.23.KJV). The link contains only the book, chapter and edition. Start playback in the YouVersion Bible App before locking the phone. If Safari opens the website, use its Bible App link. [YouVersion for iPhone](https://help.youversion.com/l/en/article/2z77z3edpw-audio-bible-ios) streams from the start of the chapter and continues through the book. Internet is required, even with downloaded text. Selah cannot track external playback.

**Follow along in Selah** uses [local device voices](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService) or a downloaded Kokoro voice. Pick a reading voice and speed, then play. Switching away from the reader stops narration and previews when the browser hides the page. Return to **Listen** and tap **Play** to start again. Device voices restart the interrupted verse on resume. Kokoro resumes at the paused position. The current chapter ends without marking any plan complete. The [Android audio guide](https://help.youversion.com/l/en/article/q0f56wuz5c-android-audio-bible) covers background listening in YouVersion.

In the hosted reader on iPhone or Android, open **Listen → Preview & download Kokoro voices**. Pick Heart or Michael (US), or Emma or George (UK). **Preview** plays an original sample without the model. **Download** selects that voice and saves the choice on this browser. The first download is about 109 MB. Each additional voice needs about 0.5 MB. Keep the dialog open while downloading. Removing the last voice frees the shared model. Changing **Reading voice** updates the preference, including device voices.

Use HTTPS or localhost in a regular browser. The device keeps the voice files in Cache Storage and the selection in `selah.voice`. Private browsing, eviction or clearing site data can remove them. The loaded reader can speak a local KJV chapter without internet. The download does not include a Bible, cache licensed audio or enable reopening the entire site offline. A slower device can pause between verses while it generates the next one.

KJV can play offline with device voices in the portable edition. [API.Bible terms §9.10](https://www.api.bible/terms-and-conditions) cover temporary in-app speech for currently licensed NLT and American Bible Society CEV. Anglicised CEV is excluded. Do not record, store, download or redistribute audio. The NIV11 grant must separately authorize speech. Leave `API_BIBLE_NIV_TTS_APPROVED` unset unless the publisher has granted that right in writing. Only the exact server value `true` enables it. If unavailable, show the recording link. Legacy Tyndale NLT offers explicit KJV playback with restoration on stop.

## Accounts

Open **Sign in → Create account**. Choose a username and a password of at least 12 characters. Save the password in a password manager. There is no email reset. Anyone can register on the public dev preview. The private Tailscale address has its own accounts. The initial in the header opens settings and sign-out.

Guest study data stays under `selah.v1` in this browser. At registration, **Copy my guest library** copies the current guest library into the new account. Signing out restores the guest copy, which remains visible to anyone using that browser. The portable file always runs as a guest.

Signed-in plans, annotations, reading history, last passage and verse, chapters read and text size save to Cloudflare D1 on the dev preview or to SQLite on BigMac on the private site. A session lasts up to 30 days. Changes load on sign-in, reload or returning to the tab outside an editor. A failed save stays in memory until retried or the tab closes. If another device saved first, download the pending library before reloading. The JSON file is a reference copy for recovering edits manually.

Run `npm start` after building for local use at `http://127.0.0.1:4173`. For Tailscale Serve, set `SELAH_ORIGIN` to the exact private HTTPS origin including its port, without a trailing slash. Keep the loopback binding. The server runs the TypeScript source with installed dependencies and serves only the built files in `dist/`. The existing private preview is a separate snapshot. BigMac’s session job `local.selah.preview` serves port 4173 behind HTTPS port 11443. Restart the job after logout or reboot.

The local server’s default database is `~/Library/Application Support/Selah/accounts.sqlite`. Vite uses `development.sqlite` in the same folder. Keep this directory private and outside the project. Passwords are salted and hashed with scrypt. Study data is readable to the Mac account that runs the server. Sessions require both the HTTP-only cookie and the origin-specific device key.

## Architecture and hosting

The browser keeps Vite, hash routes, native controls and the paper theme. Each screen owns its own rendering. The same Zod schemas check passage references and saved studies in the browser and on the server. Search turns a padded reference such as `John 03:016` into `JHN.3.16`. Guest libraries created with older references keep both reflections if the same verse had two different notes.

Hono handles the account API. The SQLite store owns the existing schema and saves a session and new account together. A save checks the active session and expected library revision in one update. Browser sync tracks saved, saving and failed states. Test data belongs in a disposable `SELAH_HOME`.

The [public dev preview](https://selah-reader-dev.rainyday.workers.dev/) uses Worker `selah-reader-dev` and D1 database `selah-reader`. Only `cloud-dist` ships as static files. The account API lives at `/api/selah/` on the same origin. Registration and reading are open. Account data is readable by database administrators. Guest data stays with its browser origin. Keep the private preview available until any transfer is agreed.

For cloud accounts, the browser derives a password equivalent using PBKDF2-SHA256 with 600,000 iterations and a random salt. It sends the result over HTTPS. The Worker saves an HMAC verifier in D1 and keeps the HMAC key in a Worker secret named `PEPPER`. Preserve this secret when redeploying. Replacing it would invalidate existing logins. Authentication limits apply per IP and per username. Cloud requests are limited to 1,900,000 bytes.

Run `npm run test:cloud` to build the cloud edition and check accounts using Wrangler on loopback with a temporary D1 database. For an approved dev update use `npx wrangler deploy --dry-run` and then `npx wrangler deploy` after that build. The existing Worker has its secret and schema. No production domain is configured. Use `SELAH_URL=https://selah-reader-dev.rainyday.workers.dev/ npm test` for guest checks without creating remote accounts.

## Run and check

Use Node 24.12 or later and npm. Run `npm ci`, then `npm run dev -- --host 127.0.0.1`. Run `npm run typecheck` for strict TypeScript checks. The build also runs them. Use `npm run portable` to build the web version and dist/Selah.html. Keep a durable copy outside dist because Vite replaces its output on each build.

The first dev start or build fetches the pinned [Kokoro ONNX model](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) and four voice files. The build checks their hashes and splits the model into four static files. Run the npm scripts so the manifest exists before Vite loads. Selah's code is MIT. The voice worker includes GPL-3.0-or-later eSpeak NG, built from pinned source in [src/client/audio/espeak](../src/client/audio/espeak/FOLDER.md). Keep that folder, its build script and `public/licenses.txt` current, because hosted copies must offer the matching source.

Install test browsers with `npx playwright install chromium webkit`. Start the dev server on port 5173 before `npm test`. Run `npm test -- --portable` for the standalone file. Set SHOTS to a screenshot directory or use /private/tmp/selah-check. Inspect the 390, 768, 1440 and 3440 px screens and the narrow 320 px view. The 390 px WebKit session blocks both APIs and opens the portable file offline. Use `SELAH_CHECK_TYNDALE=1` before the service cutoff for the legacy live check of the NLT edition, long chapters and the KJV fallback after the cutoff. Checks cover reference and text search, notes, bookmarks, highlights, calendar changes, reading completion, saved place, chapter marks, custom plan edits, deletion, reload and layout.

Run `SELAH_URL=http://127.0.0.1:5173/ node tests/kokoro.mjs` for real voice generation. The test downloads two voices from the local site into a disposable browser profile, restores the chosen voice after reload, disables networking and checks that two KJV verses produce sound buffers with a pause and resume in between. It mutes previews, checks the generated audio before replacing the samples with silence, and verifies background cancellation and removal. Use the built Node server URL to include the production browser policy.

Hosted checks use synthetic API.Bible responses in Chromium and WebKit with Pixel 7 and iPhone 13 profiles. The Worker test uses provider fixtures. To verify real access after configuration, open Psalm 23 with each edition, confirm the edition, publisher notice, report request and playback policy, then check a long chapter and a missing verse. Voice checks simulate browser events to verify edition changes, verse tracking and cancellation. For device testing, choose a local voice, pause and resume mid-verse, wait for the next verse, then stop and check the translation.

Check the QR code in the rendered 768 and 1440 px offline-nlt screenshots against the button destination when it changes. Run `npm run test:accounts` after building. It runs the service with a temporary `SELAH_HOME` and uses isolated Chromium and WebKit sessions. Physical phone installation is untested.
