"""Pure selection from the existing public QA06 manifest; no scan, copy or run."""
import re

from scripts.androidQaAutonomous06 import prepare as qa
from scripts.launch_recovery03 import unsigned, workflow


NODE_MANIFEST = 'artifacts/qa-autonomous-06/dependency-manifest.json'
NODE_ROOT_ALIAS = 'QA06/node_modules'
GRADLE_ARCHIVE_BYTES = 137037885


def select_node_inputs(records):
    """Keep the finite path/size/hash contract, without reusing old file identities.

    QA06's identity tuple describes the original canonical node_modules file.
    Its copied file has another inode. The actual preparation must check plain
    paths and hash both the selected existing bytes and their new physical copy.
    """
    if not isinstance(records,list) or not 0<len(records)<=50000:
        raise ValueError('LOCAL_NODE_MANIFEST_COUNT')
    selected=[];seen=set();total=0
    for row in records:
        if not isinstance(row,dict) or set(row)!={'path','identity','sha256'}:
            raise ValueError('LOCAL_NODE_MANIFEST_SCHEMA')
        path=row['path']
        if not isinstance(path,str):raise ValueError('LOCAL_NODE_PATH_REJECTED')
        # npm's Expo route template contains literal square brackets; the
        # artifact-transfer validator otherwise supplies the existing checks.
        workflow.safe_path(path.replace('[','_').replace(']','_'))
        parts=path.split('/')
        if path.casefold() in seen or any(qa.skip_dependency('/'.join(parts[:i]),True) for i in range(1,len(parts))) or qa.skip_dependency(path,False):
            raise ValueError('LOCAL_NODE_PATH_REJECTED')
        identity=row['identity'];pin=row['sha256']
        if (not isinstance(identity,list) or len(identity)!=4 or
            any(type(x) is not int or x<0 for x in identity) or identity[0]>512*1024**2 or
            not isinstance(pin,str) or not re.fullmatch('[a-f0-9]{64}',pin)):
            raise ValueError('LOCAL_NODE_IDENTITY_OR_HASH')
        seen.add(path.casefold());total+=identity[0]
        if total>4*1024**3:raise ValueError('LOCAL_NODE_BYTES_LIMIT')
        selected.append({'path':path,'bytes':identity[0],'sha256':pin})
    return {'sourceSha':unsigned.APP_SHA,'runnerSha':unsigned.RUNNER_SHA,
            'manifestPath':NODE_MANIFEST,'existingSourceAlias':NODE_ROOT_ALIAS,
            'nodeFiles':selected,'nodeFileCount':len(selected),'nodeBytes':total,
            'sourceHelper':'scripts.launch_recovery03.unsigned.make_public_manifest',
            'plainFileHelper':'scripts.androidQaAutonomous06.prepare.plain',
            'gradleArchive':{'relativePath':qa.ZIP_REL,'bytes':GRADLE_ARCHIVE_BYTES,'sha256':qa.ZIP_SHA},
            'originalIdentityUsedForCopiedFile':False,'fileBytesRevalidated':False,
            'releaseDependencyClosureVerified':False,'filesystemMutations':0,'GradleCalls':0}
