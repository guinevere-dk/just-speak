# P5-MVP-09B-A Play zero-input authorization

Date: 2026-09-28
Status: **implementation and v15 AAB complete; Play-installed E2E pending**

## A. v14 root cause

v14 (`versionCode 14`, `1.0.0-beta.5-play.2`) used only the legacy local `jmb_` bearer credential. When that credential did not exist, `GatewayTransport` raised `AUTH_REQUIRED`; the public error copy told the tester to open a beta invitation link. The Gateway had `/activate` and one-time invitation references, but no Play Integrity bootstrap endpoint. Google Play Internal testing controlled distribution but was not connected to Gateway authorization. v14 therefore is preserved as historical evidence and is not the final acceptance artifact.

## B. Old and new flows

Old normal path:

`Play install -> no local bearer -> AUTH_REQUIRED -> invitation link -> /activate -> local bearer -> AI request`

New canonical path:

`Play install -> server nonce -> native Play Integrity token -> server decode and policy validation -> install-scoped bearer -> existing Pre-AI disclosure -> MOCK AI request`

The user enters no code, opens no invitation URL, supplies no activation reference, and uses no developer setting. `/activate` and the hidden developer credential tooling remain for diagnostics and backward compatibility only.

## C. Play verification design

- Package: `com.justspeak.app`
- Required Play App Signing SHA-256: `CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B`
- Minimum accepted `versionCode`: `15`
- Required verdicts: `PLAY_RECOGNIZED` and `LICENSED`
- Required request binding: exact package, one-time server nonce, matching install ID challenge, verdict age at most two minutes
- Classic Play Integrity is used only for the infrequent install/bootstrap operation. Google decodes the opaque token server-side; the app never decides authorization.
- The Gateway stores only SHA-256 hashes of the server nonce and app-generated install identifier. A challenge is single-use and expires after five minutes.

The current Internal track is the only place v15 is intended to be published. `PLAY_RECOGNIZED` + `LICENSED` + the exact signing certificate/package + minimum version therefore proves legitimate Play distribution for this release; the client does not send a trusted `IS_INTERNAL_TESTER` boolean.

## D. Session and security boundaries

The Gateway creates one revocable session per install. Re-attestation of the same active install rotates the bearer without resetting its owner, quota, or beta participation state. A revoked install remains denied and cannot self-reactivate. Expired credentials require a fresh Play attestation. Credentials continue to be stored by the existing Android Keystore-backed encrypted store.

AI endpoints still require a bearer credential. Quota, expiry, revocation, rate limits, concurrency limits, body limits, consent, and abuse controls remain server-side. No OpenAI key, Render secret, service-account key, or reusable master beta credential is embedded in the APK.

If bootstrap cannot be completed, the normal UI says only:

> 이용 권한을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.

The obsolete invitation-link instruction is absent from normal authorization failures. Technical causes remain server/operator diagnostics.

## E. Tests and build

- `npx tsc --noEmit`: PASS
- `npm test -- --maxWorkers=2`: 67 suites PASS; 763 passed, 2 skipped
- `:app:compileDebugKotlin`: PASS
- `npm run gateway:build`: PASS
- `npx expo install --check` / `npx expo-doctor`: existing 19/21 state; native config sync warning and Expo patch-version recommendations only

Focused automated coverage proves:

1. A valid Play/Internal verdict issues an install credential without an existing local credential.
2. Missing local authorization never produces the invitation-link/code UX.
3. Unlicensed, wrong-package, wrong-signer, fabricated, and pre-v15 verdicts are denied.
4. A revoked install credential cannot rebootstrap itself.
5. The existing beta quota remains enforced.
6. User-visible authorization copy contains no beta code/invitation requirement.
7. Legacy activation still ends at the same authenticated server authorization boundary and cannot bypass consent or quota.

Build artifact:

- File: `.local-beta/09b-a/play-aab/VERORY-internal-v15.aab`
- Version: `1.0.0-beta.5-play.3`
- `versionCode`: `15`
- Package: `com.justspeak.app`
- AAB SHA-256: `7FD88CC4B234F0C6E7C3261CCAB38D47580A6858F99FE6C45B7C79EEDC149E25`
- Upload signer SHA-256: `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`
- `debuggable`: false

v14 remains at `.local-beta/09b-a/play-aab/VERORY-internal-v14.aab` and was not overwritten or deleted.

## F. Deployment and acceptance gate

The Play Integrity API is enabled and linked to the existing `just-speak` Google Cloud project (`887967397232`). Account licensing, application integrity, and device integrity verdicts are enabled in Play Console.

The intended deployed safety state is fixed at:

- `BETA_ENV=test`
- `OPENAI_UPSTREAM_MODE=mock`
- `OPENAI_LIVE_AUTHORIZED=0`
- real OpenAI calls: `0`

Do not mark P5-MVP-09B-A PASS until all of the following are evidenced from an actual Google Play Internal testing installation of v15 or later:

`install -> launch -> record -> submit -> automatic Play bootstrap -> Pre-AI disclosure -> MOCK AI feedback`

No beta code, invitation link, activation reference, or hidden developer action may be used during that run.
