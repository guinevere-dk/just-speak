# P5-MVP-03 independent beta Gateway verification

Status: **P5_MVP03_FROZEN**. B0-1 Independent HTTPS Gateway is **CLEARED** by cumulative controlled verification across P5-03B/03C/03D/03E. This was **not one uninterrupted full learning cycle on one unchanged revision**. Earlier runs proved the Initial LIVE path, 10-read and Recall transcription; P5-03E reused that persisted Recall state to prove the final LIVE PracticeAnalysis and cold restore. This was Product Owner validation only; no external beta distribution occurred. B0-3 signing and B0-4 pre-AI disclosure remain unresolved, so private external beta is **not yet ready**.

## Source and resources

- Final deployed source: `8b7e19d56f134cd413ddeea592a0a53bb63b8a30`, branch `p1-ai-quality-spike` in the private `guinevere-dk/just-speak` repository. The original P5-03B LIVE run used `f28075522e6cd6530c5bfbc8eee0ed0a99edd81e`.
- Render native Node service: `just-speak-beta-gateway` (`srv-dapr62s9v7es739l8ejg`).
- Singapore, `0.5c-512mb`, one instance, autoscaling off.
- One 1 GB persistent disk mounted at `/var/data`; operational DB `/var/data/just-speak/gateway.sqlite`.
- Public endpoint: `https://just-speak-beta-gateway.onrender.com`.
- Base recurring estimate: $7.25/month ($7 compute + $0.25 disk), excluding tax, bandwidth/overage and OpenAI usage.
- Final deploy `dep-daqjal5g1s2s738m6p00` uses that source revision in safe MOCK configuration: `BETA_ENV=test`, `OPENAI_UPSTREAM_MODE=mock`, `OPENAI_LIVE_AUTHORIZED=0`. `/health` and `/readiness` returned HTTP 200 from the physical Android device. `OPENAI_API_KEY` remains a Render server secret; MOCK does not use it. The key is absent from Git, the Android client and the validation APK.

## Runtime and persistence evidence

- Node 24.21.0 on Linux x64; `better-sqlite3` 13.0.3 loaded successfully.
- Root and artifact `npm ci` completed on Linux; no Windows native module was packaged.
- `/health` and `/readiness` return 200 without an OpenAI request.
- The SQLite token, revocation, per-token usage and global usage state survived a Render restart and same-revision redeploy.
- SQLite online backup completed on the mounted disk. A non-destructive restore to a temporary DB passed integrity/schema verification and reproduced the operational-state fingerprint.
- Final mounted DB `PRAGMA quick_check` returned `ok` after the LIVE verification and MOCK redeploy. Token revocation and usage counters persisted: transcription 3, answer generation 2, practice analysis 7, global upstream attempts 12.
- The disk intentionally restricts the service to one instance and prevents zero-downtime deploys; a short private-beta outage during deploy is accepted.

## Security and public surface

- Public managed TLS is valid; the Android endpoint is HTTPS.
- Public call-ledger and token-admin routes return 404.
- AI routes require a per-tester bearer credential before body buffering.
- The Gateway uses persistent per-token ASR/LLM quotas and a persistent global upstream-attempt breaker with atomic reservation. Per-token/global concurrency guards, bounded audio/JSON bodies, MIME validation, body and upstream timeouts, and safe structured errors remain enabled; rejected pre-upstream requests do not consume paid-attempt quota.
- The original P5-03B Product Owner credential record was `bt_fb092c25-88a2-4f6d-be0d-6430cd031a73`; the server stored only its SHA-256 hash. Later controlled diagnostics used separate temporary records. The final P5-03E record `bt_8db1d3cc-9977-4221-9bd4-d2391e926978` was revoked after verification; its plaintext delivery file was deleted.
- The plaintext credential was never added to source, the APK, logs or this document. All temporary plaintext files were removed.
- After the original P5-03B validation its credential was revoked. A subsequent app request returned `AUTH_REVOKED` with 0 bytes, no upstream dispatch and unchanged usage counters. Final P5-03E revocation was verified directly in the persistent DB without making another AI request. Active externally distributed beta tester credentials: **0**.
- Render logs contained request IDs, operation, model, status, latency, safe token ID, byte counts and numeric usage only. They did not contain Authorization headers, API keys, bearer values, transcripts, prompts, answers, analysis JSON, raw audio or raw upstream error bodies.

