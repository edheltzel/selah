# Selah

See the [README](README.md) to install Selah. Start in [src/client/main.ts](src/client/main.ts) for navigation and [src/client/style.css](src/client/style.css) for appearance. The root `index.html` loads both through Vite.

| Folder | What to edit |
| --- | --- |
| [src/client](src/client/FOLDER.md) | Reader, daily plans, journal, settings and browser storage |
| [src/client/audio](src/client/audio/FOLDER.md) | Listening, voice downloads and on-device narration |
| [src/server](src/server/FOLDER.md) | Node server, Cloudflare Worker, accounts and API.Bible |
| [src/shared](src/shared/FOLDER.md) | Study data, references and account contracts |
| [src/assets](src/assets/) | Artwork, logo and download QR code |
| [public](public/FOLDER.md) | Voice samples and static files |
| [cloudflare](cloudflare/FOLDER.md) | D1 schema and response headers |
| [scripts](scripts/FOLDER.md) | Voice assets and standalone HTML packaging |
| [tests](tests/FOLDER.md) | Browser, account and scripture checks |
| [docs](docs/README.md) | Design notes, licensing and deployment, with README screenshots in `images` |

Use Node 24.12 or newer. Run `npm ci`, then `npm run dev`. Keep the dev server running for `npm test`. Run `npm run portable` before `npm start` or `npm test -- --portable`. The first build downloads the pinned speech assets.

`dist/` and `cloud-dist/` contain generated files. Keep local secrets in the ignored root `.dev.vars`.
