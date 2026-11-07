# Exact public Gradle graph probe

`probe.init.gradle` observes only `:app:veroryPublicClosureProbe` against
`internalPlayReleaseRuntimeClasspath` in the prepared disposable public copy.
The source constants remain app `0e632c59d775e072936044d5dce247ae74fb8cc2`
and runner `b48b187cc959e177dea71d8363c3daacdee7bfad`.

The launcher supplies `VERORY_PUBLIC_PROBE_ROOT`, containing `source/android`
and an initially empty `output` directory. No protected path is needed.
At the beginning of `doLast`, the probe creates `output/probe-task-entry.json`:
`{"schemaVersion":1,"task":":app:veroryPublicClosureProbe","taskExecutionCount":1}`.
Absence means no observed task entry; existence alone does not prove completion.
All outputs use CREATE_NEW and never overwrite earlier evidence.

`runtime-graph.json` records actual resolutionResult components, dependency and
constraint edges, selected variants and their attributes/capabilities, and
unresolved edges. Exception text is excluded. Unsupported external variants
remain in the graph, with GRAPH_PARTIAL status and a failing task. Unresolved
edges likewise remain with UNRESOLVED status. Neither is a successful closure.
Safe task-action failure evidence is `probe-error.json`, containing only
schemaVersion 1 and a fixed errorCode. Configuration errors can precede all
these files; the launcher must record them separately without publishing logs.

The main application build task graph rejects every task other than the exact
probe, including application/library compilation, resources, signing and native
tasks. Separate included builds may compile and configure public build plugins.
The probe never attaches a configuration as task input or requests artifact
files. Its `artifactResolutionRequested:false` field describes this probe API
usage; it does not claim that plugin configuration or the user's separately
authorized verification-metadata observation fetched no artifacts.

Tokens and component identities use the existing public inspector's allowlist.
Unsupported values fail closed instead of being redacted into invented graph
identifiers. Limits apply to nodes, edges, attributes, capabilities, external
variant depth and serialized output. The launcher independently binds actual
execution/run identity and validates publishable output. This script does not
prove provenance, artifact closure, application buildability or AAB readiness.

Static API checks used Gradle's exact v9.3.1 primary sources:

- [ResolutionResult](https://raw.githubusercontent.com/gradle/gradle/v9.3.1/subprojects/core-api/src/main/java/org/gradle/api/artifacts/result/ResolutionResult.java): allComponents, allDependencies and requestedAttributes exist.
- [ResolvedVariantResult](https://raw.githubusercontent.com/gradle/gradle/v9.3.1/subprojects/core-api/src/main/java/org/gradle/api/artifacts/result/ResolvedVariantResult.java): externalVariant is an Optional.
- [ProjectComponentIdentifier](https://raw.githubusercontent.com/gradle/gradle/v9.3.1/subprojects/core-api/src/main/java/org/gradle/api/artifacts/component/ProjectComponentIdentifier.java): buildTreePath exists.
- [DependencyResult](https://raw.githubusercontent.com/gradle/gradle/v9.3.1/subprojects/core-api/src/main/java/org/gradle/api/artifacts/result/DependencyResult.java) and [ResolvedDependencyResult](https://raw.githubusercontent.com/gradle/gradle/v9.3.1/subprojects/core-api/src/main/java/org/gradle/api/artifacts/result/ResolvedDependencyResult.java): constraint and resolvedVariant exist.

Run offline checks with `python -B -m unittest discover -s tests/hosted_graph02 -p test_probe.py -v`.
They assert source boundaries and Python predicate/schema models, not Groovy
compilation or actual Gradle resolution. No local Gradle process is authorized
or executed by these tests.
