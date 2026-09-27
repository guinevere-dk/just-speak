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
node dist/beta-gateway/ARTIFACT_ID/app/scripts/exportModelEvaluationPool.js summary --store PATH
node dist/beta-gateway/ARTIFACT_ID/app/scripts/exportModelEvaluationPool.js purge --store PATH
node dist/beta-gateway/ARTIFACT_ID/app/scripts/exportModelEvaluationPool.js export --store PATH --output .local-beta/evaluation-exports/review.jsonl --limit 100 --thumbs-down --reason invented_facts
```

Replace `ARTIFACT_ID` with the directory returned by `scripts/buildBetaGateway.cjs`; the Render checkout records its selected directory in `dist/beta-gateway-selected`. Run exports from the repository root so the ignored output boundary resolves correctly. Optional filters: `--since`, `--until`, `--family`, `--topic`. Limit 1–1000. Exclusive output creation under ignored `.local-beta/evaluation-exports`; no credentials or audio. Summary contains participation/quota/auth state, no transcripts. Withdrawn, revoked or outdated-consent records are ineligible. No export automatically invokes any model.

Public-release optional consent is documented separately in `POST_LAUNCH_MODEL_EVAL_CONSENT_PLAN.md` and is NOT implemented.

## Verification and release evidence

Automated E2E runs actual client pipeline/services against an HTTP MOCK gateway and real SQLite: declined invitation → acceptance → 50 → persisted answer → 49 → down/invented_facts → local practice aggregate → server restart → withdrawal → AI rejection → local records preserved. Native audio transfer is synthetic in this automated test; it is not a real speech/ASR-quality test.

Final evidence is recorded below. No external-beta PASS is claimed.

## User QA checklist

- [ ] 초대 링크 후 베타 참여 안내가 먼저 보이는가.
- [ ] AI 피드백 50회 무료가 명확한가.
- [ ] 평가에 쓰이는 질문·전사·생성 결과·학습 반응 항목이 이해되는가.
- [ ] 음성 원본은 평가 데이터에서 제외한다고 명확히 안내하는가.
- [ ] 동의와 참여하지 않기 선택이 모두 명확한가.
- [ ] 동의 후 코드 입력 없이 활성화되는가.
- [ ] 남은 횟수가 보이고 성공한 새 답변에 한 번만 줄어드는가.
- [ ] 답변노트의 도움됐어요/아쉬워요 아이콘이 자연스러운가.
- [ ] 아쉬워요의 짧은 이유 선택이 이해되는가.
- [ ] 설정에서 참여 상태·데이터 안내·철회 확인이 보이는가.
- [ ] 기존 반복 연습과 완료 후 가로 버튼 행이 유지되는가.
- [ ] 기존 답변노트·단어장·녹음이 유지되는가.

## Milestone completion — 2026-09-27

Implementation source: `a36ea29ae2f0b587b98a27ae4f3516e1bb4abfbd`. The subsequent evidence commit adds documentation and the explicit quota-zero local-practice regression assertion only; APK and server executable source remain this implementation commit. Milestone tag: `p5-closed-beta-evaluation-pipeline-ready`.

### Automated results

| Gate | Result |
| --- | --- |
| Focused server: closedBeta09A, betaGateway, betaActivation, gatewayDeployment | 4 suites / 42 passed |
| Focused client/security/pipeline: betaClient, betaActivationClient, secretBoundary, learningPipelineSlice | 4 suites / 38 passed |
| Client-to-server MOCK E2E | 1 suite / 2 passed |
| Focused total | 9 suites / 82 passed |
| TypeScript | PASS |
| Full Jest (`npm test -- --maxWorkers=2`) | 63 suites / 743 passed / 2 skipped, 745 total |
| Diff whitespace check | PASS |
| Local Android release build | PASS; 1m26s |
| Expo dependency check | Up to date |
| Expo doctor | 20/21; existing native-folder/app-config sync warning |

The full suite in a single Windows process (`--runInBand`) exited with native status `-1073740791` twice. The complete two-worker run passed twice; no tests were removed. Final logs are ignored at `.local-beta/09a-focused-checkpoint.log`, `.local-beta/09a/focused-results.json` and `.local-beta/09a-full-workers.log`.

### Deployed MOCK and canonical APK E2E

Render deployment `dep-dash2jfpn0mc738cjh0g` completed from `a36ea29` using the existing service/storage/signing architecture. An initial deploy stopped at the old source hash guard; only that pinned build hash was updated. Final runtime flags were verified: `OPENAI_UPSTREAM_MODE=mock`, `OPENAI_LIVE_AUTHORIZED=0`, `BETA_ENV=test`. No production secret was changed and automatic deploy remains off.

Canonical APK was installed with data preservation on the existing API 36 `JustSpeakSigningApi36` emulator. The physical Flip5 installation/data were untouched. The test invitation was owner-only, short-lived and used exactly once. No external invitations were created.

| Step | Result and evidence |
| --- | --- |
| Invite / first notice | PASS; explicit app-targeted Android link delivery reached the notice. Default OS verified App Link resolution remains a 09B gate. |
| Decline then accept | PASS; decline did not consume the invitation; accept activated without manual code. |
| Initial allowance | PASS; 50 shown. |
| Separate AI notice | PASS; processing notice appeared separately before first transmission. |
| New recorded answer / MOCK feedback | PASS; one MOCK ASR + one MOCK generation; no PracticeAnalysis. |
| Allowance 50 to 49 | PASS; one durable successful completion; duplicate behavior additionally covered by HTTP/SQLite integration. |
| Down vote / invented facts | PASS; server stored helpful=false and invented_facts. |
| Local speaking practice | PASS; server aggregate reading=0, speaking=1. Completed controls remained one horizontal row. |
| Cold app restart | PASS; 49 remaining and saved note/practice persisted. |
| Confirmed withdrawal | PASS; Settings showed withdrawn; server revoked test access and returned zero evaluation rows. |
| Future AI rejection | PASS; deployed allowance gate returned AUTH_REVOKED; authenticated HTTP rejection is also covered by E2E tests. |
| Local learning preservation | PASS; whole learning DB SHA-256 identical before/after withdrawal, two permanent audio hashes identical, note and speaking count still visible. |
| Quota zero / local practice | PASS in automated client/server E2E with a one-slot fixture limit; production remains 50. |

Local learning database before/after hash: `E2FFB2046199D4D21E76AB75C62AADAFC4AD5C407037963EE6B75967F183ECE2`. Native recordings remain on the emulator; no voice file was copied into the evaluation pool. Ignored evidence: `.local-beta/09a/`, `.local-beta/ux07b/09a-*.xml` and PNG captures. Owner test access was revoked through the tested withdrawal flow.

### Canonical QA artifact and private delivery

- Filename: `just-speak-1.0.0-beta.5-qa.1.apk`
- Package: `com.justspeak.app`; versionCode **12**; versionName **1.0.0-beta.5-qa.1**.
- Local path: `.local-beta/qa/just-speak-1.0.0-beta.5-qa.1.apk` (80,570,611 bytes).
- APK SHA-256: `E1F779BF1CC085EA46036B818A2CB7E0A6608063E7E4AD615A707E596852847B`.
- DKSoft signer SHA-256: `CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B`.
- Private Drive: `My Drive/ChatGPT/just-speak/qa/`; [APK](https://drive.google.com/file/d/16MYs53wjIrzK4skJOM8s8TNtVhcWo557/view) and [manifest](https://drive.google.com/file/d/1FqiXaENbUzdMZjnLo_LcviRRMnukvamW/view).
- Both uploads verified owner-only, shared=false; earlier artifacts were not overwritten.
- Source/secret boundary tests and unpacked APK scan found no OpenAI key, reusable beta master credential or invitation reference in the artifact. Normal log and export privacy boundaries passed synthetic tests. This does not negate the separate browser tool-output exposure incident below.

Real provider usage: **AnswerGeneration 0 / ASR 0 / PracticeAnalysis 0**. Product **MOCK ON / LIVE OFF**. External testers **NOT STARTED**. Verdict: **P5-MVP-09A CLOSED BETA PIPELINE READY**; this is preparation, not external-beta release approval.

## Remaining external-beta gates

09B is not started. It still requires exact release artifact/App Link readiness, separately authorized real Terra E2E, deliberate LIVE authorization, operator retention/export deletion procedures and tester invitation readiness. Known Terra language-quality risks remain under beta monitoring.

During Render setting inspection in this task, browser automation exposed the existing API key in tool output. No key was deliberately persisted into source/evidence/APK and no real inference was made. The key must be rotated before any later LIVE work. Do not reproduce it in reports.
