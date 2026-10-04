# P6 gated native integration verification

The account and Play Billing candidates now compile together on the existing
Android toolchain. Account access and paid subscriptions remain disabled. This
source integration does not activate authentication, purchase, or server deployment.

## Frozen source inputs

- Canonical target: `ea79d1b9545124faea1329c6c9db3d2784d02d24`.
- Account/server input: `bb00ac8b1c46c4ad32f32411fc5ab3ac8521cc99`, following
  `027f7db7950569f2a59115682f3d245cb7f246b2`; account/foundation history is retained.
- Billing input: `33bf3f2f6574632ffc616d7e698c3c7a3cbff68a`, based on foundation
  `12d8e6f4bfc5527702b7ef4318fe05b04142279a`.
- The published source projection is byte-identical to all 128 reviewed files
  used in the successful Windows test/build workspace. This report is the only
  additional source file.

## Integration corrections

- AccountAuth uses ReactContext's currentActivity and a configuredAuth helper,
  avoiding collision with React Native's initialize method.
- AccountVault directory fsync uses public Android constants and checks directory
  mode plus device/inode identity before syncing; errors still propagate.
- Firebase BoM 34.7.0 resolves Auth 24.0.1 with Kotlin metadata 2.1.0, compatible
  with the existing Kotlin 2.1.20 compiler. No metadata bypass or toolchain upgrade.
- Play Billing 9.1.0 and its native package are included; subscription UI/routes
  are not mounted. Existing account/vault feature gates stay disabled.
- Windows synthetic test bootstrap emulates only unsupported directory fsync.
  Real file fsync remains active. Added tests verify sync errors propagate and
  the unmocked Node vault adapter still rejects unsupported Windows durability.
- A feedback source assertion normalizes CRLF without weakening assertions.
- The reviewed server follow-up rejects cross-platform root escapes before file
  creation. POSIX private mode/UID checks remain. Windows account-server runtime
  explicitly rejects activation because NTFS ACL privacy has not been verified;
  Android client behavior is unaffected.

## Final offline validation

- `npm run typecheck`: passed.
- `npm test -- --runInBand --json`: 108 suites passed, 1,330 tests passed,
  2 skipped, 0 failed on Windows. No application/provider AI calls.
- `:app:assembleDebug --offline`: passed in 39s; 196 tasks,
  18 executed and 178 up-to-date. This includes native Kotlin compilation.
- Controlled Windows `..\outside.sqlite` reproduction: AUTH_INVALID, no outside
  file created. Real storage, containment and symlink tests ran on Windows.
- APK package/version and v2 signature verified; ZIP CRC verified; no private
  signing resources included. Existing debug signing reference was unchanged.
- Explicit source secrets scan and staged diff checks precede publication.

## Local debug artifact

`VERORY-p6-bb00ac8-gated-debug-v23.apk`, 160,080,022 bytes,
`com.justspeak.app`, code 23 / `1.0.0-beta.5-play.11`.

SHA256: `3e3d99234105f9d0feea092afb1054396c00d6f955313af5b573648e332d9388`.

Debug certificate SHA256: `FAC61745DC0903786FB9EDE62A962B399F7348F0BB6F899B8332667591033B9C`.
This is a disabled integration debug APK, not a Play release or proof of
Play-installed update compatibility. It was not installed on a device.

## Remaining acceptance gates

Provider configuration, validated server/client session contract, product setup,
Linux deployed-runtime verification, reviewer access and real-device acceptance
remain separate work. No activation, purchase, live AI, database migration,
canonical merge, deployment, device operation or PASS/FROZEN claim is included.
Local learning DB schema remains 8. No model/prompt, Integrity, quota or raw-audio
policy changes were introduced by these integration corrections.
