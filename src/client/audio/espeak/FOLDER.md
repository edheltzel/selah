# eSpeak NG

This folder is licensed under [GPL-3.0-or-later](COPYING), unlike the rest of Selah. It turns English text into phonemes for the Kokoro voices.

`phonemes.c` is the small interface Selah calls. `build.sh` compiles it with eSpeak NG 1.52.0 from a pinned commit in a pinned container and writes `espeak.js`. Do not edit `espeak.js`. After changing the source, run `build.sh` with Docker running, then `node tests/kokoro.mjs`. Two builds should produce the same file.
