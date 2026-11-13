"""Checksum-pinned public tool ZIP extraction into an exclusive fresh child.

No installation, process execution, network, overwrite or cleanup. An archive
checksum is supplied from separately reviewed official provenance, not invented
from the archive by this helper. Partial output is preserved on failure.
"""
from pathlib import Path, PurePosixPath
import hashlib
import os
import re
import stat
import zipfile

class ToolStageError(ValueError):
    pass

def _fail(code):
    raise ToolStageError(code) from None

def _directory(path):
    for p in (path, *path.parents):
        s=p.lstat()
        if not stat.S_ISDIR(s.st_mode) or getattr(s,'st_file_attributes',0)&0x400 or p.is_symlink():
            _fail('TOOL_DIRECTORY_BOUNDARY')

def _name(value):
    if not isinstance(value,str) or not value or '\\' in value:
        _fail('TOOL_ARCHIVE_PATH')
    p=PurePosixPath(value)
    if not p.parts or p.is_absolute() or str(p)!=value or any(x in ('.','..') or x.endswith(('.', ' ')) or any(c in x for c in ':<>"|?*\0') or any(ord(c)<32 for c in x) or x.lower().split('.')[0] in {'con','prn','aux','nul',*('com'+str(n) for n in range(1,10)),*('lpt'+str(n) for n in range(1,10))} for x in p.parts):
        _fail('TOOL_ARCHIVE_PATH')
    return p

