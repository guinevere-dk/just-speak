# P5-MVP-09A — Closed Beta preparation

## Scope and starting state

Starting HEAD: `8ae0b9b` on `p1-ai-quality-spike`. Frozen coaching contract: `13c6cf4` (08F), schema 1.1. Unrelated P1B human-review JSON, `.env.example` edits and pre-existing untracked documents/attachments are excluded from this milestone's commits.

This prepares an owner-only MOCK candidate. External testers have not started. No paid AnswerGeneration, ASR, PracticeAnalysis or Challenger call is authorized or used. LIVE stays OFF.

## Canonical pipeline

Before: transcription → Luna AnswerGeneration → legacy PracticeAnalysis → local save.

After: `gpt-transcribe` → `gpt-5.6-terra` 1-pass → local Answer Note transaction → server completion acknowledgement. Central IDs live in `src/config/aiModels.ts`. The 08F prompt and logical schema 1.1 are unchanged. No fallback/router/editor pass.

New answers store no PracticeAnalysis result (`null`). Historical results, readers and the legacy explicit endpoint remain compatible. Normal Answer Note practice stays local and sends only an optional aggregate signal after local save. It never calls an AI provider.

## Participation and disclosure

Invitation reference is held in memory until the user chooses **동의하고 베타 시작**. **참여하지 않기** dismisses it without redemption. No automatic acceptance or manual tester code. Redemption atomically validates terms version `1`, accepts participation and issues the existing install-scoped credential; one-time invitation and revocation safeguards remain.

Server gates every AI request on active, current-version participation and allowance. Terms mismatch requires explicit reconsent without resetting usage. Settings shows terms, remaining count, data scope and confirmed withdrawal.

The existing pre-AI service-processing gate remains independent and mandatory. Its storage paragraph formerly said the gateway never stored transcripts/results. That became false with this explicitly requested evaluation pool, so only that paragraph was corrected and disclosure acknowledgement version advanced from 1 to 2. Other recipients, transmission, pronunciation limitation and consent semantics remain. Beta agreement does not satisfy this separate gate.

## Quota and delivery

- Production allowance: **50 successful unique answers total**, never monthly.
- SQLite unique `(token_id, submission_id)` receipts are the durable count. The submission identity is the local recorded answer identity, retained for retry.
- Valid generation is prepared server-side, then delivered. Client acknowledges only after the entire local learning transaction succeeds. Failure/cancel before usable save adds zero completions. A failed acknowledgement is retried from persisted references on restart/next submission.
- The same submission reuses its prepared/generated result and transcript, preventing a repeated ASR from changing its fingerprint. Changed question, family, variant, transcript or style is rejected.
- Pending deliveries reserve capacity but do not count as success. At the boundary, unresolved delivery asks the client to finish/retry; it never grants more than 50 confirmed slots. Abandoned pending identities can require explicit operator investigation; reinstall is not a quota reset.
- Text retention removes expired payloads while keeping content-free pending identities and completion receipts. A delayed local-save acknowledgement can still count exactly once without recreating expired evaluation text. An expired result cannot be regenerated under the same identity.
- At zero the AI submit control is disabled with explanation. Existing notes, local practice, audio and Vocabulary remain available.

## Evaluation pool and signals

Additive migration `beta_schema_migrations: 1` uses the current operational SQLite store. It does not open/migrate the device learning database. Participation/credentials, content-free receipts, pending delivery and evaluation content have separate tables.

Stored: pseudonymous beta participant reference; submission/evaluation IDs; exact topic/family/variant and English question; transcript; style; one schema 1.1 output (script/cards/expressions); model/provider/prompt hash and revision/schema; generation timestamp; available latency/input/output token counts; latest helpful boolean/optional reason/vote timestamp; monotonic reading/speaking totals and latest practice time.

