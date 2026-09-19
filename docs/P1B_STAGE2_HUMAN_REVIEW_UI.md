# P1B Stage 2 Local Human Review UI User & Technical Guide

- **Document ID**: `JM-P1B-STAGE2-HUMAN-REVIEW-UI`
- **Date**: 2026-09-19
- **Canonical Run ID**: `stage2_screening_1789824272596`
- **Module**: `src/ai/benchmark/humanReviewWorkflow.v1.ts`
- **Server Script**: `scripts/runHumanReviewServer.ts`
- **Status**: **READY FOR HUMAN SCORING (OFFLINE / 0 NETWORK CALLS)**

---

## 1. Quick Start

To launch the local desktop review interface:

```bash
# Via npm script
npm run review:stage2

# Or directly via ts-node
npx ts-node scripts/runHumanReviewServer.ts
```

Open your browser at:
`http://127.0.0.1:3200`

---

## 2. Canonical Review Workflow & Counters

| Phase | Category | Count | Description |
| :--- | :--- | :---: | :--- |
| **Phase 1** | Calibration | **5** | Reference learning examples (`CALIB-01` .. `CALIB-05`). Reference rationale revealed after submission; not factored into model metrics. |
| **Phase 2** | Primary Blind Review | **117** | 72 AnswerGeneration + 45 PracticeAnalysis passing machine hard gates. 3 failure slots (`OUTPUT-009`, `OUTPUT-054`, `OUTPUT-068`) are classified with `QUALITY = N/A` and `RELIABILITY_FAILURE = true`. |
| **Phase 3** | Repeat Consistency Pass | **12** | 10% sample of eligible outputs (`REPEAT-001` .. `REPEAT-012`). Unlocks only after all 117 primary items are completed. |
| **Phase 4** | Consistency Gate | **1** | Inter/Intra-rater reliability gate ($\text{Within-1 Agreement} \ge 90\%$). |
| **Phase 5** | Adjudication Queue | Variable | Automated arbitration for critical hallucination, semantic reversal, score 1, low confidence, or repeat difference $\ge 2$. |
| **Total** | **Human Scoring Events** | **134** | **5 Calibration + 117 Primary + 12 Repeat** |

---

## 3. Strict Blindness & Safety Guarantees

1. **Zero Metadata Leakage**:
   - Provider name, model name, call ID, cost, token counts, and latency are completely stripped from all reviewer screens.
   - Repeat items are presented with `REPEAT-xxx` IDs without revealing original `OUTPUT-xxx` identity.
2. **Offline Local-Only Execution**:
   - 0 cloud API calls, 0 telemetry, 0 analytics, 0 external network requests.
   - Runs on local loopback `127.0.0.1:3200`.
3. **Durable Autosave & Resumption**:
   - Progress state saved to `artifacts/p1b-stage2/<runId>/human_review/review_progress.json`.
   - Every individual review event saved to `artifacts/p1b-stage2/<runId>/human_review/responses/<review-event-id>.json`.
   - Browser refresh or server restart resumes at the next unfinished item automatically.
4. **Edit Protection**:
   - Modifying a completed evaluation requires an explicit reason for change and retains revision history.
5. **Unblinding Protection**:
   - Model unblinding is programmatically blocked until all reviews are completed, consistency gate passes ($\ge 90\%$), and adjudication queue is cleared.
