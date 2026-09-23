# P5 MVP beta readiness audit

Task: `P5-MVP-01-BETA-READINESS-AUDIT` · 2026-09-23 · **P5_BETA_READINESS_AUDITED**

Target: private Android APK beta, 3–10 Korean learners, internet available, no developer PC, ADB, Metro, local server or API key. **Not beta ready.** Frozen P2–P4 learning milestones remain PASS; their deployment environment does not establish external beta readiness.

## 1. Checkpoint and verdict

- Starting branch: `p1-ai-quality-spike`; HEAD: `a7eec53499cb0135758bb8f5867e1d3e07a35b41`; tag: `p4-mvp-ux-cleanup-pass` — all matched.
- Existing modifications to the three P1B human-review JSON files were present before work. Preserved byte-for-byte; 267 tracked benchmark/P1B files fingerprinted and unchanged. `git diff artifacts/benchmark`: empty.
- A standalone, signed APK exists and previously installed/launched without Metro. A normal compatible Android phone can technically sideload it after allowing its installer. A fresh external user's installer/first-run experience has **not** been observed.
- **Neither initial AI nor recall AI can complete independently today.** Both point to `http://127.0.0.1:3000`, which is the user's phone, not an internet backend. Prior live validation required a PC gateway and ADB reverse. No reverse mappings were present during this audit.
- No deployment, runtime/native changes, model changes, catalog changes, data reset, new signing key, paid call or push. Only this audit, status entry and four offline test cases were added. No small runtime fix would by itself close the deployment gates; controls below remain explicit next work.

## 2. Current architecture and runtime dependencies

```mermaid
flowchart TD
  H[Android standalone Home / catalog / meaning / topic preferences] --> S[Initial Speaking]
  H --> T[Android installed offline English TTS]
  S --> R[Microphone permission / AAC M4A in app Documents]
  R --> A[POST /api/v1/transcribe]
  A --> G[PC Node gateway at phone 127.0.0.1:3000 via ADB reverse]
  G --> O[OpenAI HTTPS: gpt-transcribe]
  O --> X[Transcript in app memory]
  X --> AG[POST /api/v1/generate-answer]
  AG --> G
  G --> L[OpenAI HTTPS: gpt-5.6-luna Responses]
  L --> PA[POST /api/v1/analyze-practice via gateway]
  PA --> D[Validated initial story / answer / analysis in local SQLite]
  D --> READ[10 completed reads / SQLite attempts]
  READ --> RECALL[Recall audio in Documents / completed attempt in SQLite]
  RECALL --> RA[Explicit recall AI action: ASR then PracticeAnalysis via same gateway]
  RA --> RD[Persist transcript first / persist feedback / offline reopen]
```

The gateway and OpenAI arrows apply only to explicitly authorized live mode. The default gateway returns fixtures; the installed app does not run a Node server. The three operations are separate requests, orchestrated by the Android app, not a single server pipeline.

| Stage | Runs on / storage | Internet | Developer dependency today | Secret / special environment |
|---|---|---|---|---|
| Launch, Home, question meaning, preferences, Notes | Android + bundled catalog + SQLite | No | None | No; bundled JS, no Metro |
| Question listening | Android native TTS | No during playback | None | Installed non-network English voice; unavailable voice has learner message |
| Initial speaking / recording / playback | Android microphone; app Documents | No | None | Runtime RECORD_AUDIO permission |
| Initial ASR | Android uploader → Node gateway → OpenAI | Yes in live mode | PC + running gateway + reverse | Server key, live flag and authorization flag |
| AnswerGeneration | Android JSON → gateway → OpenAI | Yes | Same | Same |
| Initial PracticeAnalysis | Android JSON → gateway → OpenAI | Yes | Same | Same |
| Initial AI persistence | Android SQLite transaction after all three successes | No | None | Partial initial ASR/generation are not separately checkpointed |
| 10 reads | Android + SQLite unique rounds and idempotency keys | No | None | Existing or manually entered practice script |
| Recall speaking / attempt completion | Android Documents + SQLite | No | None | Microphone permission |
| Recall ASR / analysis | Explicit Android action → gateway → OpenAI | Yes | Same PC/reverse dependency | Server key; successful transcript saved before analysis |
| Reopen history / saved feedback / cold restore | Android SQLite + Documents | No | None | No inference on viewing |

