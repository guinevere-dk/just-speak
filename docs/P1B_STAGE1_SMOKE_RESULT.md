# P1B Stage 1 Smoke Benchmark Result

## 1. Run Metadata
- **Run ID**: `P1B-STAGE1-RUN-20260918-01`
- **Execution Date**: 2026-09-18
- **Runner Commit SHA**: `f450294` (`feat(ai): add guarded P1B stage1 runner`)
- **Execution Mode**: `EXECUTE` (Guarded CLI runner `scripts/runStage1Benchmark.ts --execute`)
- **Overall Verdict**: **`PREFLIGHT_BLOCKED_SAFE_HALT`**
- **Preflight Status**: `BLOCKED_AUDIO_NOT_ACCESSIBLE` (and `BLOCKED_MISSING_OPENAI_CREDENTIAL`)
- **External Calls Made**: Exactly **0**
- **Total Spend**: **$0.00000 USD** (Budget Cap: $2.00 USD)
- **Automatic Retries**: **0** (Strictly disabled)
- **Google Calls**: **0** (Strictly excluded)
- **Stage 2 Status**: **`NOT_STARTED`** (Strictly unapproved & unstarted)

---

## 2. Approval Scope & Invariants
In accordance with user authorization:
- `USER_BUDGET_APPROVED = true`
- `DATA_HANDLING_APPROVED = true`
- `STAGE1_BUDGET_CAP_USD = 2.00`
- **OpenAI Data Transmission**: Approved for 5 human-verified benchmark audio files and de-identified text fixtures under OpenAI standard API no-training policy (`store: false`, zero feedback submission, zero training opt-in).
- **Anthropic Data Transmission**: Approved for de-identified text fixtures under Anthropic standard API no-training policy (`output_config.format`, zero feedback submission, zero training opt-in).
- **Google Models**: **Strictly excluded** (0 calls, research-only classification due to under-18 terms of service incompatibility).
- **Stage 2 & Stage 3**: **NOT APPROVED**, **NOT STARTED**.
- **Preflight Invariant**: If audio binaries are missing/inaccessible or API credentials are not present in the environment, the runner **must halt immediately** before making any external inference network calls.

---

## 3. Preflight Safety Audits

### 3.1 Audio Durability & Accessibility Audit
- **Gold Fixtures**: `AUD-KO-01`, `AUD-EN-01`, `AUD-MIX-01`, `AUD-MIX-02`, `AUD-HARD-01`.
- **Physical Device Audit**:
  - Connected device: Samsung Galaxy Z Flip 5 (`R3CW70K1F9N`) via Android SDK platform-tools ADB.
  - Recording runtime: Audio capture was performed in Expo Go (`host.exp.exponent`).
  - Storage location: Recordings reside in `/data/user/0/host.exp.exponent/files/just-speak-recordings/`. Because Expo Go is a non-debuggable system package, standard `run-as host.exp.exponent` ADB extraction is rejected by the Android OS.
  - Gold transcript durability: Transcripts entered in `DevAudioCaptureScreen.tsx` resided in component state memory and were not exported to the local host filesystem.
  - Local host repository path: `.local-ai-benchmark-audio/stage1/stage1_gold_manifest.json` does not yet exist.
- **Audit Result**: **`BLOCKED_AUDIO_NOT_ACCESSIBLE`** (and `BLOCKED_AUDIO_NOT_DURABLE`).

### 3.2 Credential Availability Audit (Boolean Only)
- **Rules Enforced**: No API key strings printed, logged, or requested in chat. Key existence verified strictly via boolean check on environment variables.
- `process.env.OPENAI_API_KEY`: **`false`** (Not set in process/session environment)
- `process.env.ANTHROPIC_API_KEY`: **`false`** (Not set in process/session environment)
- **Audit Result**: **`BLOCKED_MISSING_OPENAI_CREDENTIAL`** / **`BLOCKED_MISSING_ANTHROPIC_CREDENTIAL`**.

### 3.3 Gold Leakage Prevention Verification
The runner's `verifyNoGoldLeakageInCall` invariant was statically and unit tested:
- ASR requests: Zero gold transcripts, zero token hints, zero rubrics, zero expected answers.
- GEN requests: Gold evaluation rubrics and forbidden inference lists are strictly kept evaluator-side.
- Verified passing across test suite `tests/ai-quality/stage1Runner.test.ts`.

---

## 4. Exact Call Matrix & Results

