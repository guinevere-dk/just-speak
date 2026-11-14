"""Create-only public cache staging for the explicitly approved local87 build.

No Gradle, protected input contents, downloaded binaries, or existing cache writes.
Reused cache hashes attest copy identity, not independent publisher verification.
"""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess

from scripts.androidQaAutonomous06.prepare import plain, identity, save

APP = '0e632c59d775e072936044d5dce247ae74fb8cc2'
RUNNER = 'b48b187cc959e177dea71d8363c3daacdee7bfad'
ROOT = Path('C:/b/r03-w87-f8200aa')
QA = Path('C:/b/q06-99bc944/gradle-home/caches/modules-2')
JOB_SHA = '62394a18101141ba23750f6c4929a76b8c165084f6d6d96d2dd8e789efd71d22'

def sha(data):
    return hashlib.sha256(data).hexdigest()

def copy_plain(src, dst):
    before = identity(plain(src))
    data = src.read_bytes()
    if identity(plain(src)) != before:
        raise RuntimeError('SOURCE_CHANGED_DURING_READ')
    dst.parent.mkdir(parents=True, exist_ok=True)
    with dst.open('xb') as out:
        out.write(data)
    if sha(dst.read_bytes()) != sha(data) or plain(dst).st_ino == plain(src).st_ino:
        raise RuntimeError('PHYSICAL_COPY_MISMATCH')
    return {'path': str(src.relative_to(QA)).replace('\\', '/'),
            'bytes': len(data), 'sha256': sha(data), 'sourceIdentity': before}