Sources: [App](../App.tsx), [client gateway](../src/ai/adapters/gatewayAiProvider.ts), [initial entry](../src/features/story/InitialStoryScreen.tsx), [initial pipeline](../src/services/learningPipelineService.ts), [recall pipeline](../src/services/recallAnalysisService.ts), [Notes](../src/features/notes/NoteDetailScreen.tsx).

## 3. Exactly three severity levels

**B0 — BLOCKS REAL BETA**: without resolution, external users cannot safely/usefully test the intended flow. **B1 — SHOULD FIX BEFORE BETA**: technically workable but avoidable risk/poor recovery. **B2 — CAN WAIT UNTIL AFTER BETA**.

### B0 — BLOCKS REAL BETA

| ID / blocker | Why it blocks | Minimum resolution / closure evidence |
|---|---|---|
| B0-1 Independent HTTPS gateway and client configuration | Both initial and recall use phone loopback; no reachable beta deployment/configuration. | Independently hosted HTTPS Node service, server-only secret injection, one explicit beta base URL used by both flows; fail startup for incomplete beta configuration. Verify a phone on an unrelated network without ADB/PC. |
| B0-2 Beta gateway authorization, multiuser operation and bounded resource/cost handling | No caller auth. Global tracker permits only two calls per operation per process, so a third ASR fails regardless of user; restart resets it. Bodies are unbounded; upstream requests have no app-defined deadline/concurrency bound. Public ledgers expose diagnostic/error data. | Per-tester revocable tokens, per-token quota/rate/in-flight limit, global spend ceiling and kill switch, request-scoped retry/dedup ownership, body/content limits, upstream deadline/cancellation and bounded concurrency. Restrict diagnostic routes and redact errors. Keep mock isolated. Prove rejection before paid dispatch and multiple users over one server lifetime with synthetic upstream. |
| B0-3 Persistent beta signing / update path | APK is signed by Android Debug. Only a local ignored debug keystore is configured; no managed beta signer or recovery procedure. Distributing this now establishes an insecure/unplanned update identity. | Dedicated retained beta signing key outside Git, protected backup and reproducible release configuration; first beta and next version signed consistently. Test installer update preserving DB/audio. A debug-signed APK is installable; this is a signing/continuity gate, not an installation-format failure. |
| B0-4 Accurate disclosure before first AI upload | Audio and text leave the phone, but learner Settings only says notes/recordings are stored on this device. No explanation of gateway/OpenAI processing or acknowledgement. | Short Korean disclosure before any tester's first AI use: data categories, gateway/operator and OpenAI processing, local deletion/loss boundaries, limitations and contact. A documented pre-distribution briefing/acknowledgement can satisfy a private pilot; full legal/account systems are not required by this audit. Validate actual host/provider retention before making promises. |

B0-1 and B0-2 must close together before exposing a paid endpoint. The remaining external-device smoke evidence in section 9 is a release gate, not a claim that these systems already work.

### B1 — SHOULD FIX BEFORE BETA

| Item | Current evidence / minimum action |
|---|---|
| Client request deadlines and recovery | Native upload and JSON fetch have no explicit deadline/cancel. A hang need not reach the friendly failure UI or retry loop. Bound the wait, restore usable controls, explain connection recovery; avoid stacking server and client retries. |
| Retry policy distinction | Initial: initial + at most one automatic retry per stage. Recall: one call per explicit action, no automatic retry, later manual retries uncapped; reuse saved transcription. This is **not** a universal two-attempt logical-job cap. Define/test that cap with B0-2 without turning the existing global budget into unlimited paid access. |
| Permanent microphone denial | Initial screen mentions Settings/text alternative; Recall only says permission is needed. No `canAskAgain` branch or `Linking.openSettings`. Add clear Settings recovery for both and verify allow/deny/permanent-deny on a disposable profile. |
| Recording interruption / unhandled UI failures | Recording screen cleanup stops playback/timer but does not stop an active recorder on navigation; audit background/back interruption and orphan cleanup without touching saved audio. No React error boundary. Initial `checkExisting()` is an uncaught async read. Add focused recovery after reproduction. |
| Corrupt stored JSON / failed migration | Startup failure is caught but only offers restart; repeated migration error can strand the app. Notes catches invalid JSON syntax but does not revalidate parsed field types before `.map`, so shape-corrupt data can throw. Preserve records and provide recoverable error handling; no reset-on-error. |
| Release permission reduction | Storage read/write, overlay and vibration are unused by learner features; foreground playback permissions exceed the visible foreground-only use case. Remove only with manifest-merge and supported-device recording/playback tests. No permissions changed here. |
| Build identity / support | `versionCode=1`, `versionName=1.0.0` everywhere, no learner-visible build label/contact. Use increasing codes and readable beta versions plus an install/update/help sheet. Preserve application ID. |
| Operability and environment separation | No service supervisor/container manifest, shutdown/draining plan, readiness validation, pinned server runtime/start script or isolated beta env. `/health` reports healthy even without a working live provider/key. Add basic restart policy and secret-presence/config readiness without inference. |
| Diagnostics and transport hardening | Allowlisted structured logs, finite log/ledger retention, no client-provided filename/request text in logs; explicit cleartext-deny base/release policy and negative tests on supported Android versions. Native TTS logs catalog question text, not user recordings. |

