# P4 MVP core entry flow (2026-09-22)

## Previous Home audit

The old screen showed a P0 development subtitle, topic/task badges, a Korean family title, the English prompt inside a small card, a question-cycle button, two large answer actions, and a local SQLite notice. The English prompt was visible, but the development text and competing actions weakened its priority. Korean meaning was already hidden behind a toggle. Question selection lived inside Home, so leaving and returning to the tab reset it. There was no question playback or settings entry.

## Implemented entry

The visible order is the English question, one prominent `말하기 시작` button, compact meaning/change controls, and the existing bottom navigation. Settings is a small header action. Meaning uses the existing static `meaning_ko` value and does not change the selected variant. The current variant ID lives in `App` for the session and survives Home remounts. Change-question cycles through the existing 10 variants without an immediate repeat. Question playback is omitted because no local/native playback implementation exists.

On Start Speaking, the selected family and variant are passed without reselecting. A new family note opens `InitialStoryScreen` with that exact variant. An existing family note with a current answer opens `RecallSpeakingScreen` with the selected variant as a question override; its visible prompt and any completed attempt use that exact ID, prompt, and version. The existing note and answer version are reused. An existing note without a current answer opens its detail with a script-preparation message; its immutable InitialStory is not overwritten.

## Validation

- `npx tsc --noEmit`: pass.
- `npm test -- --runInBand tests/homeEntryFlow.test.ts`: 7 pass.
- `npm test -- --runInBand`: 31 suites pass, 430 tests pass, 2 online-only tests skipped. Default suite external fetch attempts: 0.
- `git diff -- artifacts/benchmark`: empty.
- Gradle `assembleRelease --offline`: pass. The first sandboxed invocation could not use the Gradle cache; the same wrapper command succeeded with local cache access.
- Release APK: 79,419,374 bytes; SHA-256 `9E70F88544420884A1F060998697C19332A1E49A8497D51DFF13FEEDDA298F63`; last write 2026-09-22 11:52:19 UTC.
- Physical device: Samsung SM-F731N (`R3CW70K1F9N`). Installed via `adb install -r`. Metro was not running or needed.
- UI hierarchy: launch showed `var_travel_desc_1` prompt and one primary action; meaning revealed the matching Korean text, then hid it; next showed `var_travel_desc_2`; Start Speaking showed that exact English prompt in the existing-note recall recording flow. Back returned to Home with `var_travel_desc_2`; Notes opened and returning to Home kept that prompt. Settings opened. No microphone recording was made.
- All five seeded question families already had notes on this physical device, so the new-note InitialStory route was validated by focused code tests rather than a device data reset.
- Gateway was not started. No AI provider was invoked. Paid API cost: $0.
- `expo install --check` reported dependencies up to date in offline mode (the tool warns that offline validation is less reliable). `expo-doctor` was not locally installed or cached, so it could not run without a network download.

Next user-facing gap: local question audio playback (`질문 듣기`).
