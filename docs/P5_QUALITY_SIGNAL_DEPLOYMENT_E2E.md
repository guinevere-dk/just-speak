# P5 Quality Signal Deployment & Real-Device E2E

Task: `P5-MVP-09C-D`  
Audit date: 2026-09-28  
Implementation source: `9bbfe8008cc5ebbf609a8177edca6b0db3f54324` (`p5-quality-signal-foundation-ready`)

## Verdict

**P5-MVP-09C PASS / FROZEN**

The Quality Signal Foundation was deployed and exercised through a real Google Play Internal Testing installation. Optional quality-improvement consent remains independent of core VERORY AI access. No prompt, model, quota, Play Integrity policy, package, signing identity, or Production distribution setting changed during this deployment validation.

## Render deployment

- Service: `just-speak-beta-gateway` (`srv-dapr62s9v7es739l8ejg`)
- Deployed source: `9bbfe8008cc5ebbf609a8177edca6b0db3f54324`
- Quality endpoints deployed:
  - `GET /api/v1/quality/status`
  - `POST /api/v1/quality/consent`
  - `POST /api/v1/quality/case`
  - `POST /api/v1/quality/signal`
  - `POST /api/v1/quality/practice`
  - `POST /api/v1/quality/case/delete`
- `/health`: HTTP 200, `healthy`
- `/readiness`: HTTP 200, `ready`
- `BETA_ENV=test`
- `OPENAI_UPSTREAM_MODE=live`
- LIVE authorization: enabled
- OpenAI key: present; value not read or recorded
- Play Integrity service credential: present; value not read or recorded
- Authenticated install credential, expiry/revocation, payload bounds, rate limits, and anonymous-ingestion denial remained in force.

The deployed store retained its existing operational database. The current authenticated Play-install session remained present, fresh, unrevoked, bound to `com.justspeak.app`, and associated quota/security records remained present after quality-consent revocation.

## Google Play v16 and migration

- Distribution: Google Play Internal Testing only
- Package: `com.justspeak.app`
- Brand: VERORY
- Version: `1.0.0-beta.5-play.4`
- Version code: `16`
- AAB SHA-256: `A7C42C710671DE4060A3255183C3F6E796B867F6EB5D03E953EDDA5D978355B6`
- Device: physical Samsung Galaxy Z Flip5 (`SM-F731N`)
- Install source: Google Play
- Update: v15 to v16 without uninstall or app-data clearing
- Production: OFF
- Open/public distribution: OFF

The real device migrated the local database from v6 to v7 additively. Existing Answer Notes, Submitted Answers, practice state, selected scripts, recordings/audio metadata, and repertoire data remained available. v15 remained compatible with the deployed Gateway before the v16 publication.

## Consent behavior

- Text quality-improvement consent default: OFF
- Audio quality-improvement consent default: OFF
- Core AI and Practice remained available while consent was OFF.
- The first successful v16 LIVE result displayed the one-time, non-blocking improvement prompt.
- Selecting `나중에` preserved the AI result and Answer Note and did not create a server Quality Case.
- Settings opt-in synchronized text consent ON while audio consent stayed OFF.
- Turning text consent OFF later synchronized text/audio OFF and immediately stopped future quality uploads.

The local consent-change path updates only `quality_improvement_consents` and performs the optional authenticated server sync. It does not delete or update Answer Notes, recordings, practice records, vocabulary/repertoire data, the beta credential, or other core product ownership tables.

## Consent-OFF E2E

The first v16 LIVE answer completed ASR and AnswerGeneration normally with text consent OFF. The server audit found no corresponding row in:

- `quality_cases`
- `quality_signals`
- `quality_practice_summaries`

The result remained saved locally, the first-use prompt could be dismissed, and no mandatory quality consent gated core VERORY behavior.

## Consented Quality Case E2E

The second v16 LIVE answer was created after text consent was enabled and audio consent remained OFF. Exactly one Quality Case was stored and associated with the exact Submitted Answer. Topic, QuestionFamily, QuestionVariant, exact question snapshot, transcript, structured AnswerGeneration output, practice script, and repertoire expressions belonged to that same submission.

Persisted generation metadata, without learner content:

