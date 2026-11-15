# v89 internal-test AAB: successful R8 route, new immutable input contract

Source `0981bf78fd55dea8c6f3a46e98c14842216666aa`, version `1.1.10 (89)`.
New root `C:\b\v89-0981bf78`; existing successful R8 root remains untouched.
This is an ordinary Windows Job lifetime boundary, not a restricted-token or OS
security sandbox. The direct user approval for six-hour internal-test preparation
and retained unlimited build/receive approvals are recorded in a new source89
contract. No Play/upload/deploy grant is embedded in this build contract.

## Preconditions and commands (root operator executes; implementation agent did not)

Run from this candidate repository with Python 3. The authorization record is
public and contains no actual private-input paths or values. Save
`prepare.auth_record()` using `prepare.encoded()` to a **new** local artifact JSON
file, review it, and calculate SHA-256. Its deadline is 2026-11-16 12:43 KST.
The record does not grant new authority by itself: it binds the existing direct
user approvals. The operator must pass its exact hash below.

```powershell
python -X utf8 -B -m scripts.overnight_v89.prepare --authorization-template
python -X utf8 -B -m scripts.overnight_v89.prepare --authorization <approved-json> --authorization-sha256 <sha256> --preflight
```

The second command only reads/hash-checks public inputs. It creates no root,
copies no files, reads no signing/Firebase inputs, downloads nothing, and does not
invoke Gradle. Require `V89_PUBLIC_INPUTS_PREFLIGHT`; retain its contract hash.

```powershell
python -X utf8 -B -m scripts.overnight_v89.prepare --authorization <approved-json> --authorization-sha256 <sha256>
```

Require `V89_PUBLIC_INPUTS_PREPARED` and the same contract hash as the read-only
preflight. This physically copies only declared public inputs to the new root.
Every destination is create-only, single-link, byte checked. Failure preserves
the partial root; do not delete it or rerun around `NEW_ROOT_REQUIRED`.

Actual build command after operator review of preparation:

```powershell
& 'C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe' -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File 'C:\b\v89-0981bf78\control\run-v89.ps1' -ContractSha256 <prepared-contract-sha256> -AuthorizationSha256 <approved-json-sha256> -PrivateBindingPath 'C:\b\r03-w87-f8200aa\control\private-binding.json' -Java21Home 'C:\Program Files\Eclipse Adoptium\jdk-21.0.11.10-hotspot' -Java17Home 'C:\Program Files\Eclipse Adoptium\jdk-17.0.19.10-hotspot' -NodeExecutable 'C:\Program Files\nodejs\node.exe' -PowerShellExecutable 'C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe' -AndroidSdk <existing-sdk-path>
```

The binding file is used only by the operator's build, after public preflight.
It is not copied, printed or placed in the input manifest. Its existing three
original inputs are opened read-only and hash checked before/after; no key
rediscovery or certificate-investigation loop is performed. The existing P12,
DPAPI credential and Firebase file remain outside the new root.

The launcher creates one irreversible attempt marker before starting one Job.
It will not replay the marker or run over a successful AAB. The owner approval
is unlimited; this particular immutable R1 marker is still single-use. A failure
requires explicit root review and a separately recorded new attempt rather than
an automatic loop or reuse of old source88 attempt evidence.

Effective task: `:app:bundleInternalPlayRelease --offline --no-daemon
--no-configuration-cache --console=plain`, ARM64, the same five internal-client
feature switches, five unchanged R8 public repository init scripts, and STRICT
verification. The source wrapper receives `-InternalVersionCode 89`. The only
wrapper derivative changes are the pinned v89 source, new root/output identity,
and already tested R8 postcheck stderr/exit handling correction.

## Post-build read-only checks

```powershell
python -X utf8 -B -m scripts.overnight_v89.audit --attempt v89-r1 --contract-sha256 <prepared-contract-sha256> --receipt-sha256 <completed-receipt-sha256>
python -X utf8 -B -m scripts.overnight_v89.verify --attempt v89-r1 --contract-sha256 <prepared-contract-sha256> --receipt-sha256 <completed-receipt-sha256> --evidence-repo <canonical-repository> --output-dir <new-verification-directory>
```

The audit compares staged source/Node files and all reused original public bytes
with their pre-build manifests, and checks the three frozen references. Generated
new build/cache outputs are excluded from immutable-source checks. Private inputs
are checked by the actual launcher, not read again by this auditor.

