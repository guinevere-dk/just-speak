# P5-MVP-06C — Private beta RC audit

Audit date: 2026-09-25. Status: **P5-MVP-06C PASS**. This is an RC audit pass; external distribution has not started. P5-MVP-06B PASS remains valid.

## Source and artifact identity

- Branch: `p1-ai-quality-spike`.
- 06B source/tag: `35a60003c50394ba8ded72527d77c7ffd3fed133` / `p5-speaking-to-note-flow-realign-pass`.
- RC source: `e5dd79580ce156a7ff9a75ff0578da922543bca1`.
- Narrow preparatory commits: `2029196` updates the stale disclosure wiring assertion to inspect the current AST nesting; `e5dd795` changes native version metadata only.
- RC PASS tag: `p5-private-beta-rc-pass`, targeting the exact RC source above. Documentation evidence is committed separately after the build.
- Sole canonical RC artifact: `C:\Users\Guiny\Documents\ChatGPT\just-speak\.local-beta\rc-audit\just-speak-1.0.0-beta.3-rc.apk`. Build-output and pulled-device copies are verification copies, not additional designated releases.
- Package: `com.justspeak.app`; versionCode: **4**; versionName: **1.0.0-beta.3**.
- APK bytes: **79,478,770**.
- APK SHA-256: `e56a4359b5c7eba9e28158403b20dc695eba9222ad75145e056fa3dc80c66dda`.
- Signer SHA-256: `CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B` (expected DKSoft certificate, APK signature v2 verified).
- Offline build: `./scripts/buildAndroidRelease.ps1`; Gradle BUILD SUCCESSFUL, 1m49s, 252 tasks (47 executed). Existing primary keystore and DPAPI credential were reused and their hashes checked by the wrapper. No key/password appears here.
- Installed Fold8 APK was pulled and its SHA-256 matched the candidate exactly.

## Lineage and frozen boundaries

All four tags are ancestors of the RC source (`git merge-base --is-ancestor`, exit 0):

| Checkpoint | Tag target |
| --- | --- |
| Gateway | `23143cfb7ae956d89217698fe8048c5863cbd618` |
| Disclosure | `9827c5ed9ca12709e672fc23c7618049dcbab3d8` |
| Signing | `081cf2b7127f18b1fa5685eb86d97b75c6299948` |
| 06B | `35a60003c50394ba8ded72527d77c7ffd3fed133` |

Diff from previous canonical source `5ecc16cc82551aa16f96a6ac2090242256c86153` to 06B:

| Area | Changes / finding |
| --- | --- |
| UX/app flow | App navigation, speaking resolver/screen/submission guard, note detail |
| Tests/docs | Eight test files; IMPLEMENTATION, STATUS, signing evidence document |
| Gateway/network | No changes |
| Disclosure/privacy runtime | No changes; current Speaking still invokes its pipeline within `disclosure.run` |
| Signing/build/release infrastructure | No implementation changes; signing document only |
| Persistence | Exact note+record lookup; deterministic latest-record ordering; preserve selected practice answer with INSERT OR IGNORE |
| Schema/migrations | No changes |
| Other | None |

06C runtime delta is only native version metadata. No gateway URL, provider/model, schema, signing architecture or disclosure runtime change. The previous frozen assumptions remain intact.

## Physical RC device and upgrade

