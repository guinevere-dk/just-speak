"""Bounded first observations of the supplied fresh work cache only.

No cache lookup, subprocess, network, content publication, or trust promotion.
The caller owns fresh-work provenance and must stop writers before collection.
Path/descriptor identity checks detect changes; they are not OS-level isolation
against a concurrent hostile process replacing ancestor directories.
"""
from __future__ import annotations

import hashlib
import math
import os
from pathlib import Path
import re
import stat
import time


COORD = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_.+-]{0,255}\Z")
# Syntax-valid identifiers can still visibly resemble credentials. Reject
# obvious markers conservatively, without claiming that arbitrary alphanumeric
# secrets can be distinguished from public Maven coordinates or filenames.
CREDENTIAL_MARKER = re.compile(
    r"(?:^|[._+-])(?:gh[pousr]_[A-Za-z0-9_]+|github_pat_[A-Za-z0-9_]+|"
    r"glpat-[A-Za-z0-9_-]+|sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{16,}|"
    r"(?:token|password|passwd|secret|api[-_]?key|access[-_]?key)[._+-][A-Za-z0-9_+-]+)|"
    r"(?:AKIA|ASIA)[A-Z0-9]{16}", re.I)
CACHE_PATH = Path("gradle-home/caches/modules-2/files-2.1")


class _Rejected(Exception):
    def __init__(self, code, stage):
        self.code, self.stage = code, stage


def _linked(info):
    return (stat.S_ISLNK(info.st_mode) or
            bool(getattr(info, "st_file_attributes", 0) & 0x400) or
            (stat.S_ISREG(info.st_mode) and info.st_nlink != 1))


def _checked_path(path, *, directory=False):
    """lstat every ancestor from the filesystem anchor, without resolve()."""
    for ancestor in reversed(path.parents):
        info = ancestor.lstat()
        if _linked(info):
            raise _Rejected("CACHE_LINK", "PATH_VALIDATION")
        if not stat.S_ISDIR(info.st_mode):
            raise _Rejected("CACHE_PATH_TYPE", "PATH_VALIDATION")
    info = path.lstat()
    if _linked(info):
        raise _Rejected("CACHE_LINK", "PATH_VALIDATION")
    if directory and not stat.S_ISDIR(info.st_mode):
        raise _Rejected("CACHE_PATH_TYPE", "PATH_VALIDATION")
    return info


def _identity(info):
    return (info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns)


