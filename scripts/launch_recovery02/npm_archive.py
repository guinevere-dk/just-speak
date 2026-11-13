"""Explicit npm layout compatibility after original archive SRI and identity.

Pure in-memory validation only. Default delegates to the existing strict input
validator. Opt-ins normalize literal interior '.' components and the exact
unscoped root used by legacy @types packages. '..', ambiguous roots, private
members, links, special files and canonical collisions remain forbidden.
Original bytes, original lock SRI and original SHA256 are always the trust
identity; canonical member mapping does not create a replacement archive.
"""
from __future__ import annotations

import base64
import gzip
import hashlib
import hmac
import io
import json
import tarfile

from scripts.aab88_public.inputs import (
    InputValidationError, attest_npm_archive, _PACKAGE, _VERSION,
    _relative, _register, _unique_json,
)


def _fail(code):
    raise InputValidationError(code) from None


def _parts(name, *, directory, allow_dot_segments):
    if type(name) is not str or not 0 < len(name) <= 1024:
        _fail('ARCHIVE_MEMBER_PATH_INVALID')
    if directory and name.endswith('/'):
        name = name[:-1]
    parts = name.split('/')
    if not parts or any(part in ('', '..') for part in parts) or parts[0] == '.':
        _fail('ARCHIVE_MEMBER_PATH_INVALID')
    if '.' in parts and not allow_dot_segments:
        _fail('ARCHIVE_MEMBER_PATH_INVALID')
    return tuple(part for part in parts if part != '.')