## Android public HTTPS proof

- Package: `com.justspeak.app`; Metro off; ADB reverse and forward absent; no local port-3000 Gateway listener.
- APK: 79,449,870 bytes; SHA-256 `3ed73ca08d27cc3c8d95615d05073a59ff438f8caf3fd39629fb80095c03bca8`.
- APK contains the Render HTTPS endpoint and contains neither an issued `jmb_` credential nor an OpenAI key pattern.
- A public HTTPS MOCK request passed before LIVE activation. Render observed the authenticated request on Linux.
- The signing configuration was intentionally unchanged; this APK remains Product Owner validation only.

## LIVE Initial evidence

Fresh question identity: family `fam_home_current_description`, variant `var_home_current_description_1`. One real 8-second recording was used.

| Operation | Model | Derived attempt | HTTP | Latency | Gateway request | OpenAI request | Usage | Result |
|---|---|---:|---:|---:|---|---|---|---|
| Transcription | `gpt-transcribe` | 1 | 200 | 8,599 ms | `gw_ee5b1f5c-f3fb-4920-b0b2-704b1f93eab8` | `req_dd0b9d0817024ff2ab9aaa4ebd6549b1` | 8.272 audio sec | PASS |
| Answer generation | `gpt-5.6-luna` | 1 | 200 | 4,734 ms | `gw_b62a222d-5943-481f-b804-c2c4ea1f9fbb` | `req_0566e9ac05c8422bb3d622b7dc2464c7` | 667 input, 0 cached, 368 output | PASS |
| Initial analysis | `gpt-5.6-luna` | 1 | 200 | 9,387 ms | `gw_eea4d206-166d-4d27-881d-cd4ab844c827` | `req_f80675fb9e3141f1ae7a8458da129410` | 659 input, 0 cached, 415 output | PASS |

Transcript, recommended answer, feedback, question provenance and AnswerVersion were saved. Force-stop/cold launch restored the note with zero additional inference. The normal reading UI reached 10/10 with zero AI calls.

## LIVE Recall evidence

One real recall recording was saved before analysis. The script was not opened, so assistance was `UNAIDED_RECALL`.

| Operation | Model | Derived attempt | HTTP | Latency | Gateway request | OpenAI request | Usage | Result |
|---|---|---:|---:|---:|---|---|---|---|
| Transcription | `gpt-transcribe` | 1 | 200 | 1,930 ms | `gw_e095e909-aaa4-4d6f-984f-af21c8ff132c` | `req_7a46840beda044d58d3c2a4de40605cf` | 8.649 audio sec | PASS |
| Recall analysis | `gpt-5.6-luna` | 1 | 200 | 7,870 ms | `gw_755b5779-400b-4672-8dc9-4137922db797` | `req_3af2da22ee384884b71ad60659c6a6e7` | 1,057 input, 0 cached, 542 output | FAIL: `INVALID_UPSTREAM_OUTPUT` |
| Recall analysis | `gpt-5.6-luna` | 2 | 200 | 5,546 ms | `gw_ee4797ea-2b66-42ea-a50d-2e8e25b86290` | `req_fac6e77b833044bba610ccffddcb48eb` | 1,060 input, 0 cached, 417 output | FAIL: `INVALID_UPSTREAM_OUTPUT` |

The successful Recall transcript was persisted and reused for attempt 2; ASR and the recording were not repeated. No Recall AnswerGeneration occurred. After both authorized analysis attempts failed, all further OpenAI calls stopped. At that point cold launch restored the Initial result entry point, reading count 10/10, Recall recording and the persisted-transcription failure state; a completed Recall analysis did not yet exist.

## Subsequent diagnostics and final Recall completion

