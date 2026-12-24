# Servers

- `server.ts` serves the built reader on loopback. `accounts.ts` handles account requests and `account-store.ts` owns the local SQLite database. Vite uses a separate development database.
- `worker.ts` handles Cloudflare accounts with D1 and the bindings in [wrangler.jsonc](../../wrangler.jsonc).
- `scripture-api.ts` validates API.Bible chapters and playback permissions. `scripture-local.ts` loads the server environment or the root `.dev.vars` for Node and Vite. Cloudflare reads `API_BIBLE_KEY` from the Worker environment.
