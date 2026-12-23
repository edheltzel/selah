# Build scripts

`kokoro-assets.mjs` retries transient download failures once, checks the pinned speech files and bundles the audio worker under `public/kokoro-v1/` before development and builds. `portable.mjs` embeds the built reader, KJV text, artwork and notices in `dist/Selah.html` and verifies the download QR image.

CI selects the Hugging Face CLI with `SELAH_USE_HF_CLI=1`. Local builds use Node fetch. Both paths verify the same pinned digests before writing browser assets.