- P5-03C added safe internal classification without changing the public `INVALID_UPSTREAM_OUTPUT` contract. One controlled LIVE Recall PracticeAnalysis received HTTP 200 but failed semantic validation with `EXPRESSION_NOT_GROUNDED` at `used_learned_expressions[]` (contract 1.1). This identified the rejection layer, not the exact rejected expression or root cause.
- P5-03D established a source-level mismatch: the model was not explicitly told to copy only eligible learned expressions and return `[]` when none qualified, while the deterministic validator required those rules. Commit `903f90c4446e1dca361cd030818aec9b7e4a5976` aligned the prompt and split safe diagnostic codes. One later controlled LIVE retry still failed with `EXPRESSION_NOT_PRESENT_IN_RECALL`: the model-selected expression belonged to the historical AnswerVersion candidate bank but did not occur in the persisted Recall transcript under the case-insensitive contiguous-substring rule. No actual expression or transcript was logged.
- P5-03E removed model ownership of this deterministic field. Commit `8b7e19d56f134cd413ddeea592a0a53bb63b8a30` derives `used_learned_expressions[]` from the bound historical AnswerVersion candidates and persisted `RecallTranscriptRaw`, then merges it into the unchanged final PracticeAnalysis 1.1 contract. Other semantic safety checks remain. The same failed Recall state was retried without a new recording, ASR, AnswerGeneration or 10-read session.

| Final operation | Model | New attempt | HTTP | Latency | Gateway request | OpenAI request | Usage | Estimated cost | Result |
|---|---|---:|---:|---:|---|---|---|---:|---|
| Recall PracticeAnalysis | `gpt-5.6-luna` | 1/1 | 200 | 7,376 ms | `gw_5698f8d7-b2f3-4cc1-853c-ecf7698015ec` | `req_5518567856da4ae6a69ab6bf96e2899b` | 1,006 input, 0 cached, 520 output tokens | $0.0008252 | PASS |

The final feedback was saved and rendered in the app. Force-stop, cold launch and reopening the same note restored the 10/10 reading history and saved Recall feedback; upstream counters did not increase. This completed the previously missing Recall analysis stage. The earlier Initial ASR, AnswerGeneration, Initial PracticeAnalysis, real Recall recording and Recall ASR were proved in earlier controlled runs, **not repeated on the final revision**. The final P5-03E call had no retry, fallback, `/models` request or other-provider request.

## Call and cost governance

- Initial ASR: 1/2; AnswerGeneration: 1/2; Initial analysis: 1/2.
- Recall ASR: 1/2; Recall analysis: 2/2.
- The original P5-03B run used 6/10 authorized inference attempts. Later diagnostics and the final P5-03E request were separately authorized, each with its own one-call ceiling; they must not be represented as one uninterrupted 10-call session.
- `/models`, capability probes, fallback calls, other providers, background inference and reopen inference: 0.
- Original P5-03B estimate: $0.004048075 within its $0.02 approval cap. Prior P5 validation informational estimate through P5-03D: $0.005539875. Final P5-03E request estimate: $0.0008252 within its $0.003 cap. Combined informational estimate: **$0.006365075**. These are telemetry-based estimates; exact OpenAI billed amount was not independently queried.
- Attempt numbers are derived from event order within each controlled operation; telemetry does not store an explicit attempt field.

## Validation and disposition

- TypeScript: PASS.
- Original P5-03B local suite: 44 suites PASS; 528 tests PASS; 2 online-only tests SKIPPED. P5-03F freeze validation: TypeScript PASS; 46 suites PASS; 553 tests PASS; 2 online-only tests SKIPPED. No application OpenAI calls or Render LIVE transition occurred during this documentation freeze.
- `artifacts/benchmark` diff: empty. The three unrelated P1B working-tree changes remain preserved and unstaged.
- No extra Render service, disk, worker, cron, Postgres, Redis, instance or larger plan was created.
- No source modification, Android rebuild, new Render resource or new external tester distribution occurred during final LIVE verification. The temporary tester is revoked and its plaintext file deleted. Render is back in MOCK mode; no OpenAI calls occurred after the final diagnostic.

**B0-1 CLEARED:** public Render HTTPS on physical Android without ADB reverse or local Gateway; Linux Node and native SQLite runtime; server-side OpenAI key and bounded tester access; persisted state across restart/redeploy; backup/restore; controlled real Initial and Recall AI stages; final cold restore with zero extra inference. This is cumulative evidence across revisions, not a claim that one unchanged revision ran one uninterrupted full LIVE cycle. **B0-3 sustainable beta signing and B0-4 pre-AI data-processing disclosure remain UNRESOLVED.** Private external beta has not started. Next milestone: `P5-MVP-04-PRE-AI-DATA-DISCLOSURE`.