### B2 — CAN WAIT UNTIL AFTER BETA

| Item | Private-beta alternative |
|---|---|
| OAuth, accounts, cloud sync, billing, entitlement system | Individually issued beta tokens; local records; operator-controlled usage caps |
| Public Google Play distribution and full public-release legal/store inventory | Private APK delivery with install instructions and factual processing disclosure; public policy/data-safety/terms review before public distribution |
| In-app account deletion / full reset UI | No account exists. Android App info → Storage → clear data, or uninstall, is acceptable when tester instructions explain permanent local loss. This audit performs neither. |
| Production monitoring fleet / crash-reporting vendor / autoscaling | Small service supervisor, health check, redacted bounded logs and a named support contact |
| Branding redesign, icon polish, analytics, catalog expansion | Current display name works; starter-style launcher and placeholder splash do not block pilot learning |

## 4. Backend deployment requirement and controls

Repository contains a usable **local server core**, not a deployment-ready beta backend: [runner](../src/server/runGateway.ts), [HTTP routes](../src/server/gatewayServer.ts), [multipart parser](../src/server/multipartParser.ts), [OpenAI adapters](../src/server/serverOpenAiAdapters.ts). It can run as Node + TypeScript tooling using existing dependencies; `ts-node`/`dotenv` are currently devDependencies and there is no dedicated server build/start artifact. A production-only dependency install is insufficient for the current runner.

| Control | Observed reality | Level |
|---|---|---|
| HTTP and routes | Node HTTP listens on `0.0.0.0`, default port 3000; three POST operations plus health, live call ledger, mock ledger. No TLS termination configured. | B0-1 for external endpoint |
| Live authorization | `(OPENAI_UPSTREAM_MODE=live OR UPSTREAM_MODE=live)` AND `(OPENAI_LIVE_AUTHORIZED=1 OR true)` enables paid calls; provider also requires key. This is operator authorization, **not caller authentication**. | B0-2 |
| Mock handling | Default mock avoids paid calls but produces fixture answers for arbitrary requests. Initial mock metadata even says OpenAI; recall mock is identified separately. Beta must not silently start in mock or use the pipeline's implicit FakeAiQualityProvider defaults. Actual learner callers currently supply gateway providers. | B0-2 release mode separation |
| Secrets/config | Server constructor uses injected `apiKey` or `process.env.OPENAI_API_KEY`. Runner loads ignored `.env.local` then `.env` without overwriting shell values. Adapters default to `https://api.openai.com/v1`. | Boundary present; deployment injection B0-1 |
| Caller auth / quotas | No token verification; Authorization is only mentioned in allowed CORS headers. APK URL extraction is enough to call a future exposed live server. Global 2/operation and 6-total tracker is a temporary experiment guard, not tenancy or persistent spend accounting. | B0-2 |
| Retry ownership | Initial orchestrator retries once; server adapters do not retry/fallback. Recall retries only after learner action. No server request-id deduplication; repeated requests can consume separate paid calls. | B0-2 / B1 policy alignment |
| Multipart / upload | Entire request buffered in memory, then binary parser and Blob copy. Audio prefix, nonempty file and request ID checked. Missing boundary/audio rejected; no byte limit, part/header/count limit, closing-boundary enforcement, strict allowed MIME or trustworthy duration bound. Filename/request ID are untrusted. | B0-2 |
| JSON | Malformed JSON gets 400; valid JSON accepted even without Content-Type or with `text/plain`. No body cap or comprehensive input-contract/field-length validation; output contracts are validated. | B0-2 |
| Time / concurrency | Local Node observed `requestTimeout=300000`, `headersTimeout=60000`, socket timeout 0, no maxConnections. These defaults do not bound upstream inference or app waiting. No AbortController, explicit upstream deadline or configured concurrency bound. | B0-2 server; B1 client |
| Errors / logs / diagnostics | Generic error codes exist, but error strings include raw upstream error body snippets; unauthenticated `/call-ledger` and `/api/v1/call-ledger` return metadata plus such errors. No transcript/prompt success logging; ASR logs client filename/request ID. | B0-2 public diagnostic boundary; B1 log hygiene |
| Health/recovery | Health is process liveness/config mode only, not provider readiness. URL constructed from Host outside error handler; malformed Host can reject the async handler. No app-level request abort/error handling, shutdown hooks or managed restart configuration. | B0-2 reject malformed input; B1 supervision/readiness |
| CORS | Wildcard origins. Native Android does not depend on browser CORS; CORS cannot authorize this app. Disable unnecessary browser surface or constrain if browser clients are added. | B1 |

