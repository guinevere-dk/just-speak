"""Trusted caller supplies a Windows root, never derive one from log text.

Snapshot checks are not an OS sandbox or protection from a hostile concurrent
writer. Integration requires the collector and readers to have stopped first.
"""
import hashlib
import os
from pathlib import Path
import re
import stat
from scripts.hosted_graph05.bindings import PUBLIC_SCRIPTS


class BindingError(ValueError):
    def __init__(self):
        super().__init__('PUBLIC_ROOT_REJECTED')


def require(ok):
    if not ok:
        raise BindingError()


def windows_root(value):
    require(type(value) is str and re.fullmatch(r'[A-Z]:\\[^\r\n]+', value) is not None)
    parts = value[3:].split('\\')
    require(all(p and p not in ('.', '..') and not p.endswith((' ', '.')) and
        not any(c in p for c in '/:*?"<>|\x00') and
        p.lower().split('.')[0] not in {'con', 'prn', 'aux', 'nul',
            *('com'+str(n) for n in range(1,10)), *('lpt'+str(n) for n in range(1,10))}
        for p in parts))
    return value


def checked(path, directory=False):
    for item in (*reversed(path.parents), path):
        info = item.lstat()
        require(not stat.S_ISLNK(info.st_mode) and not getattr(info, 'st_file_attributes', 0) & 0x400)
        if item != path or directory:
            require(stat.S_ISDIR(info.st_mode))
        else:
            require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1)
    return info


def identity(info):
    return info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns


def read_checked(path, limit):
    before = checked(path)
    require(before.st_size <= limit)
    with path.open('rb') as stream:
        require(identity(os.fstat(stream.fileno())) == identity(before))
        raw = stream.read(limit + 1)
        require(len(raw) == before.st_size and len(raw) <= limit)
        require(identity(os.fstat(stream.fileno())) == identity(before))
    require(identity(checked(path)) == identity(before))
    return raw


class PublicRoot:
    __slots__ = ('_paths',)

    def __init__(self, root, *, _verified=False):
        require(_verified)
        self._paths = {root + '\\' + p.replace('/', '\\'): p for p in PUBLIC_SCRIPTS}

    def __repr__(self):
        return '<VerifiedPublicRoot>'

    def relative(self, exact_path):
        return self._paths.get(exact_path)


def bind_public_root(root):
    """Check three actual frozen public inputs on Windows; fixed errors only."""
    try:
        require(os.name == 'nt')
        windows_root(root)
        checked(Path(root), directory=True)
        for relative, expected in PUBLIC_SCRIPTS.items():
            path = Path(root) / relative
            raw = read_checked(path, 128 * 1024)
            require(hashlib.sha256(raw).hexdigest() == expected['sha256'])
            require(len(raw.decode('utf-8', errors='strict').splitlines()) == expected['lines'])
        return PublicRoot(root, _verified=True)
    except Exception:
        raise BindingError() from None
