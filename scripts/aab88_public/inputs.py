"""Read-only, explicit-path public input checks. Never scans, downloads or extracts.

These helpers attest individual inputs, not dependency closure or build readiness.
Callers must supply approved roots and a reviewed finite inventory. Use on a
quiescent filesystem: metadata checks detect changes but do not lock all parent
directories against a hostile concurrent rename on every supported platform.
"""
from __future__ import annotations

import base64
import binascii
import gzip
import hashlib
import hmac
import io
import json
import os
from pathlib import Path
import re
import stat
import tarfile
from typing import Mapping, Sequence


class InputValidationError(ValueError):
    """Safe fixed error codes; never echo URL credentials or file contents."""


_PRIVATE_NAMES = {'.env', '.npmrc', '.netrc', '.git', '.aws', '.ssh', 'credentials',
                  'credentials.json', 'secrets.json', 'google-services.json',
                  'googleservice-info.plist', 'service-account.json', 'firebase-adminsdk.json'}
_PRIVATE_SUFFIXES = {'.key', '.pem', '.p12', '.pfx', '.jks', '.keystore', '.dpapi',
                     '.db', '.sqlite', '.sqlite3', '.m4a', '.mp3', '.wav', '.aac', '.ogg'}
_DEVICE = re.compile(r'^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)', re.I)
_PACKAGE = re.compile(r'(?:@[a-z0-9][a-z0-9._-]*/)?[a-z0-9][a-z0-9._-]*\Z')
_EXPO_SQLITE_NAMESPACE = ('local-maven-repo', 'host', 'exp', 'exponent', 'expo.modules.sqlite')
_VERSION = re.compile(r'[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?\Z')


def _fail(code: str):
    raise InputValidationError(code) from None


def _relative(value: str, *, directory: bool = False,
              allow_expo_sqlite_namespace: bool = False) -> tuple[str, ...]:
    if not isinstance(value, str) or not value or len(value) > 1024 or not value.isascii():
        _fail('INPUT_PATH_INVALID')
    if any(ord(c) < 32 or ord(c) == 127 for c in value) or any(c in value for c in '\\:%?#*"<>|'):
        _fail('INPUT_PATH_INVALID')
    parts = tuple(value.split('/'))
    for index, part in enumerate(parts):
        lower = part.lower()
        if not part or part in ('.', '..') or part.endswith(('.', ' ')) or _DEVICE.match(part):
            _fail('INPUT_PATH_INVALID')
        public_namespace_directory = (
            allow_expo_sqlite_namespace and (index < len(parts) - 1 or directory) and
            parts[:index + 1] in (_EXPO_SQLITE_NAMESPACE, ('package',) + _EXPO_SQLITE_NAMESPACE)
        )
        if (lower in _PRIVATE_NAMES or lower.startswith('.env.') or
                Path(lower).suffix in _PRIVATE_SUFFIXES and not public_namespace_directory):
            _fail('PRIVATE_INPUT_FORBIDDEN')
    return parts


def _safe_stat(path: Path):
    info = os.lstat(path)
    if getattr(info, 'st_file_attributes', 0) & 0x400 or stat.S_ISLNK(info.st_mode):
        _fail('LINK_INPUT_FORBIDDEN')
    return info


def _signature(info):
    return info.st_dev, info.st_ino, info.st_mode, info.st_size, info.st_mtime_ns, info.st_nlink


def _descriptor_identity(info):
    # Windows lstat derives executable bits from suffixes such as .bat while
    # fstat reports handle permissions differently. Compare stable identity and
    # file TYPE across APIs; still compare full modes within each API below.
    return (info.st_dev, info.st_ino, stat.S_IFMT(info.st_mode), info.st_size,
            info.st_mtime_ns, info.st_nlink)


