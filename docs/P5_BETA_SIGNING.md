# P5-MVP-05B–05E — DKSoft signing and private-beta APK source

Date: 2026-09-25. Base application commit: `9827c5ed9ca12709e672fc23c7618049dcbab3d8`, branch `p1-ai-quality-spike`.

## Verdict and scope

**P5_MVP05B_SIGNING_IMPLEMENTED; P5_MVP05C_INDEPENDENT_RECOVERY_PASS.** Release signing, actual dedicated-emulator N→N+1 update, independent private Google Drive backup, signing with its downloaded recovery copy and an independently stored password, recovery-version update, local-state preservation, and offline validation passed. P5-05D committed the signing implementation; P5-05E committed the Release endpoint and produced the canonical APK below. This record alone does not authorize external beta distribution.

Strategy is **A-Shared**: `com.justspeak.app` with the existing DKSoft shared signing identity. This supersedes the new app-specific key proposal in the preserved P5-05A preparation document. No key, keystore, password, replacement identity, beta package suffix, or signing-test product flavor was created. No private-key export occurred.

The P5-05B/05C APKs below were built from the base commit plus the then-uncommitted signing candidate and the already-existing Gateway URL working-tree configuration. They are not described as artifacts of a clean committed revision. Those verification runs made no commit, staging, push, tag, distribution, Render change, Play Console change, or AI request. The later exact-commit builds and their distinct results are recorded separately below.

## Existing organization-approved signer evidence

Phase A evidence was already completed before this continuation:

| Property | Verified value |
| --- | --- |
| Canonical primary keystore | `%USERPROFILE%\Documents\Codex\private-signing\crooked-judge\dksoft-upload.p12` |
| Existing credential mechanism | Adjacent `dksoft-upload.password.dpapi`, Windows user-bound PowerShell SecureString/DPAPI |
| Format / alias | PKCS12 / `dksoft-upload` |
| Subject | `CN=DKSoft Play Upload, OU=Mobile, O=DKSoft, L=Seoul, ST=Seoul, C=KR` |
| Algorithm | RSA 4096 / SHA256withRSA |
| Validity | 2026-08-30 through 2051-08-24 |
| Certificate SHA-256 | `CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B` |

Existing HODU PHOTO `com.hoduphoto.app`, versionCode 913 / versionName `0.9.4-rc1`, installable APK passed `apksigner` v2/v3 verification with the exact same fingerprint. Its release instructions explicitly identify this as the shared App Factory/DKSoft release signer and prohibit using an earlier app-specific wrong key. This is actual APK-signer evidence, not a conclusion inferred from the filename or alias. **DKSOFT_SHARED_SIGNER_VERIFIED=YES; SIGNING_IDENTITY_CONFLICT=NO.**

The canonical keystore was copied only for the explicitly approved remote backup and recovery procedure below. Its primary file and encrypted credential file were not modified, moved or rotated. The credential file was not uploaded. No private-key extraction/export occurred. The build wrapper compares signing input hashes before/after successful signing without publishing those file contents.

## Implementation

### Public identity and authoritative version

`android/signing-policy.json` contains only public metadata: expected applicationId, PKCS12 store type, alias, certificate SHA-256. `android/app/build.gradle` remains the authoritative native APK version source; the canonical beta build is **3 / 1.0.0-beta.2**. Beta N was built as 2 / 1.0.0-beta.1 before changing only the native version values for N+1. `app.json`/package.json retain the existing 1.0.0 marketing/package version and do not introduce a competing Android versionCode. The signed APK and installed package metadata are checked independently.

### Secure loading and fail-closed signing

