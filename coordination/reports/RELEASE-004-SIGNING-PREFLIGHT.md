# RELEASE-004 Track A — signing preflight

2026-11-04 KST. Independent read-only audit. **BLOCKED_PRECHECK / signed-AAB attempt 0 / signing-key content reads 0 / Gradle runs 0.** This report does not consume the one permitted build attempt. No source, key, configuration, cache or environment changes were made.

## Decision

Do not invoke the signing wrapper under the observed conditions. The pinned app worktree has no installed `node_modules`, and the standard Gradle home selected unconditionally by the legacy wrapper lacks the Gradle 9.3.1 distribution and several required native/plugin dependencies. The complete permitted source/dependency/cache closure and protected Firebase binding have not been established. Starting the wrapper would read the signing material before reaching these known missing prerequisites.

This is a preflight stop, not a failed build. The RELEASE-004 authorization permits at most one attempt; failure or interruption would consume it. No automatic retry, different source/variant/key, policy relaxation, secret copying, new downloads, or TASK-026/028 fallback follows from this report.

## Source and historical signing evidence

- Pinned app branch: `release/minimal-88-20261103`; observed HEAD `0e632c59d775e072936044d5dce247ae74fb8cc2`, clean.
- Alpha87 source: `5a22872d21263f33bdcb90e1b5164101fa03e68b`. Git comparison to the pinned candidate has the expected six product files (three version files and three disclosure files) and two disclosure tests. The signing wrapper, signing Gradle/policies, native guard files, package manifest and lock are unchanged from Alpha87.
- Target remains `com.justspeak.app / 1.1.9(88)`; DRAFT/null disclosure dates are QA only.
- `docs/releases/1.1.8-87.json` and `artifacts/notes-header-release-20261026/{build-command.log,build-verification.json,release-plan.json,source-freeze.json}` record a successful Alpha87 `internalPlayRelease` AAB with all five selectors true and ARM64: 26,418,191 bytes; SHA256 `dc252905989b66a9786ed4562168fe8feda5c69b6549203d7e492d8903643a63`; upload certificate `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`.
- Historical original AAB still exists with the recorded byte size. This audit did not rehash or cryptographically verify it. The source-root metadata still exists, but no historical build directory was adopted as the new source.
- The parent agent separately records the selected public-source manifest; this audit did not repeat a full source/cache hash scan.

## Current prerequisite matrix

All private locations are aliases. Existence/ACL observations are not content integrity, signer verification or executable-tool validation.

| Prerequisite | Current observation | Meaning |
| --- | --- | --- |
| Pinned app source | Exact approved HEAD, clean | Source identity PASS |
| App `node_modules` | Absent | Required installed dependency closure unavailable in the candidate |
| App `android/local.properties` | Absent | Not independently fatal: the observed SDK environment can supply the SDK; no source mutation performed |
| App existing output/log slots | Bundle, legacy identity and legacy signed log absent | No observed collision in those exact slots; does not establish all writer containment |
| Canonical `node_modules` | Directory exists | No approval/manifest/current byte closure binding to this candidate established; not automatically copied or linked |
| `<OWNER_GRADLE_HOME>` | Exists; wrapper forces this location | External `GRADLE_USER_HOME` supplied by a caller is overwritten |
| Owner Gradle 9.3.1 wrapper distribution | Absent | Wrapper bootstrap is not ready |
| Owner module cache | Root exists | Root presence alone is not an offline graph |
| Owner React Android 0.86.3 / Hermes 250829098.0.17 / Foojay resolver 1.0.0 | Each checked coordinate directory absent | Several declared/plugin dependencies unavailable in this route |
| Owner `gradle.properties` and `init.d` | Absent at exact checked paths | Narrow injection observation, not complete user-home/runtime audit |
| `<TASK018_ROOT>` and its Gradle distribution/module-cache subtrees | Present today; root/subtree leaf reparse false | Possible preserved material exists. Its approval, public provenance, integrity and complete closure have not been bound to this RELEASE-004 signer route. Presence is neither permanent reuse prohibition nor reuse permission |
| JDK21 | Installed release metadata 21.0.11, Java executable exists | Metadata only; Java not run |
| JDK17 | One matching installation with Java executable exists | Metadata only; toolchain resolution not run |
| SDK36 / Build Tools36.0.0 / NDK27.1.12297006 / CMake3.22.1 | Required selected files exist | Metadata only; full integrity/native loading/build not verified |
| `<UPLOAD_KEY>` / `<UPLOAD_DPAPI>` | Legacy default protected inputs exist, 4,312 / 719 bytes; ancestor reparse false; no allow rule for Everyone/Authenticated Users/Builtin Users in the limited ACL check | Existing input locations confirmed. No content/hash/decryption/certificate verification; DPAPI success for an eventual child identity remains unverified |
| Alpha87 exact Firebase input | Absent | Historical successful input location cannot be used as observed |
| Historical v28 original Firebase input | First input documented in `docs/VERORY_GOOGLE_READY_V28_2026-10-11.md` exists, 1,292 bytes; leaf/ancestor reparse false in already completed metadata check | Historically user-provided and validated; current contents, hash, Alpha87 binding, project/OAuth values and generation were not read or validated. This is an existing candidate reference, not a verified current replacement |
| Other bounded historical Firebase references | v17 verification-client, v27/v28 copied inputs and internal-Play example reference absent | Does not prove all local Firebase inputs absent; no broad private search performed |
| Historical native staging | Absent | Evidence that the prior environment is not reproduced. `NativeBuildStagingDirectory` is optional, so absence alone is not a mandatory build failure |

The historical v28 input ACL was observed before the parent's request to stop further private-input checks; it also had zero broad-principal allow rules. No subsequent content or ACL investigation occurred.

