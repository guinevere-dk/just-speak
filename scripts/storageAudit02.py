"""Read-only, fixed-scope AVD and Gradle metadata audit. No emulator/build/deletion."""
import ctypes
from ctypes import wintypes
import datetime
import json
import os
from pathlib import Path
import stat

ROOT = Path(__file__).resolve().parent.parent
AVDS = [ROOT / p for p in [
    '.local-beta/ui-audit/avd/JustSpeakUiQa.avd',
    '.local-beta/ux07b/avd/JustSpeak07B.avd',
    '.local-beta/rc-audit/avd/JustSpeakRcFresh.avd',
    'artifacts/task-008-visual-9d97f826/fresh.avd',
    'artifacts/task-007-visual-311ee69f6a8b42a9a138cdfd98e2d571/fresh.avd',
]]
GRADLE = [Path('C:/opbuild') / p / 'gradle-home' for p in ['myopic-297568d6', 'myopic-e091cb37']]
OUTPUT = ROOT / 'coordination/reports/STORAGE-AUDIT-02-METADATA.json'
if OUTPUT.exists():
    raise RuntimeError('Refusing to overwrite report')
kernel = ctypes.WinDLL('kernel32', use_last_error=True)
compressed_size = kernel.GetCompressedFileSizeW
compressed_size.argtypes = [wintypes.LPCWSTR, ctypes.POINTER(wintypes.DWORD)]
compressed_size.restype = wintypes.DWORD
errors, skipped = [], []
started = datetime.datetime.now(datetime.timezone.utc).isoformat()

def allocation(p):
    high = wintypes.DWORD()
    ctypes.set_last_error(0)
    low = compressed_size('\\\\?\\' + str(p), ctypes.byref(high))
    error = ctypes.get_last_error()
    if low == 0xffffffff and error:
        errors.append({'path': str(p), 'allocationError': error})
        return None
    return (high.value << 32) | low

def inspect(base):
    files, dirs = [], []
    # Explicitly reject reparse points at every ancestor of a selected root.
    for ancestor in [base, *base.parents]:
        if ancestor.lstat().st_file_attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT:
            raise RuntimeError('Reparse root ancestor: ' + str(ancestor))
    def walk(folder):
        size = allocated = count = 0
        for p in folder.iterdir():
            try:
                s = p.lstat()
                if s.st_file_attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT:
                    skipped.append(str(p))
                    continue
                if stat.S_ISDIR(s.st_mode):
                    a, b, c = walk(p)
                    size += a
                    allocated += b
                    count += c
                elif stat.S_ISREG(s.st_mode):
                    used = allocation(p)
                    row = {'path': str(p), 'relative': str(p.relative_to(base)), 'bytes': s.st_size,
                           'allocatedBytes': used, 'mtimeNs': s.st_mtime_ns, 'nlink': s.st_nlink,
                           'sparse': bool(s.st_file_attributes & stat.FILE_ATTRIBUTE_SPARSE_FILE)}
                    files.append(row)
                    size += s.st_size
                    allocated += used or 0
                    count += 1
            except OSError as e:
                errors.append({'path': str(p), 'error': str(e)})
        dirs.append({'path': str(folder), 'relative': str(folder.relative_to(base)),
                     'bytes': size, 'allocatedBytes': allocated, 'files': count})
        return size, allocated, count
    size, used, count = walk(base)
    return {'path': str(base), 'bytes': size, 'allocatedBytes': used, 'files': count}, files, dirs

avds = []
for avd in AVDS:
    total, files, dirs = inspect(avd)
    config = {}
    config_file = avd / 'config.ini'
    for line in config_file.read_text(encoding='utf-8-sig').splitlines():
        if '=' in line:
            key, value = line.split('=', 1)
            if key in ['AvdId', 'avd.ini.displayname', 'abi.type', 'hw.cpu.arch', 'image.sysdir.1',
                       'tag.id', 'target', 'hw.ramSize', 'disk.dataPartition.size', 'fastboot.forceColdBoot',
                       'fastboot.forceFastBoot', 'fastboot.chosenSnapshotFile', 'snapshot.present']:
                config[key] = value
    public = {}
    for name in ['qemu-version.txt', 'quickbootChoice.ini', 'read-snapshot.txt']:
        p = avd / name
        if p.is_file() and p.stat().st_size < 4096:
            public[name] = p.read_text(encoding='utf-8', errors='replace')
    avds.append({**total, 'config': config, 'publicBootMetadata': public,
                 'inventory': sorted(files, key=lambda r: -r['bytes']), 'directories': dirs})

gradle = []
gradle_files = []
for cache in GRADLE:
    total, files, dirs = inspect(cache)
    gradle_files.append({r['relative']: r for r in files})
    gradle.append({**total, 'directories': [d for d in dirs if len(Path(d['relative']).parts) <= 4],
                   'largestFiles': sorted(files, key=lambda r: -r['bytes'])[:15],
                   'hardlinkFiles': sum(r['nlink'] > 1 for r in files)})
common = [r for k, r in gradle_files[0].items()
          if k in gradle_files[1] and r['bytes'] == gradle_files[1][k]['bytes']]
groups = {}
for row in common:
    key = '\\'.join(Path(row['relative']).parts[:2])
    bucket = groups.setdefault(key, {'files': 0, 'bytesPerCopy': 0})
    bucket['files'] += 1
    bucket['bytesPerCopy'] += row['bytes']
report = {'status': 'READ_ONLY_NO_DELETE', 'startedAt': started,
          'finishedAt': datetime.datetime.now(datetime.timezone.utc).isoformat(),
          'avds': avds, 'gradle': gradle,
          'relativePathAndSizeMatches': {'files': len(common), 'bytesPerCopy': sum(r['bytes'] for r in common),
                                         'groups': groups, 'contentEquality': 'NOT_HASHED_NOT_PROVEN'},
          'skippedReparse': skipped, 'errors': errors,
          'allocationMethod': 'GetCompressedFileSizeW; hardlinks not deduplicated; directory metadata excluded'}
with OUTPUT.open('x', encoding='utf-8') as stream:
    json.dump(report, stream, ensure_ascii=False, indent=2)
    stream.write('\n')
print(json.dumps({'output': str(OUTPUT), 'avds': [{k: a[k] for k in ['path', 'bytes', 'allocatedBytes', 'files']} for a in avds],
                  'gradle': [{k: a[k] for k in ['path', 'bytes', 'allocatedBytes', 'files']} for a in gradle],
                  'errors': len(errors), 'skipped': len(skipped)}))