def read_public_file(root: str | Path, relative_path: str, *, max_bytes: int = 64 * 1024 * 1024,
                     allow_expo_sqlite_namespace: bool = False) -> bytes:
    """Read one bounded regular file below an explicitly approved absolute root.

    Reject links/reparse points in every parent component and hardlinked leaves.
    O_NOFOLLOW is used where available; fstat and post-read identity checks also
    reject changed leaves. No glob, directory enumeration, or fallback occurs.
    The opt-in Expo namespace permits only its exact public Maven DIRECTORY,
    never a .sqlite leaf. Callers enable it only after package SRI/identity checks.
    """
    if type(allow_expo_sqlite_namespace) is not bool:
        _fail('PUBLIC_PACKAGE_CONTEXT_INVALID')
    parts = _relative(relative_path, allow_expo_sqlite_namespace=allow_expo_sqlite_namespace)
    if not isinstance(max_bytes, int) or isinstance(max_bytes, bool) or max_bytes < 1:
        _fail('INPUT_LIMIT_INVALID')
    root = Path(root)
    if not root.is_absolute() or '..' in root.parts or root == Path(root.anchor):
        _fail('APPROVED_ROOT_INVALID')
    _relative('/'.join(root.parts[1:]))
    # On Windows, exclude UNC/device roots even if a caller lists one.
    if os.name == 'nt' and (root.drive.startswith('\\') or not re.fullmatch(r'[A-Za-z]:', root.drive)):
        _fail('APPROVED_ROOT_INVALID')
    target = root.joinpath(*parts)
    chain = list(reversed(target.parents))
    directory_ids = []
    try:
        for directory in chain:
            info = _safe_stat(directory)
            if not stat.S_ISDIR(info.st_mode):
                _fail('INPUT_PARENT_INVALID')
            directory_ids.append((directory, info.st_dev, info.st_ino))
        before = _safe_stat(target)
        if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1:
            _fail('REGULAR_SINGLE_LINK_REQUIRED')
        if before.st_size > max_bytes:
            _fail('INPUT_SIZE_LIMIT')
        flags = os.O_RDONLY | getattr(os, 'O_BINARY', 0) | getattr(os, 'O_NOFOLLOW', 0)
        with os.fdopen(os.open(target, flags), 'rb') as file:
            opened = os.fstat(file.fileno())
            if _descriptor_identity(opened) != _descriptor_identity(before) or opened.st_nlink != 1:
                _fail('INPUT_CHANGED')
            result = file.read(max_bytes + 1)
            if len(result) > max_bytes or len(result) != opened.st_size:
                _fail('INPUT_SIZE_LIMIT')
            if _signature(os.fstat(file.fileno())) != _signature(opened):
                _fail('INPUT_CHANGED')
        if _signature(_safe_stat(target)) != _signature(before):
            _fail('INPUT_CHANGED')
        for directory, device, inode in directory_ids:
            current = _safe_stat(directory)
            if (current.st_dev, current.st_ino) != (device, inode):
                _fail('INPUT_CHANGED')
        return result
    except InputValidationError:
        raise
    except (OSError, ValueError):
        _fail('PUBLIC_INPUT_UNREADABLE')


def _register(nodes: dict, parts: tuple[str, ...], directory: bool = False):
    for index in range(1, len(parts) + 1):
        prefix = parts[:index]
        key = tuple(p.casefold() for p in prefix)
        kind = 'directory' if index < len(parts) or directory else 'file'
        explicit = index == len(parts)
        old = nodes.get(key)
        if old:
            if old['path'] != prefix or old['kind'] != kind or explicit and old['explicit']:
                _fail('INPUT_PATH_COLLISION')
            old['explicit'] = old['explicit'] or explicit
        else:
            nodes[key] = {'path': prefix, 'kind': kind, 'explicit': explicit}