Excluded: all audio bytes/files/URLs, auth headers/tokens, invitation references, signing material, extra identity/device/account data and arbitrary provider payload fields. Transcripts themselves can contain personal information; no anonymity guarantee is made. Mock records explicitly identify `gateway_mock` and must not be mistaken for actual Terra samples.

Vector thumbs support changed votes and optional reasons: misunderstood, unnatural, too_difficult, missed_issue, invented_facts, other. Signals require exact participant + submitted answer ownership. No regeneration occurs. Signal failure cannot roll back local learning; vote UI offers retry and practice aggregates update on subsequent engagement, with no new background-sync framework.

## Retention, withdrawal and operations

`BETA_EVAL_RETENTION_DAYS` defaults to **180**. Gateway runs purge at startup/hourly and before relevant operations; explicit CLI is also available. Content-free anti-reuse/quota receipts are retained. No unrelated learning/history is purged.

Confirmed withdrawal atomically stamps withdrawal, revokes beta access, deletes that participation's pending/evaluation copies, and blocks subsequent collection. Local records/audio are untouched. Evaluation text is intentionally excluded from operational backups; backups retain access and quota identities. Existing infrastructure-level snapshots may outlive application deletion according to hosting retention; external-beta operations must document/verify that lifecycle before launch. Exported content is an explicit operator-controlled copy and must be deleted on withdrawal/expiry when such exports are created.

Commands (server build includes this CLI; no dotenv/inference dependency):

```sh
node deploy/gateway/.build/app/scripts/exportModelEvaluationPool.js summary --store PATH
node deploy/gateway/.build/app/scripts/exportModelEvaluationPool.js purge --store PATH
node deploy/gateway/.build/app/scripts/exportModelEvaluationPool.js export --store PATH --output .local-beta/evaluation-exports/review.jsonl --limit 100 --thumbs-down --reason invented_facts
```

Optional filters: `--since`, `--until`, `--family`, `--topic`. Limit 1–1000. Exclusive output creation under ignored `.local-beta/evaluation-exports`; no credentials or audio. Summary contains participation/quota/auth state, no transcripts. Withdrawn, revoked or outdated-consent records are ineligible. No export automatically invokes any model.

Public-release optional consent is documented separately in `POST_LAUNCH_MODEL_EVAL_CONSENT_PLAN.md` and is NOT implemented.

## Verification and release evidence

Automated E2E runs actual client pipeline/services against an HTTP MOCK gateway and real SQLite: declined invitation → acceptance → 50 → persisted answer → 49 → down/invented_facts → local practice aggregate → server restart → withdrawal → AI rejection → local records preserved. Native audio transfer is synthetic in this automated test; it is not a real speech/ASR-quality test.

Final test/build/device/deployment/Drive evidence is recorded in the milestone completion section after execution. APK line: versionCode 12, `1.0.0-beta.5-qa.1`, package `com.justspeak.app`, existing DKSoft signer. No external-beta PASS is claimed.

## User QA checklist

- [ ] Invitation first shows participation notice and 50 free feedbacks.
- [ ] Text evaluation scope, possible personal information and exclusion of audio are clear.
- [ ] Accept/decline are explicit; acceptance activates without code entry.
- [ ] Separate pre-AI processing notice still appears when needed.
- [ ] Remaining allowance is visible and decreases once after a saved answer.
- [ ] Thumbs and optional short reasons are natural in Answer Note.
- [ ] Settings shows terms/data/withdrawal and a confirmation.
- [ ] Existing repeat practice, notes, Vocabulary and audio remain intact.

## Remaining external-beta gates

09B is not started. It still requires exact release artifact/App Link readiness, separately authorized real Terra E2E, deliberate LIVE authorization, operator retention/export deletion procedures and tester invitation readiness. Known Terra language-quality risks remain under beta monitoring.

During Render setting inspection in this task, browser automation exposed the existing API key in tool output. No key was deliberately persisted into source/evidence/APK and no real inference was made. The key must be rotated before any later LIVE work. Do not reproduce it in reports.
