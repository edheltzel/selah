# Selah file map

- `index.html` loads `main.ts`, which connects navigation and user actions. `ui.ts` owns common controls and dialogs. `style.css`, `mark.svg`, `covers.webp` and `shepherd.webp` supply the visual design.
- `calendar.ts`, `reader.ts`, `plans.ts`, `notes.ts`, `search.ts` and `settings.ts` render Today, Diary, scripture, plan editing, reflections, search, sign-in and settings. `listening.ts` handles permitted on-device speech, verse tracking and hands-free NLT, NIV, CEV and KJV links to YouVersion.
- `study.ts` defines the shared study schema and checks references against `books.json`. `guest.ts` reads older guest libraries. `scripture.ts` owns daily readings, starter plans, edition selection, API.Bible view reporting and KJV fallback through `kjv.json`. `nlt.ts` handles the temporary Tyndale fallback. `nlt-download.png` encodes the YouVersion link.
- `account-contract.ts` defines account payloads. `account.ts` manages browser sessions and queued saves. `accounts.ts` checks credentials and handles Hono routes. `account-store.ts` owns SQLite storage and session checks. `server.ts` runs the loopback service. `vite.config.ts` connects the development server to a separate database.
- `scripture-api.ts` binds NLT, NIV11 and CEV to API.Bible, validates numbered verses and returns playback permissions. `scripture-local.ts` connects that handler to Vite and Node. `worker.ts` mounts the same route with the `SCRIPTURE_LIMIT` binding.
- `worker.ts` handles cloud accounts with D1 and the same study schema. `wrangler.jsonc` binds the dev Worker to D1 and the rate limiter. `schema.sql` initializes its tables. `_headers` sets the policy for static files in generated `cloud-dist`.
- `package.json`, `package-lock.json` and `tsconfig.json` specify tooling and strict checks. `licenses.txt` includes notices for Lucide, DM Sans, Source Serif 4 and Zod.
- [Design and verification](design_system/FOLDER.md) covers the browser checks and portable build. `dist` is generated.