Offline loopback probes in this audit: valid JSON with missing Content-Type **200**; `text/plain` JSON **200**; malformed JSON **400**; missing multipart boundary **400**; missing audio **400**; unauthenticated call ledger **200**. A new `LiveCallTracker` denied a third ASR after two attempts from any users. No provider fetch was performed by these probes.

Minimum cost strategy: invite 3–10 testers, manually provision a distinct random revocable beta token per tester/install, retain it in secure app storage, and store only its verifier server-side. Apply an atomic per-token request/in-flight limit, daily allowance, bounded audio/input sizes, request idempotency and a global durable paid-call/spend cap with explicit operator reset. Any client credential can be extracted; it is a revocable limited credential, never the OpenAI key. One shared APK-wide token is simpler but a leak compromises every tester and prevents targeted revocation; do not rely on it as the only control. No OAuth required.

Deployment options below are code-based architectural comparisons, **not current vendor quotes or checked service limits**; no external research/network was used.

| Shape | Effort / HTTPS / secrets | Multipart and deadlines | Cost / suitability |
|---|---|---|---|
| A. One small long-running Node service behind HTTPS reverse proxy | Low–medium; existing server fits; managed TLS or proxy cert; host secret/env injection; supervised restart | Direct streaming HTTP ingress with early cap; current app buffers, so bound memory/concurrency; explicit proxy and upstream deadlines | Modest fixed hosting plus metered inference; predictable for 3–10. **Recommended**. No server DB for learning content required; small durable quota/token state is needed. |
| B. Managed container service | Medium packaging/config work; platform HTTPS/secrets/restarts possible | Must verify selected platform body limit, request timeout, memory and instance concurrency; multiple instances require shared quota state | Idle economics/cold starts depend on provider; suitable if configured, no free-tier assumption |
| C. Private HTTPS tunnel to an always-on developer machine | Low setup; tunnel HTTPS but origin secrets/process remain on PC | Tunnel/upload limits and PC uptime must be verified | Useful for supervised internal testing; **fails this beta's developer-PC independence requirement**, regardless of low nominal hosting cost |

Do not expose the existing runner directly. First harden/test it with synthetic providers, then provision option A in a separately authorized task.

## 5. Security and privacy boundaries

### API key evidence

No real credential leak detected in the inspected scopes. Scan output contained paths/counts only, never secret values. It checked likely provider-key/private-key patterns and exact nonempty local environment credential values in memory:

- 574 tracked files at the starting worktree, including source/config/docs/reports; `OPENAI_API_KEY` filename inventory contains only server/tool/test/docs references and empty `.env.example` placeholders.
- 841 reachable Git blobs across all local refs. One test blob/file matched two intentionally synthetic sample key literals in `tests/ai-quality/localApiEnv.test.ts`; neither matched local credentials. Not a credential leak. Dangling/unreachable objects, remote-only history and outside-repository backups were not claimed as scanned.
- All 1,480 decompressed entries of the existing Release APK; no matches. Its 1,601,696-byte Hermes bundle has no `OPENAI_API_KEY` or `ServerOpenAi` marker and does contain the loopback gateway address.
- 289 repository-local evidence/log text files, including ignored artifact reports. No key matches. This does not assert that every operating-system/third-party log has been audited.
- Existing secret-boundary tests also pass. The key is used only by server/tool processes; the local ignored `.env.local` is a server-development credential file, not an APK asset. Pattern scanning is evidence, not proof against every encoded/obfuscated secret.

### Exact data movement

