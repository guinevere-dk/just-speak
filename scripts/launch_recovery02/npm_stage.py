"""Frozen-lock, explicit npm source staging; no resolver, install or execution.

Only callers' already acquired immutable archive bytes are accepted. The full
finite input plan is validated before creation. An exclusive new destination
contains published regular members only, never an existing installation's build
outputs. Partial failure is preserved. This is not runtime closure or readiness.
"""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import re
import stat
from collections.abc import Mapping

from scripts.aab88_public.inputs import (
    InputValidationError, read_public_file,
    _relative, _register, _safe_stat,
)

from .npm_archive import attest_npm_members

APP_SHA = '0e632c59d775e072936044d5dce247ae74fb8cc2'
FROZEN_LOCK_SHA256 = 'd9a7cb89994d393af1c22658a085881f1473d3aa5c35416b1813799d106fb9ce'
PACKAGE = re.compile(r'(?:@[a-z0-9][a-z0-9._-]*/)?[a-z0-9][a-z0-9._-]*\Z')
MAX_ARCHIVE_BYTES = 32 * 1024**2
MAX_TOTAL_ARCHIVE_BYTES = 128 * 1024**2
MAX_TOTAL_FILE_BYTES = 512 * 1024**2
MAX_FILES = 50000


def _fail(code):
    raise InputValidationError(code) from None


def _canonical(value):
    return (json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=True) + '\n').encode('ascii')


def _unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            _fail('STAGE_DUPLICATE_JSON_KEY')
        result[key] = value
    return result


def _location(value):
    parts = _relative(value)
    index = 0
    install_name = None
    while index < len(parts):
        if parts[index] != 'node_modules' or index + 1 >= len(parts):
            _fail('STAGE_LOCK_LOCATION_INVALID')
        index += 1
        if parts[index].startswith('@'):
            if index + 1 >= len(parts):
                _fail('STAGE_LOCK_LOCATION_INVALID')
            install_name = '/'.join(parts[index:index + 2])
            index += 2
        else:
            install_name = parts[index]
            index += 1
        if not PACKAGE.fullmatch(install_name):
            _fail('STAGE_LOCK_LOCATION_INVALID')
    return parts, install_name