- ASR: `openai` / `gpt-transcribe`
- AnswerGeneration: `openai` / `gpt-5.6-terra`
- Prompt version: `p5-08f-13c6cf4`
- Prompt hash: `f78c60c31717019befa9c5c43e41e7808536542c98fa2a9fcf582bc88b3a8d4b`
- Feedback schema: `1.1`
- App: `1.0.0-beta.5-play.4` / versionCode `16`
- ASR latency: 3335 ms
- Generation latency: 8307 ms
- Input/output tokens: 1413 / 618
- ASR/AnswerGeneration retries: 0 / 0
- Success state: `success`

The dataset used a pseudonymous `quality_subject_id`; no Google/Play identity or raw install credential was used as its exported identifier.

## Quality Signal mutation and persistence

The consented case started with no signal. `도움됐어요` created one signal with `helpful=true` and no reason. An intentional change to `아쉬워요` with `too_textbook_or_difficult` updated the same signal row to `helpful=false`; the case and Submitted Answer identities stayed unchanged, and the signal count remained one.

The app restart retained the Answer Note, AI result, selected quality reaction, text consent, audio-consent state, local recording, and practice state. Reaction creation and mutation caused zero ASR, AnswerGeneration, or PracticeAnalysis calls.

## Pre-revocation export and privacy audit

Command:

```text
npm run quality:export -- --store "$BETA_STORE_PATH"
```

Generated under the ignored Render working directory `.local-beta/quality-export/`:

- `cases.jsonl`: 1 consented case
- `summary.csv`: 1 data row
- `manifest.json`: `case_count=1`, `consent_filter=quality_improvement_consent=true`, `raw_audio_included=false`

The earlier consent-OFF answer was absent. The exported signal was `helpful=false`, `feedback_reason=too_textbook_or_difficult`. Canonical practice joins correctly reported reading 0, speaking 0, attempts 0, and no latest-practice timestamp; no practice was fabricated.

The export retained the actual generation metadata listed above. A recursive key/value-pattern audit found none of the following:

- Google or Play email/account identity
- raw Play Integrity token or verdict payload
- install/API bearer credential or Authorization header
- OpenAI key or Google service-account credential
- raw/base64 audio
- local file path, `file://`, `content://`, Android recording URI, recording filename
- server audio object/storage reference

Central raw-audio upload count remained zero.

## Consent revocation E2E

After the user disabled text quality-improvement consent in v16 Settings, the authenticated server state was:

- text consent: OFF
- audio consent: OFF
- `quality_cases`: 0
- `quality_signals`: 0
- `quality_practice_summaries`: 0
- quality review snapshots: 0

The participant remained active. The install credential remained present and unrevoked, the Play-install session remained valid, and the existing quota/security ledger and operational feedback receipts remained present. No new inference was used to establish this boundary.

The separation is therefore proven:

```text
AI service access != quality-improvement consent
```

Consent OFF prevents and removes the optional improvement dataset while preserving normal authenticated VERORY access and local learning ownership.

## Post-revocation export

The same exporter was run after revocation:

- `cases.jsonl`: 0 records
- `summary.csv`: 0 data rows
- `manifest.json`: `case_count=0`
- consent filter: `quality_improvement_consent=true`
- raw audio included: false

The revoked subject's case, signal, and practice snapshot were absent. The earlier consent-OFF answer remained absent. Local Answer Notes, recordings, practice data, and the beta credential are outside the improvement-copy deletion path and remain under their normal product ownership.

## AI call ledger

Legitimate v16 product E2E calls in this milestone:

- Real ASR: 2
- Real AnswerGeneration: 2
- PracticeAnalysis: 0
- Retries: 0
- Duplicate dispatches: 0

Quality case storage, reaction mutation, export, and revocation contributed:

- Additional ASR: 0
- Additional LLM: 0
- PracticeAnalysis: 0

The post-revocation server ledger contained no upstream attempts after the consent OFF timestamp.

## Known non-blocking UX issue

The current saved Quality Signal UI leaves the reason area too expanded, does not summarize the persisted choice clearly enough, and permits accidental reaction switching. Server persistence, mutation, privacy, and AI-call isolation are correct. The saved-state UI refinement is explicitly deferred to `P5-MVP-09D` and is not a P5-MVP-09C acceptance blocker.

## Freeze boundary

P5-MVP-09C is frozen at this audited checkpoint. P5-MVP-09D has not started. The next intended product milestone after the separately reviewed 09D work remains P5-MVP-10 Private Beta; it is not started by this document.
