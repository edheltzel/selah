# Build scripts

`kokoro-assets.mjs` retries transient download failures once, checks the pinned speech files and bundles the audio worker under `public/kokoro-v1/` before development and builds. `portable.mjs` embeds the built reader, KJV text, artwork and notices in `dist/Selah.html` and verifies the download QR image.
