"""Exclusive small public-byte staging; no downloader, resolver or build code."""
import hashlib
import json
import os
from pathlib import Path
import stat
import time
from scripts.aab88_public.inputs import read_public_file
from .validator import APP,RUNNER,LOCK,require,Rejected


def check_directory(p):
    for q in (*reversed(p.parents),p):
        st=q.lstat()
        require(stat.S_ISDIR(st.st_mode) and not stat.S_ISLNK(st.st_mode) and not getattr(st,'st_file_attributes',0)&0x400)


def stage(root, sources, lock_bytes, trusted, deadline):
    """sources maps exact destination -> (approved public root, relative path).

    All source bytes must already match out-of-band trusted pins. No partial
    result is labeled REVIEWED; failed roots remain for review, never retried.
    """
    root=Path(root)
    try:
        require(root.is_absolute() and root.name=='u03-786c0b3' and str(root.parent)==r'C:\b')
        require(time.time()<deadline and hashlib.sha256(lock_bytes).hexdigest()==LOCK)
        check_directory(root.parent)
        require(set(trusted)==set(sources)|{'metadata/package-lock.json'})
        total=sum(x['size'] for x in trusted.values())
        require(0<total<=16*1024*1024) # narrowed initial phase, not the 10GiB permission
        root.mkdir(exist_ok=False)
        with (root/'claim.json').open('x',encoding='ascii') as f:
            json.dump({'task':'UNBLOCK-03','appSha':APP,'runnerSha':RUNNER,'partial':True},f)
        payload=root/'public';payload.mkdir()
        observations=[]
        for name,pin in trusted.items():
            require(time.time()<deadline)
            if name=='metadata/package-lock.json':raw=lock_bytes;before=None
            else:
                src_root,relative=sources[name];source=Path(src_root)/relative
                before=source.stat(follow_symlinks=False)
                raw=read_public_file(src_root,relative,max_bytes=pin['size'])
            require(len(raw)==pin['size'] and hashlib.sha256(raw).hexdigest()==pin['sha256'])
            # read_public_file independently checks path syntax, ancestors and
            # leaf link counts when validating the finished inventory.
            require(name in sources or name=='metadata/package-lock.json')
            require(not name.startswith('/') and '\\' not in name and ':' not in name and
                    all(x not in ('','.','..') for x in name.split('/')))
            target=payload/name;target.parent.mkdir(parents=True,exist_ok=True);check_directory(target.parent)
            with target.open('xb') as f:f.write(raw)
            copied=target.stat(follow_symlinks=False)
            require(copied.st_nlink==1 and read_public_file(payload,name,max_bytes=pin['size'])==raw)
            if before is not None:
                after=source.stat(follow_symlinks=False)
                require((before.st_dev,before.st_ino)!=(copied.st_dev,copied.st_ino))
                require((before.st_dev,before.st_ino,before.st_size,before.st_mtime_ns)==
                        (after.st_dev,after.st_ino,after.st_size,after.st_mtime_ns))
                require(read_public_file(src_root,relative,max_bytes=pin['size'])==raw)
            observations.append({'path':name,'size':len(raw),'sha256':pin['sha256'],
                                 'copyNlink':copied.st_nlink,'sourceUnchanged':True})
        for folder in ('node','gradle','tools','tmp','metro-cache','cmake-cache','logs'):
            (root/folder).mkdir();check_directory(root/folder)
        m={'schemaVersion':1,'kind':'PARTIAL_ATTESTED_PUBLIC_BYTES_ONLY','appSha':APP,
           'runnerSha':RUNNER,'lockSha256':LOCK,'platform':'windows-x64',
           'files':[{'path':name,**pin} for name,pin in trusted.items()]}
        raw=(json.dumps(m,sort_keys=True,indent=2)+'\n').encode('ascii')
        with (root/'partial-inventory.json').open('xb') as f:f.write(raw)
        with (root/'copy-observations.json').open('x',encoding='ascii') as f:json.dump(observations,f,indent=2)
        return raw
    except Exception:
        raise Rejected('PUBLIC_STAGE_STOP_PARTIAL_PRESERVED') from None
