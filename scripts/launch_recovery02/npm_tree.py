"""Compare a public npm archive's bytes with one explicitly approved install.

The caller supplies a lock entry already bound to the frozen source commit.
This module neither downloads nor installs nor executes package code. Matching
published files does not attest extra compiled outputs, dependencies, resolver
behavior, an executable environment, release closure, or AAB readiness. Run on a
quiescent tree; metadata checks are not an OS sandbox against concurrent attacks.
"""
from __future__ import annotations

import hashlib
import io
import math
import os
from pathlib import Path
import stat
import tarfile
import time
from collections.abc import Mapping

from scripts.aab88_public.inputs import (
    InputValidationError, attest_npm_archive, read_public_file,
    _relative, _register, _safe_stat, _signature,
)


def _fail(code):
    raise InputValidationError(code) from None


def attest_installed_npm(archive: bytes, *, package_name: str,
                        lock_entry: Mapping, package_root: str | Path,
                        max_archive_bytes: int = 64 * 1024**2,
                        max_unpacked_bytes: int = 256 * 1024**2,
                        max_members: int = 50000,
                        max_tree_entries: int = 100000,
                        max_tree_bytes: int = 512 * 1024**2,
                        max_seconds: float = 120) -> dict:
    """Attest archive members and enumerate untrusted extras by metadata only.

    The mapping must provide the exact ``version``, ``resolved`` and ``integrity``
    from the frozen npm lockfile; additional normal lock metadata is accepted.
    Links, private-path names, case aliases, unsupported entries and resource
    overflows fail closed. Error strings never contain paths or file contents.
    Only published regular files are opened. Extra names are never published;
    path digests identify metadata observations without exposing raw filenames.
    The cooperative deadline is not an OS-enforced per-read timeout.
    """
    if (not isinstance(lock_entry, Mapping) or
            not {'version', 'resolved', 'integrity'} <= set(lock_entry) or
            lock_entry.get('link') or lock_entry.get('inBundle')):
        _fail('LOCK_ENTRY_INVALID')
    if any(type(n) is not int or n < 1 for n in (max_tree_entries, max_tree_bytes)):
        _fail('TREE_LIMIT_INVALID')
    if (type(max_seconds) not in (int, float) or
            not math.isfinite(max_seconds) or max_seconds <= 0):
        _fail('TREE_LIMIT_INVALID')
    started = time.monotonic()

    def check_time():
        if time.monotonic() - started >= max_seconds:
            _fail('TREE_TIME_LIMIT')

    check_time()
    expo_sqlite_context = package_name == 'expo-sqlite'
    attestation = attest_npm_archive(
        archive, package_name=package_name, version=lock_entry['version'],
        resolved_url=lock_entry['resolved'], integrity=lock_entry['integrity'],
        max_archive_bytes=max_archive_bytes, max_unpacked_bytes=max_unpacked_bytes,
        max_members=max_members, allow_expo_sqlite_namespace=expo_sqlite_context,
    )
    check_time()
    expected = {}
    # The identical immutable bytes already passed bounded tar/SRI validation.
    with tarfile.open(fileobj=io.BytesIO(archive), mode='r:gz') as tar:
        for member in tar:
            check_time()
            if not member.isfile():
                continue
            relative = '/'.join(_relative(member.name, allow_expo_sqlite_namespace=expo_sqlite_context)[1:])
            with tar.extractfile(member) as stream:
                data = stream.read(member.size + 1)
            if len(data) != member.size:
                _fail('ARCHIVE_MEMBER_SIZE_INVALID')
            expected[relative] = {'path': relative, 'size_bytes': len(data),
                                  'sha256': hashlib.sha256(data).hexdigest()}
    root = Path(package_root)
    # This validates the absolute approved root and its entire ancestor chain
    # before metadata traversal, while also attesting the mandatory manifest.
    actual_manifest = read_public_file(root, 'package.json', max_bytes=1024**2)
    if (len(actual_manifest) != expected['package.json']['size_bytes'] or
            hashlib.sha256(actual_manifest).hexdigest() != expected['package.json']['sha256']):
        _fail('INSTALLED_MEMBER_MISMATCH')
    observed = {}
    extras = []
    directories = []
    nodes = {}
    pending = [root]
    entries = 0
    total_bytes = 0
    try:
        while pending:
            check_time()
            directory = pending.pop()
            before = _safe_stat(directory)
            if not stat.S_ISDIR(before.st_mode):
                _fail('TREE_DIRECTORY_INVALID')
            directories.append((directory, _signature(before)))
            with os.scandir(directory) as listing:
                for entry in listing:
                    check_time()
                    entries += 1
                    if entries > max_tree_entries:
                        _fail('TREE_ENTRY_LIMIT')
                    relative = Path(entry.path).relative_to(root).as_posix()
                    path = Path(entry.path)
                    info = _safe_stat(path)
                    is_directory = stat.S_ISDIR(info.st_mode)
                    parts = _relative(relative, directory=is_directory,
                                      allow_expo_sqlite_namespace=expo_sqlite_context)
                    _register(nodes, parts, is_directory)
                    if is_directory:
                        pending.append(path)
                        continue
                    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
                        _fail('REGULAR_SINGLE_LINK_REQUIRED')
                    total_bytes += info.st_size
                    if total_bytes > max_tree_bytes:
                        _fail('TREE_BYTE_LIMIT')
                    observed[relative] = (path, _signature(info))
                    if relative not in expected:
                        extras.append({'path_sha256': hashlib.sha256(relative.encode('utf-8')).hexdigest(),
                                       'size_bytes': info.st_size,
                                       'status': 'UNATTESTED'})
            if _signature(_safe_stat(directory)) != _signature(before):
                _fail('INPUT_CHANGED')
        if set(expected) - set(observed):
            _fail('INSTALLED_MEMBER_MISSING')
        for relative, record in expected.items():
            check_time()
            path, before = observed[relative]
            if _signature(_safe_stat(path)) != before:
                _fail('INPUT_CHANGED')
            content = read_public_file(root, relative,
                                       max_bytes=max(1, record['size_bytes']),
                                       allow_expo_sqlite_namespace=expo_sqlite_context)
            if (len(content) != record['size_bytes'] or
                    hashlib.sha256(content).hexdigest() != record['sha256']):
                _fail('INSTALLED_MEMBER_MISMATCH')
        # Detect a changed observed leaf even if it was an untrusted extra.
        for path, before in observed.values():
            check_time()
            if _signature(_safe_stat(path)) != before:
                _fail('INPUT_CHANGED')
        for directory, before in directories:
            check_time()
            if _signature(_safe_stat(directory)) != before:
                _fail('INPUT_CHANGED')
    except InputValidationError:
        raise
    except (OSError, ValueError, TypeError):
        _fail('INSTALLED_TREE_UNREADABLE')
    check_time()
    published = sorted(expected.values(), key=lambda item: item['path'])
    return {
        'status': 'PUBLIC_MEMBERS_MATCH_ONLY',
        'archive': attestation,
        'published_files': published,
        'published_file_count': len(published),
        'published_bytes': sum(item['size_bytes'] for item in published),
        'unattested_extras': sorted(extras, key=lambda item: item['path_sha256']),
        'unattested_extra_count': len(extras),
        'unattested_extra_bytes': sum(item['size_bytes'] for item in extras),
        'observed_entries': entries,
        'observed_tree_bytes': total_bytes,
        'executable_tree_verified': False,
        'release_closure_verified': False,
        'AAB_READY': False,
    }