def plan_public_inputs(approved_roots: Mapping[str, str | Path], inventory: Sequence[Mapping[str, str]]) -> dict:
    """Validate explicit source-to-relative-destination mappings; return a plan only.

    Each entry has root (approved-root key), source and destination; optional
    sha256 pins source content. No destination filesystem is opened or changed.
    """
    if not isinstance(approved_roots, Mapping) or not approved_roots or not isinstance(inventory, (list, tuple)) or not 1 <= len(inventory) <= 10000:
        _fail('INVENTORY_INVALID')
    nodes, normalized = {}, []
    for entry in inventory:
        if not isinstance(entry, Mapping) or set(entry) - {'root', 'source', 'destination', 'sha256'} or not {'root', 'source', 'destination'} <= set(entry):
            _fail('INVENTORY_INVALID')
        key = entry['root']
        if not isinstance(key, str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,80}', key) or key not in approved_roots:
            _fail('APPROVED_ROOT_REQUIRED')
        _relative(entry['source'])
        _register(nodes, _relative(entry['destination']))
        expected = entry.get('sha256')
        if expected is not None and (not isinstance(expected, str) or not re.fullmatch(r'[0-9a-f]{64}', expected)):
            _fail('INPUT_DIGEST_INVALID')
        normalized.append(entry)
    files = []
    for entry in normalized:
        data = read_public_file(approved_roots[entry['root']], entry['source'])
        digest = hashlib.sha256(data).hexdigest()
        if entry.get('sha256') is not None and not hmac.compare_digest(digest, entry['sha256']):
            _fail('INPUT_DIGEST_MISMATCH')
        files.append({**entry, 'sha256': digest, 'size_bytes': len(data)})
    return {'status': 'PLAN_ONLY', 'files': files}