The verifier hash-pins the unchanged existing R8 verifier, reuses its independently
recorded bundletool 1.18.1 runtime, payload JAR signature/Play upload certificate,
Hermes, ARM64 and Alpha87 public Firebase resource checks. Only source identity and
the exact manifest `1.1.10 (89)` acceptance are adapted in a fresh Python module.
Wrong version, package, debuggable/testOnly/backup, minSdk24 or targetSdk36 fails.
Jarsigner strict exit4 warnings remain explicitly reported, not a warning-free pass.
Missing public verification tools cause a stop, never automatic download.

Expected artifact:
`C:\b\v89-0981bf78\source\android\app\build\outputs\bundle\internalPlayRelease\app-internalPlayRelease.aab`.
Receipt/logs: `control\v89-r1\v89-launch-receipt.json` and local raw logs beside it.
Raw logs are not publication-ready. Actual AAB size/hash are determined only after
the new build; no v88 artifact is reused as v89.

## Preserved R1 failure and R2 postcheck validation

R1 stopped before the wrapper because PS5 captured the entire JSON array as one
pipeline object. The fixed parser assigns the parsed value first, then normalizes
it as an array. `prepare_continuation` creates only four new control files under
`control/v89-r2`; it pins the original R1 contract and unused failure receipt,
rehashes the existing public inputs, and includes the preserved old records in
the new exact file inventory. It does not recopy or replace the staged source.

```powershell
python -X utf8 -B -m scripts.overnight_v89.prepare_continuation --previous-contract-sha256 <r1-contract-sha256> --previous-receipt-sha256 <r1-failure-receipt-sha256> --preflight
```

Only the operator performs the corresponding create-only preparation. R2 runs
`control/v89-r2/run-v89.ps1` with its new contract SHA and unchanged authorization;
the still-unused wrapper and init scripts retain their original R1 namespace.
Normal successful R2 audits use `--attempt v89-r2` and the R2 completed receipt.

The observed R2 wrapper exited 1 after Gradle completed. Its unquoted dotted
`-J-Duser.language=en` / `-J-Duser.country=US` arguments are split by PowerShell,
so jarsigner tries to read `.language=en`. A synthetic native argv recorder
reproduces this in PS5 and PS7. Future generated wrappers quote both arguments;
the existing wrapper, raw logs and failed receipt remain unchanged.

For this exact failure only, the separate adapter below binds the failed receipt,
successful Gradle log, existing 26,437,077-byte AAB, source/input audit and the
public argv proof to the unchanged strict R8 artifact verifier. It neither
rebuilds nor relaxes `load_completed_attempt`. The original `WRAPPER_FAILED` and
`gradleInvocationCount=null` remain in place. Its new validation receipt reports
the one observed successful build separately from the original process receipt.

```powershell
python -X utf8 -B -m scripts.overnight_v89.verify_post_failure --contract-sha256 <r2-contract-sha256> --receipt-sha256 <r2-failed-receipt-sha256> --gradle-log-sha256 <redacted-gradle-log-sha256> --aab-sha256 <existing-v89-aab-sha256> --argv-proof <new-workspace-public-proof.json> --argv-proof-sha256 <proof-sha256> --evidence-repo <canonical-repository> --output-dir <new-workspace-artifacts-directory>
```

The new directory must be under this workspace's `artifacts`; it holds the
independent verifier output and `post-failure-validation.json`. Raw public-tool
logs remain local. The record preserves self-signed/chain/timestamp/JarInputStream
warnings and keeps `AAB_READY=false`, `PRODUCTION_NO_GO=true`: an artifact receipt
does not approve internal-track upload, device QA or public release.

## Resource and trust notes

- Prior metadata estimate: about 1.57 GiB of public inputs before deduplication,
  plus new generated build output. Prior R8 peak was 5.34 GB. At planning time C:
  had 29.73 GB available; preparation and launcher recheck actual free space.
- Root cap 10 GiB, reserve 8 GiB + 128 MiB, output cap 4 MiB, one launch up to
  20 minutes and never past the six-hour deadline. Sampling is not a claim of
  absolute disk peak or OS network blocking. Receive usage is best-effort telemetry
  under the user's removed receive cap, not a fabricated complete historic total.
- Fresh root means native work may exceed R8's incremental 111 seconds. Allow
  roughly 3–10 minutes of preparation and up to the 20-minute launch guard; this
  is an estimate, not a verified completion promise.
- Existing Node/cache SHA equality attests reuse identity. It is not a new
  independent publisher verification for every installed Node file. Frozen npm
  lock/SRI proof and R8 STRICT dependency policy are preserved, not weakened.
- No old Gradle daemon/transforms/project outputs, old AAB, user database,
  recording, private configuration or credential is copied. No existing file is
  deleted, modified, or moved by the preparer.
- A signed artifact is not proof of deployed server controls, owner-admin access,
  device QA, billing correctness or production readiness.
