# P5-MVP-02 — Beta Gateway safety

Date: 2026-09-23. Starting checkpoint: `a0f95bbef12e64abc7442c6bca3e16634574153b`, `p5-mvp-beta-readiness-audited`, branch `p1-ai-quality-spike`.

**B0-2 implemented and validated locally with MOCK upstream. This is not P5_BETA_READY.** B0-1 (independent HTTPS endpoint), B0-3 (sustainable signing), and B0-4 (disclosure before first upload) remain open. No deployment or real inference was performed. Production models and Android learning schema are unchanged.

## Runtime and trust boundaries

```mermaid
flowchart LR
  UI[Android: beta access Settings] --> KS[Android Keystore AES-GCM]
  KS --> CT[GatewayTransport: central Bearer authorization]
  CT --> GW[Authenticated Gateway]
  GW --> DB[(Separate server SQLite: token hashes and usage)]
  GW --> LIMIT[Bounded body + per-token/global admission]
  LIMIT --> RES[Atomic durable attempt reservation]
  RES --> MOCK[MOCK upstream: this validation only]
  RES -. future authorized deployment .-> OA[OpenAI: server secret only]
  LOCAL[Home / Notes / reading / TTS / playback] --> ANDROID[(Android learning DB and Document audio)]
```

Current Android URL remains `http://127.0.0.1:3000`; device testing used local ADB reverse, then removed it. External beta networking remains unproven. Client rejects arbitrary HTTP endpoints; Android explicitly denies base cleartext and retains only existing development host exceptions. Future deployment must terminate HTTPS and set the nonsecret URL in `src/config/gateway.ts`.

## Authentication and local administration

- One random 256-bit opaque token per tester (`randomBytes(32)`); no shared APK secret, password, account system, or OAuth.
- Server stores SHA-256 lookup hash, random safe record ID, optional nonsensitive label, created/revoked timestamps and optional reduced ASR/LLM ceilings. No plaintext recovery endpoint exists.
- All three AI routes require Bearer auth before attaching body readers or sending `100 Continue`. Missing, invalid and revoked tokens have distinct safe errors. Revocation is rechecked at dispatch; already-sent upstream work cannot be recalled.
- `GET /api/v1/access` validates a credential without inference or quota use. Android saves it only after validation, clears the entry field, and never redisplays the stored value.
- Android uses a small native module with a non-exportable Android Keystore AES-256 key and AES-GCM ciphertext in `noBackupFilesDir/beta_access.enc`. SharedPreferences holds status only. No SQLite/AsyncStorage/plaintext fallback. Loss of key or corrupt ciphertext requires re-entry. Uninstall removes local access; compromised/rooted devices remain outside this guarantee.
- Missing credential fails on the client before native audio upload or fetch. Offline features do not invoke this auth layer.

Local admin commands (run from repository root, not through HTTP):

```powershell
npm run beta:token:create -- --store .local-beta/gateway.sqlite --label tester-01 --output-file .local-beta/secrets/tester-01.token
npm run beta:token:list -- --store .local-beta/gateway.sqlite
npm run beta:token:revoke -- --store .local-beta/gateway.sqlite --id <safe-record-id>
```

Create can set `--asr-limit` and `--llm-limit` to reduce that token's configured daily ceilings. The output file must be under `.local-beta/secrets`, end in `.token`, not follow a redirected parent path and not already exist. With this option stdout contains only the safe record ID. `--stdout` is an explicit alternative for a trusted interactive terminal; do not use it in automated/task logs. List returns safe metadata and current UTC-day counts, never hashes or bearer values. Revoke uses the safe record ID. Rotate by revoking the old record and creating a new token; historical usage remains. A new token gets its own allowance, while the global breaker still applies.

Deliver each file privately to its intended tester, then delete the temporary plaintext file. Git ignore is not access control: restrict operator folder/backup permissions (owner ACL on Windows, private directory/file modes on Linux); do not sync secret delivery files. Do not reuse the Android `just_speak_v1.db`. The operational store rejects existing foreign tables/application IDs.

