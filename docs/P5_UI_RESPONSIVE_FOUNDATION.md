# P5-MVP-07 UI / responsive foundation

## Pre-edit inventory (2026-09-25)

Baseline: `8c4ffe1`, branch `p1-ai-quality-spike`. Existing three P1B JSON modifications and two untracked beta preparation documents are unrelated and preserved.

| Area | Original problems |
| --- | --- |
| Root / all screens | React Native core SafeAreaView does not handle Android insets; repeated nested wrappers; bottom tabs have fixed height 110 / bottom padding 48. No shared width constraint. |
| Home | Emoji listening button; settings text competes with helpers; full-width question and CTA on large windows. |
| Speaking / processing | Record and submit have equal filled weight; no elapsed recording display; fixed bottom padding; question/meaning and status lack hierarchy. |
| Note list / empty state | Shadow + border on every row; decorative emoji; unconstrained lines; empty state cannot scroll on short windows. |
| Note detail | Header maxWidth 240; many nested colored/bordered cards; small 11–13dp feedback; practice buried after feedback; repeated practice headings; white playback label on white surface. |
| Read 10 Times | Heavy outlined/shadowed script; repeated completion headings; rigid header and horizontal labels; emoji CTA. |
| Recall | Separate question, instruction, hidden-script, recording cards compete; repeated instructions; emoji microphone. |
| Settings | Topic controls, beta access, disclosure and local-data explanation have equal cards; no meaningful group hierarchy; two-column topic labels can collide at large font scale. |
| Disclosure / script editor | Disclosure uses StatusBar.currentHeight, fixed bottom padding and unconstrained paragraphs; editor lacks a scrollable keyboard-aware modal. |
| Startup / onboarding | Startup and failure rely on core SafeAreaView. There is no independent onboarding route; first-use states are Home, empty notes and disclosure. |

Settings inventory: ALL/CUSTOM topics (question filtering, beta required), individual topic selection (beta required), beta code input/validate/save/clear and connection state (beta required), disclosure review/acknowledgment (required), device-local learning-data explanation (required). No new settings are needed.

## Reference analysis and direction (before implementation)