- `scripts/buildAndroidRelease.ps1` reuses the existing DPAPI value under its owning Windows user. Plaintext exists only in process memory and signing-process environment; no plaintext credential file is created.
- The wrapper derives paths from USERPROFILE, accepts external path overrides for future recovery, and supplies `DKSOFT_SIGNING_STORE_FILE`, `DKSOFT_SIGNING_KEY_ALIAS`, `DKSOFT_SIGNING_STORE_PASSWORD`, `DKSOFT_SIGNING_KEY_PASSWORD`. For this verified PKCS12, the existing protected password opens both store and key.
- No passwords in Gradle source/properties/CLI arguments, Expo variables, BuildConfig, resources, or APK. The previous environment is restored in `finally`; unmanaged password buffer is zeroed. Managed/Gradle memory is not claimed to provide perfect secret erasure.
- Gradle runs offline with `--no-daemon --no-configuration-cache`. Expo dotenv loading and telemetry are disabled for these builds. Build output stays in memory until the actual password is redacted; only the sanitized log is written to ignored `.local-beta/signing/gradle-redacted.log`. Raw errors are not forwarded by the wrapper.
- `android/app/dksoft-signing.gradle` supplies the release signingConfig. Debug retains its development signer; **release no longer uses debug signing**.
- The resolved task graph is checked for every app task containing `release`, including aggregate/abbreviated/direct packaging paths and up-to-date outputs. Inputs must be nonempty; key file must be absolute, existing, and canonically outside the repository. Alias, key access, certificate validity, and pinned fingerprint are checked before release tasks run. Errors are fixed safe messages without nested key-provider exceptions.
- Release checks reject configuration-cache and debug-log execution. Direct Gradle invocation also needs valid signing inputs; bypassing the wrapper does not restore a debug/unsigned fallback.
- A reusable `verifyDksoftSigning` task supports configuration inspection through wrapper `-Mode VerifyConfig`.
- The wrapper always runs an independent APK inspector after a successful build; a successful Gradle exit alone is not artifact acceptance.

The RecoveryBuild mode is a separate manual recovery path. It requires an explicit external keystore path, rejects the canonical primary keystore and any CredentialPath argument before prompting, and takes a password only through PowerShell's hidden secure-input prompt. That path does not read the DPAPI file. The existing normal DPAPI build mode remains available. Guard tests reject both forbidden inputs before a password prompt. P5-05C subsequently proved signing with a fresh Drive-downloaded P12 and a password manually retrieved by the Product Owner from an independent password manager; see below.

### Artifact gate

`scripts/verifyAndroidRelease.cjs` runs installed Build Tools 36.0.0 `apksigner.jar` through Java and `aapt2` directly, without interpolating a shell command. It requires one signer, the exact DKSoft fingerprint, exact package/version, a non-debuggable APK, and valid v2 signing. It reports actual signature schemes, bytes and APK SHA-256. Tool failure or mismatched metadata rejects acceptance. Public APK certificates are expected and are not private-key leakage.

Repeatable local commands (no secrets in command arguments):

```powershell
# Run as the Windows owner of the existing DPAPI credential.
.\scripts\buildAndroidRelease.ps1
.\scripts\buildAndroidRelease.ps1 -Mode VerifyConfig
.\scripts\testAndroidSigning.ps1
node scripts/verifyAndroidRelease.cjs android/app/build/outputs/apk/release/app-release.apk 3 1.0.0-beta.2
```

No secret or keystore is embedded in these commands. The helper does not generate keys. Protected user files and Gradle cache access require the existing Windows user's permissions.

## Actual APK evidence

All artifacts below: package `com.justspeak.app`, one signer, certificate SHA-256 as pinned above. `apksigner` PASS. Schemes: v2=true; v1/v3/v3.1/v4=false. Debug signer: NO. Unlike the existing HODU artifact, these Gradle APKs use v2 only; this is the observed result, not a claim that v3 was enabled. The app's minSdk is 24.

