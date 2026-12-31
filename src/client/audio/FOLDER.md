# Listening

`listening.ts` coordinates permitted speech, verse tracking and YouVersion links. `voice-picker.ts` stops previews when the page is hidden and manages downloads, incomplete cache cleanup and preferences. `kokoro.ts` manages the local cache and worker. `kokoro-worker.ts` uses `kokoro-vocab.json` to synthesize audio. [espeak](espeak/FOLDER.md) supplies pronunciation under the GPL. [The asset script](../../../scripts/kokoro-assets.mjs) builds this worker.