- [Speak](https://www.speak.com/): speaking-first task hierarchy and concise prompts; use question → voice action → result as the visual sequence. No branding or artwork copied.
- [Google Recorder](https://support.google.com/pixelphone/answer/16267367?hl=en): explicit recording state and distinct record/stop/save interactions; use a central microphone with elapsed time and textual state.
- [Android adaptive layouts](https://developer.android.com/develop/ui/compose/layouts/adaptive/use-window-size-classes): make decisions from available window space rather than device model; this app needs a constrained single column, not a forced two-pane layout.
- [Expo safe areas](https://docs.expo.dev/versions/latest/sdk/safe-area-context/) and [vector icons](https://docs.expo.dev/guides/icons/): root/provider-based insets, separate modal roots, one vector family.

Shared direction: warm neutral page, white reading surface only when useful, dark ink, muted secondary text, one indigo action color, red reserved for recording/error. 4/8/12/16/24/32 spacing rhythm; 12dp surface/button radius, circular record control. Body 16/26, section 18/26, page 24/32, question 26/36 (22/32 on narrow widths); no tiny text to squeeze content. Feather outline icons at 20–24dp; 48dp touch targets. Only one filled primary action per stage.

Width policy: <360dp or enlarged text uses narrow spacing/stacking; phone margins 16–24dp; >=600dp centered content. Reading/note maximum 680dp; focused Home/Speaking maximum 560dp. Insets belong to the app shell once and to each independent native modal once. Android IME needs a height-adjusting KeyboardAvoidingView in this edge-to-edge build; adjustResize alone did not keep the save button fully visible. Modal content scrolls within the remaining height.

## Implementation

### A–B. Audit and visual direction

The pre-edit inventory and reference analysis above were completed before changing screens. Shared `src/ui/theme.ts` and `src/ui/primitives.tsx` consolidate color, spacing, text, constrained columns, headers, scroll containers, vector icons, actions and recording states. These are small primitives rather than a new navigation or component framework.

### C. System insets

React Native core SafeAreaView plus fixed tab padding caused the original Android overlap. The app now has one `SafeAreaProvider` / `SafeWindow`; startup, error, Home, Speaking, notes, reading, Recall and Settings share it. Each independent native disclosure/editor modal has its own provider/window. Screens themselves add no second safe area.

SafeWindow respects top/left/right/bottom native insets, including zero values, without permanent status/navigation padding. The bottom tab bar uses its content height instead of the former height 110 / padding 48. KeyboardAvoidingView uses Android `height` / iOS `padding`; while IME is visible, the extra bottom safe inset is omitted. Settings and the editor remain scrollable with tappable save/cancel controls. iOS behavior is implemented but not validated in this Android milestone.

### D. Responsive strategy

| Available window | Behavior |
| --- | --- |
| <360dp | 16dp horizontal margin, 22/32 question type, single-column topics, helpers wrap |
| Normal phone | 24dp margin, 26/36 question type, one content column |
| >=600dp / wide | Centered column; max 560dp Home/Speaking, 680dp reading/note/settings; no forced two-pane UI |
| Font scale >=1.3 | Settings topics stack even on normal/wide windows |
| Height <720dp | Reduce recording-area whitespace; preserve fonts, 88dp mic and 52dp submit target |

### E. Screen changes

- Home: question and `말하기 시작` dominate; listening/meaning/next-question helpers and Settings use restrained icons. All existing actions remain.
- Speaking: one central microphone, textual idle/recording/ready states, elapsed time, secondary re-record and a filled submit action only when ready. Processing shows progress and a disabled action. No Recall entry was added.
- Answer Note: flexible header, readable script and immediately reachable practice controls, calmer sections for original speech/recommendation/feedback, fewer nested cards. Long content scrolls; audio playback text contrast is fixed. New-script modal handles IME.
- Read 10 Times: clear progress, readable script, prominent completion action and quieter continuation/exit. Counting rules are unchanged.
- Recall: retain question, optional script peek, recording and existing saving flow; remove competing instruction/hidden-script cards.
- Settings: `학습`, `베타 연결`, `개인정보·데이터`. Preserve ALL/CUSTOM, all topic toggles, code validation/save/clear, connection status, disclosure review and local-data explanation.
- Note list/empty state: simple separated rows, vector empty icon, scrollable content. There is no standalone onboarding route.

### F–G. Icons and copy

Feather through `@expo/vector-icons` replaces microphone/notebook/book/robot/playback emoji decoration with one outline family (or clear text where an icon adds nothing). Icons are bundled through expo-font; they load offline. Typical icon size is 20–24dp, large recording icon 32dp, button targets >=48dp. User-generated text is untouched.

Examples: note tab `연습 대본` becomes `답변·연습` while the actual script retains its heading; redundant `연습 시작하기` card heading and duplicated button explanations are removed; Recall drops `질문`, `녹음 안내` and the separate “script hidden” card while retaining the meaningful peek guidance; completed reading keeps one completion heading. Necessary distinction between selected practice script and a newly generated recommendation remains.

### H. Functional boundaries

Home always enters a new answer, including when the Family already has a note. Four emulator submissions returned to the corresponding note. Practice starts from the note, never normal Speaking. Opening reading/Recall did not fabricate practice completions (history remained 0). Existing domain/repository tests cover history preservation, selected script preservation, submission idempotency, and DB constraints; no domain/storage/schema code was changed.

The first AI disclosure still appears, cancel prevents transfer, and a later submit presents it again until acknowledged. This was exercised in the isolated emulator; existing disclosure tests remain. AI content/prompt/schema/model routing was not redesigned.

## Validation and evidence

### I. Device matrix

All screenshots and local logs are under ignored `.local-beta/ui-audit/`. Screenshots are actual Android captures, not mockup renders. Density is 420dpi on the isolated Android API 36 emulator `JustSpeakUiQa` (`emulator-5584`); existing `emulator-5580` was left untouched.

| Target | Result | Evidence / scope |
| --- | --- | --- |
| Flip5 SM-F731N | **PASS (2026-09-26)** | Android 16, 1080×2640px / 480dpi (360×880dp). Home, real recording/ready/processing/submission, Note/list/history, Read/Recall, Settings, disclosure review, Settings/editor IME, 3-button navigation and cold restart passed. Same-signer install -r; no uninstall/data clearing. |
| Narrow 320×640dp (840×1680px) | PASS | Home, idle/ready/processing, Note, Read, Recall, Settings. Final short-window spacing makes submit fully visible above gesture area. |
| Normal ~411×914dp (1080×2400px) | PASS | Home, idle/recording/ready/processing, Note/list, Read, Recall, Settings, disclosure cancel/re-prompt, Settings/editor IME. |
| Wide 840×914dp (2205×2400px) | PASS | Same eight major screens; centered bounded content, no clipped controls or stretched paragraphs. |

Screenshot index (relative to `.local-beta/ui-audit/`):

| Screen | Narrow | Normal | Wide |
| --- | --- | --- | --- |
| Home | narrow-home.png | normal-home-final.png | wide-home.png |
| Speaking idle | narrow-speaking-final.png | normal-speaking-idle.png | wide-speaking-idle.png |
| Ready | narrow-ready-final.png | normal-ready.png | wide-ready.png |
| Processing | narrow-processing-final.png | normal-processing.png | wide-processing.png |
| Answer Note | narrow-note.png | normal-note.png | wide-note.png |
| Read 10 Times | narrow-read.png | normal-read.png | wide-read.png |
| Recall | narrow-recall.png | normal-recall.png | wide-recall.png |
| Settings | narrow-settings.png | normal-settings-final.png | wide-settings.png |

Keyboard evidence: `qa-ime.png` (Settings, corrected), `normal-editor-ime.png` (new-script modal). Earlier `normal-settings-ime.png` and `narrow-ready.png` are pre-fix captures, not the final acceptance evidence. Normal-height screenshots remain valid after the final compact-height-only change.

Additional checks: 3-button navigation reserves its larger 48dp bottom inset (`normal-threebutton-home-final.png`, `normal-threebutton-speaking-final.png`), and font scale 1.5 keeps Home actions reachable and topics in one column (`normal-largefont-home.png`, `normal-largefont-settings.png`, `normal-largefont-topics.png`). After changing wide/phone dimensions, the emulator launcher required a restart for its own navigation buttons to redraw; no app/native change was needed. A legacy immersive policy command did not hide bars on this API 36 image, so `normal-hiddenbars-home.png` is not evidence of zero-inset runtime validation. Native zero insets are handled without an arbitrary fallback, but a forced hidden-bars runtime check remains unverified. Font scale, navigation mode and window size were restored after tests.

### Flip5 completion evidence (2026-09-26)

The user unlocked the primary device and authorized continuation. The previously blocked physical smoke is now complete; no application source change was needed during this continuation.

- Actual microphone capture: 3,373ms, 49,178-byte `audio/m4a`, Document storage asset state `verified`. Local MOCK received one transcription, one answer generation and one analysis (49,923-byte multipart ASR request). Rapid repeated submit taps still produced only one pipeline and one new learning record. This validates UI/recording/flow, not speech quality or live AI.
- The corresponding existing travel note opened immediately. Its selected Udo practice script, history 4 (1 read + 3 recalls) and reading progress 1/10 remained. The new recommendation was added as another version without changing selection. Home subsequently entered a fresh Speaking screen, not Recall.
- Read and Recall controls were reachable above the system navigation bar. No read completion or Recall save was fabricated: all 39 existing PracticeAttempts and all 13 PracticeSessions stayed identical. The editor accepted a temporary test string and canceled without saving a version.
- Settings retained every topic/beta/privacy control. Both the beta code input and new-script modal kept actions above the Samsung keyboard. Disclosure review remained scrollable with unchanged content.
- Before/after SQLite snapshots confirm unchanged InitialStories (7), selected-answer pointers (7), PracticeAttempts (39), PracticeAttemptAnalyses (8), topic preferences and catalog rows. Existing audio/answer/learning rows are identical. Exactly one audio asset (13→14), one AnswerVersion (8→9) and one learning record (5→6) were added; note count remained 7. All 13 pre-existing audio files retained their SHA-256 hashes.
- Reinstalled the standard development APK and cold-started it. The selected script, history and reading progress remained; the new persisted audio played with the `듣기 중지` state and returned to idle. The app was left on Home.

Physical screenshots: `flip5-home.png`, `flip5-speaking-idle.png`, `flip5-recording.png`, `flip5-ready.png`, `flip5-processing.png`, `flip5-note.png`, `flip5-read.png`, `flip5-read-controls.png`, `flip5-recall.png`, `flip5-notes.png`, `flip5-history.png`, `flip5-settings-top.png`, `flip5-settings-ime.png`, `flip5-disclosure.png`, `flip5-editor-ime.png`, `flip5-existing-note-new-speaking.png`, `flip5-restored-note.png`, `flip5-playback-after-restart.png`, `flip5-final-home.png`. Preservation evidence: `flip5-data-preservation.json`, `flip5-audio-before.json`, `flip5-audio-after.json` and local SQLite snapshots; these private local artifacts are not committed.

### J. Automated validation

| Command | Result |
| --- | --- |
| `npm run typecheck` (`tsc --noEmit`) | PASS |
| `npm test -- --runInBand --silent` | **52 suites PASS; 611 tests PASS; 2 online-only skipped; 613 total** |
| `npx expo install --check` | Existing advisories only: expo 57.0.23 vs ~57.0.25; expo-asset 57.0.17 vs ~57.0.18 |
| `npx expo-doctor` | 19/21; existing native/app.json sync and the same patch advisories |
| `android/gradlew.bat -p android :app:assembleDebug --offline --no-daemon --no-configuration-cache --console=plain` | BUILD SUCCESSFUL (final standard build 1m17s) |
| `git diff --check` | PASS |

Baseline 601 passes increased by 10 responsive/inset/icon/action tests; none deleted. Existing Home mocks and disclosure/copy source checks follow the shared components without weakening behavioral checks. No broad upgrade/prebuild was run. Added compatible UI dependencies: react-native-safe-area-context ~5.7.0, @expo/vector-icons ^15.1.1, expo-font ~57.0.4 (same already-transitive font version). The two advisory packages stayed unchanged.

### K. Frozen infrastructure / QA isolation

Gateway architecture: unchanged. Render configuration: unchanged. Disclosure semantics: unchanged. Signing architecture: unchanged. AI provider/models/prompts: unchanged. DB schema: unchanged. **MOCK; LIVE OFF.** No external distribution or P5-MVP-08 work.

The isolated emulator used a local test-only Metro resolver overlay for the Gateway base URL, with the unchanged real authorization/disclosure flow and a new local MOCK server. Its process blocks external fetch and explicitly uses `isLiveCallAuthorized:false`; four real emulator-microphone recordings exercised twelve local MOCK pipeline requests. These are UI/flow evidence, not speech-quality or live-AI evidence. Initial endpoint troubleshooting sent invalid local-token access checks to the existing Render authentication endpoint; no audio/inference was sent by those rejected access checks. Temporary root Metro config was removed after QA builds; tracked gateway/config/native files are unchanged. The standard APK installed on Flip5 contains the original configured endpoint and no QA resolver overlay.

Cleanup: the test code was removed through Settings (learning data retained), revoked in the isolated local server DB, and its local plaintext token file removed. The temporary MOCK server was stopped; its ADB reverse was removed and only emulator-5584 was closed. Emulator data, recordings and evidence files remain available locally. The physical-device install was not removed.

For the 2026-09-26 physical continuation, the same QA APK was temporarily installed with install -r. The existing beta credential ciphertext and its status were backed up only inside the app's private directory, without decrypting/exporting the credential. After local MOCK verification they were restored byte-for-byte (SHA-256 comparison), and the temporary backup files were removed. The original standard APK was reinstalled, the temporary local tester token revoked, plaintext test-token file deleted, the temporary server stopped and the physical-device ADB reverse removed. Existing Render configuration was not changed; only a read-only health check was made from the host. Total milestone MOCK pipeline requests: 12 emulator + 3 physical, external AI calls 0, LIVE authorization OFF.

Local APKs, both **development artifacts**, not new private-beta release candidates:

- `just-speak-ui-standard-debug.apk`: SHA-256 `c6d070f929ae865c112f318f80ee0ed3b47409ee6ce97d86431f1bfdac7004fb`; Android Debug signer `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`, matching the prior Flip5 install. versionCode 4 / 1.0.0-beta.3 are existing metadata, not a new release designation.
- `just-speak-ui-local-qa.apk`: SHA-256 `332dc99ea38c80eb67eafde11d432dadf03fa6707a72a7f21ccd7782e12e7065`; local MOCK test artifact used by the isolated emulator and temporarily by Flip5, then replaced on Flip5 with the standard APK.
- Historical canonical `.local-beta/rc-audit/just-speak-1.0.0-beta.3-rc.apk` remains byte-identical: SHA-256 `e56a4359b5c7eba9e28158403b20dc695eba9222ad75145e056fa3dc80c66dda`. It is historical functional evidence; a new final build/audit is required before future external distribution.

### L. Working tree

P5-MVP-07: App shell; new ui/theme and primitives; Home, Speaking, notes, reading, Recall, Settings/disclosure/beta-access and inactive Expressions icon cleanup; three dependency entries/lock; responsive test plus three existing test updates; this report and STATUS/IMPLEMENTATION entries.

Pre-existing unrelated changes preserved by SHA-256 comparison: `human_audit_decisions.json`, `stage2_ai_assisted_final_review.json`, `stage2_review_audit_summary.json` under `artifacts/p1b-stage2/stage2_screening_1789824272596/human_review/`; untracked `docs/P5_BETA_SIGNING_PREP.md` and `docs/P5_PRIVATE_BETA_OPERATIONS_PREP.md`. No staging of these files.

### M–N. Remaining work and verdict

No severe visual defect remains in the tested emulator widths. Very long notes and enlarged text intentionally scroll; Settings retains all 13 topic choices and therefore needs scrolling. Dark mode/tablet split panes and AI-feedback content redesign are outside this milestone.

The 2026-09-25 lock-screen blocker was resolved on 2026-09-26. Flip5 core screens and narrow/normal/wide emulator validation now pass. Fold8 is not required. Forced hidden-bars runtime testing remains a recorded coverage limitation, not an observed defect; the standard native inset mechanism handles zero without fixed fallback padding.

Only after this PASS, checkpoint the focused UI/source/tests/docs changes from base `8c4ffe1` on `p1-ai-quality-spike` with commit `feat: establish responsive ui foundation` and tag `p5-ui-responsive-foundation-pass`. The unrelated P1B/preparation files must remain outside that commit. No external distribution or P5-MVP-08 work is included.

**P5-MVP-07 PASS**