def _unique_json(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            _fail('PACKAGE_MANIFEST_INVALID')
        result[key] = value
    return result


def attest_npm_archive(data: bytes, *, resolved_url: str, integrity: str, package_name: str, version: str,
                       install_name: str | None = None, alias: str | None = None,
                       max_archive_bytes: int = 64 * 1024 * 1024,
                       max_unpacked_bytes: int = 256 * 1024 * 1024, max_members: int = 50000,
                       allow_expo_sqlite_namespace: bool = False) -> dict:
    """Attest bytes against explicit lock evidence, without network or extraction.

    Alias installs require the exact lock spec ``npm:target@version``. The archive
    manifest must name the target, not the alias. SRI must be one canonical SHA512.
    Bounds include tar headers/padding, not just file sizes. Lifecycle scripts may
    exist in package.json but are never invoked or interpreted.
    """
    if any(not isinstance(n, int) or isinstance(n, bool) or n < 1 for n in (max_archive_bytes, max_unpacked_bytes, max_members)):
        _fail('INPUT_LIMIT_INVALID')
    if not isinstance(data, bytes) or len(data) > max_archive_bytes:
        _fail('ARCHIVE_SIZE_LIMIT')
    if not isinstance(package_name, str) or len(package_name) > 214 or not _PACKAGE.fullmatch(package_name) or not isinstance(version, str) or not _VERSION.fullmatch(version):
        _fail('PACKAGE_IDENTITY_INVALID')
    if (type(allow_expo_sqlite_namespace) is not bool or
            allow_expo_sqlite_namespace and package_name != 'expo-sqlite'):
        _fail('PUBLIC_PACKAGE_CONTEXT_INVALID')
    install_name = package_name if install_name is None else install_name
    if not isinstance(install_name, str) or len(install_name) > 214 or not _PACKAGE.fullmatch(install_name):
        _fail('PACKAGE_ALIAS_INVALID')
    if install_name != package_name:
        if alias != f'npm:{package_name}@{version}':
            _fail('PACKAGE_ALIAS_INVALID')
    elif alias is not None:
        _fail('PACKAGE_ALIAS_INVALID')
    expected_url = f'https://registry.npmjs.org/{package_name}/-/{package_name.rsplit("/", 1)[-1]}-{version}.tgz'
    if not isinstance(resolved_url, str) or resolved_url != expected_url:
        _fail('NPM_REGISTRY_URL_INVALID')
    if not isinstance(integrity, str) or not re.fullmatch(r'sha512-[A-Za-z0-9+/]{86}==', integrity):
        _fail('NPM_INTEGRITY_INVALID')
    try:
        expected = base64.b64decode(integrity[7:], validate=True)
    except (ValueError, binascii.Error):
        _fail('NPM_INTEGRITY_INVALID')
    if base64.b64encode(expected).decode() != integrity[7:] or not hmac.compare_digest(expected, hashlib.sha512(data).digest()):
        _fail('NPM_INTEGRITY_MISMATCH')
    try:
        with gzip.GzipFile(fileobj=io.BytesIO(data)) as compressed:
            expanded = compressed.read(max_unpacked_bytes + 1)
        if len(expanded) > max_unpacked_bytes:
            _fail('ARCHIVE_EXPANSION_LIMIT')
        if allow_expo_sqlite_namespace:
            # SRI has already passed. Establish the package's actual manifest
            # identity before interpreting its one public .sqlite directory.
            preliminary_manifest = None
            with tarfile.open(fileobj=io.BytesIO(expanded), mode='r:') as package_tar:
                for index, candidate in enumerate(package_tar, 1):
                    if index > max_members:
                        _fail('ARCHIVE_MEMBER_LIMIT')
                    if candidate.name != 'package/package.json':
                        continue
                    if (preliminary_manifest is not None or
                            candidate.type not in (tarfile.REGTYPE, tarfile.AREGTYPE) or
                            candidate.sparse is not None or
                            any(k.startswith('GNU.sparse') for k in candidate.pax_headers) or
                            candidate.size > 1024 * 1024):
                        _fail('PACKAGE_MANIFEST_INVALID')
                    with package_tar.extractfile(candidate) as package_file:
                        preliminary_manifest = json.loads(package_file.read().decode('utf-8'),
                                                          object_pairs_hook=_unique_json)
            if (not isinstance(preliminary_manifest, dict) or
                    preliminary_manifest.get('name') != 'expo-sqlite' or
                    preliminary_manifest.get('version') != version):
                _fail('PACKAGE_IDENTITY_MISMATCH')
        nodes, manifest, count = {}, None, 0
        with tarfile.open(fileobj=io.BytesIO(expanded), mode='r:') as tar:
            for item in tar:
                count += 1
                if count > max_members:
                    _fail('ARCHIVE_MEMBER_LIMIT')
                if item.type not in (tarfile.REGTYPE, tarfile.AREGTYPE, tarfile.DIRTYPE) or item.sparse is not None or any(k.startswith('GNU.sparse') for k in item.pax_headers):
                    _fail('ARCHIVE_MEMBER_TYPE_FORBIDDEN')
                name = item.name[:-1] if item.isdir() and item.name.endswith('/') else item.name
                parts = _relative(name, directory=item.isdir(),
                                  allow_expo_sqlite_namespace=allow_expo_sqlite_namespace)
                if parts[0] != 'package' or len(parts) == 1 and not item.isdir():
                    _fail('ARCHIVE_ROOT_INVALID')
                _register(nodes, parts, item.isdir())
                if name == 'package/package.json':
                    if not item.isfile() or item.size > 1024 * 1024:
                        _fail('PACKAGE_MANIFEST_INVALID')
                    file = tar.extractfile(item)  # Reads bytes in memory, never writes a path.
                    if file is None:
                        _fail('PACKAGE_MANIFEST_INVALID')
                    with file:
                        manifest = json.loads(file.read().decode('utf-8'), object_pairs_hook=_unique_json)
            if any(expanded[tar.offset:]):
                _fail('ARCHIVE_TRAILING_DATA')
        if not isinstance(manifest, dict) or manifest.get('name') != package_name or manifest.get('version') != version:
            _fail('PACKAGE_IDENTITY_MISMATCH')
    except InputValidationError:
        raise
    except (OSError, EOFError, ValueError, tarfile.TarError, UnicodeError):
        _fail('NPM_ARCHIVE_INVALID')
    return {'status': 'ARCHIVE_ATTESTED_ONLY', 'package_name': package_name, 'version': version,
            'install_name': install_name, 'resolved_url': resolved_url, 'integrity': integrity,
            'sha256': hashlib.sha256(data).hexdigest(), 'size_bytes': len(data), 'members': count}
