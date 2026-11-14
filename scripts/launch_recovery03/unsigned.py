"""Exact, reversible unsigned-copy edits; no I/O or build authorization.

The frozen source and signing policy are never modified by this module. A caller
must separately prove the execution environment and obtain the source Git blobs.
The result is a default-feature-disabled build candidate, not a Play release.
"""
from collections.abc import Mapping
from hashlib import sha256
from pathlib import PurePosixPath
import re

APP_SHA = '0e632c59d775e072936044d5dce247ae74fb8cc2'
RUNNER_SHA = 'b48b187cc959e177dea71d8363c3daacdee7bfad'
TASK = ':app:bundleRelease'
PROPERTY = 'veroryRecovery03UnsignedAab'
FEATURE_FLAGS = (
    'veroryDevelopmentAccountAuth', 'veroryDevelopmentAccountCanary',
    'veroryInternalPlayAccountCanary', 'veroryInternalPlayAccountBilling',
    'veroryInternalPlayAccountAiVerification', 'veroryInternalPlayAccountVerificationClient',
    'veroryLocalLearningTransferPreview', 'veroryInternalPlayTransferWorkspace',
    'veroryLocalLearningMetadataPreview', 'veroryInternalPlayUnsignedPreview',
)
SOURCE_SHA256 = {
    'android/app/build.gradle': '3d361d6cd3b442d8da5a0a81a42d95f2f753b1a77a5424fd38f138f4f031bd54',
    'android/app/dksoft-signing.gradle': '8884adb0f3085a73561cdd43a636f6981df6910fb537dcb9e1700f8008871ca4',
    'android/app/local-fast-development.gradle': 'cb8e3c44f015094181d6da4c4fbe222645d6311b5702f8070e202ce5e595175a',
}
REQUIRED_PUBLIC_PATHS = frozenset({
    'App.tsx', 'AppMain.tsx', 'index.ts', 'app.json', 'package.json', 'package-lock.json',
    'tsconfig.json', 'android/build.gradle', 'android/settings.gradle',
    'android/gradle.properties', 'android/gradle/wrapper/gradle-wrapper.jar',
    'android/gradle/wrapper/gradle-wrapper.properties', 'android/gradlew',
    'android/gradlew.bat', 'android/app/build.gradle', 'android/app/dksoft-signing.gradle',
    'android/app/play-upload-signing.gradle', 'android/app/internal-play-canary.gradle',
    'android/app/local-fast-development.gradle', 'android/app/firebase-client-config.gradle',
    'android/signing-policy.json', 'android/play-upload-signing-policy.json',
    'scripts/firebaseAndroidClientConfig.cjs', 'src/dev/fixtures/synthetic-tone.m4a',
    'src/server/accounts/contracts.ts',
})


class UnsignedCopyError(ValueError):
    """Bounded error codes; no caller values or protected content."""


def demand(condition, code):
    if not condition:
        raise UnsignedCopyError(code)


def _digest(raw):
    return sha256(raw).hexdigest()


_FLAGS_GROOVY = '[' + ','.join("'"+x+"'" for x in FEATURE_FLAGS) + ']'
_ENV_GROOVY = "System.getenv().keySet().any { it.toUpperCase(Locale.ROOT).startsWith('PLAY_UPLOAD_SIGNING_') || it.toUpperCase(Locale.ROOT).startsWith('DKSOFT_SIGNING_') || it.toUpperCase(Locale.ROOT).startsWith('ORG_GRADLE_PROJECT_') }"
_SAFE_GROOVY = (
    "gradle.startParameter.taskNames == [':app:bundleRelease'] &&\n"
    "        android.buildTypes.release.signingConfig == null &&\n"
    "        android.defaultConfig.applicationId == 'com.justspeak.app' &&\n"
    "        android.defaultConfig.versionCode == 88 && android.defaultConfig.versionName == '1.1.9' &&\n"
    "        " + _FLAGS_GROOVY + ".every { findProperty(it) == 'false' } &&\n"
    "        !findProperty('veroryFirebaseConfigFile') &&\n"
    "        !" + _ENV_GROOVY
)
_BUILD_OLD = b'            signingConfig signingConfigs.dksoft\n'
_BUILD_NEW = b"            // Diagnostic copy only: exact-task guard below keeps all other signing closed.\n            signingConfig = findProperty('veroryRecovery03UnsignedAab') == 'true' ? null : signingConfigs.dksoft\n"
_SIGN_OLD = b"    if (appTasks.any { it.endsWith('release') && !it.contains('playrelease') }) {\n"
_SIGN_NEW = (
    "    // RECOVERY-03 COPY ONLY. No key or Firebase input; ordinary features remain disabled.\n"
    "    def recovery03Requested = findProperty('veroryRecovery03UnsignedAab') == 'true'\n"
    "    def recovery03Unsigned = recovery03Requested && " + _SAFE_GROOVY + "\n"
    "    if (recovery03Requested && !recovery03Unsigned) throw new GradleException('RECOVERY03_UNSIGNED_CONTRACT')\n"
    "    if (appTasks.any { it.endsWith('release') && !it.contains('playrelease') } && !recovery03Unsigned) {\n"
).encode()
_LOCAL_OLD = b"    if (appTasks.any { it.contains('devlocal') }) {\n"
_LOCAL_NEW = (
    "    // Only AGP's shared preDevLocalBuild node may accompany this exact unsigned task.\n"
    "    def recovery03SharedPrebuild = findProperty('veroryRecovery03UnsignedAab') == 'true' &&\n"
    "        " + _SAFE_GROOVY + " &&\n"
    "        appTasks.findAll { it.contains('devlocal') } == ['predevlocalbuild']\n"
    "    if (appTasks.any { it.contains('devlocal') } && !recovery03SharedPrebuild) {\n"
).encode()
_EDITS = {
    'android/app/build.gradle': (_BUILD_OLD, _BUILD_NEW),
    'android/app/dksoft-signing.gradle': (_SIGN_OLD, _SIGN_NEW),
    'android/app/local-fast-development.gradle': (_LOCAL_OLD, _LOCAL_NEW),
}


