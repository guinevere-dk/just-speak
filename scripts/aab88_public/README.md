# v88 public input inspection

This independent Python standard-library inspector addresses metadata mistakes
in frozen runner `b48b187cc959e177dea71d8363c3daacdee7bfad`. It does **not** replace,
modify, import, or invoke that runner. The app remains pinned to
`0e632c59d775e072936044d5dce247ae74fb8cc2`.

Run from this repository with Python 3.10 or newer. No installation is needed:

```text
python -B -m unittest discover -s tests/public_closure -v
python -B -m scripts.aab88_public.cli --help
```

All input roots below must be absolute, explicitly approved public locations.
Every input is bounded and pinned to a digest supplied **before** reading it.
No mode scans a cache, downloads, copies, extracts to disk, starts a subprocess,
executes lifecycle scripts, calls Gradle, or opens signing/Firebase inputs.

```text
python -B -m scripts.aab88_public.cli pom --root <PUBLIC_METADATA_ROOT> --path firebase-bom-34.7.0.pom --sha256 030f2951e64c1b6377a9339b9e1e46659c4bd0dd5d00969577a52efb67c71204

python -B -m scripts.aab88_public.cli module --root <PUBLIC_METADATA_ROOT> --path <MODULE_FILE> --sha256 <REVIEWED_SHA256> --selected-variant <OBSERVED_VARIANT_NAME>

python -B -m scripts.aab88_public.cli graph --root <PUBLIC_PROBE_OUTPUT> --path runtime-graph.json --sha256 <INDEPENDENTLY_RECORDED_GRAPH_SHA256>

python -B -m scripts.aab88_public.cli npm --root <PUBLIC_ARCHIVE_ROOT> --path gradle-plugin-0.86.3.tgz --sha256 9f1222bbd89bbb1f87e651289f10de60e59e78e03d45fcdc27435450d32a6817 --lock-root <FROZEN_PUBLIC_SOURCE> --location node_modules/@react-native/gradle-plugin

python -B -m scripts.aab88_public.cli plan --root <PUBLIC_METADATA_ROOT> --path placements.json --sha256 <REVIEWED_PLAN_SHA256> --source-root rn=<EXISTING_PUBLIC_RN_ROOT> --source-root gradle=<EXISTING_PUBLIC_GRADLE_ROOT>
```

`placements.json` is a finite list such as
`[{"root":"rn","source":"package.json","destination":"node_modules/react-native/package.json","sha256":"<REVIEWED_SHA256>"}]`.
The API supports digest-less discovery plans, but that result is only a plan,
not evidence of previously trusted bytes. CLI inventory JSON itself is pinned.
The destination is never opened. This allows auditing existing public files in
several roots without copying them; it **does not relax the frozen runner's
single-tree execution contract** or make links/shared caches acceptable there.

For parent/BOM inspection, `pom --documents <INVENTORY_JSON> --documents-sha256
<REVIEWED_SHA256>` accepts a map of exact coordinate to `{path,sha256}` under the
same public metadata root. At most 64 documents/8 MiB total are read. Parent
`relativePath` never triggers filesystem lookup.

## What each result proves

| Output | Meaning |
|---|---|
| `STATIC_POM_METADATA_ONLY` | Direct/inherited declarations and management constraints are separate in a bounded Maven subset. Optional and scope/exclusion metadata remain explicit. This is not transitive resolution. |
| `NEEDS_GRADLE_SELECTION` | No variant was provided. Only variant names were inspected; no variant or full metadata validity is inferred. Exit 2. |
| `STATIC_SELECTED_METADATA` | Only the named published variant is inspected. Other variants are not unioned; constraints are not installed components. A caller-supplied name is not proof Gradle selected it. |
| `GRAPH_RECEIPT_STRUCTURALLY_VALID` | The previous public probe's schema, source/configuration binding, counts, references and non-constraint reachability are internally consistent. Hash matching does not authenticate execution. |
| `ARCHIVE_ATTESTED_ONLY` | One official npm URL, frozen lock SHA512 SRI, package identity and tar structure match. No other archive or installed tree is attested. |
| `PLAN_ONLY` | Explicit source files and non-colliding relative destinations form a read-only plan; no staging occurred. |
| `REJECTED` | Unsupported, missing, malformed, untrusted, or unsafe input. Fixed error code; no raw exception/path output. Exit 2. |

Every CLI result retains `publicClosurePass=false` and `AAB_READY=false`.
Actual execution provenance, plugin/compile/native configurations, all selected
artifact bytes, complete offline cache and toolchain, OS isolation and private
Firebase binding remain independent gates. The inspector never claims an actual
Gradle graph exists merely because JSON has the right shape.

## Deliberate limits

- Maven support is bounded to literal pinned coordinates, local/inherited
  properties, direct dependencies/management and one imported BOM per layer.
  Profiles, builds/repos, relocation, system scope, dynamic versions, cycles,
  missing parents/BOMs, ambiguous property contexts/import overlaps/exclusions
  fail. This is intentionally not a Maven/Gradle resolver implementation.
- Published module numeric/boolean attributes are retained; probe attributes use
  the proposal's string serialization. Unsupported `available-at` and probe
  `externalVariant` fail instead of disappearing. POM-only platforms may have
  constraints and no binary artifact.
- Public-path inspection rejects traversal, reserved names, links/reparse points,
  hardlinked leaves, private file names/extensions and destination collisions.
  It requires a quiescent source filesystem; it is not an OS sandbox and does
  not claim to defeat every hostile concurrent ancestor rename.
- npm archives require exact canonical registry URLs and SHA512 SRI. A supported
  archive cannot authorize execution of its scripts or prove the entire npm
  installation. The frozen lock contains 765 unique archives; validating two
  existing archives does not validate the remaining 763.
- No change to release guards, signed runner helper hash/source allowlist, secret
  handling, build limits, or existing approval counters is made here. Consuming
  real graph evidence in a future runner requires a separately reviewed binding.

## Semantic references

- [Maven dependency management and BOMs](https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html)
- [Maven 3.9.11 model reference](https://maven.apache.org/ref/3.9.11/maven-model/maven.html)
- [Gradle variant selection](https://docs.gradle.org/current/userguide/variant_aware_resolution.html) and [constraints](https://docs.gradle.org/current/userguide/dependency_constraints.html) (current conceptual documentation, not an execution test of 9.3.1).
- [Gradle 9.3.1 graph API](https://github.com/gradle/gradle/blob/v9.3.1/subprojects/core-api/src/main/java/org/gradle/api/artifacts/ResolvableDependencies.java): application graph resolution is distinct from artifact resolution. Project configuration can still execute plugins and included builds.