def _build_plan(lock_bytes, locations, archives):
    if (type(lock_bytes) is not bytes or len(lock_bytes) > 4 * 1024**2 or
            hashlib.sha256(lock_bytes).hexdigest() != FROZEN_LOCK_SHA256):
        _fail('STAGE_FROZEN_LOCK_MISMATCH')
    if (not isinstance(locations, (list, tuple)) or not 0 < len(locations) <= 1000 or
            any(type(x) is not str for x in locations) or len(set(locations)) != len(locations) or
            not isinstance(archives, Mapping) or set(archives) != set(locations)):
        _fail('STAGE_EXPLICIT_INPUT_SET_REQUIRED')
    try:
        lock = json.loads(lock_bytes, object_pairs_hook=_unique)
    except InputValidationError:
        raise
    except (ValueError, UnicodeError):
        _fail('STAGE_LOCK_JSON_INVALID')
    if (type(lock) is not dict or type(lock.get('lockfileVersion')) is not int or lock['lockfileVersion'] != 3 or
            type(lock.get('packages')) is not dict):
        _fail('STAGE_LOCK_SCHEMA_INVALID')
    files = []
    packages = []
    nodes = {}
    validated = {}
    unique_archives = {}
    total_archive_bytes = total_file_bytes = 0
    for location in sorted(locations):
        location_parts, install_name = _location(location)
        entry = lock['packages'].get(location)
        if (type(entry) is not dict or entry.get('link') or entry.get('inBundle') or
                not {'version', 'resolved', 'integrity'} <= set(entry) or
                any(type(entry[key]) is not str for key in ('version', 'resolved', 'integrity'))):
            _fail('STAGE_LOCK_ENTRY_INVALID')
        package_name = entry.get('name', install_name)
        if type(package_name) is not str or not PACKAGE.fullmatch(package_name):
            _fail('STAGE_PACKAGE_IDENTITY_INVALID')
        archive = archives[location]
        if type(archive) is not bytes or not 0 < len(archive) <= MAX_ARCHIVE_BYTES:
            _fail('STAGE_ARCHIVE_LIMIT')
        identity = (entry['resolved'], entry['integrity'])
        if not all(type(x) is str for x in identity):
            _fail('STAGE_LOCK_ENTRY_INVALID')
        previous = unique_archives.get(identity)
        if previous is not None and previous != archive:
            _fail('STAGE_ARCHIVE_IDENTITY_COLLISION')
        if previous is None:
            total_archive_bytes += len(archive)
            if total_archive_bytes > MAX_TOTAL_ARCHIVE_BYTES:
                _fail('STAGE_TOTAL_ARCHIVE_LIMIT')
            unique_archives[identity] = archive
        key = (identity, package_name, entry['version'], install_name)
        if key not in validated:
            allow_sqlite = package_name == 'expo-sqlite'
            compatible = attest_npm_members(
                archive, resolved_url=entry['resolved'], integrity=entry['integrity'],
                package_name=package_name, version=entry['version'], install_name=install_name,
                alias=f'npm:{package_name}@{entry["version"]}' if install_name != package_name else None,
                max_archive_bytes=MAX_ARCHIVE_BYTES, allow_expo_sqlite_namespace=allow_sqlite,
                allow_dot_segments=(package_name, entry['version']) in {
                    ('agent-base', '7.1.4'), ('https-proxy-agent', '7.0.6')},
                allow_types_root=package_name.startswith('@types/'),
                allow_known_identical_dot_duplicate=(package_name, entry['version']) in {
                    ('agent-base', '7.1.4'), ('https-proxy-agent', '7.0.6')},
            )
            attestation = compatible['attestation']
            members = [(item['path'], tuple(item['path'].split('/')), item['content'], item['rawPath'], item['rawPaths'])
                       for item in compatible['members']]
            validated[key] = (attestation, members, allow_sqlite, compatible['layout'], compatible['canonicalizedMemberCount'], compatible['deduplicatedMemberCount'])
        attestation, members, allow_sqlite, layout, normalized_count, duplicate_count = validated[key]
        packages.append({'location': location, 'package': package_name,
                         'installName': install_name, 'version': entry['version'],
                         'resolved': entry['resolved'], 'integrity': entry['integrity'],
                         'archiveSha256': attestation['sha256'], 'archiveBytes': len(archive),
                         'namespaceOptIn': allow_sqlite, 'archiveLayout': layout,
                         'canonicalizedMemberCount': normalized_count, 'deduplicatedMemberCount': duplicate_count})
        for relative, member_parts, content, raw_member_path, raw_member_paths in members:
            destination_parts = location_parts + member_parts
            _register(nodes, destination_parts)
            total_file_bytes += len(content)
            if len(files) >= MAX_FILES or total_file_bytes > MAX_TOTAL_FILE_BYTES:
                _fail('STAGE_PUBLISHED_CONTENT_LIMIT')
            files.append({'path': '/'.join(destination_parts), 'packageLocation': location,
                          'memberPath': relative, 'rawArchivePath': raw_member_path,
                          'rawArchivePaths': raw_member_paths, 'bytes': len(content),
                          'sha256': hashlib.sha256(content).hexdigest(),
                          'namespaceOptIn': allow_sqlite, '_content': content})
    if not files:
        _fail('STAGE_EMPTY_PLAN')
    files.sort(key=lambda item: item['path'])
    manifest = {'schemaVersion': 1, 'status': 'PARTIAL_PUBLIC_SOURCE_PLAN', 'appSha': APP_SHA,
                'lockSha256': FROZEN_LOCK_SHA256, 'packages': packages,
                'files': [{k: v for k, v in item.items() if k != '_content'} for item in files],
                'packageLocationCount': len(packages), 'uniqueArchiveCount': len(unique_archives),
                'uniqueArchiveBytes': total_archive_bytes, 'fileCount': len(files),
                'publishedBytes': total_file_bytes, 'runtimeClosureVerified': False,
                'executableEnvironmentVerified': False, 'AAB_READY': False}
    return manifest, files


