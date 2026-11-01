'use strict';

// Read-only composition of TASK-012, not a launcher or an approval mechanism.
const path = require('node:path');
const preflight = require('./androidPlayPreflight.cjs');

function plan(options, dependencies = {}) {
  const checked = preflight.runPreflight(options, dependencies);
  // The checked repository path is an evidence-slot proposal, not a build root.
  // Derive a short Windows path as TEXT ONLY. Never probe or reserve it here.
  const token = path.basename(options.outputRoot);
  const root = 'C:\\b\\p' + token;
  const at = relative => root + '\\' + relative.replaceAll('/', '\\');
  return {
    schemaVersion: 1, mode: 'RELEASE_PLAN_ONLY', status: 'PLAN_READY_PENDING_OWNER_APPROVAL',
    sourceSha: checked.sourceSha, branch: checked.branch,
    applicationId: checked.applicationId, versionName: checked.versionName, versionCode: checked.versionCode,
    variant: checked.variant, abi: checked.abi, selectors: checked.sixSelectors,
    taskIntent: checked.taskIntent,
    publicGradleProperties: {
      veroryInternalPlayAccountCanary: 'true', veroryInternalPlayTransferWorkspace: 'true',
      veroryInternalPlayAccountVerificationClient: 'true', veroryInternalPlayAccountAiVerification: 'true',
      veroryInternalPlayAccountBilling: 'true', veroryInternalPlayVersionCode: '88',
      reactNativeArchitectures: 'arm64-v8a',
    },
    evidenceSlot: {path: checked.output.paths.root, observedAbsent: true, reserved: false, created: false},
    candidate: {root, existence: 'NOT_VERIFIED', ancestryLinksHardlinksAcl: 'NOT_VERIFIED',
      reserved: false, created: false, layoutStatus: 'PROPOSED_ONLY_NOT_EXECUTABLE',
      paths: {
        source: root, dependencies: at('node_modules'), gradleUserHome: at('gradle-home'),
        projectCache: at('android/.gradle'), includedBuildCaches: at('node_modules/<included-build>/.gradle'),
        home: at('home'), androidUserHome: at('android-user'), temp: at('temp'),
        npmCache: at('npm-cache'), metroCache: at('temp/metro-cache'),
        rootBuild: at('android/build'), appBuild: at('android/app/build'),
        dependencyBuilds: at('node_modules/<autolinked-module>/android/build'),
        includedBuildOutputs: at('node_modules/<included-build>/**/build'),
        autolinking: at('android/build/generated/autolinking'),
        appCodegen: at('android/app/build/generated/source/codegen'),
        dependencyCodegen: at('node_modules/<autolinked-module>/android/build/generated/source/codegen'),
        appNative: at('android/app/.cxx'), dependencyNative: at('node_modules/<autolinked-module>/android/.cxx'),
        firebaseResources: at('android/app/build/generated/res/veroryFirebaseClient'),
        jsBundle: at('android/app/build/generated/assets/react/internalPlayRelease/index.android.bundle'),
        jsSourceMaps: at('android/app/build/generated/sourcemaps/react/internalPlayRelease'),
        mergedManifest: at('android/app/build/intermediates/merged_manifests/internalPlayRelease/processInternalPlayReleaseManifest/AndroidManifest.xml'),
        aab: at('android/app/build/outputs/bundle/internalPlayRelease/app-internalPlayRelease.aab'),
        identity: at('evidence/identity.json'), log: at('evidence/gradle-redacted.log'),
      }},
    staging: {
      publicSource: 'Pinned Git source; TASK-018 public manifest method, both Android signing-policy JSON files',
      publicDependencies: 'Canonical installed package bytes; include declared expo-sqlite Maven publication',
      sourceAndDependencyManifest: 'NOT_VERIFIED', physicalCopy: 'NOT_EXECUTED',
      exclusions: ['Git metadata', 'private inputs', 'user DB/audio', 'existing outputs/caches/candidates'],
      limits: {candidateGiB: 10, minimumFreeGiB: 8},
    },
    verification: {...checked.verification, releaseTaskGraph: 'NOT_VERIFIED',
      releaseWriteIsolation: 'NOT_VERIFIED', installedDependencyClosure: 'NOT_VERIFIED'},
    blockers: ['NO_GO_SIGNING_WRAPPER', 'RELEASE_GRAPH_AND_WRITE_ISOLATION_NOT_VERIFIED',
      'OWNER_SIGNING_FIREBASE_APPROVAL_REQUIRED', 'PLAY_VERSION_AND_PRODUCT_OWNER_GATES_REQUIRED'],
    signingWrapper: checked.signingWrapper, buildAllowed: false, signedBuildReady: false,
    secretsAccessed: false, gradleInvoked: false, networkRequested: false,
    SIGNED_PLAY_AAB: false, PLAY_UPLOAD: false, PRODUCTION_GO: false,
  };
}

function main(args) {
  try { process.stdout.write(JSON.stringify(plan(preflight.parseArgs(args)), null, 2) + '\n'); return 0; }
  catch (error) {
    process.stdout.write(JSON.stringify({status: 'BLOCKED_RELEASE_PATH', error: preflight.safeError(error),
      buildAllowed: false, signingWrapper: 'NO_GO_SIGNING_WRAPPER',
      SIGNED_PLAY_AAB: false, PLAY_UPLOAD: false, PRODUCTION_GO: false}) + '\n');
    return 1;
  }
}
module.exports = {plan};
if (require.main === module) process.exitCode = main(process.argv.slice(2));