def patch_unsigned_sources(sources):
    """Return exactly three in-memory copy edits and reversible byte evidence."""
    demand(isinstance(sources, Mapping) and set(sources) == set(_EDITS), 'UNSIGNED_SOURCE_SET')
    patched, proof = {}, []
    for path, (old, new) in _EDITS.items():
        raw = sources[path]
        demand(type(raw) is bytes and 0 < len(raw) <= 64*1024, 'UNSIGNED_SOURCE_BYTES')
        demand(_digest(raw) == SOURCE_SHA256[path], 'UNSIGNED_SOURCE_DIGEST')
        demand(raw.count(old) == 1 and new not in raw, 'UNSIGNED_EDIT_NOT_UNIQUE')
        output = raw.replace(old, new, 1)
        demand(output.count(new) == 1 and output.replace(new, old, 1) == raw, 'UNSIGNED_REVERSE_MISMATCH')
        patched[path] = output
        proof.append({'path': path, 'beforeSha256': _digest(raw), 'afterSha256': _digest(output),
                      'beforeBytes': len(raw), 'afterBytes': len(output), 'reversePreservesOriginal': True})
    return {'files': patched, 'proof': proof, 'appSha': APP_SHA, 'frozenRunnerSha': RUNNER_SHA,
            'task': TASK, 'package': 'com.justspeak.app', 'versionCode': 88, 'versionName': '1.1.9',
            'variant': 'release', 'candidateKind': 'UNSIGNED_DEFAULT_FEATURES_DISABLED',
            'firebaseInputRequired': False, 'signingKeyRequired': False,
            'GradleCalls': 0, 'artifactExists': False, 'AAB_READY': False}


def validate_unsigned_contract(*, requested_tasks, properties, signing_config,
                               environment_names, package='com.justspeak.app',
                               version_code=88, version_name='1.1.9', devlocal_tasks=()):
    """Pure preparation check matching the copy guard; not proof of Groovy execution."""
    demand(requested_tasks == [TASK], 'UNSIGNED_TASK_SCOPE')
    demand(isinstance(properties, Mapping) and properties.get(PROPERTY) == 'true', 'UNSIGNED_OPT_IN')
    demand(signing_config is None, 'UNSIGNED_SIGNER_PRESENT')
    demand((package, version_code, version_name) == ('com.justspeak.app', 88, '1.1.9')
           and type(version_code) is int, 'UNSIGNED_IDENTITY')
    demand(all(properties.get(k) == 'false' for k in FEATURE_FLAGS)
           and not properties.get('veroryFirebaseConfigFile'), 'UNSIGNED_FEATURE_OR_FIREBASE')
    demand(isinstance(environment_names, (list, tuple, set, frozenset))
           and all(isinstance(x, str) and not x.upper().startswith(
               ('PLAY_UPLOAD_SIGNING_', 'DKSOFT_SIGNING_', 'ORG_GRADLE_PROJECT_'))
                   for x in environment_names), 'UNSIGNED_SECRET_ENVIRONMENT')
    demand(list(devlocal_tasks) in ([], ['predevlocalbuild']), 'UNSIGNED_DEVLOCAL_TASK')
    return {'status': 'UNSIGNED_COPY_CONTRACT_VALID', 'artifactExists': False, 'AAB_READY': False}


