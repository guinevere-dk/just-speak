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
python -X utf8 -B -m scripts.overnight_v89.audit --contract-sha256 <prepared-contract-sha256>
python -X utf8 -B -m scripts.overnight_v89.verify --contract-sha256 <prepared-contract-sha256> --evidence-repo <canonical-repository> --output-dir <new-verification-directory>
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
