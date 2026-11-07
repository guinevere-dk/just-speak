# Hosted graph preparation — no launcher

RELEASE-004-HOSTED-GRAPH-01 prepares the exact diagnostic
`:app:veroryPublicClosureProbe` for app
`0e632c59d775e072936044d5dce247ae74fb8cc2` and frozen runner
`b48b187cc959e177dea71d8363c3daacdee7bfad`.

`guard_patch.py` is an offline, in-memory preparation helper. It does not create
a diagnostic checkout, start a process, authorize a run, or change the product.
There is **no executable workflow or launcher in this submission**. Hosted
execution is BLOCKED pending reviewed public plugin verification inputs.

## Corrected diagnostic delta

The earlier proposed exception only changed `internal-play-canary.gradle`.
`transfer-workspace.gradle` independently rejects the same exact diagnostic
with `veroryInternalPlayTransferWorkspace=true`. Disabling that flag would
violate the verification-client guard. Both exceptions are required.

`patch_guards` requires exactly two frozen LF Git blobs, validates their pinned
SHA256 values, and returns two patched byte strings. Each exception requires
all three conditions:

- `veroryPublicClosureProbe` is the string `true`;
- the requested task list is exactly `[':app:veroryPublicClosureProbe']`;
- the app task list contains only `verorypublicclosureprobe` after the original
  lowercase conversion.

Every other byte is preserved, including flag validation, other-variant
rejection, version-code requirements and signing policy. A changed, duplicated,
CRLF-normalized, or already-patched blob fails closed. The helper deliberately
does not stage either result. A future launcher must record both before/after
digests and apply them only to its disposable diagnostic copy.

```text
python -B -m unittest discover -s tests/hosted_graph -v
python -B -m unittest discover -s tests/public_closure -v
```

The new tests check exact immutable blobs, reversible text changes, and a
Python model of the guard predicates. They do **not** compile Groovy, configure
Gradle, prove the selected graph, or replace actual hosted execution evidence.

## Mandatory trust input before any Gradle process

Gradle 9.3.1 returns `NO_VERIFICATION` when the outer
`source/android/gradle/verification-metadata.xml` is absent, even when the
command line specifies `--dependency-verification=strict`:
[exact version source](https://raw.githubusercontent.com/gradle/gradle/v9.3.1/platforms/software/dependency-management/src/main/java/org/gradle/api/internal/artifacts/ivyservice/ivyresolve/StartParameterResolutionOverride.java).

The frozen source contains no such file. The existing public closure manifest
does not supply executable plugin verification records. A Gradle distribution
hash and npm lock SRI do not authenticate Maven plugin/transitive JARs.

Required next input: a reviewed `public-plugin-trust-manifest.json` containing
exact coordinates, artifact names, official source URLs, expected size/SHA256,
provenance and review references, plus a hash-bound outer
`verification-metadata.xml`. Cover plugin marker POMs, implementation JARs,
their configuration/compilation dependencies, and metadata encountered during
the requested resolution. Included builds use the outer verification policy.
No blanket trusted-artifact exemption, verification-mode relaxation, or
`--write-verification-metadata` bootstrap is authorized by this helper.

Confirmed seed declarations from the previously verified RN plugin 0.86.3
archive: AGP 8.12.0, Kotlin 2.1.20, ktfmt 0.22.0, Foojay resolver convention
1.0.0. These are declarations, **not an exhaustive resolved graph or trusted
transitive checksum inventory**. Expo plugin archive attestations and their
transitive records remain separate preparation requirements.

## Deferred workflow contract

Once trust inputs and remaining public input/tool manifests are reviewed:

1. Register only the reviewed manual workflow and required public control
   inputs on the default branch. No push/PR trigger. One standard Windows x64
   job, timeout 15 minutes, `contents: read`, immutable ref/input bindings,
   run attempt 1, and an explicit one-dispatch ledger. Recheck current included
   allowance and zero overage budget immediately before dispatch.
2. Fetch only allowlisted immutable public source blobs. If checkout is used,
   `persist-credentials: false` is mandatory; avoid copying repository history,
   ignored files, user caches, keys, Firebase configuration or private data.
3. Source-transfer credentials end with preparation. Construct a fresh child
   environment, synthetic home/cache/tmp, pinned tool paths and no injected
   GitHub/Actions/signing/Firebase variables. Environment clearing is not an
   OS isolation proof; record the accepted hosted-image residual risk.
4. Require reviewed nonempty verification inputs before Gradle; apply only
   the two pinned diagnostic guard edits, and use the exact previously proposed
   init script after its own validation. Do not bootstrap trust during execution.
5. Run only `:app:veroryPublicClosureProbe` with the original five account flags,
   version 88 and ARM64. Collect resolution components, variants, constraints,
   and unresolved edges, never application artifact files or build tasks.
   Included plugin compilation/configuration may occur before the app task.
6. Keep raw output private to the VM. Publish only fixed error codes and
   schema-validated graph/receipt fields, explicitly selected artifact files,
   short retention, pinned upload action. Record source/input SHA, actual task
   entry versus preflight failure, elapsed time, bytes and collection limits.
7. Validate the actual receipt with the existing `scripts/aab88_public` inspector
   and independently bind it to the Actions run. A valid JSON shape alone does
   not prove execution. Unsupported/unresolved graph data stays partial/failed.

No egress firewall, hard byte quota, credential revocation, or immutable hosted
image is implemented here. The latest user accepts hosted control differences;
that acceptance does not supply missing dependency trust evidence. Public
registry access, redirects, hosted runtime token exposure and measurement gaps
must be stated accurately in an eventual execution report.

`AAB_READY=false`, `PRODUCTION_NO_GO`; Gradle diagnostic and AAB approvals remain
0/1. This helper is not connected to the signing runner or any workflow.