| Operation | Device → gateway | Gateway → OpenAI |
|---|---|---|
| Initial/recall ASR | Actual recorded audio bytes and multipart filename; requestId, duration_ms, file_size_bytes, mime_type | File bytes + filename + MIME, model `gpt-transcribe`. The device URI/path, question and duration field are not forwarded in the transcription form. |
| Initial AnswerGeneration | requestId, questionFamilyId, variantId, English question, Korean meaning, taskType, original transcript, requestedStyle | Prompt assembled from English/Korean question, original story transcript and requested style; system instructions/schema. IDs/taskType are not included in this generated user prompt. |
| Initial PracticeAnalysis | requestId, presented variant/question EN/KO/task, transcriptUsed/rawTranscriptText, generated answer plus pending version ID/style, helpState | Entire request serialized into user content plus system instructions/schema. No initial audio in this JSON. |
| Recall PracticeAnalysis | requestId; attempt/note/family IDs; variant/question/task; recall transcript twice in contracted fields; historical practiced answer ID/text/style; earliest initial AI transcript baseline when available; recommended expressions; help/assistance context; isRecallSpeaking | Entire request serialized into user content plus system instructions/schema. No recall audio in this JSON; it was already uploaded for ASR. |

No contacts, email, account login, topic preferences or complete local DB are sent by these paths. Transport/network metadata such as IP can be visible to the future host/provider. Audio and transcription can contain personal information spoken by the tester.

### Retention truth

- App-owned gateway receives whole uploads into memory; it does **not** stream directly through, write upload temp files, persist audio/transcripts/prompts, or have a server learning database. Buffers/Blob/request strings become collectible after handling; no secure memory-erasure claim. A stalled request can retain memory longer.
- ASR adapter can read a local path when invoked directly as a tool. HTTP route supplies audioBuffer and an empty URI; client-controlled file paths do not reach that fallback in the current route.
- Live in-memory ledger retains operation/model, gateway/OpenAI request IDs, timestamps, HTTP status, latency, usage and error snippets/validation errors until reset/restart. These raw failure strings can contain user data. Mock ledger stores hashes/IDs/context; neither ledger is an authenticated diagnostics API today.
- Console output includes mode, request IDs, family IDs, audio byte counts/MIME and supplied filename. No success transcript/full-prompt/API-key/Authorization logging found. TTS native log includes public catalog question text and voice metadata. Unused dev screen can log raw errors but is absent from learner navigation.
- Both Responses requests set `store: false`. That flag alone does **not** establish OpenAI-wide zero retention. Actual upstream retention/account controls, processing region and future host access-log/body-buffer/temp-file settings are **not verified** here; do not promise deletion or no retention there.

### Disclosure / legal-product inventory

Learner UI has AI labels and a local-storage sentence. It has no accessible privacy/processing explanation, terms, support/contact, first-AI acknowledgement or version display. Dev audio capture's privacy note is not a learner disclosure. For this private beta, B0-4 requires a concise truthful briefing and acknowledgement before upload, including AI fallibility/text-based feedback, internet need, recorded content leaving the phone, deletion limits and contact. No 19+ blanket exclusion is added. Public Play release additionally needs an up-to-date policy/store-data inventory, terms/support and age/jurisdiction review; this audit makes no legal-compliance conclusion and writes no policy.

## 6. Offline data and recovery

| Local data | Location / lifetime |
|---|---|
| Local profile, question catalog, notes, immutable initial story, answer versions/current selection | `just_speak_v1.db` in Expo SQLite's private default directory under app Documents (`files/SQLite` on this Android implementation) |
| Initial transcript, recommended answer/expressions and initial analysis | SQLite `question_learning_records` and related story/answer rows |
| 10-read sessions/rounds, recall attempts, assistance and historical prompt/version IDs | SQLite `practice_sessions` / `practice_attempts`; unique session+round and idempotency constraints |
| Recall transcript, analysis JSON, stages/errors/ownership | SQLite `practice_attempt_analyses`; validated completed outputs and staged transcription reuse |
| ALL_TOPICS/CUSTOM settings | SQLite `topic_preferences`, schema v5; ALL default requires no setup |
| Saved initial/recall M4A | `RecordingOptions.directory='document'`, Expo audio uses app-owned `files/Audio` and DB stores actual URI/metadata. The helper `just_speak_recordings` directory is not the active recorder destination. No cache-only storage. |

Home, meaning, preferences, Notes, manually written story/script, 10 reads, recording, saved playback and saved feedback are offline. Native question TTS is offline **only when an English non-network voice is installed**; missing voice disables listening with a message, without blocking the question/recording flow. Fresh AI transcription/generation/analysis requires internet and a reachable gateway. The whole app does not depend on network at launch.