def collect_cache_inventory(work, *, max_files=10000, max_bytes=2 * 1024**3,
                            max_entries=100000, max_seconds=30):
    """Return partial safe evidence and aggregated fixed errors, never raw paths.

    processedFileCount counts regular file candidates before schema validation;
    rejectedEntryCount counts rejected entries or interrupted directory scans.
    visitedEntryCount counts bounded scandir entries, including directories.
    observedBytesRead includes unsuccessful hash attempts; totalBytes includes
    only accepted artifacts. Errors aggregate by (code, stage) in first-seen
    order, so error output cannot grow with attacker-controlled filenames.
    """
    result = {"schemaVersion": 1, "provenance": "FIRST_OBSERVATION_UNVERIFIED",
              "trusted": False, "artifacts": [], "totalBytes": None,
              "AAB_READY": False, "publicClosurePass": False,
              "status": "NOT_OBSERVED", "cacheRootObserved": None,
              "cacheInventoryComplete": None, "partialCollection": False,
              "processedFileCount": 0, "rejectedEntryCount": 0,
              "visitedEntryCount": 0, "observedBytesRead": 0, "errors": []}
    errors = {}
    stopped = False

    def reject(code, stage):
        result["rejectedEntryCount"] += 1
        key = (code, stage)
        if key not in errors:
            errors[key] = {"errorCode": code, "stage": stage, "count": 0}
            result["errors"].append(errors[key])
        errors[key]["count"] += 1

    def finish():
        if result["errors"]:
            result["cacheInventoryComplete"] = False
            result["partialCollection"] = bool(result["artifacts"])
            result["status"] = "PARTIAL" if result["partialCollection"] else "REJECTED"
        elif result["cacheRootObserved"]:
            result["cacheInventoryComplete"] = True
            result["status"] = "COMPLETE"
        return result

    if (any(type(value) is not int or value < 0 for value in (max_files, max_bytes, max_entries)) or
            type(max_seconds) not in (int, float) or not math.isfinite(max_seconds) or max_seconds < 0):
        reject("CACHE_INVALID_LIMIT", "PREFLIGHT")
        return finish()
    start = time.monotonic()

    def check_time():
        if time.monotonic() - start >= max_seconds:
            raise _Rejected("CACHE_TIME_LIMIT", "LIMIT")

    try:
        work = Path(work)
        if not work.is_absolute() or ".." in work.parts:
            raise _Rejected("CACHE_WORK_PATH", "PREFLIGHT")
        base = work / CACHE_PATH
        _checked_path(base, directory=True)
    except FileNotFoundError:
        result["cacheRootObserved"] = False
        return finish()
    except _Rejected as error:
        reject(error.code, error.stage)
        return finish()
    except (OSError, ValueError, TypeError):
        reject("CACHE_ROOT_READ_FAILED", "PREFLIGHT")
        return finish()
    result["cacheRootObserved"] = True
    result["totalBytes"] = 0

    def observe(path, parts, info):
        nonlocal stopped
        result["processedFileCount"] += 1
        if result["processedFileCount"] > max_files:
            stopped = True
            raise _Rejected("CACHE_FILE_COUNT_LIMIT", "LIMIT")
        if len(parts) != 5:
            raise _Rejected("CACHE_PATH_DEPTH", "PATH_VALIDATION")
        if not COORD.fullmatch(parts[4]):
            raise _Rejected("CACHE_ARTIFACT_NAME", "PATH_VALIDATION")
        if any(CREDENTIAL_MARKER.search(value) for value in (*parts[:3], parts[4])):
            raise _Rejected("CACHE_PUBLIC_TOKEN_REJECTED", "PATH_VALIDATION")
        if info.st_size > max_bytes - result["observedBytesRead"]:
            stopped = True
            raise _Rejected("CACHE_BYTE_LIMIT", "LIMIT")
        try:
            hasher = hashlib.sha256()
        except Exception:
            raise _Rejected("CACHE_HASH_FAILED", "HASH") from None
        before = _checked_path(path)
        if _identity(info) != _identity(before):
            raise _Rejected("CACHE_ENTRY_CHANGED", "READ")
        flags = os.O_RDONLY | getattr(os, "O_BINARY", 0) | getattr(os, "O_NOFOLLOW", 0)
        try:
            with os.fdopen(os.open(path, flags), "rb") as stream:
                opened = os.fstat(stream.fileno())
                if _linked(opened):
                    raise _Rejected("CACHE_LINK", "PATH_VALIDATION")
                if not stat.S_ISREG(opened.st_mode) or _identity(opened) != _identity(before):
                    raise _Rejected("CACHE_ENTRY_CHANGED", "READ")
                read_size = 0
                # Read only the declared size; detect growth with post-read stat,
                # without spending an extra byte beyond the caller's budget.
                while read_size < before.st_size:
                    check_time()
                    chunk = stream.read(min(1024 * 1024, before.st_size - read_size))
                    if not chunk:
                        raise _Rejected("CACHE_ENTRY_CHANGED", "READ")
                    read_size += len(chunk)
                    result["observedBytesRead"] += len(chunk)
                    try:
                        hasher.update(chunk)
                    except Exception:
                        raise _Rejected("CACHE_HASH_FAILED", "HASH") from None
                if (_identity(os.fstat(stream.fileno())) != _identity(before) or
                        _identity(_checked_path(path)) != _identity(before)):
                    raise _Rejected("CACHE_ENTRY_CHANGED", "READ")
        except FileNotFoundError:
            raise _Rejected("CACHE_ENTRY_INTERRUPTED", "READ") from None
        except OSError:
            raise _Rejected("CACHE_READ_FAILED", "READ") from None
        try:
            digest = hasher.hexdigest()
            if not isinstance(digest, str) or not re.fullmatch(r"[0-9a-f]{64}", digest):
                raise ValueError()
        except Exception:
            raise _Rejected("CACHE_HASH_FAILED", "HASH") from None
        result["artifacts"].append({"group": parts[0], "module": parts[1], "version": parts[2],
                                    "name": parts[4], "size": read_size, "sha256": digest})
        result["totalBytes"] += read_size

    def visit(directory, parts):
        nonlocal stopped
        if stopped:
            return
        _checked_path(directory, directory=True)
        entries = []
        # Keep bounded entries already yielded even if scanning later fails.
        try:
            with os.scandir(directory) as scan:
                for entry in scan:
                    check_time()
                    if result["visitedEntryCount"] >= max_entries:
                        reject("CACHE_ENTRY_COUNT_LIMIT", "LIMIT")
                        stopped = True
                        break
                    result["visitedEntryCount"] += 1
                    entries.append(entry.name)
        except OSError:
            reject("CACHE_TRAVERSAL_FAILED", "TRAVERSAL")
        # Source order is lexical depth-first; no error output contains names.
        for name in sorted(entries):
            path = directory / name
            child_parts = (*parts, name)
            try:
                check_time()
                info = _checked_path(path)
                if stat.S_ISREG(info.st_mode):
                    observe(path, child_parts, info)
                elif stat.S_ISDIR(info.st_mode):
                    depth = len(child_parts)
                    if depth > 4:
                        raise _Rejected("CACHE_PATH_DEPTH", "PATH_VALIDATION")
                    if depth <= 3 and not COORD.fullmatch(name):
                        raise _Rejected("CACHE_COORDINATE", "PATH_VALIDATION")
                    if depth <= 3 and CREDENTIAL_MARKER.search(name):
                        raise _Rejected("CACHE_PUBLIC_TOKEN_REJECTED", "PATH_VALIDATION")
                    if depth == 4 and not re.fullmatch(r"(?:[0-9a-f]{40}|[0-9a-f]{64})", name):
                        raise _Rejected("CACHE_HASH_DIRECTORY", "PATH_VALIDATION")
                    visit(path, child_parts)
                else:
                    raise _Rejected("CACHE_PATH_TYPE", "PATH_VALIDATION")
            except FileNotFoundError:
                reject("CACHE_ENTRY_INTERRUPTED", "PATH_VALIDATION")
            except _Rejected as error:
                reject(error.code, error.stage)
                if error.stage == "LIMIT":
                    stopped = True
            except OSError:
                reject("CACHE_ENTRY_READ_FAILED", "PATH_VALIDATION")
            if stopped:
                break

    try:
        visit(base, ())
    except _Rejected as error:
        reject(error.code, error.stage)
    except OSError:
        reject("CACHE_TRAVERSAL_FAILED", "TRAVERSAL")
    except Exception:
        # Preserve prior evidence even for an unforeseen platform failure.
        reject("CACHE_COLLECTION_FAILED", "COLLECTION")
    return finish()
