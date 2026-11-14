"""Prepare a hash-bound graph launch plan; never start a child process.

The caller supplies independently reviewed manifest bytes/digest and the one
approved new C:\\b root. No Git, downloads, signing, SDK installation, or Gradle
execution occurs here. run-graph.ps1 is a separate explicitly invoked launcher.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import os
from pathlib import Path, PureWindowsPath
import re
import stat
import subprocess  # list2cmdline only; no process-launch API is used
from collections.abc import Mapping

from scripts.hosted_graph.guard_patch import (
    APP_SHA, RUNNER_SHA, CANARY_PATH, TRANSFER_PATH, SOURCE_SHA256, patch_guard,
)
from scripts.launch_recovery02.strict_policy import (
    PROBE_TASK, REQUIRED_PROPERTIES, REQUIRED_TOOL_FLAGS, TOOLCHAIN_PATH_FLAG,
    validate_strict_policy,
)

JOB_SHA256 = '62394a18101141ba23750f6c4929a76b8c165084f6d6d96d2dd8e789efd71d22'
PROBE_SHA256 = '830944c0e0895ea11da58383197986d2941d7580ba000b1621049f428873c2e7'
APPROVAL_ID = 'RELEASE-004-LAUNCH-RECOVERY-02-PHASE-A-20261112'
BATCH_APPROVAL_ID = 'RELEASE-004-LAUNCH-RECOVERY-02-GRAPH3-20261113'
GIB = 1024**3
MUTABLE_DIRS = ('gradle-home', 'project-cache', 'home', 'temp', 'android-home',
                'appdata', 'localappdata', 'npm-cache', 'metro-cache', 'output', 'logs')
# Host-specific adapter identities belong only to the independently pinned,
# private manifest/plan, never to versioned source.
_UUID = re.compile(r'[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\Z')
_HEX = re.compile(r'[a-f0-9]{64}\Z')


class GraphLaunchError(ValueError):
    pass


def fail(code):
    raise GraphLaunchError(code) from None


def _json_unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            fail('GRAPH_JSON_DUPLICATE')
        result[key] = value
    return result


def _windows(value):
    if (not isinstance(value, str) or not value or len(value) > 1024
            or any(ord(c) < 32 or c in '"<>|?*' for c in value)):
        fail('GRAPH_PATH_INVALID')
    path = PureWindowsPath(value)
    if not path.is_absolute() or not re.fullmatch('[A-Za-z]:', path.drive):
        fail('GRAPH_PATH_INVALID')
    if '..' in path.parts or any(part.endswith((' ', '.')) for part in path.parts[1:]):
        fail('GRAPH_PATH_INVALID')
    return str(path)


def _key(value):
    return _windows(value).casefold()


def _under(value, root):
    return _key(value).startswith(_key(root).rstrip('\\') + '\\')


def _join(root, suffix):
    return str(PureWindowsPath(root, *suffix.split('/')))


def _digest(data):
    return hashlib.sha256(data).hexdigest()


class DiskInputs:
    """Read only; reject reparse points and hardlinked files before content."""
    def _stat(self, path):
        info = os.lstat(path)
        if stat.S_ISLNK(info.st_mode) or getattr(info, 'st_file_attributes', 0) & 0x400:
            fail('GRAPH_INPUT_LINK')
        return info

    def _parents(self, path):
        for parent in reversed(Path(path).parents):
            if not stat.S_ISDIR(self._stat(parent).st_mode):
                fail('GRAPH_INPUT_PARENT')

    def read(self, path, max_bytes):
        self._parents(path)
        before = self._stat(path)
        if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1 or before.st_size > max_bytes:
            fail('GRAPH_INPUT_TYPE_OR_SIZE')
        with open(path, 'rb') as stream:
            opened = os.fstat(stream.fileno())
            if (before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns) != (
                    opened.st_dev, opened.st_ino, opened.st_size, opened.st_mtime_ns):
                fail('GRAPH_INPUT_CHANGED')
            data = stream.read(max_bytes + 1)
            after = os.fstat(stream.fileno())
        current = self._stat(path)
        if len(data) != before.st_size or any(
                (info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_nlink) !=
                (before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns, 1)
                for info in (after, current)):
            fail('GRAPH_INPUT_CHANGED')
        return data

    def digest(self, path, expected_bytes):
        self._parents(path)
        before = self._stat(path)
        if (not stat.S_ISREG(before.st_mode) or before.st_nlink != 1
                or before.st_size != expected_bytes):
            fail('GRAPH_INPUT_TYPE_OR_SIZE')
        result = hashlib.sha256()
        with open(path, 'rb') as stream:
            opened = os.fstat(stream.fileno())
            if (opened.st_dev, opened.st_ino, opened.st_size, opened.st_mtime_ns) != (
                    before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns):
                fail('GRAPH_INPUT_CHANGED')
            while chunk := stream.read(1024**2):
                result.update(chunk)
            after = os.fstat(stream.fileno())
        current = self._stat(path)
        for info in (after, current):
            if (info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_nlink) != (
                    before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns, 1):
                fail('GRAPH_INPUT_CHANGED')
        return result.hexdigest()

    def exists(self, path):
        try:
            os.lstat(path)
            return True
        except FileNotFoundError:
            return False

    def tree(self, root):
        self._parents(root)
        pending, files, directories = [root], set(), set()
        while pending:
            directory = pending.pop()
            if not stat.S_ISDIR(self._stat(directory).st_mode):
                fail('GRAPH_INPUT_DIRECTORY')
            directories.add(_key(directory))
            with os.scandir(directory) as entries:
                for entry in entries:
                    info = self._stat(entry.path)
                    if stat.S_ISDIR(info.st_mode):
                        pending.append(entry.path)
                    elif stat.S_ISREG(info.st_mode) and info.st_nlink == 1:
                        files.add(_key(entry.path))
                    else:
                        fail('GRAPH_INPUT_LINK_OR_TYPE')
                    if len(files) + len(directories) + len(pending) > 250000:
                        fail('GRAPH_TREE_LIMIT')
        return files, directories


def _pinned_json(fs, path, expected):
    if not isinstance(expected, str) or not _HEX.fullmatch(expected):
        fail('GRAPH_BATCH_PIN')
    raw = fs.read(path, 4 * 1024**2)
    if _digest(raw) != expected:
        fail('GRAPH_BATCH_PIN')
    try:
        value = json.loads(raw, object_pairs_hook=_json_unique)
    except (ValueError, UnicodeError):
        fail('GRAPH_BATCH_JSON')
    if not isinstance(value, dict):
        fail('GRAPH_BATCH_JSON')
    return value


def _prepare_batch(manifest, fs):
    """Pin immutable approval and completed preceding attempts; no writes."""
    batch = manifest['batch']
    if not isinstance(batch, dict) or set(batch) != {
            'root', 'attempt', 'approvalSha256', 'priorAttempts', 'preparationDebitSha256'}:
        fail('GRAPH_BATCH_SCHEMA')
    root = _windows(batch['root'])
    attempt = batch['attempt']
    if (not re.fullmatch(r'C:\\b\\[A-Za-z0-9_-]{1,64}', root, re.I)
            or type(attempt) is not int or not 1 <= attempt <= 3
            or _key(manifest['root']) != _key(_join(root, 'a' + str(attempt)))):
        fail('GRAPH_BATCH_ROOT_OR_ATTEMPT')
    approval_path = _join(root, 'batch-approval.json')
    approval = _pinned_json(fs, approval_path, batch['approvalSha256'])
    expected = {
        'schemaVersion': 1, 'approvalId': BATCH_APPROVAL_ID,
        'appSha': APP_SHA, 'runnerSha': RUNNER_SHA, 'root': root,
        'networkBaseline': manifest['networkBaseline'], 'maximumInvocations': 3,
        'cumulativeTimeoutMs': 3600000, 'perInvocationTimeoutMs': 1800000,
        'hostRxLimitBytes': 8 * GIB, 'rootLimitBytes': 10 * GIB,
        'minFreeBytes': 8 * GIB,
    }
    if approval != expected or any(type(approval.get(k)) is not int for k in (
            'schemaVersion', 'maximumInvocations', 'cumulativeTimeoutMs',
            'perInvocationTimeoutMs', 'hostRxLimitBytes', 'rootLimitBytes', 'minFreeBytes')):
        fail('GRAPH_BATCH_APPROVAL_CONTRACT')
    debit_path = _join(root, 'batch-preparation-a' + str(attempt) + '.json')
    debit = _pinned_json(fs, debit_path, batch['preparationDebitSha256'])
    if (set(debit) != {'approvalSha256', 'preparationElapsedMs'}
            or debit['approvalSha256'] != batch['approvalSha256']
            or type(debit['preparationElapsedMs']) is not int
            or not 0 <= debit['preparationElapsedMs'] < 3600000):
        fail('GRAPH_PREPARATION_DEBIT_INVALID')
    preparation_ms = debit['preparationElapsedMs']
    prior = batch['priorAttempts']
    if not isinstance(prior, list) or len(prior) != attempt - 1:
        fail('GRAPH_BATCH_SEQUENCE')
    runtime_elapsed = 0
    last_preparation_ms = 0
    last_counters = dict(manifest['networkBaseline'])
    for number, row in enumerate(prior, 1):
        if (not isinstance(row, dict) or set(row) != {
                'attempt', 'markerSha256', 'receiptSha256'}
                or type(row['attempt']) is not int or row['attempt'] != number):
            fail('GRAPH_BATCH_SEQUENCE')
        old_root = _join(root, 'a' + str(number))
        marker = _pinned_json(fs, _join(old_root, 'control/graph-invocation.json'), row['markerSha256'])
        receipt = _pinned_json(fs, _join(old_root, 'output/graph-launch-receipt.json'), row['receiptSha256'])
        if (marker.get('approvalId') != BATCH_APPROVAL_ID
                or marker.get('batchAttempt') != number
                or marker.get('batchApprovalSha256') != batch['approvalSha256']
                or receipt.get('approvalId') != BATCH_APPROVAL_ID
                or receipt.get('batchAttempt') != number
                or receipt.get('batchApprovalSha256') != batch['approvalSha256']
                or not _HEX.fullmatch(str(marker.get('planSha256', '')))
                or receipt.get('planSha256') != marker['planSha256']
                or receipt.get('gradleLaunchRequests') != 1
                or receipt.get('activeDescendantsAfterStop') != 0
                or receipt.get('rootProcessExited') is not True
                or receipt.get('abort') is not None or receipt.get('failure') is not None
                or type(receipt.get('exitCode')) is not int
                or type(receipt.get('elapsedMs')) is not int
                or not 0 <= receipt['elapsedMs'] <= 1800000):
            fail('GRAPH_BATCH_PRIOR_UNSAFE')
        counters = receipt.get('finalNetworkCounters')
        if (not isinstance(counters, dict) or set(counters) != set(last_counters)
                or any(type(v) is not int or v < last_counters[k] for k,v in counters.items())
                or receipt.get('chargedHostReceiveBytes') != sum(counters[k] - manifest['networkBaseline'][k] for k in counters)):
            fail('GRAPH_BATCH_NETWORK_HISTORY')
        last_counters = counters
        previous_debit = receipt.get('preparationElapsedMs')
        if type(previous_debit) is not int or previous_debit < last_preparation_ms or preparation_ms < previous_debit:
            fail('GRAPH_PREPARATION_DEBIT_ROLLBACK')
        last_preparation_ms = previous_debit
        runtime_elapsed += receipt['elapsedMs']
    elapsed = preparation_ms + runtime_elapsed
    if elapsed >= 3600000 - 60000:
        fail('GRAPH_BATCH_TIME_EXHAUSTED')
    return {**batch, 'root': root, 'approvalPath': approval_path,
            'preparationDebitPath': debit_path, 'preparationElapsedMs': preparation_ms,
            'priorRuntimeElapsedMs': runtime_elapsed, 'priorElapsedMs': elapsed, 'timeoutMs': min(1800000, 3600000 - elapsed),
            'stopReserveBytes': 128 * 1024**2, 'stopReserveMs': 60000,
            'priorNetworkCounters': last_counters}


def prepare_graph_plan(manifest_bytes, *, expected_manifest_sha256, approved_root, inputs=None):
    """Verify a public staged tree and return an inert launch-plan dictionary."""
    if (not isinstance(manifest_bytes, bytes) or not 1 <= len(manifest_bytes) <= 64 * 1024**2
            or not isinstance(expected_manifest_sha256, str)
            or not _HEX.fullmatch(expected_manifest_sha256)):
        fail('GRAPH_MANIFEST_INVALID')
    if _digest(manifest_bytes) != expected_manifest_sha256:
        fail('GRAPH_MANIFEST_DIGEST')
    try:
        manifest = json.loads(manifest_bytes, object_pairs_hook=_json_unique)
    except (ValueError, UnicodeError):
        fail('GRAPH_MANIFEST_JSON')
    fields = {'schemaVersion', 'approvalId', 'appSha', 'runnerSha', 'root', 'javaHome',
              'jdkHomes', 'nodeExe', 'gradleHome', 'androidSdk', 'windowsRoot',
              'policySha256', 'inputFiles', 'networkBaseline', 'priorHostRxBytes',
              'reviewedHashAlternatives'}
    if isinstance(manifest, dict) and manifest.get('approvalId') == BATCH_APPROVAL_ID:
        fields.add('batch')
        if 'controlRevision' in manifest:
            fields.add('controlRevision')
    if not isinstance(manifest, dict) or set(manifest) != fields:
        fail('GRAPH_MANIFEST_SCHEMA')
    if (type(manifest['schemaVersion']) is not int or manifest['schemaVersion'] != 1
            or manifest['approvalId'] not in (APPROVAL_ID, BATCH_APPROVAL_ID) or manifest['appSha'] != APP_SHA
            or manifest['runnerSha'] != RUNNER_SHA):
        fail('GRAPH_FROZEN_BINDING')
    root = _windows(manifest['root'])
    fs = inputs or DiskInputs()
    batch = _prepare_batch(manifest, fs) if manifest['approvalId'] == BATCH_APPROVAL_ID else None
    revision = manifest.get('controlRevision', 1)
    if type(revision) is not int or revision not in (1,2) or (revision == 2 and (not batch or batch['attempt'] != 1)):
        fail('GRAPH_CONTROL_REVISION')
    root_pattern = r'C:\\b\\[A-Za-z0-9_-]{1,64}' + (r'\\a[123]' if batch else '')
    if _key(root) != _key(approved_root) or not re.fullmatch(root_pattern, root, re.I):
        fail('GRAPH_APPROVED_ROOT')
    if _key(manifest['windowsRoot']) != _key('C:/Windows'):
        fail('GRAPH_WINDOWS_ROOT')
    tools_root = _join(batch['root'], 'tools') if batch else root
    for name in ('javaHome', 'nodeExe', 'gradleHome', 'androidSdk'):
        manifest[name] = _windows(manifest[name])
        if not _under(manifest[name], tools_root):
            fail('GRAPH_TOOL_OUTSIDE_ROOT')
    jdks = manifest['jdkHomes']
    if (not isinstance(jdks, list) or not 1 <= len(jdks) <= 4
            or len({_key(item) for item in jdks}) != len(jdks)
            or any(not _under(item, tools_root) for item in jdks)
            or _key(manifest['javaHome']) not in {_key(item) for item in jdks}):
        fail('GRAPH_JDK_BINDING')
    baseline = manifest['networkBaseline']
    if (not isinstance(baseline, dict) or not 1 <= len(baseline) <= 16
            or any(not isinstance(key, str) or not _UUID.fullmatch(key) for key in baseline)
            or any(type(value) is not int or value < 0 for value in baseline.values())
            or type(manifest['priorHostRxBytes']) is not int
            or manifest['priorHostRxBytes'] != (0 if batch else sum(baseline.values()))
            or manifest['priorHostRxBytes'] >= 8 * GIB):
        fail('GRAPH_NETWORK_BASELINE')
    rows = manifest['inputFiles']
    if not isinstance(rows, list) or not 1 <= len(rows) <= 200000:
        fail('GRAPH_INPUT_INVENTORY')
    inventory = {}
    for row in rows:
        if not isinstance(row, dict) or set(row) != {'path', 'sha256', 'bytes'}:
            fail('GRAPH_INPUT_INVENTORY')
        path = _windows(row['path'])
        key = _key(path)
        if (not (_under(path, root) or (batch and _under(path, tools_root))) or key in inventory
                or not isinstance(row['sha256'], str) or not _HEX.fullmatch(row['sha256'])
                or type(row['bytes']) is not int or not 0 <= row['bytes'] <= 1024**3):
            fail('GRAPH_INPUT_INVENTORY')
        leaf = PureWindowsPath(path).name.lower()
        if (leaf in ('google-services.json', 'googleservice-info.plist', '.env', '.npmrc', '.netrc')
                or leaf.endswith(('.p12', '.pfx', '.jks', '.keystore', '.dpapi', '.aab', '.apk'))):
            fail('GRAPH_PROTECTED_INPUT_FORBIDDEN')
        if any(_under(path, _join(root, name)) for name in MUTABLE_DIRS):
            fail('GRAPH_MUTABLE_INPUT_FORBIDDEN')
        inventory[key] = {**row, 'path': path}
    if sum(row['bytes'] for row in rows) >= 10 * GIB:
        fail('GRAPH_INITIAL_STORAGE_LIMIT')
    source = _join(root, 'source')
    control = _join(root, 'control')
    originals = {
        CANARY_PATH: _join(control, 'original-internal-play-canary.gradle'),
        TRANSFER_PATH: _join(control, 'original-transfer-workspace.gradle'),
    }
    policy = _join(source, 'android/gradle/verification-metadata.xml')
    job = _join(control, 'playWindowsJob.cs')
    probe = _join(control, 'probe.init.gradle')
    runner = _join(control, 'run-graph-r2.ps1' if revision == 2 else 'run-graph.ps1')
    java = _join(manifest['javaHome'], 'bin/java.exe')
    cli_jar = _join(manifest['gradleHome'], 'lib/gradle-gradle-cli-main-9.3.1.jar')
    agent_jar = _join(manifest['gradleHome'], 'lib/agents/gradle-instrumentation-agent-9.3.1.jar')
    required = [policy, job, probe, runner, java, manifest['nodeExe'], cli_jar, agent_jar]
    if revision == 2:
        required += [_join(control,'run-graph.ps1'), _join(control,'graph-plan.json')]
        if fs.exists(_join(control,'graph-invocation.json')):
            fail('GRAPH_REVISION_AFTER_START')
    required += list(originals.values())
    required += [_join(source, name) for name in originals]
    required += [_join(home, 'bin/java.exe') for home in jdks]
    required += [_join(manifest['androidSdk'], 'platforms/android-36/android.jar')]
    if any(_key(path) not in inventory for path in required):
        fail('GRAPH_REQUIRED_INPUT_MISSING')
    if (inventory[_key(job)]['sha256'] != JOB_SHA256
            or inventory[_key(probe)]['sha256'] != PROBE_SHA256
            or inventory[_key(policy)]['sha256'] != manifest['policySha256']):
        fail('GRAPH_CONTROL_PIN')
    for name, path in originals.items():
        if inventory[_key(path)]['sha256'] != SOURCE_SHA256[name]:
            fail('GRAPH_ORIGINAL_GUARD_PIN')
    # Node walks parent node_modules directories even without NODE_PATH.
    # Metadata only: never inspect or execute anything in these ambient paths.
    fallbacks = ['C:/b/node_modules', 'C:/node_modules']
    if batch:
        fallbacks += [_join(batch['root'], 'node_modules'), _join(root, 'node_modules')]
    for fallback in fallbacks:
        if fs.exists(fallback):
            fail('GRAPH_AMBIENT_NODE_MODULES')
    actual, directories = fs.tree(root)
    if batch:
        tool_files, tool_directories = fs.tree(tools_root)
        actual |= tool_files
        directories |= tool_directories
        # No unrelated root or future attempt is allowed in the cumulative scope.
        batch_files, batch_dirs = fs.tree(batch['root'])
        allowed_roots = [tools_root] + [_join(batch['root'], 'a' + str(n)) for n in range(1, batch['attempt'] + 1)]
        for item in batch_files:
            if _key(item) not in {_key(batch['approvalPath']), *(_key(_join(batch['root'], 'batch-preparation-a' + str(n) + '.json')) for n in range(1,batch['attempt']+1))} and not any(_under(item, r) for r in allowed_roots):
                fail('GRAPH_BATCH_UNEXPECTED_ENTRY')
        for item in batch_dirs:
            if _key(item) != _key(batch['root']) and not any(_key(item) == _key(r) or _under(item, r) for r in allowed_roots):
                fail('GRAPH_BATCH_UNEXPECTED_ENTRY')
    if actual != set(inventory):
        fail('GRAPH_UNLISTED_OR_MISSING_INPUT')
    for name in MUTABLE_DIRS:
        path = _join(root, name)
        if _key(path) not in directories or any(_under(item, path) for item in actual):
            fail('GRAPH_FRESH_DIRECTORY_REQUIRED')
    for row in inventory.values():
        if fs.digest(row['path'], row['bytes']) != row['sha256']:
            fail('GRAPH_INPUT_DIGEST')
    for name, path in originals.items():
        expected = patch_guard(name, fs.read(path, 16384))
        if fs.read(_join(source, name), 16384) != expected:
            fail('GRAPH_DUAL_GUARD_PATCH')
    paths = {
        '--project-dir': _join(source, 'android'),
        '--gradle-user-home': _join(root, 'gradle-home'),
        '--project-cache-dir': _join(root, 'project-cache'),
        '--init-script': probe,
        '-Duser.home': _join(root, 'home'),
        '-Djava.io.tmpdir': _join(root, 'temp'),
        '-Dorg.gradle.java.home': manifest['javaHome'],
        TOOLCHAIN_PATH_FLAG: ','.join(_windows(home) for home in jdks),
    }
    args = ['--no-daemon', '--no-configuration-cache', '--no-build-cache',
            '--console=plain', '--max-workers=2', '--dependency-verification=strict']
    for name, value in paths.items():
        args.extend([name, value] if name.startswith('--') else [name + '=' + value])
    args.extend([*REQUIRED_PROPERTIES, *REQUIRED_TOOL_FLAGS, PROBE_TASK])
    alternatives = {}
    if not isinstance(manifest['reviewedHashAlternatives'], list):
        fail('GRAPH_ALTERNATIVES_INVALID')
    for row in manifest['reviewedHashAlternatives']:
        if not isinstance(row, dict) or set(row) != {'group', 'module', 'version', 'name', 'sha256s'}:
            fail('GRAPH_ALTERNATIVES_INVALID')
        key = tuple(row[name] for name in ('group', 'module', 'version', 'name'))
        if any(not isinstance(value, str) for value in key) or key in alternatives:
            fail('GRAPH_ALTERNATIVES_INVALID')
        alternatives[key] = row['sha256s']
    options = {'reviewed_hash_alternatives': alternatives} if alternatives else {}
    strict = validate_strict_policy(fs.read(policy, 4 * 1024**2),
        expected_sha256=manifest['policySha256'], arguments=args,
        expected_path_arguments=paths, **options)
    windows = _windows(manifest['windowsRoot'])
    environment = {
        'PATH': ';'.join([str(PureWindowsPath(manifest['nodeExe']).parent),
                         _join(manifest['javaHome'], 'bin'), _join(windows, 'System32'), windows]),
        'PATHEXT': '.COM;.EXE;.BAT;.CMD', 'SystemRoot': windows, 'WINDIR': windows,
        'ComSpec': _join(windows, 'System32/cmd.exe'),
        'JAVA_HOME': manifest['javaHome'], 'ANDROID_HOME': manifest['androidSdk'],
        'ANDROID_SDK_ROOT': manifest['androidSdk'], 'HOME': _join(root, 'home'),
        'USERPROFILE': _join(root, 'home'), 'APPDATA': _join(root, 'appdata'),
        'LOCALAPPDATA': _join(root, 'localappdata'), 'TEMP': _join(root, 'temp'),
        'TMP': _join(root, 'temp'), 'GRADLE_USER_HOME': _join(root, 'gradle-home'),
        'ANDROID_USER_HOME': _join(root, 'android-home'), 'NPM_CONFIG_CACHE': _join(root, 'npm-cache'),
        'METRO_CACHE_ROOT': _join(root, 'metro-cache'), 'CI': '1', 'EXPO_OFFLINE': '1',
        'EXPO_NO_DOTENV': '1', 'EXPO_NO_TELEMETRY': '1', 'NO_COLOR': '1',
        'NPM_CONFIG_USERCONFIG': _join(root, 'home/empty.npmrc'),
        'NPM_CONFIG_GLOBALCONFIG': _join(root, 'home/empty-global.npmrc'),
        'VERORY_PUBLIC_PROBE_ROOT': root,
    }
    java_args = ['-Xmx64m', '-Xms64m', '-javaagent:' + agent_jar,
                 '-Dorg.gradle.appname=gradle', '-jar', cli_jar, *args]
    return {
        'schemaVersion': 1, 'status': 'REVIEWED_INPUT_PLAN_ONLY', 'approvalId': manifest['approvalId'],
        **({'batch': batch} if batch else {}),
        **({'controlRevision': 2} if revision == 2 else {}),
        'appSha': APP_SHA, 'runnerSha': RUNNER_SHA, 'root': root,
        'manifestSha256': expected_manifest_sha256, 'policySha256': manifest['policySha256'],
        'strictPolicy': strict, 'inputFiles': list(inventory.values()),
        'launcherSha256': inventory[_key(runner)]['sha256'],
        'jobSha256': JOB_SHA256, 'probeSha256': PROBE_SHA256,
        'javaExe': java, 'workingDirectory': paths['--project-dir'],
        'javaArguments': java_args, 'commandLine': subprocess.list2cmdline(java_args),
        'gradleArguments': args, 'environment': environment, 'mutableDirectories': list(MUTABLE_DIRS),
        'networkBaseline': baseline, 'priorHostRxBytes': manifest['priorHostRxBytes'],
        'timeoutMs': batch['timeoutMs'] if batch else 1800000, 'hostRxLimitBytes': 8 * GIB, 'rootLimitBytes': 10 * GIB,
        'minFreeBytes': 8 * GIB, 'outputLimitChars': 4194304,
        'maximumInvocations': 1, 'gradleInvoked': False, 'AAB_READY': False,
    }


def write_graph_plan(plan):
    """Create the single plan file; never create the root or overwrite evidence."""
    target = Path(_join(plan['root'], 'control/graph-plan-r2.json' if plan.get('controlRevision') == 2 else 'control/graph-plan.json'))
    data = (json.dumps(plan, ensure_ascii=True, sort_keys=True, separators=(',', ':')) + '\n').encode()
    with open(target, 'xb') as stream:
        stream.write(data)
        stream.flush()
        os.fsync(stream.fileno())
    return {'status': 'PLAN_WRITTEN_ONLY', 'planSha256': _digest(data), 'gradleInvoked': False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest', required=True)
    parser.add_argument('--manifest-sha256', required=True)
    parser.add_argument('--approved-root', required=True)
    args = parser.parse_args()
    try:
        data = DiskInputs().read(args.manifest, 64 * 1024**2)
        plan = prepare_graph_plan(data, expected_manifest_sha256=args.manifest_sha256,
                                  approved_root=args.approved_root)
        print(json.dumps(write_graph_plan(plan)))
        return 0
    except Exception as error:
        code = str(error) if isinstance(error, GraphLaunchError) else 'GRAPH_PREFLIGHT_FAILED'
        print(json.dumps({'status': 'REJECTED', 'errorCode': code, 'gradleInvoked': False}))
        return 2


if __name__ == '__main__':
    raise SystemExit(main())
