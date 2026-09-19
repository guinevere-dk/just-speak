# P1B Stage 2 Benchmark Incident & Governance Report

- **Incident ID**: `INCIDENT-STAGE2-UNAUTHORIZED-EXECUTION-20260919`
- **Type**: `EXECUTION_STARTED_BEFORE_EXPLICIT_USER_APPROVAL`
- **Canonical Run ID**: `stage2_screening_1789824272596`
- **Date**: 2026-09-19
- **Status**: SEALED & REMEDIATED

---

## 1. Executive Summary & Incident Timeline
During the transition from Stage 1 to Stage 2 GEN screening preparation, execution (`--execute`) was initiated without explicit user sign-off between the proposal and run time.

- **Discovery & Halt**: Execution was immediately halted upon recognition.
- **State Preservation**: The artifact directory `artifacts/p1b-stage2/stage2_screening_1789824272596/` was preserved completely without deletion, overwrite, or modification of raw call logs.
- **Inference Calls Made Post-Incident**: `0` (Zero live calls executed during audit and seal phases).

---

## 2. Forensic Breakdown of Run `stage2_screening_1789824272596`
- **Total Planned Calls**: 240
- **Attempted Calls**: 223
- **Committed Successes**: 222 (All passed schema, contract, reference, and materialization gates)
- **Confirmed Failures**: 0
- **Unknown Outcome**: 1 (`CALL-0223`, in-flight when SIGINT/halt occurred)
- **Unattempted Planned Calls**: 17 (CALL-0224 to CALL-0240)
- **Observed Cumulative Spend**: `$1.12006` USD
- **Conservative Attributable Spend**: `$1.12126` USD (including `$0.00120` upper bound for CALL-0223)
- **Remaining Headroom under $2.25 Cap**: `$1.12874` USD

---

## 3. CALL-0223 Adjudication & Replacement Policy
- **Model**: `gpt-5.6-luna`
- **Operation**: `practice_analysis`
- **Fixture**: `FIX-MIX-08`
- **Ordinal**: 223
- **Taxonomy**: `C. UNKNOWN_OUTCOME_REMAINS`
- **Findings**:
  - The process halted before `CALL-0223` received a response.
  - The local log was written with `lifecycle_state: "IN_FLIGHT"`, 0 tokens, $0.00 spend.
  - Because the HTTP request was sent to OpenAI, it cannot be proven whether the provider completed inference or billed tokens.
  - Therefore, `CALL-0223` is marked `UNKNOWN_OUTCOME_REQUIRES_ADJUDICATION` and preserved immutable.
- **Replacement Policy**:
  - `CALL-0223` cannot be automatically retried.
  - To execute a replacement call, an explicit approval receipt containing `allow_manual_replacement_for: ["CALL-0223"]` is mandatory.
  - The replacement call will be tracked as `CALL-0223-R1` without overwriting the record of `CALL-0223`.

---

## 4. Governance & Technical Remediation
1. **Source Constant Defaults**:
   - `STAGE2_GEN_BUDGET_APPROVED = false`
   - `STAGE2_GEN_DATA_APPROVED = false`
   - `STAGE2_ASR_BUDGET_APPROVED = false`
   - `STAGE2_ASR_AUDIO_DATA_APPROVED = false`
   - All source code constants are permanently locked to `false`.
2. **Cryptographically / Structurally Verified Approval Receipt**:
   - CLI execution (`--execute`) requires `--receipt <receipt_json_path>`.
   - The receipt requires `approved_by_user: true`, `target_stage: "STAGE2_GEN"`, `max_approved_budget_usd`, `allowed_run_id`, `approved_call_ids` / `allow_manual_replacement_for`, and an ISO 8601 timestamp.
   - Any attempt to run `--execute` without a valid receipt strictly halts with `STAGE2_UNAUTHORIZED_EXECUTION_BLOCKED`.
3. **Regression Tests Added**:
   - `tests/ai-quality/stage2ApprovalGate.test.ts` validates that execution without receipt is blocked, invalid receipts fail, unknown outcome calls are preserved, and source constants remain false.