def source_allowed(path):
    """Public frozen-source predicate; no caches, credentials or server execution source.

    Based on the successful QA06 source selector, retaining client modules/assets
    omitted by graph-only344 manifests. The one audio fixture is a fixed Git
    synthetic input, never a user's recording. Byte scanning is still required.
    """
    if not isinstance(path, str) or len(path) > 240 or '\\' in path or ':' in path or '\x00' in path:
        return False
    p = PurePosixPath(path)
    if p.is_absolute() or str(p) != path or any(x in ('', '.', '..') for x in p.parts):
        return False
    if any(x.lower().split('.')[0] in {'con','prn','aux','nul',*(f'com{i}' for i in range(1,10)),*(f'lpt{i}' for i in range(1,10))} for x in p.parts):
        return False
    if path in ('src/dev/fixtures/synthetic-tone.m4a','android/signing-policy.json','android/play-upload-signing-policy.json'):
        return True
    if path.startswith('src/server/') and path != 'src/server/accounts/contracts.ts':
        return False
    # Unreferenced developer capture/benchmark graph contains historical local
    # path examples; it is not an input to App/index release entry points.
    if path.startswith(('src/ai/benchmark/', 'src/features/dev/')):
        return False
    if re.search(r'(^|/)(build|node_modules|artifacts|\.local-beta|\.git|\.gradle|\.cxx)(/|$)|google-services\.json|local\.properties|\.(db|sqlite\d*|m4a|mp3|wav|jks|keystore|p12|pfx|pem|key|dpapi)$|(^|/)\.(env|npmrc|netrc)', path, re.I):
        return False
    return bool(re.fullmatch(r'(App(Main)?\.tsx|index(\.local)?\.ts|app\.json|package(-lock)?\.json|tsconfig\.json|babel\.config\.js|metro\.config\.js)', path) or
                re.fullmatch(r'src/.+\.(ts|tsx|js|jsx|json)', path) or
                re.fullmatch(r'assets/.+\.(png|jpg|jpeg|webp|svg|ttf|otf)', path) or
                re.fullmatch(r'android/.+\.(gradle|properties|xml|java|kt|pro|jar|bat|png|webp|jpg|jpeg)', path) or
                path in ('android/gradlew','scripts/firebaseAndroidClientConfig.cjs'))


def validate_public_payload(path, raw):
    demand(source_allowed(path) and type(raw) is bytes and len(raw) <= 8*1024**2, 'UNSIGNED_PUBLIC_INPUT')
    forbidden = (rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----',
                 rb'gh[pousr]_[A-Za-z0-9]{20,}', rb'github_pat_[A-Za-z0-9_]{20,}',
                 rb'AKIA[0-9A-Z]{16}', rb'AIza[0-9A-Za-z_-]{30,}',
                 rb'(?i)[A-Z]:[\\/]+Users[\\/]+')
    demand(not any(re.search(pattern, raw) for pattern in forbidden), 'UNSIGNED_PUBLIC_CONTENT')
    return {'path': path, 'bytes': len(raw), 'sha256': _digest(raw)}


def make_public_manifest(tree_entries, payloads, *, source_sha):
    """Validate caller-read Git blobs, returning a public manifest candidate.

    The caller must acquire each selected blob from the pinned Git commit. This
    function checks Git blob object hashes, modes, content and completeness; it
    never reads the repository or executes source/npm/Gradle.
    """
    demand(source_sha == APP_SHA and isinstance(tree_entries, list)
           and isinstance(payloads, Mapping), 'UNSIGNED_MANIFEST_SOURCE')
    selected, seen = {}, set()
    for row in tree_entries:
        demand(isinstance(row, dict) and set(row) == {'path','mode','type','gitBlobSha1'}, 'UNSIGNED_TREE_SCHEMA')
        path = row['path']
        demand(isinstance(path, str) and path.casefold() not in seen, 'UNSIGNED_TREE_DUPLICATE')
        seen.add(path.casefold())
        if not source_allowed(path):
            continue
        demand(row['mode'] in ('100644','100755') and row['type'] == 'blob'
               and isinstance(row['gitBlobSha1'], str) and re.fullmatch('[a-f0-9]{40}', row['gitBlobSha1']),
               'UNSIGNED_TREE_MODE_OR_OID')
        selected[path] = row
    demand(REQUIRED_PUBLIC_PATHS <= set(selected) and len(selected) <= 500
           and set(payloads) == set(selected), 'UNSIGNED_MANIFEST_FILES')
    files=[]
    from hashlib import sha1
    for path, row in sorted(selected.items()):
        raw=payloads[path];record=validate_public_payload(path,raw)
        oid=sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()
        demand(oid == row['gitBlobSha1'], 'UNSIGNED_GIT_BLOB_MISMATCH')
        files.append({**record,'gitBlobSha1':oid})
    demand(sum(r['bytes'] for r in files) < 64*1024**2, 'UNSIGNED_MANIFEST_SIZE')
    return {'schemaVersion':1,'task':'RELEASE-004-LAUNCH-RECOVERY-03','appSha':APP_SHA,
            'runnerSha':RUNNER_SHA,'files':files,'candidateKind':'UNSIGNED_DEFAULT_FEATURES_DISABLED',
            'protectedInputsTransferred':0,'GradleCalls':0,'artifactExists':False,'AAB_READY':False}
