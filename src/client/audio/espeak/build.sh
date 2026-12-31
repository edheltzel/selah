#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
# Builds espeak.js from eSpeak NG 1.52.0. Needs Docker. Run from any folder.
set -eu
IMAGE=emscripten/emsdk:7.0.5@sha256:b65cf3fb6a6737d45401458342164e1e5a1f20b5917bc4dc6c445bae6a0f10c1
SOURCE=https://github.com/espeak-ng/espeak-ng.git
COMMIT=4870adfa25b1a32b4361592f1be8a40337c58d6c

if [ "${1:-}" != inside ]; then
  exec docker run --rm -v "$(cd "$(dirname "$0")" && pwd)":/out "$IMAGE" sh /out/build.sh inside
fi

git init -q /tmp/espeak-ng
cd /tmp/espeak-ng
git fetch -q --depth 1 "$SOURCE" "$COMMIT"
git checkout -q FETCH_HEAD

OPTIONS="-DUSE_ASYNC=OFF -DUSE_MBROLA=OFF -DUSE_LIBSONIC=OFF -DUSE_LIBPCAUDIO=OFF"
# A native build compiles the dictionary and phoneme data.
cmake -S . -B /tmp/native $OPTIONS
cmake --build /tmp/native -j4
# Load the system wchar.h first: eSpeak's macros otherwise rename its declarations.
emcmake cmake -S . -B /tmp/wasm $OPTIONS -DUSE_SPEECHPLAYER=OFF -DUSE_KLATT=OFF -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_C_FLAGS="-include $(em-config CACHE)/sysroot/include/wchar.h"
cmake --build /tmp/wasm --target espeak-ng -j4

DATA=/tmp/english/espeak-ng-data
mkdir -p "$DATA/lang/gmw"
cd /tmp/native/espeak-ng-data
cp phontab phonindex phondata intonations en_dict "$DATA/"
cp lang/gmw/en lang/gmw/en-US "$DATA/lang/gmw/"

emcc -O3 -I/tmp/espeak-ng/src/include /out/phonemes.c /tmp/wasm/src/libespeak-ng/libespeak-ng.a /tmp/wasm/src/ucd-tools/libucd.a \
  --embed-file "$DATA@/espeak-ng-data" -sMODULARIZE -sEXPORT_ES6 -sSINGLE_FILE -sENVIRONMENT=web,worker -sALLOW_MEMORY_GROWTH \
  -sEXPORTED_FUNCTIONS=_phonemes,_free -sEXPORTED_RUNTIME_METHODS=ccall,UTF8ToString -o /tmp/espeak.js
{ echo '/* eSpeak NG 1.52.0. GPL-3.0-or-later. Source and build steps: build.sh and phonemes.c in this folder. Generated, do not edit. */'; cat /tmp/espeak.js; } > /out/espeak.js
