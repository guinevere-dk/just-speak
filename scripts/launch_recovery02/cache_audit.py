"""Offline lock-bound npm cache audit: no install, network or cache mutation."""
import base64
import hashlib
import json
import re
import time
import os
import stat
from pathlib import Path
from scripts.aab88_public.inputs import InputValidationError, attest_npm_archive, read_public_file, _relative, _safe_stat

LOCK_SHA = 'd9a7cb89994d393af1c22658a085881f1473d3aa5c35416b1813799d106fb9ce'

def audit_archive_cache(lock_bytes, cache_root, *, expected_lock_sha=LOCK_SHA,
                        max_archives=1000, max_seconds=120):
    if (not isinstance(lock_bytes, bytes) or len(lock_bytes)>4*1024**2 or
        not isinstance(expected_lock_sha,str) or not re.fullmatch(r'[a-f0-9]{64}',expected_lock_sha) or
        hashlib.sha256(lock_bytes).hexdigest()!=expected_lock_sha):
        raise InputValidationError('FROZEN_LOCK_MISMATCH')
    if type(max_archives) is not int or not 1<=max_archives<=1000 or type(max_seconds) not in (int,float) or not 0<max_seconds<=300:
        raise InputValidationError('AUDIT_LIMIT_INVALID')
    def unique(pairs):
        result={}
        for k,v in pairs:
            if k in result:raise InputValidationError('LOCK_DUPLICATE_KEY')
            result[k]=v
        return result
    try: lock=json.loads(lock_bytes,object_pairs_hook=unique)
    except (UnicodeError,ValueError) as e:
        if isinstance(e,InputValidationError):raise
        raise InputValidationError('LOCK_INVALID') from None
    if not isinstance(lock,dict) or not isinstance(lock.get('packages'),dict) or len(lock['packages'])>2000:
        raise InputValidationError('LOCK_INVALID')
    root=Path(cache_root)
    if (not root.is_absolute() or '..' in root.parts or root==Path(root.anchor) or
        os.name=='nt' and (root.drive.startswith('\\') or not re.fullmatch(r'[A-Za-z]:',root.drive))):
        raise InputValidationError('AUDIT_ROOT_INVALID')
    try:
        _relative('/'.join(root.parts[1:]))
        for directory in (*reversed(root.parents),root):
            if not stat.S_ISDIR(_safe_stat(directory).st_mode):
                raise InputValidationError('AUDIT_ROOT_INVALID')
    except (OSError,ValueError):
        raise InputValidationError('AUDIT_ROOT_INVALID') from None
    records={}
    for location,entry in lock['packages'].items():
        if not location:continue
        if (not re.fullmatch(r'(?:node_modules/(?:@[a-z0-9._-]+/)?[a-z0-9._-]+/)*node_modules/(?:@[a-z0-9._-]+/)?[a-z0-9._-]+',location)
            or any(p in ('.','..') for p in location.split('/')) or not isinstance(entry,dict)):
            raise InputValidationError('LOCK_LOCATION_INVALID')
        sri=entry.get('integrity','');url=entry.get('resolved','');version=entry.get('version','')
        if not isinstance(sri,str) or not re.fullmatch(r'sha512-[A-Za-z0-9+/]{86}==',sri):
            raise InputValidationError('LOCK_SRI_INVALID')
        digest=base64.b64decode(sri[7:],validate=True)
        if base64.b64encode(digest).decode()!=sri[7:]:raise InputValidationError('LOCK_SRI_INVALID')
        m=re.fullmatch(r'https://registry.npmjs.org/((?:@[a-z0-9._-]+/)?[a-z0-9._-]+)/-/([a-z0-9._-]+)-([0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)\.tgz',url) if isinstance(url,str) else None
        if not m or m[1].rsplit('/',1)[-1]!=m[2] or version!=m[3]:
            raise InputValidationError('LOCK_REGISTRY_INVALID')
        key=(url,sri)
        if key in records:
            records[key]['locations'].append(location);continue
        if len(records)>=max_archives:raise InputValidationError('ARCHIVE_COUNT_LIMIT')
        records[key]={'package':m[1],'version':version,'url':url,'integrity':sri,'locations':[location]}
    if not records:raise InputValidationError('LOCK_EMPTY')
    start=time.monotonic();observed_bytes=0
    def check_time():
        if time.monotonic()-start>max_seconds:raise InputValidationError('AUDIT_TIME_LIMIT')
    for r in records.values():
        check_time()
        hx=base64.b64decode(r['integrity'][7:]).hex()
        rel=f'_cacache/content-v2/sha512/{hx[:2]}/{hx[2:4]}/{hx[4:]}'
        try: raw=read_public_file(cache_root,rel)
        except InputValidationError as e:
            r.update(cache_status='UNAVAILABLE_OR_REJECTED',error_code=str(e));continue
        check_time()
        observed_bytes+=len(raw)
        r.update(size_bytes=len(raw),sha256=hashlib.sha256(raw).hexdigest(),
                 actual_sha512=hashlib.sha512(raw).hexdigest())
        if hashlib.sha512(raw).digest()!=base64.b64decode(r['integrity'][7:]):
            r.update(cache_status='SHA512_MISMATCH',structure_status='NOT_INSPECTED');continue
        r['cache_status']='SHA512_MATCH'
        try:
            attest_npm_archive(raw,resolved_url=r['url'],integrity=r['integrity'],
                               package_name=r['package'],version=r['version'])
            r['structure_status']='SUPPORTED_PUBLIC_ARCHIVE'
        except InputValidationError as e:
            r.update(structure_status='REJECTED_BY_ARCHIVE_POLICY',error_code=str(e))
        check_time()
    check_time()
    result=list(records.values())
    return {'schemaVersion':1,'expectedLockSha256':expected_lock_sha,
            'archiveCount':len(result),'locationCount':sum(len(r['locations']) for r in result),
            'cacheCounts':{s:sum(r['cache_status']==s for r in result) for s in sorted({r['cache_status'] for r in result})},
            'observedArchiveBytes':observed_bytes,'elapsedSeconds':round(time.monotonic()-start,3),
            'records':result,'executedPackageCode':False,'bootstrapClosureVerified':False,
            'releaseGraphCaptured':False,'AAB_READY':False}
