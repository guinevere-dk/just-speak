# UNBLOCK-03 public candidate

This is a public-only preflight candidate, not an executable signing wrapper.
Frozen app `0e632c59d775e072936044d5dce247ae74fb8cc2` and frozen runner
`b48b187cc959e177dea71d8363c3daacdee7bfad` remain unchanged. The inventory's
`runnerSha` identifies that frozen compatibility baseline. The candidate's own
implementation commit must be reviewed separately before future integration.

`prepare.stage` makes a single exclusive claim and copies only independently
pinned public bytes into the approved initial root. Failure preserves the root.
`validator.validate_inventory` recomputes bytes/SHA256 and npm SHA512 SRI, checks
the exact externally reviewed pin map and rejects extra files/links/paths. It
never accepts a `review` field as authority. Its partial inventory cannot be
used as the frozen runner's `REVIEWED_OFFLINE_CLOSURE` input.

`runner.metadata` uses the existing bounded Maven and Gradle metadata inspectors
to separate dependency management from runtime declarations, retain inheritance
and exclusions, inspect only a named published variant, and keep constraints
separate from runtime edges. A named variant is an inspection hint, not evidence
that Gradle chose it. Unsupported models fail closed.

`runner.inspect` connects physical validation, frozen lock, two npm archive
attestations and actual Firebase BOM inspection. It returns
`BLOCKED_RELEASE_SELECTION`, not a closure PASS, because actual release selection,
installed Node/Maven closure and complete toolchain provenance are absent.
`runner.build` always returns NO_GO without accessing arguments. No API runs
Gradle, signing, lifecycle scripts, an SDK, a device, or the frozen PS wrapper.

`download.acquire` is a narrow public Maven *example* downloader. It permits at
most three Guava metadata records/six HTTP requests, fixed HTTPS authority, no
redirect/proxy/credentials/retry, bounded bodies, explicit deadline, exclusive
writes, and official SHA256-sidecar comparison. A failed example does not prove
that an artifact is unavailable or that other checksum methods are impossible.
Unverified downloaded data is kept outside the attested payload. Sidecar 404
does not authorize a retry/fallback or promotion to verified input.

Offline tests (new test fixtures remain for review):

```text
python -B -m unittest discover -s tests/aab88_candidate -p test_*.py
python -B -m unittest discover -s tests/public_closure -p test_*.py
```

The focused tests also read only the explicitly approved real public payload at
`C:\b\u03-786c0b3`; they do not recreate it or download anything. Link creation
may require permission; any unexecuted link case must remain SKIP. Snapshot path
checks do not prove OS-wide filesystem/network isolation or hostile writer
containment. Future execution needs separately reviewed control/source/manifest
binding and explicit owner GO; the existing AAB approval is not consumed here.