def attest_npm_members(data, *, resolved_url, integrity, package_name, version,
                       install_name=None, alias=None, allow_dot_segments=False,
                       allow_types_root=False, allow_expo_sqlite_namespace=False,
                       allow_known_identical_dot_duplicate=False,
                       max_archive_bytes=32 * 1024**2,
                       max_unpacked_bytes=256 * 1024**2, max_members=50000):
    """Return validated original member bytes and raw-to-canonical mapping.

    Opt-ins are caller-reviewed compatibility choices, not URL or identity
    exceptions. The caller must bind resolved_url/integrity/version to its
    frozen lock before using this API. No filesystem or package code is used.
    """
    flags = (allow_dot_segments, allow_types_root, allow_expo_sqlite_namespace,
             allow_known_identical_dot_duplicate)
    if any(type(flag) is not bool for flag in flags):
        _fail('PUBLIC_PACKAGE_CONTEXT_INVALID')
    if allow_types_root and (type(package_name) is not str or not package_name.startswith('@types/')):
        _fail('LEGACY_TYPES_CONTEXT_INVALID')
    if allow_known_identical_dot_duplicate and (
            not allow_dot_segments or (package_name, version) not in {
                ('agent-base', '7.1.4'), ('https-proxy-agent', '7.0.6')}):
        _fail('KNOWN_DUPLICATE_CONTEXT_INVALID')
    common = dict(resolved_url=resolved_url, integrity=integrity, package_name=package_name,
                  version=version, install_name=install_name, alias=alias,
                  max_archive_bytes=max_archive_bytes, max_unpacked_bytes=max_unpacked_bytes,
                  max_members=max_members, allow_expo_sqlite_namespace=allow_expo_sqlite_namespace)
    if not allow_dot_segments and not allow_types_root:
        attestation = attest_npm_archive(data, **common)
        members = []
        with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as archive:
            for member in archive:
                if not member.isfile():
                    continue
                parts = _relative(member.name, allow_expo_sqlite_namespace=allow_expo_sqlite_namespace)
                with archive.extractfile(member) as stream:
                    content = stream.read(member.size + 1)
                if len(content) != member.size:
                    _fail('ARCHIVE_MEMBER_SIZE_INVALID')
                members.append({'rawPath': member.name, 'rawPaths': [member.name],
                                'path': '/'.join(parts[1:]), 'content': content})
        return {'attestation': attestation, 'members': members,
                'layout': 'STANDARD_NPM_PACKAGE_ROOT', 'canonicalizedMemberCount': 0,
                'deduplicatedMemberCount': 0}

    # Validate ORIGINAL archive identity before interpreting a compatible root.
    if any(type(n) is not int or n < 1 for n in (max_archive_bytes, max_unpacked_bytes, max_members)):
        _fail('INPUT_LIMIT_INVALID')
    if type(data) is not bytes or not 0 < len(data) <= max_archive_bytes:
        _fail('ARCHIVE_SIZE_LIMIT')
    if (type(package_name) is not str or len(package_name) > 214 or not _PACKAGE.fullmatch(package_name) or
            type(version) is not str or not _VERSION.fullmatch(version)):
        _fail('PACKAGE_IDENTITY_INVALID')
    if allow_expo_sqlite_namespace and package_name != 'expo-sqlite':
        _fail('PUBLIC_PACKAGE_CONTEXT_INVALID')
    install_name = package_name if install_name is None else install_name
    if type(install_name) is not str or len(install_name) > 214 or not _PACKAGE.fullmatch(install_name):
        _fail('PACKAGE_ALIAS_INVALID')
    if (install_name != package_name and alias != f'npm:{package_name}@{version}' or
            install_name == package_name and alias is not None):
        _fail('PACKAGE_ALIAS_INVALID')
    expected_url = f'https://registry.npmjs.org/{package_name}/-/{package_name.rsplit("/", 1)[-1]}-{version}.tgz'
    if resolved_url != expected_url:
        _fail('NPM_REGISTRY_URL_INVALID')
    try:
        if type(integrity) is not str or len(integrity) != 95 or not integrity.startswith('sha512-'):
            _fail('NPM_INTEGRITY_INVALID')
        expected = base64.b64decode(integrity[7:], validate=True)
        if len(expected) != 64 or base64.b64encode(expected).decode() != integrity[7:]:
            _fail('NPM_INTEGRITY_INVALID')
    except (ValueError, TypeError):
        _fail('NPM_INTEGRITY_INVALID')
    if not hmac.compare_digest(expected, hashlib.sha512(data).digest()):
        _fail('NPM_INTEGRITY_MISMATCH')
    try:
        with gzip.GzipFile(fileobj=io.BytesIO(data)) as compressed:
            expanded = compressed.read(max_unpacked_bytes + 1)
        if len(expanded) > max_unpacked_bytes:
            _fail('ARCHIVE_EXPANSION_LIMIT')
        allowed_roots = {'package'}
        if allow_types_root:
            allowed_roots.add(package_name.split('/', 1)[1])
        preliminary = None
        manifest_root = None
        with tarfile.open(fileobj=io.BytesIO(expanded), mode='r:') as source:
            for count, member in enumerate(source, 1):
                if count > max_members:
                    _fail('ARCHIVE_MEMBER_LIMIT')
                parts = _parts(member.name, directory=member.isdir(), allow_dot_segments=allow_dot_segments)
                if len(parts) != 2 or parts[0] not in allowed_roots or parts[1] != 'package.json':
                    continue
                if (preliminary is not None or member.type not in (tarfile.REGTYPE, tarfile.AREGTYPE) or
                        member.sparse is not None or member.size > 1024**2 or
                        any(k.startswith('GNU.sparse') for k in member.pax_headers)):
                    _fail('PACKAGE_MANIFEST_INVALID')
                with source.extractfile(member) as stream:
                    preliminary = json.loads(stream.read().decode('utf8'), object_pairs_hook=_unique_json)
                manifest_root = parts[0]
        if (type(preliminary) is not dict or preliminary.get('name') != package_name or
                preliminary.get('version') != version):
            _fail('PACKAGE_IDENTITY_MISMATCH')
        nodes = {}
        members = []
        normalized_count = count = duplicate_count = 0
        by_path = {}
        with tarfile.open(fileobj=io.BytesIO(expanded), mode='r:') as source:
            for member in source:
                count += 1
                if count > max_members:
                    _fail('ARCHIVE_MEMBER_LIMIT')
                if (member.type not in (tarfile.REGTYPE, tarfile.AREGTYPE, tarfile.DIRTYPE) or
                        member.sparse is not None or any(k.startswith('GNU.sparse') for k in member.pax_headers)):
                    _fail('ARCHIVE_MEMBER_TYPE_FORBIDDEN')
                parts = _parts(member.name, directory=member.isdir(), allow_dot_segments=allow_dot_segments)
                if parts[0] != manifest_root or len(parts) == 1 and not member.isdir():
                    _fail('ARCHIVE_ROOT_INVALID')
                # A single canonical root allows the strict private-path rules
                # and collision detector to inspect the final staged namespace.
                canonical = ('package',) + parts[1:]
                _relative('/'.join(canonical), directory=member.isdir(),
                          allow_expo_sqlite_namespace=allow_expo_sqlite_namespace)
                if member.name.rstrip('/') != '/'.join(canonical):
                    normalized_count += 1
                content = None
                if member.isfile():
                    with source.extractfile(member) as stream:
                        content = stream.read(member.size + 1)
                    if len(content) != member.size:
                        _fail('ARCHIVE_MEMBER_SIZE_INVALID')
                previous = by_path.get(canonical)
                known_pair = {'package/./dist/index.js', 'package/dist/index.js'}
                if (previous is not None and allow_known_identical_dot_duplicate and
                        canonical == ('package', 'dist', 'index.js') and member.isfile() and
                        len(previous['rawPaths']) == 1 and
                        {previous['rawPaths'][0], member.name} == known_pair):
                    if content != previous['content']:
                        _fail('INPUT_PATH_COLLISION')
                    previous['rawPaths'].append(member.name)
                    duplicate_count += 1
                    continue
                # Every other duplicate, including case aliases, still reaches
                # the strict collision guard after canonicalization.
                _register(nodes, canonical, member.isdir())
                if member.isfile():
                    record = {'rawPath': member.name, 'rawPaths': [member.name],
                              'path': '/'.join(parts[1:]), 'content': content}
                    members.append(record)
                    by_path[canonical] = record
            if any(expanded[source.offset:]):
                _fail('ARCHIVE_TRAILING_DATA')
        attestation = {'status': 'ARCHIVE_ATTESTED_ONLY', 'package_name': package_name,
                       'version': version, 'install_name': install_name, 'resolved_url': resolved_url,
                       'integrity': integrity, 'sha256': hashlib.sha256(data).hexdigest(),
                       'size_bytes': len(data), 'members': count}
        return {'attestation': attestation, 'members': members,
                'layout': 'EXPLICIT_PUBLIC_NPM_CANONICALIZATION',
                'canonicalizedMemberCount': normalized_count,
                'deduplicatedMemberCount': duplicate_count}
    except InputValidationError:
        raise
    except (OSError, ValueError, TypeError, tarfile.TarError, EOFError, UnicodeError):
        _fail('NPM_ARCHIVE_INVALID')