## Persistent accounting and limits

`BetaStore` reuses the installed `better-sqlite3`, with WAL, FULL synchronous writes, foreign keys and an IMMEDIATE transaction. Tables are `beta_tokens`, `usage_windows`, `upstream_attempts`; all are server operational state. Runtime DB/WAL/SHM and token files are ignored by git.

| Event | Durable upstream-attempt increment |
|---|---:|
| Missing/invalid/revoked auth, bad MIME/JSON/multipart, oversized or incomplete body | 0 |
| Rate/concurrency/quota rejection or missing live configuration | 0 |
| Immediately before each upstream dispatch | 1 |
| Sent attempt fails, times out, or returns invalid JSON/output | Still 1 |
| A client retry actually dispatches again | Another 1 |

ASR has a separate per-token bucket; answer generation and practice analysis share the LLM bucket. Both increment the persisted global daily attempt breaker. Windows reset at **00:00 UTC**, not local midnight. Checking and incrementing all counters happens in one synchronous transaction; two requests cannot both spend the last allowance. Reservation and dispatch have no asynchronous gap. A process crash in the tiny interval after commit and before sending may conservatively overcount one attempt; unknown attempts are never refunded. This is cost bounding, not exact billing.

Per-token/global concurrency is held from authenticated upload admission through upstream completion, including cancellation/timeouts, and released in `finally`. Minute-rate counters and in-flight counts are in memory; daily cost counters and revocation survive restart. Run **one Node service process**, not multiple workers or replicas: concurrency/rate admission is deliberately not distributed.

The former two-per-operation/six-total verification breaker is preserved in the adapters when no beta reservation callback is supplied. Historical verification HTTP fixtures moved to `verificationGatewayServer.ts`, reject non-loopback peers and cannot start with `NODE_ENV=production`. The beta runner does not import that fixture or expose its ledgers. Tester B is not blocked merely because A used two calls.

## Explicit operational configuration

`runGateway.ts` does not load `.env` or benchmark credentials. Mock mode never reads a provider key. Start local mock validation with:

```powershell
$env:OPENAI_UPSTREAM_MODE='mock'
$env:BETA_ENV='development'
$env:BETA_STORE_PATH='.local-beta/gateway.sqlite'
npm run gateway:beta
```

For a later live deployment, **every safety setting below is required explicitly**, along with `OPENAI_UPSTREAM_MODE=live`, `BETA_ENV=production`, a server-injected `OPENAI_API_KEY`, and `OPENAI_LIVE_AUTHORIZED=1`. No live authorization is granted by this document. Missing/invalid limits, unavailable store, missing key or authorization produce not-ready/closed AI routes. Production cannot silently start mock. Health/readiness perform no provider request, including `/models`.

| Setting | Suggested initial value for operator review |
|---|---|
| `BETA_AUTH_ENABLED` | `1` |
| `BETA_STORE_PATH` | Dedicated absolute persistent operational SQLite path |
| `BETA_DAILY_ASR_LIMIT` | `20` per token |
| `BETA_DAILY_LLM_LIMIT` | `40` per token |
| `BETA_GLOBAL_DAILY_LIMIT` | `300` upstream attempts total |
| `BETA_REQUESTS_PER_MINUTE` | `12` per token |
| `BETA_PER_TOKEN_CONCURRENCY` / `BETA_GLOBAL_CONCURRENCY` | `1` / `3` |
| `BETA_MAX_AUDIO_BYTES` | `4194304` (4 MiB audio + separately bounded 16 KiB multipart envelope) |
| `BETA_MAX_JSON_BYTES` | `65536` (64 KiB) |
| `BETA_BODY_TIMEOUT_MS` / `BETA_HEADER_TIMEOUT_MS` | `30000` / `10000` |
| `BETA_ASR_TIMEOUT_MS` / `BETA_LLM_TIMEOUT_MS` | `45000` / `30000` |
| `PORT` / `BETA_BIND_HOST` | Default `3000` / `127.0.0.1`; choose private listener for HTTPS proxy |