def main():
    repo = Path.cwd()
    plain(ROOT, True)
    cache = ROOT / 'home/.gradle/caches/modules-2'
    if cache.exists():
        raise RuntimeError('NEW_CACHE_ALREADY_EXISTS')
    rows = []
    # Only public module artifacts/descriptors; omit locks, daemon, transforms,
    # init scripts, credentials, global settings and compiled Gradle caches.
    for name in ('files-2.1', 'metadata-2.107'):
        pending = [QA / name]
        while pending:
            folder = pending.pop()
            plain(folder, True)
            for item in sorted(folder.iterdir()):
                if item.is_dir():
                    plain(item, True)
                    pending.append(item)
                else:
                    plain(item)
                    rel = item.relative_to(QA)
                    if item.suffix.lower() not in ('.jar', '.pom', '.module', '.aar', '.bin', '.xml'):
                        raise RuntimeError('UNEXPECTED_PUBLIC_CACHE_EXTENSION')
                    rows.append(copy_plain(item, cache / rel))
    save(ROOT / 'control/cache-copy-manifest.json', rows)
    evidence = repo / 'artifacts/launch-recovery03-local87-20261114/release-artifacts'
    pins = (
        ('com.facebook.react', 'react-android', '0.86.3', 168043847, '59b66e453d8775a54df66a321c0d5002b98716d68c4bd9edb8e64d7110ff8d28'),
        ('com.facebook.hermes', 'hermes-android', '250829098.0.17', 81347431, '6fb440b29aadb5925bed1109338da61623c54c3508020bb2cecebcaaa80e53b8'),
    )
    added = []
    for group, artifact, version, size, pin in pins:
        name = f'{artifact}-{version}-release.aar'
        src = evidence / name
        plain(src)
        data = src.read_bytes()
        if len(data) != size or sha(data) != pin:
            raise RuntimeError('OFFICIAL_RELEASE_ARTIFACT_DRIFT')
        # SHA1 is Gradle's content-store address, NOT the trust algorithm.
        address = hashlib.sha1(data).hexdigest()
        dst = cache / 'files-2.1' / group / artifact / version / address / name
        dst.parent.mkdir(parents=True, exist_ok=True)
        with dst.open('xb') as out:
            out.write(data)
        if sha(dst.read_bytes()) != pin:
            raise RuntimeError('RELEASE_COPY_MISMATCH')
        added.append({'group': group, 'artifact': name, 'bytes': size, 'sha256': pin})
    # Move only this task's verified extraction, within its new claimed root.
    gradle_src = ROOT / 'gradle/gradle-9.3.1'
    gradle_parent = ROOT / 'home/.gradle/wrapper/dists/gradle-9.3.1-bin/23ovyewtku6u96viwx3xl3oks'
    gradle_dst = gradle_parent / 'gradle-9.3.1'
    for p in (gradle_src, gradle_parent, gradle_dst):
        if not p.resolve().is_relative_to(ROOT.resolve()):
            raise RuntimeError('OWNED_GRADLE_MOVE_BOUNDARY')
    stage = json.loads((repo / 'artifacts/launch-recovery03-local87-20261114/public-local-preparation.json').read_text())['gradleStage']
    for row in stage['files']:
        path = ROOT / 'gradle' / row['path']
        plain(path)
        if sha(path.read_bytes()) != row['sha256']:
            raise RuntimeError('VERIFIED_GRADLE_EXTRACTION_DRIFT')
    gradle_parent.mkdir(parents=True)
    os.rename(gradle_src, gradle_dst)
    (gradle_parent / 'gradle-9.3.1-bin.zip.ok').touch(exist_ok=False)
    frozen = subprocess.check_output(['git', 'show', APP + ':scripts/buildAndroidPlayBundle.ps1'])
    original = b'sourceRevision = (& git -C $repoRoot rev-parse HEAD)'
    replacement = b"sourceRevision = '" + APP.encode() + b"' # Public copy independently bound before execution."
    if frozen.count(original) != 1:
        raise RuntimeError('WRAPPER_IDENTITY_ANCHOR_CHANGED')
    wrapper = frozen.replace(original, replacement)
    with (ROOT / 'source/scripts/buildAndroidPlayBundle.ps1').open('xb') as out:
        out.write(wrapper)
    with (ROOT / 'control/original-buildAndroidPlayBundle.ps1').open('xb') as out:
        out.write(frozen)
    job = subprocess.check_output(['git', 'show', RUNNER + ':scripts/playWindowsJob.cs'])
    if sha(job) != JOB_SHA:
        raise RuntimeError('TRUSTED_JOB_SOURCE_MISMATCH')
    with (ROOT / 'control/playWindowsJob.cs').open('xb') as out:
        out.write(job)
    props = ('org.gradle.java.installations.auto-download=false\n'
             'org.gradle.java.installations.auto-detect=false\n'
             'org.gradle.java.installations.paths=C:/Program Files/Eclipse Adoptium/jdk-17.0.19.10-hotspot,C:/Program Files/Eclipse Adoptium/jdk-21.0.11.10-hotspot\n'
             'org.gradle.workers.max=2\nandroid.builder.sdkDownload=false\n')
    with (ROOT / 'home/.gradle/gradle.properties').open('x', encoding='utf-8') as out:
        out.write(props)
    save(ROOT / 'control/launch-contract.json', {'appSha': APP, 'runnerSha': RUNNER, 'candidateRoot': str(ROOT),
        'wrapperSha256': sha(wrapper), 'originalWrapperSha256': sha(frozen),
        'jobSha256': sha(job), 'wrapperMetadataOnlyChange': True})
    result = {'status': 'PUBLIC_CACHE_PREPARED', 'files': len(rows),
              'bytes': sum(r['bytes'] for r in rows), 'releaseArtifacts': added,
              'gradleFilesVerified': len(stage['files']), 'originalCachesChanged': 0,
              'privateInputsRead': 0, 'GradleCalls': 0,
              'cacheTrust': 'Prior public module cache; source/destination SHA256 equality, not new publisher attestation',
              'freeBytes': shutil.disk_usage(ROOT).free}
    save(ROOT / 'control/cache-prepared.json', result)
    print(json.dumps(result))

if __name__ == '__main__':
    main()