- Current physical device: user-designated **Samsung Galaxy Fold8**, ADB model `SM_F971N`, serial `R5KL803804V`, Android 17.
- ADB originally unauthorized; server restart and user-approved RSA restored `device`. Mandatory smoke subsequently passed on the exact RC installed on Fold8, so **the ADB unauthorized blocker is RESOLVED**. No security bypass. Flip5 reconnection/retest is unnecessary.
- Existing Fold8 beta.2 had expected signer/version but a different APK hash. Installed preserved canonical beta.2 (`fd018bb18398a4bf8c880a52036e3e1be2b71d9912e19a00d4e6a5babe605174`) using `adb -s R5KL803804V install -r`, verified launch, then upgraded with `install -r` to RC: **Success**.
- No uninstall, data clear, database reset or personal recording cleanup. User 10 was not accessed; validation uses user 0.
- beta.2 had no Answer Notes and no saved beta code. It already had a current disclosure acknowledgement. Selected the Home topic as a non-destructive pre-upgrade marker; RC cold launch retained that selection.
- Fold8 folded launch and Speaking entry: PASS. Physical CLOSED→OPENED and later OPENED→CLOSED transitions confirmed by `dumpsys device_state`, with no state override. Expanded Speaking and expanded/folded cold launch: PASS. Question and recording control visible and usable. Both Note practice buttons remained reachable in both states; folded Recall entry and return succeeded. No launch/resize crash or unusable core layout found.
- Status-bar overlap at the top edge exists in beta.2 and RC; settings is reachable by its lower touch area. No layout polish undertaken.
- Fold8 crash buffer contained a historical Samsung launcher crash dated September 20, not a just-speak crash during this audit.
- Final cold launch after code removal restored one Note, all 10 reading records and selected script 2. Both latest submitted audio and immutable initial audio entered playing state without errors after the restart; playback was stopped normally. September 25 crash-buffer filtering returned no fatal/just-speak entries.

## Mandatory smoke progress

| Case | Evidence / status |
| --- | --- |
| A: no existing note | PASS: user recorded 20 seconds after code setup; submit→processing→the Home comparison Answer Note succeeded; MOCK label, submitted question, transcript and recommendation visible |
| B: existing note/history→new Speaking | PASS: after 10 completed reading rounds and selected custom script, Home's normal Speaking opened a fresh recording screen for the same question; second 7-second answer successfully returned directly to that Note |
| C: Note→practice ownership | PASS: opened 10-times reading from Note, user completed all 10 rounds, returned to Note; summary reads total 10 / reading 10 / speaking 0 and 10 completed entries. Recall screen also opened from Note and exited without adding a practice count; no Recall AI request was made |
| D: Back after successful submission | PASS: hardware Back opened the single-note list, with no completed Speaking route available for resubmission |
| E: duplicate completed submission protection | PASS: two rapid submit taps; controls became disabled while processing; exactly one note and one generated version; server ledger shows exactly one successful transcription, generation and analysis |
| Failure recovery | Missing beta code showed a clear error, retained the 11-second recording and stayed in Speaking; no false-success note navigation |
| History/selected script preservation | PASS: after second submission, same one note, all 10 reading records retained with prior timestamps; versions 1 (AI), 2 (custom), 3 (new AI) present, version 2 still selected. Cold launch after code removal retained them |
| Correct latest result | PASS: new AI version 3 accumulated; latest-result audio played the second 7-second answer, explicitly confirmed by the user rather than the first 20-second answer. MOCK text is intentionally deterministic, so text similarity alone was not used as proof |
| Folded/unfolded Note buttons | PASS: screenshots and actual read/Recall entry; details scroll and collapse normally |

## Fresh installation and disclosure

A separate newly created local Android API 36 emulator (`JustSpeakRcFresh`, port 5582, files under ignored `.local-beta/rc-audit/avd`) provided a clean installation without wiping either physical-device or pre-existing emulator data.

- Package absent before installation; exact RC installation returned Success.
- Fresh launch→Home→Speaking→Android microphone permission→record/stop path: PASS.
- Used a 4-second silent emulator capture only to reach the disclosure boundary. This is not evidence of physical speech recognition and produced no learning note or AI result.
- First submit visibly showed **AI 처리 전 안내**, transmission route, details, continue and cancel controls.
- Cancel returned to the captured-answer screen. Submit again showed the first-use notice again: acknowledgement was not silently saved.
- Never confirmed/uploaded the emulator capture. Shut down only this temporary emulator after these checks.
- The initial emulator boot had transient Android system/Google Play services failures; subsequent cold app launch and the above complete UI sequence succeeded. These emulator failures are not counted as Fold8 evidence.

## Automated validation

