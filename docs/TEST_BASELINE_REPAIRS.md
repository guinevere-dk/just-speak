# Existing offline test failures repaired (2026-10-03)

All 12 failures were reproduced with exact file/full-test-name equality at product baseline `0658ef98bb37fbee18833295aa439750b6bc57b2` and commerce checkpoint `7be4aefc763b10c6617bfffe4baed6a1c8f3e15e`. They were test dependencies on missing local evidence, current provider accounts and Windows cleanup paths; no production defect was established by these failures. The repair changes tests/helpers/fixtures and this report only. No assertions were skipped/deleted, live gates relaxed, snapshots blindly accepted or personal files restored/fabricated.

## Twelve before/after cases

Every row was FAIL before and PASS after. Names below are the original leaf test names. Three names now explicitly identify synthetic test inputs rather than historical/account evidence; the exact full-name mapping is `/tmp/verory-baseline12-case-mapping.json`.

| File under `tests/` | Original test | Root cause and repaired boundary/function |
|---|---|---|
| ai-quality/qwenRetest.test.ts | Preflight succeeds in dry-run mode and returns QWEN_RETEST_DRY_RUN_READY | Missing ignored corpus. Pass explicit temporary audioDir to runStage1QwenRetestPreflightBenchmark; retain verdict/calls/budget checks. |
| ai-quality/stage1Runner.test.ts | DeepSeek preflight reports BLOCKED_MISSING_DEEPSEEK_CREDENTIAL when DEEPSEEK_API_KEY is not set | Earlier missing-corpus gate masked credential gate. Give checkStage1RunnerPreflight a synthetic corpus, explicitly remove/restore the test environment key, prevent operator .env loading. |
| ai-quality/stage1Runner.test.ts | checkStage1RunnerPreflight loads exact 5 human verified transcripts from gold manifest with zero fallback | Missing private manifest and machine-specific historical hash. Preserve five exact declared strings/profile checks using a test-only manifest; compare its actual SHA-256. Test name now says declared synthetic inputs. |
| ai-quality/stage1Runner.test.ts | runStage1Benchmark in dry-run mode completes with 0 attempted calls and estimated spend <= $2.00 | Same absent corpus. Explicit temporary audioDir; manifest hash, 58-call matrix, zero attempts and budget assertions retained. |
| ai-quality/stage1Runner.test.ts | Dry-run execution exposes execution_verdict = NOT_EXECUTED (dry-run is not execution) | Missing corpus produced blocked preflight. Explicit corpus preserves READY preflight and NOT_EXECUTED/zero observed spend. |
| ai-quality/stage1Runner.test.ts | Provider capability snapshot exists and confirms model visibility without secret leakage | Host credentials/account visibility and persisted latest snapshot are not unit-test prerequisites. checkProviderCapabilities receives mocked Models responses and synthetic keys; saveProviderCapabilitySnapshot writes only its own temporary directory. Pin all six original model IDs independently and retain secret exclusion. |
| ai-quality/targetedRetestPrep.test.ts | Preflight succeeds in dry-run mode and returns TARGETED_RETEST_DRY_RUN_READY | Missing ignored corpus. Pass explicit temporary audioDir to runStage1TargetedRetestPreflightBenchmark; retain planned calls/zero spend/budget assertions. |
| server/answerGenerationDiagnostics.test.ts | HTTP/provider failure is classified only in evaluation artifacts | afterEach appended a Windows backslash. isStrictDescendant uses platform-aware relative/isAbsolute checks; deletion containment and evaluation classification remain enforced. |
| server/answerGenerationDiagnostics.test.ts | invalid output retains raw response and sanitized stage, with no secrets | Same cleanup defect; raw capture/stage/secret assertions preserved. |
| server/answerGenerationDiagnostics.test.ts | production path stores no raw response without the explicit observer | Same cleanup defect; no-observer/no-raw-file assertion preserved. |
| server/answerGenerationDiagnostics.test.ts | successful evaluation stores parsed output and token usage alongside raw response | Same cleanup defect; parsed result/usage/raw capture assertions preserved. |
| server/blindFeedbackComparison08H.test.ts | the exact five reference inputs and balanced 20-slot schedule are fixed | Historical docs/피드백_Sample.md is absent here and in available history. loadReferenceCases now receives an explicitly synthetic five-case parser fixture in this unit test, with exact question/answer assertions. Fixed IDs, 20-slot balance and semantic payload checks remain. Production comparison scripts still require the historical document; no fallback was introduced. |

## Evidence and independent review

- Original product baseline full run: 922 passed / 12 failed / 2 existing online-only skips. Commerce full run before repair: 976 / 12 / 2; the exact 12 failure names match.
- Repaired product baseline with only this test patch: **943 passed / 0 failed / 2 existing skips**.
- Repaired commerce branch: **997 passed / 0 failed / 2 existing skips**, 89 passing suites. Focused affected/regression tests: **7 suites / 134 passed**. Typecheck and diff checks passed.
- Nine additional regressions cover missing/tampered binary, unverified/empty gold text, mixed profiles, missing corpus, malformed/missing reference cases, and POSIX/Windows containment. Same-directory, sibling-prefix, traversal and Windows different-drive cleanup are rejected. The previously vacuous superseded-profile case now executes and asserts the actual blocking gate.
- Unit corpus bytes are synthetic and not decodable recordings or human approval evidence. They are passed only via explicit test options; production defaults and approval gates are unchanged. Credentials are synthetic in process memory with restoration; operator credential-file loading is mocked. No provider transport is used by the capability test.
- An independent read-only reviewer identified two test-strength issues: the missing-corpus dry-run expected the wrong verdict, and capability expectations shared their model constants with fake responses. Both were corrected: blocked preflight coexists with NOT_EXECUTED, and literal six-model assertions are independent. Final review reported no remaining proven issues in the test-only scope.

Raw JSON/logs: `/tmp/verory-baseline0658-before.*`, `/tmp/verory-baseline0658-fixed.*`, `/tmp/verory-baseline12-before.*`, `/tmp/verory-baseline12-focused.*`, `/tmp/verory-baseline12-final-full.*`; typecheck `/tmp/verory-baseline12-typecheck.log`. Exact case mapping and patch are retained separately. Green offline results do not validate actual provider account access or unavailable historical raw evidence.

## Remaining login/billing development

The next narrow local slice should implement a durable result-receipt protocol so a successful result/receipt and credit commit cannot disagree across restart or duplicate callbacks. Start with opaque result identifiers/digests and fake provider workflows, including failure, cancellation, account invalidation, expired allocation and retry recovery. Define explicit recurring versus prepaid/nonrenewing product policy before renewal grants; price, quota, carry-over and refunds are unapproved inputs.

Real identity-token validation/session lifecycle, Play purchase verification/acknowledgement/RTDN and reconciliation still require separately valid configuration. Credentials, licensed-store/device testing, account deletion/refund terms and legal/product approval are integration gates. Commerce remains disabled/unwired; application DB8, BetaStore, QualityStore, AI routing, 09C/09D, models, prompts, consent, counters and original recordings are untouched by this repair.
