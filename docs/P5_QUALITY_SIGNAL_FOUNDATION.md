# P5 Quality Signal Foundation

## Purpose

This milestone preserves the minimum evidence needed to evaluate and improve VERORY feedback during Private Beta. It does not train, fine-tune, route, or automatically score a model. One successfully persisted `question_learning_records` row is one Quality Case. Its existing `id` is the canonical submitted-answer ID; no duplicate local case UUID is introduced.

## Canonical data and collected fields

The local app keeps large learning content in its existing owners and joins it when a consented snapshot is sent or exported:

- question identity: topic, `QuestionFamily`, `QuestionVariant`, and the exact prompt snapshot for new submissions;
- answer identity: `question_learning_records.id` and `created_at`;
- user answer: canonical transcript, recording duration, and the fact that the original recording remains local;
- AI output: practice script, feedback cards, and takeaway expressions from `answer_generation_json`;
- AI provenance: actual ASR and answer provider/model when available, prompt hash/version when returned by the Gateway, feedback schema, app version/versionCode, measured latency, available token usage, retry counts, and success state;
- user signal: one mutable helpful/reason row per submitted answer;
- practice behavior: reading, speaking, attempt count, and latest completion joined from canonical practice ownership tables and represented separately in the server snapshot.

Older answers may lack fields that their original API did not provide. Missing metadata stays null; it is not fabricated.

## Not collected

The quality dataset and default export exclude:

- Google or Play account email;
- raw Play Integrity token or verdict payload;
- install/API bearer credentials, Authorization headers, OpenAI keys, and service-account credentials;
- raw audio bytes, local file URIs, and recording paths;
- practice audio and historical audio uploads.

No third-party analytics SDK was added.

## Consent model

Core AI-processing disclosure and optional quality-improvement consent are separate. Text-quality consent defaults OFF. Declining does not disable VERORY, Play Integrity access, or the 50-feedback beta quota. Settings under `개인정보·데이터 → VERORY 품질 개선` are canonical.

After the first successful non-MOCK AI result, the app may show one non-blocking prompt. `나중에` dismisses it without repeated nagging; `허용` enables text-quality collection. The choice remains changeable in Settings.

Audio-improvement consent is separate, defaults OFF, and is disabled while text consent is OFF. It records future eligibility only. This milestone never uploads raw audio, even when audio consent is ON.

Turning text consent OFF stops future uploads locally first and asks the authenticated Gateway to delete the pseudonymous subject's quality cases/signals/practice summaries. Product Answer Notes, local recordings, practice records, quota receipts, and security records remain.

## Feedback reasons

- `misunderstood` — 내 말을 잘못 이해했어요
- `invented_facts` — 사실과 다른 내용이 생겼어요
- `transcription_error` — 전사가 잘못됐어요
- `unnatural_expression` — 표현이 어색해요
- `too_textbook_or_difficult` — 너무 교과서적이거나 어려워요
- `missed_issue` — 중요한 문제를 못 짚었어요
- `disliked_practice_script` — 추천 대본이 마음에 안 들어요
- `other` — 기타

The signal describes the whole AI result. It is not a product model score and never changes a prompt/model automatically.

## Server storage and security

Authenticated endpoints:

- `GET /api/v1/quality/status`
- `POST /api/v1/quality/consent`
- `POST /api/v1/quality/case`
- `POST /api/v1/quality/signal`
- `POST /api/v1/quality/practice`
- `POST /api/v1/quality/case/delete`

They reuse the existing Play-Integrity-derived install credential, participation check, request-rate limit, JSON size bound, expiry, and revocation boundary. Anonymous ingestion is not possible. A server-only opaque beta participant ID owns the records. Exported `quality_subject_id` and `case_id` are stable SHA-256-derived pseudonyms and never expose a credential or raw install identifier.

`/beta/complete` remains the quota/idempotency receipt path. Without separate quality consent it creates no reviewable improvement content. The legacy evaluation cache/export is not the canonical Quality Case export and is consent-filtered.

The beta default content-retention period is 180 days, controlled by the existing `BETA_EVAL_RETENTION_DAYS` deployment setting. Expired quality cases are purged; unrelated security/quota retention is unchanged.

## Failure behavior

Quality collection is non-critical. A network, validation, or server failure does not remove the local reaction, Answer Note, practice script, recording, or practice record. Server upserts make repeat taps and safe retries converge on one current case and one current reaction. A reaction or consent action triggers zero ASR, AnswerGeneration, or PracticeAnalysis calls.

## Answer deletion

The current product has no user-facing Submitted Answer deletion action. The server implements authenticated case deletion now, and local quality child rows use `ON DELETE CASCADE`, so a future canonical answer-deletion workflow can remove the remote case before deleting local ownership without a schema rewrite. Tests verify deleted server cases no longer export. Existing local product data is not deleted on consent revocation.

## Export

Run:

```bash
npm run quality:export -- --store <gateway.sqlite>
```

The ignored default directory is `.local-beta/quality-export/`:

- `cases.jsonl`: full review records with stable schema and nullable review annotations;
- `summary.csv`: compact case/signal/practice summary;
- `manifest.json`: dataset version, export time, count, consent filter, audio exclusion, and future review fields.

Only currently opted-in cases export. Raw audio is always excluded. Future Golden Set selection can populate separate `selected_for_review`, `reviewer_status`, and `review_notes` metadata without changing production user tables.

## Private Beta next plan

Start with approximately 5–10 testers and collect roughly 50–100 consented cases. Analyze thumbs-down reasons and recurrent ASR/feedback failures, then select 30–50 useful cases for human review and build the first VERORY Golden Evaluation Set in a later milestone.

Planning guidance, not automatic triggers:

- 0–50: failure discovery and prompt refinement;
- 50–300: model comparison and evaluator design;
- 300–1000: routing/distillation feasibility;
- 1000+ high-quality human-reviewed examples: fine-tuning may become worth evaluating.

No fine-tuning decision is made at 0–50 cases.

## Explicit non-goals

No fine-tuning, distillation, automatic evaluator, model routing/comparison, user scoring model, embeddings, vector database, warehouse, analytics SaaS, dashboard, automatic prompt optimization, central audio bucket, Golden Set workflow, or extra AI call is implemented here.
