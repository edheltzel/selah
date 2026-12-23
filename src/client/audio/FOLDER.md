# Listening

`listening.ts` coordinates permitted speech, verse tracking and YouVersion links. `voice-picker.ts` manages previews, downloads, incomplete cache cleanup and preferences. `kokoro.ts` manages the local cache and worker. `kokoro-worker.ts` uses `kokoro-vocab.json` to synthesize audio. [The asset script](../../../scripts/kokoro-assets.mjs) builds this worker.