| Artifact | versionCode / versionName | Bytes | APK SHA-256 |
| --- | --- | --- | --- |
| Beta N | 2 / 1.0.0-beta.1 | 79,489,190 | `3546580d18274042ea1282aa28bd780df91424b43d2d7e5f5004865c63baa85f` |
| Beta N+1 | 3 / 1.0.0-beta.2 | 79,489,194 | `8bf0ba5ca954a279e85cf2027135109d0ab20a9caeb07089c4ece235609cc3f9` |
| Drive recovery-copy build | 4 / 1.0.0-beta.recovery-test | 79,489,206 | `302e4c09703ebffff06eff4a5e8df2a77c335b7669bdc50e9425085bba9e2e84` |
| Final primary-key rebuild | 3 / 1.0.0-beta.2 | 79,489,194 | `8bf0ba5ca954a279e85cf2027135109d0ab20a9caeb07089c4ece235609cc3f9` |
| Independent-credential Drive recovery build | 5 / 1.0.0-beta.independent-recovery-test | 79,489,214 | `8a404eb072fe09543599a3b8f0d8f47d6864689f6a9cd3a38d2ecbc22541a173` |
| P5-05C final primary-key rebuild | 3 / 1.0.0-beta.2 | 79,489,194 | `8bf0ba5ca954a279e85cf2027135109d0ab20a9caeb07089c4ece235609cc3f9` |
| P5-05D exact signing-commit build — **REJECTED** | 3 / 1.0.0-beta.2 | 79,489,162 | `ea1f19d37019a44aeff01b66bd69000d7e9d9ff9559cb32e7bc9585f9d5fa95b` |
| P5-05E canonical endpoint-source build | 3 / 1.0.0-beta.2 | 79,489,810 | `fd018bb18398a4bf8c880a52036e3e1be2b71d9912e19a00d4e6a5babe605174` |

Canonical APK path: `android/app/build/outputs/apk/release/app-release.apk` (ignored). Earlier evidence copies: `.local-beta/signing/beta-2.apk`, `beta-3.apk`; installed Beta N+1 `base.apk` was independently pulled from the dedicated emulator and passed the same checker with the same file hash. **NOT DISTRIBUTED.**

## Dedicated emulator update proof

- Created new `JustSpeakSigningApi36` AVD from the already installed Android 36 google_apis x86_64 image. No image download. Existing Pixel_8_API_36 AVD untouched.
- Explicit target for all install/UI/update actions: **emulator-5580**. Boot completed=1, API 36, ABI x86_64, WHPX acceleration.
- Package absent before Beta N. No uninstall/clear-data was needed anywhere in this task.
- Airplane mode enabled, Wi-Fi and mobile data disabled before app installation. No credential was issued/entered, no AI action requested, no Metro development server used.
- Beta N install succeeded. Home and Settings worked with the embedded Release bundle.
- Using normal Settings UI, created two harmless local markers: CUSTOM topics exactly `home` and `music`; disclosure version 1 acknowledgement through Settings review (which sends no AI request).
- Force-stop → launch Beta N → Settings: exactly two selected topics (home/music), disclosure **확인 완료**. No manual DB modification or test-only app feature.
- Beta N+1 passed offline certificate/package/version checks before `adb -s emulator-5580 install -r ...`; update returned **Success**, with no intervening uninstall.
- Installed metadata confirmed versionCode 3 / versionName 1.0.0-beta.2. Both markers survived immediately after update and again after force-stop/cold launch.
- UI hierarchy checks and ignored screenshots record these states. This is actual **emulator** in-place update evidence, not a physical-device signer transition claim.

**N_TO_N_PLUS_1_UPDATE=PASS; LOCAL_DATA_PRESERVED=PASS; COLD_RESTORE=PASS.**

## Negative acceptance

- Missing signing environment: actual `:app:assembleRelease` failed with `DKSOFT_SIGNING_REQUIRED`.
- Nonexistent external key path with non-secret sentinel credential strings: actual Release build failed with `DKSOFT_SIGNING_INVALID` before a key was opened.
- `scripts/testAndroidSigning.ps1` repeats both cases and checks the APK output hash is unchanged. Stale output can remain on disk, but the failed build is not accepted as an artifact and no debug fallback is produced.
- Real prior debug fingerprint `FAC61745DC0903786FB9EDE62A962B399F7348F0BB6F899B8332667591033B9C` differs from DKSoft; the artifact-gate test rejects it. Additional tests reject missing/multiple signers, wrong package, stale code, wrong versionName, debuggable flag, missing v2.
- No wrong-signer installation over user or emulator data was attempted. Invalid real password attempts were not necessary; invalid key/password/alias are rejected by the same source boundary, but only missing/path cases were exercised with real Gradle negative runs.

## Independent backup/recovery — completed

