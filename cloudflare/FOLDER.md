# Cloudflare

`schema.sql` initializes the D1 account tables. `npm run build:cloud` copies `_headers` to the root of `cloud-dist/`. Worker bindings live in [wrangler.jsonc](../wrangler.jsonc). Set `API_BIBLE_KEY` as a Worker secret for the target environment before enabling licensed chapters there. Preserve the existing `PEPPER`.
