"""Validate a public preparation artifact before importing its driver."""
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import stat
import zipfile


def extract_bundle(archive, destination, bundle_sha, manifest_sha):
    raw=archive.read_bytes()
    assert len(raw) <= 64*1024*1024 and hashlib.sha256(raw).hexdigest()==bundle_sha, 'BUNDLE_DIGEST'
    assert not destination.exists(), 'DESTINATION_EXISTS'
    with zipfile.ZipFile(archive) as z:
        infos=z.infolist()
        assert 2 < len(infos) <= 540 and len({x.filename.lower() for x in infos})==len(infos), 'ZIP_LIST'
        assert sum(x.file_size for x in infos) <= 64*1024*1024, 'ZIP_SIZE'
        for x in infos:
            p=PurePosixPath(x.filename)
            assert not x.is_dir() and not p.is_absolute() and str(p)==x.filename, 'ZIP_PATH'
            assert all(re.fullmatch(r'[A-Za-z0-9_.@+-]+',s) and s not in ('.','..') for s in p.parts), 'ZIP_PATH'
            assert stat.S_IFMT(x.external_attr>>16) in (0,stat.S_IFREG) and x.file_size<=8*1024*1024, 'ZIP_MODE'
        manifest=z.read('INPUTS.json')
        assert hashlib.sha256(manifest).hexdigest()==manifest_sha, 'MANIFEST_DIGEST'
        m=json.loads(manifest)
        assert m['schemaVersion']==1 and m['task']=='RELEASE-004-HOSTED-GRAPH-02', 'MANIFEST_SCHEMA'
        expected={'INPUTS.json':(len(manifest),manifest_sha),'probe.init.gradle':(None,m['probeSha256'])}
        for kind,prefix in [('files','source/'),('controlFiles','control/')]:
            for f in m[kind]:
                name=prefix+f['path']; assert name not in expected, 'MANIFEST_DUPLICATE'
                expected[name]=(f['bytes'],f['sha256'])
        assert set(expected)=={x.filename for x in infos}, 'UNLISTED_INPUT'
        checked={}
        for name,(size,sha) in expected.items():
            b=z.read(name)
            assert (size is None or len(b)==size) and hashlib.sha256(b).hexdigest()==sha, 'FILE_DIGEST'
            checked[name]=b
    destination.mkdir()
    for name,b in checked.items():
        path=destination/name
        path.parent.mkdir(parents=True,exist_ok=True)
        with path.open('xb') as f:f.write(b)
    return m