The earlier continuation correctly stopped at BACKUP_REQUIRED because no independent backup had been verified. The Product Owner subsequently selected **Google Drive / DKSoft / Signing Backup /** and explicitly authorized uploading the existing encrypted PKCS12, downloading it for recovery signing, and deleting the local recovered copy after validation. This continuation resolves that evidence gap.

On 2026-09-25, the Drive connector uploaded the existing primary `dksoft-upload.p12` (4,438 bytes) to that remote folder. Metadata for the folders and file showed `shared=false` and only the owner's permission. A final folder listing contained exactly the P12 file, with no password or DPAPI credential file. No sharing link/permission was granted. The Drive backup remains in place independently of the development PC. Folder/file identifiers and transient download URLs are not required in committed evidence.

For P5-05B, the uploaded Drive file was fetched and downloaded to a temporary external recovery directory, outside the repository. Download bytes matched the primary SHA-256 comparison; only the equality result was reported. This was an actual remote download, not a local copy relabeled as recovery. `keytool` verified PKCS12, alias, RSA 4096, validity and the exact pinned certificate above.

| Recovery requirement | Current result |
| --- | --- |
| Independent backup on separate device/approved secure storage | PASS: actual private Google Drive upload |
| Backup location category | Owner-selected private remote cloud folder |
| Recovered backup certificate match | PASS |
| Recovered private key signs an APK | PASS: offline wrapper explicitly used downloaded KeystorePath |
| Recovery-only version 4 update preserves markers | PASS: install -r from version 3; immediate and cold checks |
| Temporary local recovered P12 removed | PASS |
| Primary keystore / credential unchanged | PASS: hash comparison |
| Remote backup retained | PASS: final metadata and folder listing |

A second directory on C: alone is not the backup. The remote Drive file is the independent copy. In the P5-05B recovery test, the existing Windows-user DPAPI credential was used locally to unlock the downloaded keystore; neither its payload nor plaintext password was uploaded to Drive or included in the report. **That test alone did not prove independent credential recovery.** P5-05C closed this separate gap using the Product Owner's password manager and the RecoveryBuild path below. No password was requested in chat.

Actual recovery sequence: source temporarily set to **4 / 1.0.0-beta.recovery-test** → offline wrapper invoked with the downloaded `-KeystorePath` → `apksigner`/package gate PASS → `adb -s emulator-5580 install -r` returned **Success** → installed version 4 confirmed → home/music selections and disclosure acknowledgement verified immediately and after force-stop/cold launch. The recovery test used the same applicationId and signer and a strictly higher versionCode, with no uninstall or data clearing. Ignored screenshot `recovery-4-cold.png` and the recovery APK retain local evidence; no keystore is in those project artifacts.

After P5-05B, native source was restored to **3 / 1.0.0-beta.2** for the primary-key final build. Only the downloaded recovery P12 was deleted, with primary/credential hashes unchanged; the primary and Drive backup remained. The dedicated emulator stayed on recovery version 4 for the next independent-credential update; no downgrade or wipe was performed.

## P5-05C — independent credential recovery proof

On 2026-09-25 the Product Owner confirmed that the existing signing password had been stored in an independent **password manager**. The value, prefix, and hint were not supplied to Codex, printed in output, written to a file, or documented. This is owner-confirmed independent storage; no claim is made about a separate machine login test.

A **fresh download** of the existing private Google Drive backup was placed in a temporary external recovery directory, outside the repository. Its PKCS12 certificate matched the pinned DKSoft SHA-256 fingerprint. The recovery wrapper required that explicit path, rejected the canonical primary P12 and any CredentialPath argument before asking for a password, and branched away from DPAPI-file access. The Product Owner entered the independently stored password at the hidden local PowerShell prompt. The wrapper selected the downloaded P12 for signing and verified its file hash before and after the build. **DPAPI_USED=NO; PRIMARY_P12_USED=NO; DRIVE_BACKUP_P12_USED=YES.**

The resulting recovery APK passed the independent package/signature gate: `com.justspeak.app`, **5 / 1.0.0-beta.independent-recovery-test**, 79,489,214 bytes, APK SHA-256 `8a404eb072fe09543599a3b8f0d8f47d6864689f6a9cd3a38d2ecbc22541a173`, one DKSoft signer with certificate SHA-256 `CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B`, v2=true and v1/v3/v3.1/v4=false. Both the Product Owner's command output and an independent local artifact check reported that identity.

On the dedicated **emulator-5580**, `adb install -r` updated version 4 to 5 successfully without uninstalling or clearing data. The existing `home`/`music` topic selections and AI-disclosure acknowledgement remained visible immediately after update and after force-stop/cold launch. The old version-4 signing and local-state proof therefore survived an additional update signed with the Drive key and independently sourced password. No physical SM-F731N signing transition was attempted.

After verification, only the temporary P5-05C downloaded P12 copy was deleted. The canonical primary P12, its DPAPI credential, the private Google Drive P12 backup, and the owner's password-manager entry remain. Native source version was restored to **3 / 1.0.0-beta.2** for a final build using the normal primary/DPAPI path. No recovery password was persisted for a later session. At that point B0-3 still required committed-source verification; no external beta APK distribution was authorized.

## P5-05D/05E — committed-source artifact correction

P5-05D committed exactly the nine signing files as `246a06c322db95e77b27a067e7e3fd6185eeda02` and pushed that branch normally. An isolated build from that exact commit passed package and DKSoft signature verification, but yielded SHA-256 `ea1f19d37019a44aeff01b66bd69000d7e9d9ff9559cb32e7bc9585f9d5fa95b` and an **effective localhost Gateway**. It was **REJECTED and NOT DISTRIBUTED**. The earlier `8bf0ba5ca954a279e85cf2027135109d0ab20a9caeb07089c4ece235609cc3f9` APK contained the Render endpoint only because of an uncommitted source change; it remains a pre-freeze validation artifact, **not canonical**. The signing PASS tag was withheld at this point.

P5-05E committed the centralized endpoint correction and one focused regression test as **canonical beta APK source commit `5ecc16cc82551aa16f96a6ac2090242256c86153`**. Development selects local HTTP. Release selects `https://just-speak-beta-gateway.onrender.com`; missing, malformed, public HTTP, and loopback beta URLs are rejected before Gateway requests. Both beta access and AI providers consume the same resolved configuration. Tests execute the release resolution and rejection cases; the isolated `:app:createBundleReleaseJsAndAssets` Release build embeds the Render hostname. A development localhost string can also appear in the bundle because both branches are present; it is not the selected Release endpoint. No network request was needed to verify configuration.

The **canonical APK** was built in isolation from the exact `5ecc16cc82551aa16f96a6ac2090242256c86153` source using the normal primary DKSoft signing path. It is `com.justspeak.app`, **3 / 1.0.0-beta.2**, **79,489,810 bytes**, SHA-256 **`fd018bb18398a4bf8c880a52036e3e1be2b71d9912e19a00d4e6a5babe605174`**. `apksigner` verified one signer, the pinned DKSoft certificate, v2=true, and a non-debuggable APK. The later signing-evidence commit changes this document only; it is **not** the APK source revision. A dedicated emulator remained on version 5, so installing this version 3 APK would require a downgrade or data disturbance and was deliberately skipped. The physical SM-F731N was not installed over or cleared. No APK was distributed.

## Security and physical-device preservation

- Existing `.p12/.jks/.keystore` ignore rules retained; narrow `*.password.dpapi` protection added. No keystore or credential blob is tracked.
- Actual protected signing password and encrypted blob were compared in memory against tracked files, new candidate code, final APK decompressed entries, and signing logs without printing matching values. Private-key file/header patterns were also checked.
- Repository signing secret/private key: **NOT_FOUND**. APK signing secret/private key/credential blob: **NOT_FOUND**. Signing-log secret: **NOT_FOUND**.
- APK OpenAI-key and beta-bearer patterns: **NOT_FOUND**. Public certificate is intentionally present. These scans are evidence against accidental inclusion, not a claim that arbitrary obfuscation can be detected.
- The P5-05E canonical APK was separately scanned: keystore/credential/PEM entries, the actual signing password and encrypted DPAPI value, OpenAI-key-like strings, and issued-token-shaped strings were **NOT_FOUND**. The public Render hostname, support contact and signing certificate are expected public metadata.
- No API key loaded, no beta credential changed, no analytics or user-content logging added. No new dependency.
- Physical SM-F731N received only read-only package inspection. Version remained 1 / 1.0.0; lastUpdateTime remained **2026-09-25 10:46:28**. No uninstall, clear-data, DKSoft-signed install, force-stop, or signer-transition test on that phone. Existing developer learning data was not accessed/modified by this task.
- During P5-05B/05C, the P1B 3 files, then-uncommitted `src/config/gateway.ts`, and P5-05A prep document were preserved without staging/reset/stash/delete. P5-05E later committed only the scoped endpoint correction and its focused test; P1B and prep documents remain untouched.

## Validation

| Check | Result |
| --- | --- |
| TypeScript (`npx --no-install tsc --noEmit`) | PASS |
| Focused signer parser/acceptance tests | 9 PASS |
| Actual offline missing/invalid-path Gradle tests | PASS; APK unchanged |
| Beta N, N+1, final primary Release build | PASS, offline |
| Drive recovery-copy version 4 build/update/cold restore | PASS, offline; local markers preserved |
| Independent password-manager / Drive-copy version 5 build/update/cold restore | PASS, offline; local markers preserved; DPAPI and primary P12 excluded in recovery path |
| Actual APK signing/package checks | PASS |
| Gateway build | PASS; local artifact `3d8be614e158f71b5b5a4ba8960dc9cce8a0009744c506a7165e61bf7f84ecf5` |
| Full default suite | 49 suites, 585 PASS, 2 online-only SKIPPED |
| P5-05E endpoint configuration and full default suite | 12 focused endpoint cases; 50 suites, 597 PASS, 2 online-only SKIPPED |
| P5-05E exact-source APK and effective Release endpoint | PASS; `5ecc16cc82551aa16f96a6ac2090242256c86153` / Render HTTPS |
| P1B benchmark diff | 0 |
| OpenAI / Render mutation / Play mutation | 0 / 0 / 0 |

Existing tests emitted some `Access is denied` messages but no test failed; no claim is made here about their unrelated cause. Signing builds use the already installed toolchain/cache. Ignored APK/UI/log evidence remains local, outside the candidate diff.

## Future Play boundary

The sideload APK directly uses this DKSoft signer; updates now depend on compatible package/signing identity. Future Play App Signing enrollment must explicitly account for it. Upload-key and Play app-signing-key roles need separate review at onboarding; `dksoft-upload` as a name does not decide the role. No Play project, enrollment, key import, rotation, or package registration was performed or promised. The prior 05A official-source record remains background only; this task does not claim guaranteed Play migration.

## P5-05D signing source commit

1. `.gitignore` — protect DPAPI credential file extension.
2. `android/app/build.gradle` — apply DKSoft signing, remove release debug fallback, final version 3 / beta.2.
3. `android/app/dksoft-signing.gradle` — external-key/fingerprint/credential fail-closed boundary.
4. `android/signing-policy.json` — public package/signer identity.
5. `scripts/buildAndroidRelease.ps1` — existing DPAPI integration, offline build, redacted output, artifact gate.
6. `scripts/testAndroidSigning.ps1` — actual missing/invalid-path negative builds.
7. `scripts/verifyAndroidRelease.cjs` — actual signed artifact acceptance and safe metadata.
8. `tests/security/androidSigning.test.ts` — signer/package/version regression checks.
9. `docs/P5_BETA_SIGNING.md` — this evidence and recovery boundary.

These were the exact nine files in commit `246a06c322db95e77b27a067e7e3fd6185eeda02`. `docs/P5_BETA_SIGNING_PREP.md` remains prior uncommitted work outside that commit. The committed-source hash differed from pre-freeze evidence because the Render endpoint was not yet committed; P5-05E corrected that separately. B0-1 and B0-4 were already CLEARED. Even after the signing milestone tag, external beta distribution requires a separate release-candidate audit.
