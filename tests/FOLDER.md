# Verification

- check.mjs checks search normalization, optional legacy NLT, the service cutoff, YouVersion links for four editions, the download guide and offline KJV. Simulated voice events check unavailable voices, local voice selection, playback controls, verse tracking, edition restoration and navigation. It also checks that a late speech event cannot restart a hidden reader. It captures screenshots from isolated browser sessions.
- editions.mjs tests the hosted picker and CEV preference on reload, linked credits, link sharing, mobile playback, NIV permission, combined and omitted verses, usage reporting and fallback using simulated provider and speech responses. scripture-api.mjs tests the Worker route against provider fixtures.
- visibility.mjs simulates a hidden page and its return for both speech suites.
- kokoro.mjs exercises muted voice previews, downloads, selection, offline playback, selector sizing and partial download cleanup with real speech synthesis in mobile browser profiles. It checks the generated samples before zeroing them for silent playback and tests leaving the page during preview, preparation and playback.
- accounts.mjs runs a disposable Node server or a local Cloudflare Worker with disposable D1 using `--cloud` and checks registration, legacy guest references and opt-in import, session isolation, cross-browser saves, conflicts and retries.
