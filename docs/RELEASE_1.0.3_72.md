# 매일 오픽 1.0.3 (72)

- Source: `89ca3d576110f8afb8e30c16f9788d8b2645d879`
- Branch: `codex/isolated-learning-transfer` (pushed to origin)
- Package: `com.justspeak.app`
- AAB SHA-256: `0287ed0c458c7f3cde8557e782d4b6e88086c363b46a0ee5b18496964ca98821`
- Upload certificate SHA-256: `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`
- Target: existing Google Play **closed Alpha** track, ID `4699491195921726534`.
- Current state: Google review in progress for Alpha 1.0.3 (72), confirmed 2026-10-21 after the user completed submission. Tester availability is not yet confirmed.

## Included behavior

The subscription sheet opens on a plan card with the monthly price, 30 additional feedback uses, and a clear total of 33 including 3 free uses. Selecting the card and pressing Subscribe opens Play checkout through the existing account/offer review guard. One Subscription Guide link contains the detailed terms, receipts, restore/status tools and help. Buttons retain primary/secondary styling and guide entries no longer show chevrons.

The actual recording playback row submits feedback directly without the separate AI notice/start page. The AI processing notice remains accessible from the bottom of Speaking. Account eligibility, scoped disclosure acknowledgement, durable request deduplication and user audio preservation remain in effect.

## Verification

- Latest functional-source regression: 213 suites, 2,402 passed, 2 skipped, 0 failed.
- After the release version change: TypeScript passed; version and signing-wrapper suites: 16 passed.
- Expo: existing 3 patch mismatches and native configuration synchronization warning, 19/21 doctor checks. Dependencies unchanged.
- Local signed build succeeded using the existing short native staging path after the initial Windows 260-character Ninja path failure.
- 1,333 frozen source files, 198 bundled local sources, 42 critical files and 30 compiled icon resources checked against the built artifact. Native billing enabled, non-debuggable, no new permissions or personal database/audio/signing material bundled.
- No real purchase, AI request or device installation was performed for this release verification.

## Services

Subscriber-scaled AI dispatch limits and authentication request logging are already live on the existing services. Firebase email branding updates remain unapplied due to the provider's project template restriction; the user deferred this work on 2026-10-21. Existing public-facing name is 매일 오픽; no support inquiry was sent and no new credentials/resources were created.

Evidence lives in the task workspace under `artifacts/closed-v72-20261020/` and the prior `artifacts/adaptive-ai-limits-20261020/full-tests.json`.