These numeric values are defaults **only in mock**; live has no implicit quotas. They bound attempts, not currency. Review actual model costs and tester needs separately before authorizing live traffic. Initial success consumes ASR 1 + LLM 2; recall success consumes ASR 1 + LLM 1. App retries may increase this. No model selection changed.

Audio rationale: current Expo HIGH_QUALITY Android recorder uses `.m4a`, MPEG-4/AAC, 128,000 bits/s. Three minutes is about 2,880,000 bytes before small container overhead; 4 MiB provides headroom, roughly four minutes at this bitrate. There is no new duration promise in UI; oversized audio asks the learner to record a shorter answer. ASR accepts `audio/m4a` or `audio/mp4` plus an ISO-BMFF `ftyp` sanity check, not filename extension alone. This is a container check, not full media decoding.

## HTTP and errors

- Content-Length checked before buffering; accumulated streamed bytes are independently capped. JSON types/field lengths and multipart boundaries/headers/part count/names/file count/closing framing are validated. Compressed or unsupported types are rejected.
- Header size is 8 KiB; header/body timers and bounded connection count protect incomplete clients. Application body deadline frees its admission slot; upstream AbortController deadline covers fetch and response parsing. Client has a 90-second deadline and cancels native upload.
- Gateway does not retry. Initial pipeline retains at most one automatic retry for transient errors; permanent auth/quota/input errors immediately require learner action. Existing recall explicit retry ownership is preserved. No fallback model.
- Responses contain allowlisted code/message/request ID/retryability, never raw HTTP diagnostics, SQL, stack, request headers or provider body. Korean learner messages cover missing/invalid/revoked access, exhausted daily allowance, connection failure, timeout, long recordings and invalid output.
- `/health` means alive; `/readiness` means locally configured and operational store readable. `/api/v1/access` requires auth. Ledger paths return 404. No admin HTTP endpoints, web origin support or permissive CORS were added.
- App-owned backend request IDs replace untrusted client IDs before upstream/logging. The default log allowlist is request ID, operation, pseudonymous token record ID, safe outcome, latency and bounded request byte count. Raw audio, transcripts, prompts, recommended answers, full analyses, plaintext credentials and headers are excluded.

Audio/body/prompt content is held in request memory only, not written to temp files or the operational DB. Token/usage/attempt metadata persists; no automatic metadata retention pruning was added. Logs follow the host's retention policy, which must be chosen during deployment. Client learning data remains on Android; a future live request still uploads audio/context to the gateway and provider, so B0-4 remains required.

## Validation evidence

All acceptance upstreams were MOCK/local HTTP with generated test credentials. Validation preloaded `tests/helpers/noRealCredentials.cjs`: root developer `.env` reads suppressed, provider-key environment entries removed, online capability tests disabled. Default Jest rejects external fetch and fails if any such attempt occurred. No external dependency fetch, OpenAI call, benchmark, model change or paid resource was used.