Saved files/DB survive process restart and same-signer update; P2–P4 evidence and migration/restore tests establish this for the development signing lineage. Schema v5 adds preferences; migration tests preserve older data and recall contract versions. Startup reconciliation flags missing files rather than recreating recordings. Uninstall/clear-storage removes private local data; `allowBackup=false`, no cloud restore/export promise. Ordinary updates must never clear data.

Unsaved recordings are deleted on leaving/re-recording by compensating cleanup. Initial AI only saves after all stages succeed; failed/abandoned initial work is not a durable partially processed Note. Manual save can preserve audio/story for offline use, but a note without a script routes to script preparation and there is no equivalent initial-AI resume on the Note. Recall is more durable: attempt/audio precede AI, successful transcript survives analysis failure.

No user-facing delete/reset function or account system exists. Android clear-data/uninstall instructions are sufficient for this private beta (B2 for an in-app reset). Explain that clearing local data does not retract previous upstream processing. No user files were opened for content or deleted by this audit; tests use isolated SQLite and mocked microphone APIs.

### Failure behavior

| Failure | Current learner behavior / remaining gap |
|---|---|
| Offline, unreachable gateway, 500, upstream/ASR error | On a rejected request initial UI uses learnerCopy; recall uses generic Korean alert. No stack/raw HTTP/JSON/localhost/gateway words rendered from provider errors. Message does not specifically help restore network. |
| Hanging upload/fetch/upstream | No explicit deadline: completion/retry/learner recovery not guaranteed. B0-2 server / B1 client. |
| Invalid AI JSON/output | Contract failure; initial max two attempts then stage-specific friendly error; recall failed status with generic persisted message and explicit retry. No alternate model. |
| Deny microphone once/permanently | Controlled PERMISSION_DENIED caught by screens; initial suggests Settings or text; recall needs Settings guidance. New tests verify grant and both denial states at service boundary, not Android OS dialog. |
| Playback/TTS failure | Generic Korean playback message; missing TTS voice fails availability, stop errors swallowed safely. No cloud fallback. |
| DB/migration/render failure | Startup catches initialization and preserves data; restart-only screen. No global error boundary; shape-corrupt saved analysis and uncaught initial existing-note read need recovery work. |

## 7. Android release / signing / permissions

Existing APK: `android/app/build/outputs/apk/release/app-release.apk`.

- Size: **79,432,886 bytes**; SHA-256: **D96235621FE1B4514D7547D611A91F49BA7DFEEC44DCFB10EC5EB6412ECDBCCF** — matches frozen P4 evidence exactly.
- AAPT: package **com.justspeak.app**, label **그냥 말해**, versionName **1.0.0**, versionCode **1**; minSdk **24**, target/compileSdk **36**; arm64-v8a/armeabi-v7a/x86/x86_64. Release manifest has no debuggable=true. Bundled Hermes JS; updates disabled; Metro not needed.
- `apksigner verify --print-certs`: valid **CN=Android Debug** signer. Public cert SHA-256 **fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c**. Gradle release explicitly selects `signingConfigs.debug`.
- `android/app/debug.keystore` exists locally but is ignored. No persistent dedicated beta signing config/key-management evidence in repo. Private keys were not exposed or generated. Keep beta signer outside Git and backed up; changing signer under the same package cannot be treated as an ordinary replacement update. Do not uninstall the development user's app to accommodate it.
- app.json and Gradle names/versions agree; app.json lacks explicit Android versionCode while native Gradle sets 1. Version 1.0.0 is valid, not an emergency metadata repair, but every tester update needs a controlled increasing versionCode and distinguishable versionName/build label.
- Adaptive/round/monochrome launcher resources exist. Visual inspection found starter-style blue icon and grid/circle placeholder splash. Recognizable display name is correct; branding polish B2, no redesign in this task.

Actual APK requested permissions (including merged library permissions):