| Command | Result |
| --- | --- |
| `npm run typecheck` | PASS |
| `npm test -- --runInBand --silent` | 51 suites PASS, 601 tests PASS, 2 online-only tests skipped |
| `npx jest tests/security/aiDataDisclosure.test.ts --runInBand --silent` | 20 tests PASS |
| `git diff --check` | PASS |
| `npx expo install --check` (offline) | Cached dependency compatibility PASS; explicitly unreliable offline |
| `npx expo install --check` (online) | WARN/failing diagnostic: expo 57.0.23 vs ~57.0.25; expo-asset 57.0.17 vs ~57.0.18 |
| `npx expo-doctor` (online, dotenv disabled) | 19/21 checks PASS; same patch differences plus native/app.json synchronization advisory |

Initial full test run found one obsolete exact-string assertion (`disclosure.run(executePipeline)`) after 06B's inline callback change. Fixed only that test to prove each pipeline call is nested in the disclosure action; all 601 tests subsequently passed. No disclosure guard was relaxed.

Dependency upgrades/prebuild were not performed. Native Android files are canonical for this signed build; the online diagnostic advisories are recorded rather than presented as a clean doctor pass.

## Network and access

- Render service `srv-dapr62s9v7es739l8ejg` live shell inspection: `OPENAI_UPSTREAM_MODE=mock`, `OPENAI_LIVE_AUTHORIZED=0`, `BETA_ENV=test`.
- No LIVE activation, production-secret modification, deploy, external APK distribution or beta invitation.
- User explicitly approved issuing/using/revoking one temporary owner-test code. Record ID: `bt_2c795e87-bcca-4335-b271-91bb3f512125`; ASR cap 4, LLM cap 8. Plaintext was transferred through an ephemeral RSA-OAEP encrypted envelope and entered through the ordinary app Settings UI; it was not printed in tool output or source.
- App confirmed the code was saved and explicitly identified the connection as example/MOCK responses. Final server ledger: **2 transcription + 2 answer_generation + 2 practice_analysis**, all successful, corresponding to exactly two completed new-answer flows. ASR usage 2/4, LLM 4/8; no duplicate dispatches.
- Code revoked successfully at `2026-09-25T13:35:43.757Z`. Final inspected server mode remains `mock`, LIVE authorization `0`. OpenAI inference calls: **0**, inference cost: **$0**.
- Local one-time plaintext file and ephemeral transport private key removed after delivery. Device code removed using Settings after revocation; UI confirmed that learning data remained. Restored the original ALL_TOPICS setting. No test learning records or persisted voice files were deleted.
- The 11-second unsaved failure-path recording was canceled through normal Back navigation to open Settings. It was not an existing persisted note/recording. Subsequent 20-second and 7-second real answers completed the successful paths.
- Release bundle scan: correct Render HTTPS URL present, issued test token absent, OpenAI credential pattern absent.

## Working tree preservation

Three existing P1B review JSON changes and two untracked preparation documents were preserved byte-for-byte (SHA-256 snapshot under ignored `.local-beta/rc-audit/preexisting-hashes.json`). They were neither staged nor committed. The generated release source map contains 703 sources and none of these unrelated files.

Local evidence: `.local-beta/rc-audit/` contains pre/post-upgrade UI XML, Fold8 unfolded screenshot, fresh-profile disclosure screenshot, APK identity checks and the original canonical beta.2 copy. It is ignored and is not an external distribution directory.

## Final decision

**P5-MVP-06C PASS.** Exact post-06B artifact, signer, physical upgrade, mandatory A–E smoke, disclosure, fresh installation, history/script preservation and both physical screen states passed. No unresolved release blocker was observed. ADB unauthorized is resolved; 06B remains PASS; Flip5 retest is not required.

Scope/limits: submissions used the explicitly sanctioned MOCK Gateway. This validates flow and persistence, not live ASR/model quality. Fresh-install/first-use disclosure used an isolated emulator; mandatory successful submissions and practice ran on Fold8. Native/app.json and Expo patch-version advisories remain as described above and were not treated as evidence of a failed core RC flow. External beta distribution and LIVE activation remain off.