| Candidate Model | Task / Modality | Planned Calls | Attempted Calls | Successful Calls | Failed Calls | Skipped Calls |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `gpt-4o-mini-transcribe` | ASR Low-Cost | 5 | 0 | 0 | 0 | 5 |
| `gpt-transcribe` | ASR Primary | 5 | 0 | 0 | 0 | 5 |
| `gpt-5.6-luna` | GEN Generate (8) + Analyze (4) | 12 | 0 | 0 | 0 | 12 |
| `gpt-5.6-sol` | GEN Generate (8) + Analyze (4) | 12 | 0 | 0 | 0 | 12 |
| `claude-haiku-4-5-20251001` | GEN Generate (8) + Analyze (4) | 12 | 0 | 0 | 0 | 12 |
| `claude-sonnet-5` | GEN Generate (8) + Analyze (4) | 12 | 0 | 0 | 0 | 12 |
| **Total Cloud** | | **58** | **0** | **0** | **0** | **58** |
| `android-on-device-speech-recognizer` | Local Baseline | 0 (N/C) | 0 | 0 | 0 | 0 |

- **Exact external attempted call count**: **0**
- **Successful calls**: **0**
- **Failed calls**: **0**
- **Skipped calls**: **58** (halted safely at preflight gate)
- **Automatic retries**: **0** (enforced by design; failures do not trigger retry)

---

## 5. Evaluation Metrics & Observations

### 5.1 ASR Quality (A1–A7)
- **Transcripts Evaluated**: 0
- **A7 Semantic Reversals**: `0 / 0 observed critical failures` (No calls made).
- **Normalized Distance**: N/A.

### 5.2 GEN Contract & Schema Results
- **Schema Validations**: 0 calls executed.
- **Forbidden Inference Invasions**: 0.
- **Ceiling Truncations (`SMOKE_CONFIGURATION_INSUFFICIENT`)**: 0.

### 5.3 Latency Observations
- **Observed Network Latency**: N/A (0 network requests made).

### 5.4 Token & Media Usage
- **Input Tokens**: 0
- **Output Tokens**: 0
- **Reasoning Tokens**: 0
- **Audio Minutes Processed**: 0.00 minutes

---

## 6. Financial & Budget Accounting

| Item | Approved Budget Cap | Projected Estimate | Actual Spend | Remaining Budget |
| :--- | :---: | :---: | :---: | :---: |
| **P1B Stage 1 Smoke Benchmark** | **$2.00000 USD** | ~$0.59273 USD | **$0.00000 USD** | **$2.00000 USD** |

- **Spend per Provider**:
  - OpenAI: $0.00000 USD
  - Anthropic: $0.00000 USD
  - Google: $0.00000 USD (Excluded)
- **$2.00 Budget Cap Compliance**: **100% COMPLIANT** ($0.00000 <= $2.00000).
- **Budget Guard Stop**: Not triggered (Halted at preflight gate prior to call reservation).

---

## 7. Android Local Baseline Status
- **Status**: **`NOT_COMPARABLE_PRE_RECORDED_INJECTION_UNVERIFIED`**
- **Evaluation Details**:
  - Android API 33+ `RecognizerIntent.EXTRA_AUDIO_SOURCE` pre-recorded audio injection has not been confirmed to bypass microphone capture on the attached device's installed speech recognition engine without live mic capture.
  - Per benchmark protocol rules, playing audio through speakers into the microphone or prompting the user to re-record is strictly forbidden.
  - Local baseline status does not block Cloud Stage 1 execution.

---

## 8. Limitations & Actionable Next Steps

### 8.1 Limitations
1. **Device Sandbox Boundary**: Audio recorded inside Expo Go is sandbox-protected. Standalone debug builds (`com.justspeak.app`) or export to shared external storage (`/sdcard/Download/just-speak-stage1/`) is required for host machine extraction.
2. **Missing Local Environment Credentials**: The Windows execution environment has not had `OPENAI_API_KEY` and `ANTHROPIC_API_KEY` exported in the running terminal session.

### 8.2 Steps for User to Enable Live Execution
When the user wishes to proceed with live inference calls:
1. **Bridge Audio to Local Machine**:
   - Save the 5 accepted recordings and `stage1_gold_manifest.json` into `.local-ai-benchmark-audio/stage1/`.
2. **Set Credentials in Terminal Session** (Never share in chat):
   ```powershell
   $env:OPENAI_API_KEY="sk-proj-..."
   $env:ANTHROPIC_API_KEY="sk-ant-..."
   ```
3. **Execute Guarded Benchmark**:
   ```powershell
   npx ts-node scripts/runStage1Benchmark.ts --execute
   ```

---

## 9. Stage 2 Recommendation Inputs
- **Stage 2 Status**: **`NOT_STARTED`** (Strictly unapproved).
- **Requirement for Stage 2**: Stage 1 smoke test must first execute with live endpoints, validating SDK contracts, schema parsing, latency envelopes, and zero critical ASR failures across the 58 smoke calls.