def plan_npm_stage(lock_bytes, locations, archives):
    """Return a deterministic public plan only; read/write no filesystem paths.

    archives maps each explicitly selected lock location to immutable tgz bytes.
    All selected locations must be supplied and no extra location is accepted.
    Duplicated installation locations may share one validated archive. Aliases
    use the frozen lock entry's explicit name and pinned version, never a newly
    resolved range. The plan is partial even when every supplied package passes.
    """
    manifest, _ = _build_plan(lock_bytes, locations, archives)
    return {**manifest, 'planSha256': hashlib.sha256(_canonical(manifest)).hexdigest()}


def _check_directory(path):
    for ancestor in (*reversed(path.parents), path):
        info = _safe_stat(ancestor)
        if not stat.S_ISDIR(info.st_mode):
            _fail('STAGE_DIRECTORY_INVALID')


def _mkdir_parents(root, target_parent):
    relative = target_parent.relative_to(root)
    current = root
    for part in relative.parts:
        current /= part
        try:
            current.mkdir()
        except FileExistsError:
            pass
        _check_directory(current)


def _write_exclusive(root, target, content):
    _check_directory(root)
    _mkdir_parents(root, target.parent)
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, 'O_BINARY', 0) | getattr(os, 'O_NOFOLLOW', 0)
    with os.fdopen(os.open(target, flags, 0o600), 'wb') as output:
        before = os.fstat(output.fileno())
        if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1:
            _fail('STAGE_SINGLE_LINK_REQUIRED')
        output.write(content)
        output.flush()
        os.fsync(output.fileno())
        after = os.fstat(output.fileno())
        if (not stat.S_ISREG(after.st_mode) or after.st_nlink != 1 or
                (before.st_dev, before.st_ino) != (after.st_dev, after.st_ino) or
                after.st_size != len(content)):
            _fail('STAGE_OUTPUT_CHANGED')
    current = _safe_stat(target)
    if ((current.st_dev, current.st_ino, current.st_size, current.st_nlink) !=
            (after.st_dev, after.st_ino, after.st_size, 1)):
        _fail('STAGE_OUTPUT_CHANGED')


def _check_exact_tree(root, expected_files):
    expected_directories = {''}
    for name in expected_files:
        parts = name.split('/')
        expected_directories.update('/'.join(parts[:i]) for i in range(1, len(parts)))
    found_files, found_directories = set(), set()
    pending = [root]
    visited = 0
    while pending:
        directory = pending.pop()
        _check_directory(directory)
        found_directories.add(directory.relative_to(root).as_posix() if directory != root else '')
        with os.scandir(directory) as entries:
            for entry in entries:
                visited += 1
                if visited > MAX_FILES * 4:
                    _fail('STAGE_OUTPUT_ENTRY_LIMIT')
                path = Path(entry.path)
                relative = path.relative_to(root).as_posix()
                info = _safe_stat(path)
                if stat.S_ISDIR(info.st_mode):
                    if relative not in expected_directories:
                        _fail('STAGE_UNEXPECTED_OUTPUT')
                    pending.append(path)
                else:
                    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
                        _fail('STAGE_SINGLE_LINK_REQUIRED')
                    if relative not in expected_files:
                        _fail('STAGE_UNEXPECTED_OUTPUT')
                    found_files.add(relative)
    if found_files != expected_files or found_directories != expected_directories:
        _fail('STAGE_OUTPUT_SET_MISMATCH')


