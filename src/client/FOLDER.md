# Browser

- `main.ts` connects routes and actions and stops narration when the page is hidden. `ui.ts` provides shared controls and dialogs. `style.css` styles the reader and its 44 px voice controls.
- `calendar.ts`, `plans.ts` and `notes.ts` render Today, Diary, plans and reflections. `reader.ts` displays chapters, tracks the saved place and read marks, and opens [listening](audio/FOLDER.md).
- `scripture.ts` handles daily readings, editions, view reporting and the `kjv.json` fallback. `search.ts` searches the local text. `nlt.ts` handles the legacy Tyndale fallback.
- `settings.ts` renders preferences, sign-in and the offline guide. `account.ts` manages browser sessions and queued saves. `guest.ts` reads and merges guest libraries. Conflicting notes keep both full versions with a separator line. Plan fields and per-day completion merge by day key, including after a reorder. Duplicate days prefer an identical match so removing one copy cannot take another copy's progress. A conflicting plan save leaves storage unchanged and reloads the other tab's plan into the editor, even when the discarded draft has no name.