| Check | Result / evidence |
|---|---|
| TypeScript | `npx --offline tsc --noEmit` PASS |
| Default suite | `npm test -- --runInBand`: 42 suites, 516 PASS, 2 online-only SKIPPED |
| A/B/C isolation and old two-call breaker separation | `tests/server/betaGateway.test.ts`: A quota/revoke does not affect B/C; >2 combined operations work |
| Races, UTC windows, restart, rotation | Same-token and cross-token global simultaneous quota boundaries + two store handles, reopened store/status/usage, new replacement token |
| Auth before body, `100 Continue`, body limits | Headers-only unauthenticated/invalid requests return immediately; streamed and declared caps add zero usage |
| Malformed multipart/MIME/JSON, hanging body | Safe 4xx/timeout, zero dispatch, reusable slots |
| Concurrency, global breaker, sent failures | Per-token isolation; global bound; failures/retries each count; no sensitive error/log output |
| Upstream timeout | Injected mock cancellation plus production adapter against a local MOCK HTTP server, synthetic key only |
| Client boundary | `tests/security/betaClient.test.ts`: absent token never opens upload/fetch; centralized auth across initial+recall; safe messages; native upload cancellation |
| CLI and DB boundary | `tests/server/betaProvisioning.test.ts`: one-time ignored file, safe list/revoke, no plaintext in DB, rejects foreign learning store |
| Android upgrade | Offline Release installed with `adb install -r` on SM-F731N/Android 16; no reset, old Notes visible |
| Android credential | Entered temporary code via masked UI without printing it; validate/save succeeded; cold restart then authenticated AI succeeded |
| Android full MOCK routes | Real recorded M4A → native upload → ASR + generation + analysis, and separate recall ASR + analysis; persisted results explicitly labeled as examples |
| Android revoke | Next actual ASR request returned `AUTH_REVOKED`, logged bytes 0, no retry; friendly Korean error and revoked Settings state |
| Android local access | After credential removal and ADB reverse removal: cold Home/Notes, saved audio playback, 10-read entry/pause, native question TTS still work |
| Secret cleanup | Temporary plaintext file deleted; token revoked; Android credential removed; task gateway stopped; reverse removed |
| APK/log/store scan | Issued token absent from APK, server DB/WAL and gateway log; no OpenAI-key pattern or server adapter marker in APK |
| Historical files | 267 P1B/benchmark files byte-identical to task entry; three pre-existing user changes preserved; benchmark diff empty |

Device mock usage was **ASR 2 + LLM 3 = 5**; revoked request added zero. Real inference = **0**, cost = **$0**. New local smoke records (one initial Note and one completed recall) were retained, with a zero-completion paused reading session; no old records/audio were deleted. One additional rejected-upload test recording was not analyzed. The full 10-round completion behavior reuses frozen P3/P4 evidence/default regression tests; this task only smoke-tested unauthenticated entry/pause.

Freeze revalidation issued a fresh independent token to an ignored file, deleted that plaintext immediately after Android configuration, and attributed **ASR 1 + LLM 1** to its safe tester record after a cold app start. Server restart preserved those counts, global usage `2`, and revoked status. A subsequent real recording was rejected before body buffering with no new usage. The revoked Android credential was then removed while Notes, local TTS and 10-read remained usable with the Gateway stopped and ADB reverse absent.

## Release artifact and deployment handoff

First Gradle invocation used the existing host cache and `assembleRelease --offline`, with `EXPO_NO_DOTENV=1`, `EXPO_OFFLINE=1` and no credential loader. Build succeeded. APK is ignored, not staged:

- Path: `android/app/build/outputs/apk/release/app-release.apk`
- Size: **79,449,862 bytes**
- SHA-256: `27F43F07FAD497E1E195CA095277B5EAF22BC731674A6AF55EB97869F16C5286`
- Package/version unchanged: `com.justspeak.app`, versionCode `1`, versionName `1.0.0`.
- Still Android debug-signed; sustainable beta signing/version progression remains B0-3.

Next independent task: B0-1 HTTPS deployment preparation. Use the authenticated `runGateway.ts` entry point, one supervised Node process, restricted persistent SQLite volume, explicit safety settings, secret injection and HTTPS termination; readiness checks local configuration only. Existing `better-sqlite3` and `ts-node` are devDependencies used by this source runner: deployment packaging must include/build the required server runtime explicitly rather than blindly omit devDependencies. Configure proxy body/time limits, restart policy and metadata/log retention there. No hosting was selected or provisioned here. Keep B0-3 and B0-4 release gates open.