def prepare_npm_stage(destination, *, approved_parent, lock_bytes, locations,
                      archives, expected_plan_sha256):
    """Validate all inputs again, then create one exclusive fresh source root.

    No replacement, cleanup, install script, subprocess or network operation is
    performed. A partial root is preserved on failure. Source files are verified
    after writing; consumers must still validate the manifest and their own
    source/tool/environment bindings immediately before any future execution.
    """
    manifest, files = _build_plan(lock_bytes, locations, archives)
    digest = hashlib.sha256(_canonical(manifest)).hexdigest()
    if type(expected_plan_sha256) is not str or expected_plan_sha256 != digest:
        _fail('STAGE_PLAN_DIGEST_MISMATCH')
    root, parent = Path(destination), Path(approved_parent)
    if (not root.is_absolute() or not parent.is_absolute() or '..' in root.parts or
            '..' in parent.parts or root.parent != parent or parent == Path(parent.anchor) or
            not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{0,79}', root.name) or
            os.name == 'nt' and (root.drive.startswith('\\') or not re.fullmatch(r'[A-Za-z]:', root.drive))):
        _fail('STAGE_DESTINATION_BOUNDARY')
    created = False
    try:
        _check_directory(parent)
        parent_identity = (_safe_stat(parent).st_dev, _safe_stat(parent).st_ino)
        try:
            root.lstat()
        except FileNotFoundError:
            pass
        else:
            _fail('STAGE_DESTINATION_EXISTS')
        root.mkdir()
        created = True
        _check_directory(root)
        root_identity = (_safe_stat(root).st_dev, _safe_stat(root).st_ino)
        _write_exclusive(root, root / 'stage-claim.json', _canonical(
            {'schemaVersion': 1, 'status': 'INCOMPLETE_PRESERVE_ON_FAILURE',
             'appSha': APP_SHA, 'planSha256': digest}))
        for item in files:
            target = root.joinpath(*item['path'].split('/'))
            _write_exclusive(root, target, item['_content'])
        # A later write must not silently change an earlier file. Verify the
        # complete prepared payload once all writes have finished.
        for item in files:
            content = read_public_file(root / item['packageLocation'], item['memberPath'],
                                       max_bytes=max(1, item['bytes']),
                                       allow_expo_sqlite_namespace=item['namespaceOptIn'])
            if len(content) != item['bytes'] or hashlib.sha256(content).hexdigest() != item['sha256']:
                _fail('STAGE_FINAL_CONTENT_MISMATCH')
        expected_files = {item['path'] for item in files} | {'stage-claim.json'}
        _check_exact_tree(root, expected_files)
        _write_exclusive(root, root / 'stage-manifest.json', _canonical(manifest))
        result = {'schemaVersion': 1, 'status': 'PARTIAL_PUBLIC_SOURCE_STAGE', 'appSha': APP_SHA,
                  'lockSha256': FROZEN_LOCK_SHA256, 'planSha256': digest,
                  'fileCount': len(files), 'publishedBytes': manifest['publishedBytes'],
                  'createdNewRoot': True, 'runtimeClosureVerified': False,
                  'executableEnvironmentVerified': False, 'AAB_READY': False}
        _write_exclusive(root, root / 'stage-receipt.json', _canonical(result))
        _check_exact_tree(root, expected_files | {'stage-manifest.json', 'stage-receipt.json'})
        if ((_safe_stat(parent).st_dev, _safe_stat(parent).st_ino) != parent_identity or
                (_safe_stat(root).st_dev, _safe_stat(root).st_ino) != root_identity):
            _fail('STAGE_ROOT_CHANGED')
        return result
    except InputValidationError:
        raise
    except (OSError, ValueError, TypeError):
        _fail('STAGE_WRITE_FAILED_PARTIAL_PRESERVED' if created else 'STAGE_DESTINATION_REJECTED')