| Permission | Classification | Reason |
|---|---|---|
| RECORD_AUDIO | REQUIRED | Actual speaking recordings; runtime prompt |
| INTERNET | REQUIRED | Gateway AI |
| MODIFY_AUDIO_SETTINGS | REQUIRED | expo-audio recording/playback/audio mode |
| ACCESS_NETWORK_STATE | OPTIONAL | Media3 dependency; no product connectivity UI |
| WAKE_LOCK | OPTIONAL | Media3 playback capability; audit foreground playback before pruning |
| FOREGROUND_SERVICE | OPTIONAL | expo-audio media playback service; no learner background-playback control |
| FOREGROUND_SERVICE_MEDIA_PLAYBACK | OPTIONAL | Same; no microphone foreground-service permission present |
| READ_EXTERNAL_STORAGE, maxSdk 32 | UNNECESSARY for learner flow | Recordings are private Documents; old developer export tooling is not a learner feature |
| WRITE_EXTERNAL_STORAGE, maxSdk 32 | UNNECESSARY for learner flow | Same |
| SYSTEM_ALERT_WINDOW | UNNECESSARY | No learner overlay feature |
| VIBRATE | UNNECESSARY | No vibration feature found |
| com.justspeak.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION | REQUIRED library protection | AndroidX signature-level receiver isolation; not a learner permission prompt |

No POST_NOTIFICATIONS or READ_MEDIA_AUDIO/images/video permission in APK. No dangerous-permission removal without regression proof was attempted.

Network config allows cleartext only for exact `127.0.0.1`, `localhost`, `10.0.2.2`, no subdomains; no wildcard or release `usesCleartextTraffic=true`. It has no explicit base-config deny. Current target-36 deployment is intended to deny other cleartext by platform defaults; this audit did not traffic-test every supported Android version. Set explicit deny and keep development exceptions out of beta release when configuring HTTPS; never enable global cleartext. No custom user-CA trust or certificate-verification bypass found.

## 8. Build and validation evidence

No runtime/native changes, so no rebuild/reinstall for ceremony; P4 binary retained and inspected. Reused build evidence establishes a working cached offline build, **not bit-for-bit deterministic clean builds**. Prior P4 report explicitly records an initial wrapper download attempt that was blocked, followed by successful host-cache offline build. Do not rewrite that historical attempt as zero network. This audit itself ran no Gradle invocation and attempted no external networking.

For the next actual binary change, the **first invocation** must use the known cache (verify wrapper distribution/cache availability first; fail without downloading if absent):

```powershell
$env:GRADLE_USER_HOME='C:\Users\Guiny\.gradle'
$env:EXPO_NO_DOTENV='1'
$env:EXPO_NO_TELEMETRY='1'
$env:EXPO_OFFLINE='1'
$env:NODE_ENV='production'
android\gradlew.bat -p android assembleRelease --offline
```

Then record hash/size/signer/merged manifest; install with `adb install -r` only on a matching-signature test install, or use an ordinary installer for the beta acceptance run. Do not wipe the existing primary installation. A local test DB cannot prove installer update continuity.

Current validation:

| Check | Result |
|---|---|
| `npx --offline tsc --noEmit` | PASS |
| Fresh profile + mic permission + secret boundary + multipart focused suites | **4 suites / 13 tests PASS** |
| `npm test -- --runInBand` | **39 suites / 492 PASS / 2 online-only SKIPPED** |
| Added tests | `betaFreshProfile.test.ts`: empty Notes → ALL_TOPICS → exact Home question → first offline Note → idempotent migration preservation. `betaMicrophonePermission.test.ts`: grant, deny once, permanent deny at service boundary. |
| `npx --offline expo install --check` | Up to date; Expo warns offline dependency validation is less reliable. |
| `expo-doctor` | Not run: package absent locally; no dependency changes, network forbidden. Not represented as PASS. |
| Gateway probes | Mock-only loopback, synthetic inputs; behavior recorded in section 4. Server closed afterward. |
| Existing APK | Hash matches frozen evidence; valid debug signature, manifest and decompressed contents inspected. No install or data reset. |
| Benchmark/P1B | Benchmark diff empty; 267 original tracked files unchanged by SHA-256; three preexisting P1B dirty files retained. |
| External networking / OpenAI / cost | **0 external attempts initiated / 0 inference calls / $0**. Local loopback test traffic is not external traffic. Default Jest external-fetch guard remained enabled; online opt-in set to 0 and npm offline. No web/vendor/model lookup or online benchmarks. |

Full Jest printed five `Access is denied.` diagnostics in existing durableAudioExport coverage but exited 0 with all 39 suites PASS; this is not device export verification. No tests were bypassed to obtain PASS.

## 9. Beta smoke matrix and proven capability reuse

**PROVEN** always names its environment. Local/frozen evidence does not certify an external deployment.

