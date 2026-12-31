/* SPDX-License-Identifier: GPL-3.0-or-later */
#include <stdio.h>
#include <stdlib.h>
#include <espeak-ng/speak_lib.h>

/* Returns IPA, one line per clause. The caller frees it. NULL means failure. */
char *phonemes(const char *text, const char *voice) {
  static int ready;
  char *result = NULL;
  size_t size;
  if (!ready && espeak_Initialize(AUDIO_OUTPUT_SYNCHRONOUS, 0, "/", espeakINITIALIZE_DONT_EXIT) < 0) return NULL;
  ready = 1;
  if (espeak_SetVoiceByName(voice) != EE_OK) return NULL;
  FILE *out = open_memstream(&result, &size);
  if (!out) return NULL;
  espeak_SetPhonemeTrace(espeakPHONEMES_IPA, out);
  espeak_ERROR error = espeak_Synth(text, 0, 0, POS_CHARACTER, 0, espeakCHARS_UTF8, NULL, NULL);
  espeak_SetPhonemeTrace(0, NULL);
  fclose(out);
  if (error == EE_OK) return result;
  free(result);
  return NULL;
}