## Script, guard and secret boundaries

The pinned app uses the legacy executable `scripts/buildAndroidPlayBundle.ps1`, identical to Alpha87. It has no `SourceSha`, output-root or child-environment allowlist parameters. Before Gradle it validates coherent source versions, checks external signing input existence, hashes the key/credential, decrypts DPAPI, and places the password in process environment. It then forces `GRADLE_USER_HOME=<USERPROFILE>/.gradle`.

The observed current shell had no `NODE_OPTIONS`, `NODE_PATH`, `GRADLE_OPTS`, `JAVA_TOOL_OPTIONS`, `_JAVA_OPTIONS`, `JDK_JAVA_OPTIONS`, `GRADLE_USER_HOME`, or enumerated signing/project/Firebase injection-variable names. This does not turn the wrapper into a clean child launcher: it inherits the remaining process environment, PATH, user home and tool configuration. The audit did not create or execute a safe child environment.

The wrapper captures native output in memory and replaces the plaintext password before writing a fixed `gradle-redacted.log`. It restores saved process variables and frees the BSTR in `finally`; success clears password variables before independent AAB checks. The legacy log redaction is password-specific, not a general private-path/configuration sanitizer. Identity JSON includes an absolute artifact path and is emitted to stdout. Therefore raw wrapper output/logs must not be exposed as public evidence, and complete private-path-safe logging has not been established.

The existing Gradle signer checks external key location, alias, certificate validity/fingerprint, and rejects configuration cache/debug logging. The Firebase generator captures its subprocess output, rejects server-secret shapes, verifies project/package/app/OAuth constraints, and confines generated XML to the Android build tree. These are useful existing guards, not current validation of the unread inputs. Firebase XML/generated intermediates are sensitive outputs, not public reports.

`--offline` is passed to the Gradle build, while `android/gradle/wrapper/gradle-wrapper.properties` separately declares a network Gradle distribution URL and its user-home download/cache locations. The absence of the distribution cannot be treated as safe offline readiness merely because the later build arguments contain `--offline`. No wrapper bootstrap or download was attempted.

The pinned app retains the pre-TASK-018 `local-fast-development.gradle` graph guard. If a shared `preDevLocalBuild` task appears with the release graph it can reject the build. Alpha87 success is historical evidence, but the current clean native graph was not executed. No guard exception or alternate variant is authorized as an automatic response. The optional native staging property affects app CMake staging; it does not establish dependency/native/cache-wide write isolation.

Canonical later scripts are separate, incompatible execution mechanisms:
- Canonical `buildAndroidPlayBundle.ps1` has an unconditional `NO_GO_SIGNING_WRAPPER` barrier for Build/VerifyConfig. Do not remove or bypass it.
- Canonical `androidPlayPreflight.cjs` is a static observer tied to `codex/isolated-learning-transfer`, not the approved `release/minimal-88-20261103` branch.
- Canonical `androidPlayReleasePlan.cjs` proposes paths but returns `buildAllowed=false`; it is not a launcher.
- `androidPlayDependencyIsolation.cjs` admits exact manifest-bound Node bytes and explicitly is not copy/build/native sandbox authorization; `buildAllowed=false` remains.
- TASK-026 and TASK-028 remain HOLD. Their historical cache/audit/CI work cannot be used to claim this distinct legacy signer route has passed, or restarted as fallback.

## Existing-script command contract — NOT READY TO EXECUTE

This template is reconstructed from the pinned legacy script interface plus Alpha87's recorded successful selector values; `build-command.log` stores resulting identity, not a complete historical shell command. All placeholders require separately verified existing bindings. It is not permission to prepare new inputs or launch a trial.

```powershell
& <TRUSTED_POWERSHELL> -NoProfile -File "<PINNED_APP_SOURCE>\scripts\buildAndroidPlayBundle.ps1" `
  -Mode Build `
  -KeystorePath "<VERIFIED_EXISTING_UPLOAD_KEY>" `
  -CredentialPath "<VERIFIED_EXISTING_DPAPI>" `
  -InternalPlayCanary -TransferWorkspace -AccountVerificationClient `
  -AccountAiVerification -AccountBilling `
  -InternalVersionCode 88 `
  -FirebaseConfigFile "<VERIFIED_EXISTING_FIREBASE_INPUT>" `
  -ReactNativeArchitectures arm64-v8a
```

An optional `-NativeBuildStagingDirectory "<VERIFIED_EXISTING_NATIVE_STAGING>"` is accepted by this old script, but the observed historical path is absent; no substitute was selected. The intended single Gradle task is `:app:bundleInternalPlayRelease` with all five public selectors true, package 88 and ARM64. Source SHA must be checked externally because this script has no source-SHA argument. Do not use the canonical guarded script, `VerifyConfig`, `--dry-run`, a debug/unsigned variant, or changed flags as a preparatory attempt.

Before any later permitted attempt, the missing installed public dependency/distribution/cache closure, current Firebase binding, safe child/tool/log boundaries and preservation of all output locations must be concretely resolved without expanding authorization. If resolution requires scope expansion, new downloads, a changed launcher or source/policy changes, report the precise missing scope for owner approval; do not consume the attempt to discover already-known missing inputs.

## Counts and preservation

Build/sign attempt **0**; Gradle/Java/keytool/jarsigner executions **0**; signing-key/DPAPI/Firebase content reads or hashes **0**; copy/download/install/environment setup **0**; AAB/QA/Play/Render changes **0**. This report is the sole newly created artifact. No existing files/caches/data were deleted or altered; no CURRENT edit, commit or push by this auditor.

**BLOCKED_PRECHECK / PRODUCTION_NO_GO / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / TASK-026 HOLD / TASK-028 HOLD.**