| Scenario | Proven / missing | Evidence / acceptance gap |
|---|---|---|
| A. Fresh install | PROVEN isolated data path; NOT YET PROVEN FOR BETA installer + OS flow | New fresh-profile test and migration tests: no Notes, ALL_TOPICS, question, first Note. Existing Home/TTS tests. Need unrelated phone fresh sideload, local English TTS availability, mic prompt and first real Note. |
| B. Existing upgrade | PROVEN development signer; NOT YET PROVEN FOR BETA | P4 `adb install -r` retained history/audio; migration tests. Need beta-key N→N+1 with increasing code via normal installer, unchanged DB IDs/counts/playback. |
| C. Offline launch | PROVEN local architecture/development device | P0 standalone evidence; P4 Home/Notes/cold restore; local tests. Need beta APK airplane-mode launch and historical Notes/playback. |
| D. Gateway unavailable | PROVEN rejected/error paths; timeout missing | Pipeline/recall failure tests + learner copy. Need beta device unreachable/500/time-limit UX and retained recording/history. |
| E. Successful initial AI loop | PROVEN P2 live PC gateway; NOT YET PROVEN FOR BETA | [STATUS P2](STATUS.md): physical M4A, ASR + generation + analysis, SQLite and cold restore. No re-run/no inference here. Need unrelated network + real beta HTTPS/config. |
| F. Successful 10 reads | PROVEN | `readingPracticeLoop`, SQLite unique/idempotency tests; [P4 cleanup](P4_MVP_UX_CLEANUP.md) retained counts/progress. Carry into beta smoke. |
| G. Successful recall loop | PROVEN P3 live PC gateway; NOT YET PROVEN FOR BETA | [P3 live verify](P3_PRACTICE_03B_LIVE_VERIFY.md), [P3 offline](P3_PRACTICE_03A_RECALL_ANALYSIS_OFFLINE.md), recall tests. Need independent HTTPS environment. |
| H. Cold restore | PROVEN development build | P2/P3/P4 force-stop/relaunch and no extra calls; migration/recall restore tests. Repeat once with actual beta artifact. |
| I. Topic preferences | PROVEN | [P4 topics](P4_MVP_TOPIC_PREFERENCES.md), CUSTOM/cold restore/history preservation tests |
| J. Question TTS | PROVEN SM-F731N/local voice | [P4 audio](P4_MVP_QUESTION_AUDIO.md), exact Variant and stop-before-record tests. Fresh phone missing-English-voice recovery still needed. |
| K. Denied microphone | PROVEN service rejection; partial historic UI | New grant/denial tests; P0 denial evidence. Current fresh OS prompt/permanent denial/Recall settings recovery NOT YET PROVEN FOR BETA. |
| L. Malformed/upstream AI failure | PROVEN offline contracts/transport | Initial malformed output max-two tests, recall failure/resume, JSON/multipart probes. Server input limits, stalled requests and public error/ledger redaction remain missing. |

No paid test is required to finish this audit. Frozen model/learning evidence is reusable. Before inviting users, close B0s and exercise beta transport with synthetic upstream; any new live end-to-end verification requires its own explicit bounded authorization, never an audit-side benchmark or model change.

## 10. Recommended next sequence

1. **Next task only: prepare the beta gateway safety/deployment boundary (B0-2 prerequisite to B0-1).** Specify one HTTPS endpoint configuration, per-tester authorization, persistent bounded costs, multiple-user operation, input caps/deadlines, redacted diagnostics and fail-closed beta configuration; implement/verify with synthetic upstream and offline tests. Do not deploy or call paid AI without separate authorization.
2. Deploy the reviewed service in a separately authorized task; configure both Android callers to its HTTPS origin. No cloud sync/account system required.
3. Establish retained beta signing, incrementable build identity and installer update continuity on a disposable beta install; keep primary development data intact.
4. Provide accurate processing disclosure/contact before any upload; address B1 recovery/permissions, then execute missing beta acceptance rows with the actual artifact.
5. Distribute to 3–10 invited testers only after B0 closure. Keep B2 deferred. Audit completion is **not** `P5_BETA_READY`.

Proposed next task: **Model GPT-6 Astra · Reasoning Extra High · `P5-MVP-02-BETA-GATEWAY-SAFETY`**. Not implemented here.

Git checkpoint: commit message `p5: audit MVP beta readiness`; tag `p5-mvp-beta-readiness-audited`. No `beta-ready` tag, no push. The tag identifies the audit commit; the audited runtime is the starting checkpoint above.
