# Selah

- This folder owns Selah’s Cloudflare dev preview, private Bible study web app and standalone guest edition. See [the design notes](docs/README.md) and [file map](FOLDER.md).
- Browser and server code use strict TypeScript. Run `npm run typecheck` and keep schema checks at storage, HTTP and scripture boundaries. Use `study.ts` for canonical references and `account-contract.ts` for the account API.
- Keep accounts on the same origin and local servers on loopback. The public dev Worker uses D1, separate from local accounts. Keep the Worker PEPPER secret out of source and builds. Preserve it across deployments. Keep the SQLite database outside the site and build. Never put passwords, account libraries or session cookies in browser storage. Keep guest import opt-in and check the session and revision before writes.
- Preserve the local storage key `selah.v1` and existing reading progress when changing saved data. Keep user text escaped. Only public chapter identifiers go to the scripture service.
- Use API.Bible through the same-origin scripture handler for hosted NLT, NIV11 and American Bible Society CEV. Keep API_BIBLE_KEY server-only. Never persist licensed text or FUMS tokens. Attribute the actual edition, report views without user IDs, and share references and links. Preserve the KJV fallback. See the design notes for Tyndale sunset behavior.
- Speak only the current chapter with a local English voice. Allow KJV and licensed API.Bible NLT and non-Anglicised CEV. Require explicit written rights and server approval for NIV speech. Legacy Tyndale text stays silent. Keep all four YouVersion recording links chapter-only. Cancel on navigation and leave completion to the reader.
- Hosted Kokoro runs in a browser worker. Keep model and voice downloads opt-in and same-origin. Verify file digests, store only the voice assets and chosen voice identifier, and keep generated chapter audio in memory. Preserve device voice playback in the standalone file. Check changes with `node tests/kokoro.mjs` against the running site in a persistent browser profile.
- Keep the offline NLT button and QR code pointed at the same official YouVersion link. Verify both in the portable build.
- Keep Bible-API.com chapter requests bounded. Never harvest a translation via the API. The local dataset and chapter counts share the same book and verse order.
- Run `npm run portable` after changes. With the dev server running, use `npm test` and `npm test -- --portable`. Keep private browsing data out of screenshots.
- Run `npm run test:accounts` against the built site. Run `npm run test:cloud` for the Worker and disposable local D1. Use only disposable databases for automated signups. Deploy only the cloud build to the dev Worker when requested.
- Keep browser code in `src/client`, server code in `src/server` and common schemas in `src/shared`. Put build tools in `scripts`, checks in `tests` and design notes in `docs`.

- Keep [review checks](.github/workflows/FOLDER.md) separate from deployments. Never pass API.Bible or production credentials to CI.
