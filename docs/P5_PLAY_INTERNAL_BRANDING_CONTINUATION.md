# P5-MVP-09B-A — VERORY Play Internal continuation

Date: 2026-09-28

## A. Brand

- Play Store listing name: `VERORY` (saved in the default listing draft)
- Launcher name: `VERORY`
- In-app brand: `VERORY`
- Primary tagline: `Build your speaking repertoire.`
- Philosophy: `Don’t memorize answers. Build your repertoire.`
- Secondary concept: `Charge your repertoire.`
- Package/applicationId: `com.justspeak.app`
- ApplicationId changed: **NO**

The Play Console still labels the unreviewed app with its temporary/legacy console identity. The default store listing field itself is saved as `VERORY`; the incomplete public store listing was not submitted or promoted to Production.

## B. Source

- Branding commit: `68982cc67fe5e001a8e61e64d3a71ad55be7c289`
- Release/signing follow-up commit: `c9ca2f1d83a0b39dcce95a7555e1a411213c9cd9`
- Artifact source commit: `c9ca2f1d83a0b39dcce95a7555e1a411213c9cd9`

Historical audit documents, milestone reports, tags, evidence, package identifiers, and non-brand Korean prose were intentionally not globally renamed.

## C. Play

- App: existing `com.justspeak.app` app; no new Play app created
- Track: Internal testing only
- Historical internal version: `13 (1.0.0-beta.5-play.1)`
- VERORY internal version: `14 (1.0.0-beta.5-play.2)`
- v14 status: accepted and **available to internal testers**
- v14 publish time shown by Play: 2026-09-28 12:38 KST
- v13 state: preserved in release history; replaced by v14, not deleted
- Tester list selected: `개발자만`, 2 owner/developer accounts
- Other tester list: unselected
- External testers added: `0`
- Production/open/closed-external release changes: none
- Play warning: missing deobfuscation mapping for the bundle type. This is non-blocking; this release does not rely on an R8/ProGuard mapping upload.

## D. Signing

- Strategy: Play App Signing with the existing DKSoft app-signing identity and a separate upload key
- Existing DKSoft continuity: **PASS**
- Device app-signing SHA-256: `CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B`
- Upload certificate SHA-256: `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`

No signing key, keystore bytes, aliases, or passwords are recorded here.

## E. Asset Links

- URL: `https://just-speak-beta-gateway.onrender.com/.well-known/assetlinks.json`
- HTTP: `200`
- Redirect: `NO`
- Package: `com.justspeak.app`
- Release fingerprint: `CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B`
- Upload-key fingerprint included: `NO`
- Verification: **PASS**

The client continues to declare the exact HTTPS host and `/activate` path with `autoVerify: true`.

## F. OpenAI and Render safety

- Key rotation: **COMPLETE**
- New key present on the server: **YES**, based on the masked Render environment state
- New key value inspected: **NO**
- Old suspected key: **REVOKED**, confirmed by the user
- Historical exact exposure source: **NOT FOUND**
- Render health: `200`, `{"status":"healthy"}`
- `OPENAI_UPSTREAM_MODE=mock`
- `OPENAI_LIVE_AUTHORIZED=0`
- `BETA_ENV=test`
- Real OpenAI/ASR/Terra/PracticeAnalysis calls during this milestone: `0`

## G. Validation

- Focused branding/App Links/signing/activation/disclosure/quota tests: 7 suites, 69 passed
- TypeScript (`npx tsc --noEmit`): **PASS**
- Full Jest (`npm test -- --maxWorkers=2`): 65 suites; 753 passed; 2 skipped; 755 total
- `git diff --check`: **PASS** (line-ending warnings only on preserved unrelated files)
- Expo diagnostics: 19/21 with the existing native-sync warning and two known patch-version recommendations (`expo`, `expo-asset`)

Automated activation tests cover successful one-time redemption, replay rejection, revoked/invalid handling, Pre-AI disclosure preservation, and the MOCK-only quota boundary. These automated checks do not replace final E2E validation on the Play-installed app.

## H. AAB

- Filename: `VERORY-internal-v14.aab`
- Local path: `C:\\Users\\Guiny\\Documents\\ChatGPT\\just-speak\\.local-beta\\09b-a\\play-aab\\VERORY-internal-v14.aab`
- Source commit: `c9ca2f1d83a0b39dcce95a7555e1a411213c9cd9`
- Package: `com.justspeak.app`
- Version code: `14`
- Version name: `1.0.0-beta.5-play.2`
- SHA-256: `EB39AD13CFC7F5829F417DBC3CE0AFA659627237F748F18B5AF28FE5CD3EC249`
- Bundle upload signer SHA-256: `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`
- Debuggable: `false`
- Security scan: **PASS**

The scan found no OpenAI key pattern, beta plaintext secret, private key material, password, emulator endpoint, `127.0.0.1` endpoint, ADB reverse endpoint, temporary QA endpoint, or retired user-facing Korean brand. One inert `http://localhost:8081` Metro source identifier remains inside the framework bundle; it is not application configuration or a runtime endpoint. The expected HTTPS Render gateway is present.

## I. Remote QA companion

- Prepared: **YES**
- Purpose: remote visual/functional QA only; **NOT PLAY-INSTALL EVIDENCE**
- Drive folder: `My Drive/ChatGPT/just-speak/qa`
- Sharing: owner-only; public sharing disabled
- APK: `VERORY-remote-qa-v14.apk`
- APK SHA-256: `BF4554627E49E01EF700FC502DB63F6B2F3CCEE2514E18FF0404D591F1E82A8B`
- Signer SHA-256: `CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B`
- Package/version: `com.justspeak.app`, 14, `1.0.0-beta.5-play.2`

The companion APK must not be used as proof of Google Play installation. It must not be forced over an incompatible signer or used to justify destructive device changes.

## J. Manual Play installation

Status: **PENDING — USER AWAY**

Remaining steps on the isolated Play environment:

1. Unlock the isolated Play-enabled emulator and approve debugging only if prompted.
2. Sign in with one of the selected owner/developer Internal testing accounts.
3. Join the internal test and install VERORY from Google Play.
4. Verify package/version and the Play-delivered app-signing certificate.
5. Verify domain association and that the HTTPS `/activate` URL opens VERORY directly.
6. Run zero-input activation, replay/revocation/invalid checks, and confirm the Pre-AI disclosure still appears.

Flip5 data was not cleared or uninstalled. Fold8 was not used. A sideloaded APK is not accepted as Play-install evidence.

## K. Working tree and verdict

Unrelated P1B human-review changes and other pre-existing untracked files remain preserved and were not included in the branding/release commits.

**P5-MVP-09B-A BLOCKED**

Reason: **MANUAL PLAY INSTALL ACCEPTANCE PENDING — USER AWAY**

This is an acceptance-validation dependency, not an implementation or Play-upload failure. No PASS tag is created until the actual Play-installed VERORY build completes App Link, activation, disclosure, and owner acceptance E2E.