def stage_tool_zip(archive, destination, *, approved_parent, expected_sha256, strip_prefix=''):
    """Validate the entire archive first; then create one destination, once."""
    archive=Path(archive); destination=Path(destination); parent=Path(approved_parent)
    if not re.fullmatch('[a-f0-9]{64}',expected_sha256):_fail('TOOL_EXPECTED_HASH')
    if not destination.is_absolute() or not parent.is_absolute() or destination.parent!=parent or parent==Path(parent.anchor) or '..' in parent.parts or not re.fullmatch('[A-Za-z0-9][A-Za-z0-9._+-]{0,80}',destination.name):_fail('TOOL_DESTINATION')
    _directory(parent);_directory(archive.parent)
    if os.path.lexists(destination):_fail('TOOL_DESTINATION_EXISTS')
    a=archive.lstat()
    if not stat.S_ISREG(a.st_mode) or a.st_nlink!=1 or getattr(a,'st_file_attributes',0)&0x400:_fail('TOOL_ARCHIVE_FILE')
    if not 0<a.st_size<=1024**3:_fail('TOOL_ARCHIVE_SIZE')
    if strip_prefix:_name(strip_prefix)
    with archive.open('rb') as source:
        opened=os.fstat(source.fileno())
        if (a.st_dev,a.st_ino,a.st_size,a.st_nlink)!=(opened.st_dev,opened.st_ino,opened.st_size,opened.st_nlink):_fail('TOOL_ARCHIVE_CHANGED')
        digest=hashlib.file_digest(source,'sha256').hexdigest()
        if digest!=expected_sha256:_fail('TOOL_ARCHIVE_HASH')
        source.seek(0)
        with zipfile.ZipFile(source) as z:
            entries=[];seen=set();spellings={};types={};total=0
            for item in z.infolist():
                if item.orig_filename != item.filename:_fail('TOOL_ARCHIVE_PATH')
                raw=item.filename.rstrip('/') if item.is_dir() else item.filename
                _name(raw)
                mode=stat.S_IFMT(item.external_attr>>16)
                if mode not in (0,stat.S_IFREG,stat.S_IFDIR) or item.flag_bits&1 or item.compress_type not in (zipfile.ZIP_STORED,zipfile.ZIP_DEFLATED):_fail('TOOL_ARCHIVE_TYPE')
                if strip_prefix:
                    if raw==strip_prefix and item.is_dir():continue
                    if not raw.startswith(strip_prefix+'/'):_fail('TOOL_ARCHIVE_PREFIX')
                    name=raw[len(strip_prefix)+1:]
                else:name=raw
                _name(name)
                entry_type='dir' if item.is_dir() else 'file'
                if name.casefold() in types and types[name.casefold()]!=entry_type:_fail('TOOL_ARCHIVE_COLLISION')
                types[name.casefold()]=entry_type
                parts=name.split('/')
                for n in range(1,len(parts)+1):
                    spelling='/'.join(parts[:n]);folded_spelling=spelling.casefold()
                    if folded_spelling in spellings and spellings[folded_spelling]!=spelling:_fail('TOOL_ARCHIVE_COLLISION')
                    spellings[folded_spelling]=spelling
                if item.is_dir():continue
                folded=name.casefold()
                if folded in seen:_fail('TOOL_ARCHIVE_COLLISION')
                seen.add(folded);total+=item.file_size
                if not 0<=item.file_size<=512*1024**2 or total>4*1024**3 or len(seen)>50000:_fail('TOOL_EXTRACT_LIMIT')
                entries.append((item,name))
            if not entries:_fail('TOOL_ARCHIVE_EMPTY')
            # File/directory prefix collisions also fail before creation.
            for _,name in entries:
                if any('/'.join(name.split('/')[:i]).casefold() in seen for i in range(1,len(name.split('/')))):_fail('TOOL_ARCHIVE_COLLISION')
            destination.mkdir()
            records=[]
            for item,name in entries:
                target=destination.joinpath(*name.split('/'));target.parent.mkdir(parents=True,exist_ok=True);_directory(target.parent)
                h=hashlib.sha256();count=0
                with z.open(item) as inp,target.open('xb') as out:
                    while chunk:=inp.read(1024**2):
                        count+=len(chunk)
                        if count>item.file_size:_fail('TOOL_EXTRACT_SIZE')
                        out.write(chunk);h.update(chunk)
                s=target.lstat()
                if count!=item.file_size or s.st_size!=count or s.st_nlink!=1 or getattr(s,'st_file_attributes',0)&0x400:_fail('TOOL_OUTPUT_CHANGED')
                with target.open('rb') as check:
                    if hashlib.file_digest(check,'sha256').hexdigest()!=h.hexdigest():_fail('TOOL_OUTPUT_HASH')
                records.append({'path':name,'bytes':count,'sha256':h.hexdigest(),'archivePath':item.filename})
        end=os.fstat(source.fileno());now=archive.lstat()
        if (opened.st_dev,opened.st_ino,opened.st_size,opened.st_mtime_ns,opened.st_nlink)!=(end.st_dev,end.st_ino,end.st_size,end.st_mtime_ns,end.st_nlink) or (a.st_dev,a.st_ino,a.st_size,a.st_mtime_ns,a.st_nlink)!=(now.st_dev,now.st_ino,now.st_size,now.st_mtime_ns,now.st_nlink):_fail('TOOL_ARCHIVE_CHANGED')
    actual=set();actual_dirs={''};expected_dirs={''}
    for record in records:
        parts=record['path'].split('/')
        expected_dirs.update('/'.join(parts[:i]) for i in range(1,len(parts)))
    for folder,dirs,names in os.walk(destination,followlinks=False):
        _directory(Path(folder))
        for name in dirs:
            child=Path(folder)/name;_directory(child)
            actual_dirs.add(child.relative_to(destination).as_posix())
            if len(actual_dirs)>100000:_fail('TOOL_EXTRACT_LIMIT')
        for name in names:
            item=Path(folder)/name;state=item.lstat()
            if not stat.S_ISREG(state.st_mode) or state.st_nlink!=1 or getattr(state,'st_file_attributes',0)&0x400:_fail('TOOL_OUTPUT_CHANGED')
            actual.add(item.relative_to(destination).as_posix())
            if len(actual)>50000:_fail('TOOL_EXTRACT_LIMIT')
    if actual!={r['path'] for r in records} or actual_dirs!=expected_dirs:_fail('TOOL_OUTPUT_INVENTORY')
    for record in records:
        with (destination/record['path']).open('rb') as stream:
            if hashlib.file_digest(stream,'sha256').hexdigest()!=record['sha256']:_fail('TOOL_OUTPUT_HASH')
    return {'archiveSha256':digest,'fileCount':len(records),'bytes':total,'files':records,'executed':False}
