# Design and verification

- README.md covers visual decisions, sources and workflows. Artwork.md records the generation prompts.
- check.mjs checks search normalization, optional legacy NLT, the service cutoff, YouVersion links for four editions, the download guide and offline KJV. Simulated voice events check local voice selection, playback controls, verse tracking, edition restoration and navigation. It captures screenshots from isolated browser sessions.
- editions.mjs tests the hosted picker and CEV preference on reload, linked credits, link sharing, mobile playback, NIV permission, combined and omitted verses, usage reporting and fallback using simulated provider and speech responses. scripture-api.mjs tests the Worker route against provider fixtures.
- kokoro.mjs exercises voice previews, downloads, selection, offline playback and removal with real speech synthesis in mobile browser profiles.
- accounts.mjs runs a disposable Node server or a local Cloudflare Worker with disposable D1 using `--cloud` and checks registration, legacy guest references and opt-in import, session isolation, cross-browser saves, conflicts and retries.
- portable.mjs packages built assets, KJV text and license notices in dist/Selah.html and checks the embedded download QR image.
