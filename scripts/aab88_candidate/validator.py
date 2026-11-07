"""Independent physical inventory gate. A review string grants no trust."""
import hashlib
import base64
import json
from pathlib import Path
from scripts.aab88_public.inputs import read_public_file

APP = '0e632c59d775e072936044d5dce247ae74fb8cc2'
RUNNER = 'b48b187cc959e177dea71d8363c3daacdee7bfad'
LOCK = 'd9a7cb89994d393af1c22658a085881f1473d3aa5c35416b1813799d106fb9ce'


class Rejected(ValueError):
    def __init__(self, code='PUBLIC_CANDIDATE_REJECTED'):
        super().__init__(code)


def require(ok):
    if not ok:
        raise Rejected()


def unique(pairs):
    result = {}
    for k,v in pairs:
        require(k not in result)
        result[k] = v
    return result


def validate_inventory(root, raw, expected_sha256, trusted):
    """trusted is an OUT-OF-BAND reviewed map, never taken from raw manifest.

    Only this payload directory is inventoried. Parent/root links and hardlinked
    leaves are rejected by read_public_file. Sources must be quiescent.
    """
    try:
        require(type(raw) is bytes and len(raw) <= 4*1024*1024)
        require(hashlib.sha256(raw).hexdigest() == expected_sha256)
        m = json.loads(raw, object_pairs_hook=unique)
        require(type(m) is dict and set(m)=={'schemaVersion','kind','appSha','runnerSha','lockSha256','platform','files'})
        require(type(m['schemaVersion']) is int and m['schemaVersion']==1)
        require(m['kind']=='PARTIAL_ATTESTED_PUBLIC_BYTES_ONLY' and m['appSha']==APP and m['runnerSha']==RUNNER)
        require(m['lockSha256']==LOCK and m['platform']=='windows-x64')
        require(type(trusted) is dict and trusted and type(m['files']) is list and m['files'])
        names=set()
        for row in m['files']:
            require(type(row) is dict and set(row)=={'path','size','sha256','origin','integrity'})
            name=row['path'];require(type(name) is str and name in trusted and name not in names)
            names.add(name)
            require(type(row['size']) is int and not isinstance(row['size'],bool) and 0<row['size']<=64*1024*1024)
            require(row == {'path':name,**trusted[name]})
            require(type(row['origin']) is str and row['origin'].startswith(('https://registry.npmjs.org/','https://repo.maven.apache.org/maven2/','https://dl.google.com/dl/android/maven2/','git:'+APP+':')))
            require(type(row['integrity']) is str and row['integrity'])
            b=read_public_file(root,name,max_bytes=row['size'])
            require(len(b)==row['size'] and hashlib.sha256(b).hexdigest()==row['sha256'])
            if row['origin'].startswith('https://registry.npmjs.org/'):
                require(row['integrity'].startswith('sha512-'))
                sri=base64.b64decode(row['integrity'][7:],validate=True)
                require(len(sri)==64 and hashlib.sha512(b).digest()==sri)
                require(base64.b64encode(sri).decode('ascii')==row['integrity'][7:])
            if name=='metadata/package-lock.json':
                require(row['sha256']==LOCK and row['origin']=='git:'+APP+':package-lock.json')
        require(names==set(trusted))
        # Never follow links during enumeration; every listed leaf is then read
        # through the independent checked reader. Unexpected payload is rejected.
        found=set();stack=[Path(root)]
        while stack:
            p=stack.pop()
            for item in p.iterdir():
                info=item.lstat()
                require(not item.is_symlink() and not getattr(info,'st_file_attributes',0)&0x400)
                if item.is_dir():stack.append(item)
                else:found.add(item.relative_to(root).as_posix())
        require(found==names)
        return {'status':'PARTIAL_BYTES_VERIFIED','fileCount':len(names),
                'bytes':sum(r['size'] for r in m['files']), 'AAB_READY':False}
    except Exception:
        raise Rejected() from None
