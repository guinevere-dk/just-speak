# P1B Stage 2 GEN Screening Benchmark Handoff Document

- **Date**: 2026-09-19
- **Canonical Run ID**: `stage2_screening_1789824272596`
- **Track Status**: `STAGE2_GEN` **COMPLETED** | `STAGE2_ASR` **BLOCKED (5/20 audio)** | `Jev` **NOT STARTED**
- **Protocol Version**: `2.0.0`
- **Total GEN Budget Cap**: `$2.25 USD`
- **Final Observed Spend**: `$1.21840 USD`
- **Conservative Attributable Spend**: `$1.21960 USD` (including `$0.00120 USD` upper bound for CALL-0223)
- **Remaining Headroom under $2.25 Cap**: **`$1.03040 USD`**

---

## 1. Execution & Call Accounting Summary

### Original Planned Matrix Resolution (240 Calls)
- **Total Planned GEN Calls**: 240 (192 AnswerGeneration + 48 PracticeAnalysis across 6 models)
- **Original Plan Committed Successes**: 236 calls
- **Original Plan Confirmed Failures**: 3 calls (`CALL-0225`, `CALL-0226`, `CALL-0238`)
- **Original Plan Unknown Outcome**: 1 call (`CALL-0223`, preserved immutable)
- **Unattempted Calls Remaining**: 0

### Manual Replacement Resolution
- **Authorized Replacement ID**: `CALL-0223-R1` (`gpt-5.6-luna`, `practice_analysis`, `FIX-MIX-08`)
- **Replacement Result**: **COMMITTED** (HTTP 200, latency 5202ms, 392 in / 606 out tokens, $0.000806 USD spend, passed all hard gates)
- **Effective GEN Benchmark Coverage**: **240 / 240** slots resolved (237 passed hard gates, 3 model quality failures, 0 pending)

---

## 2. CALL-0223 Incident & Immutability Record
- **Incident Type**: `EXECUTION_STARTED_BEFORE_EXPLICIT_USER_APPROVAL` (Halted immediately).
- **Adjudication Taxonomy**: `C. UNKNOWN_OUTCOME_REMAINS`.
- **Audit Preservation**: `artifacts/p1b-stage2/stage2_screening_1789824272596/results/CALL-0223.json` remains permanently sealed with `lifecycle_state: "IN_FLIGHT"`, 0 tokens, $0.00 spend.
- **Replacement Artifact**: `CALL-0223-R1.json` is stored as an independent artifact without mutating `CALL-0223.json`.

---

## 3. Six-Model Screening Execution Metrics

| Model ID | Provider | Attempted | Pass Hard Gates | Schema Valid | Contract Valid | Avg Latency | Observed Spend |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `gpt-5.6-luna` | OpenAI | 41 (incl. R1) | 40 | 40 | 40 | 3,659 ms | $0.02649 USD |
| `gpt-5.6-sol` | OpenAI | 40 | 40 | 40 | 40 | 6,247 ms | $0.46513 USD |
| `claude-haiku-4-5-20251001` | Anthropic | 40 | 39 | 39 | 39 | 6,196 ms | $0.18671 USD |
| `claude-sonnet-5` | Anthropic | 40 | 38 | 38 | 38 | 9,774 ms | $0.47701 USD |
| `deepseek-flash` *(Research Only)* | DeepSeek | 40 | 40 | 40 | 40 | 264 ms | $0.04142 USD |
| `openai/gpt-oss-120b` *(Research Only)* | Groq | 40 | 40 | 40 | 40 | 2,024 ms | $0.02164 USD |
| **Total** | | **241** | **237** | **237** | **237** | **4,694 ms** | **$1.21840 USD** |

*Note: Hard gate failures on `claude-haiku-4-5-20251001` (1 call) and `claude-sonnet-5` (2 calls) were caused by output truncation exceeding max tokens during practice analysis on complex mixed-language fixtures.*

---

## 4. Blind & Repeat Review Packets Status

- **Primary Blind Review Packets**: **120 unique outputs** generated at `artifacts/p1b-stage2/stage2_screening_1789824272596/blind_review_packets.json`
  - 72 AnswerGeneration packets
  - 48 PracticeAnalysis packets (slot 223 populated with `CALL-0223-R1`)
  - **Zero Metadata Leakage**: Provider, model_id, cost, tokens, and latency are completely stripped from human review items.
- **Repeat Review Reliability Packets**: **12 packets (10% sample)** generated at `artifacts/p1b-stage2/stage2_screening_1789824272596/repeat_review_packets.json`
- **Total Planned Review Events**: **132 review events**.

---

## 5. Authoritative 7-Dimension Rubric
Human evaluation must strictly evaluate using the 7 standard dimensions:
1. `FACT_PRESERVATION` (1–5)
2. `QUESTION_FIT` (1–5)
3. `ENGLISH_NATURALNESS` (1–5)
4. `KOREAN_TO_ENGLISH_TRANSFER_QUALITY` (1–5)
5. `STORY_FLOW` (1–5)
6. `COACHING_USEFULNESS` (1–5)
7. `CORRECTION_QUALITY` (1–5)

*(Arbitrary 3-sentence constraints remain strictly prohibited).*

---

## 6. Decoupled Track Status & Boundaries
- **STAGE2_ASR**: `BLOCKED_WAITING_FOR_15_HUMAN_AUDIO_FIXTURES` (5/20 verified human audio clips present; synthetic/TTS audio forbidden). Calls made = 0 ($0.00 spend).
- **Jev (Challenger Evaluation)**: `NOT STARTED`. Calls made = 0 ($0.00 spend).

---

## 7. Next-Session Objective
The subsequent session must focus on:
1. **Reviewer Calibration**: 3 calibration samples to establish inter-rater alignment.
2. **120 Primary Blind Reviews**: Human scoring across the 7 dimensions.
3. **12 Repeat Reviews**: Intra-rater consistency evaluation (target $\ge 90\%$ within-1 agreement).
4. **Adjudication**: Resolution of borderline or high-variance items.
5. **Final Model Screening Metrics**: Finalizing Pareto frontier for production model selection.
