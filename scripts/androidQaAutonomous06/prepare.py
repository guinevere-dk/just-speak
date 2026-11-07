"""Public-only, create-new staging for the single owner-approved QA Debug build.

No Gradle invocation; no existing key, Firebase config, cache, or device input.
--plan walks installed public dependencies once; --execute uses that finite plan.
Installed dependencies are development inputs, not archive-attested release inputs.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess

APP = '0e632c59d775e072936044d5dce247ae74fb8cc2'
RUNNER = 'b48b187cc959e177dea71d8363c3daacdee7bfad'
ROOT = Path('C:/b/q06-99bc944')
ZIP_SHA = 'b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06'
JOB_SHA = '62394a18101141ba23750f6c4929a76b8c165084f6d6d96d2dd8e789efd71d22'
ZIP_REL = 'artifacts/release-004-a-public-deps-0e632c59-20261104/downloads/gradle-9.3.1-bin.zip'
GiB = 1024**3

def digest(data):
    return hashlib.sha256(data).hexdigest()

def git(*args):
    env = dict(os.environ, GIT_OPTIONAL_LOCKS='0', GIT_TERMINAL_PROMPT='0', GIT_NO_LAZY_FETCH='1')
    return subprocess.check_output(['git', *args], env=env)

def save(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('x', encoding='utf-8') as out:
        json.dump(value, out, indent=2)
        out.write('\n')

def public_source(p):
    if p in ('src/dev/fixtures/synthetic-tone.m4a', 'android/signing-policy.json', 'android/play-upload-signing-policy.json'):
        return True
    if re.search(r'(^|/)(build|node_modules|artifacts|\.local-beta|\.git|\.gradle|\.cxx)(/|$)|google-services\.json|local\.properties|\.(db|sqlite|m4a|mp3|wav|jks|keystore|p12|pem|key|dpapi)$|(^|/)\.env', p, re.I):
        return False
    return bool(re.fullmatch(r'(App(Main)?\.tsx|index(\.local)?\.ts|app\.json|package(-lock)?\.json|tsconfig\.json|babel\.config\.js|metro\.config\.js)', p) or
                re.fullmatch(r'src/.+\.(ts|tsx|js|jsx|json)', p) or
                re.fullmatch(r'assets/.+\.(png|jpg|jpeg|webp|svg|ttf|otf)', p) or
                re.fullmatch(r'android/.+\.(gradle|properties|xml|java|kt|pro|jar|bat|png|webp|jpg|jpeg)', p) or
                p in ('android/gradlew', 'scripts/firebaseAndroidClientConfig.cjs'))

def skip_dependency(p, directory):
    name = p.rsplit('/', 1)[-1]
    if re.fullmatch(r'\.cache|\.gradle|\.kotlin|\.cxx|\.expo|\.git|coverage|logs?', name, re.I):
        return True
    if re.search(r'(^|/)android/build(/|$)|(^|/)build/(generated|intermediates|outputs|tmp|classes|kotlin|reports|libs|Release|Debug)(/|$)', p, re.I):
        return True
    if directory and name == 'build' and re.search(r'gradle-plugin|better-sqlite3', p):
        return True
    if re.fullmatch(r'\.env.*|\.npmrc|credentials?|secrets?|google-services\.json', name, re.I):
        return True
    # A public Java namespace directory named expo.modules.sqlite is not a DB.
    return not directory and bool(re.search(r'\.(log|db|sqlite\d*|token|jks|keystore|pem|key|p12|dpapi|m4a|mp3|wav|ogg|aac|flac)$', name, re.I))

def plain(path, directory=False):
    s = path.lstat()
    if path.is_symlink() or getattr(s, 'st_file_attributes', 0) & 0x400:
        raise RuntimeError('LINK_OR_REPARSE_INPUT')
    if directory:
        if not stat.S_ISDIR(s.st_mode):
            raise RuntimeError('NOT_DIRECTORY')
    elif not stat.S_ISREG(s.st_mode) or s.st_nlink != 1:
        raise RuntimeError('SPECIAL_OR_HARDLINK_INPUT')
    return s

def identity(s):
    return [s.st_size, s.st_mtime_ns, s.st_dev, s.st_ino]

def patch_local(original):
    marker = "    if (appTasks.any { it.contains('devlocal') }) {"
    if original.count(marker) != 1:
        raise RuntimeError('LOCAL_GUARD_LAYOUT_CHANGED')
    exception = """    // Only the shared preDevLocalBuild node may accompany standalone QA.
    def qaOnly = gradle.startParameter.taskNames == [':app:assembleQaDebug'] &&
        appTasks.findAll { it.contains('devlocal') } == ['predevlocalbuild'] &&
        !appTasks.any { it.contains('release') || it.contains('billing') || it.contains('prod') } &&
        !['veroryDevelopmentAccountAuth','veroryDevelopmentAccountCanary',
          'veroryInternalPlayAccountCanary','veroryLocalLearningTransferPreview',
          'veroryInternalPlayTransferWorkspace','veroryLocalLearningMetadataPreview'].any { findProperty(it) == 'true' } &&
        !findProperty('veroryFirebaseConfigFile')
    if (appTasks.any { it.contains('devlocal') } && !qaOnly) {"""
    return original.replace(marker, exception)

def plan(repo, evidence):
    plain(Path(ROOT.anchor), True)
    plain(ROOT.parent, True)
    if ROOT.exists() or ROOT.is_symlink():
        raise RuntimeError('ROOT_EXISTS')
    if shutil.disk_usage(ROOT.parent).free < 18 * GiB:
        raise RuntimeError('FREE_SPACE')
    rows = []
    for raw in git('ls-tree', '-r', '-z', APP).split(b'\0'):
        if not raw:
            continue
        metadata, name = raw.split(b'\t', 1)
        mode, kind, oid = metadata.decode().split()
        p = name.decode('utf-8')
        if public_source(p):
            if mode not in ('100644', '100755') or kind != 'blob':
                raise RuntimeError('UNSAFE_GIT_MODE')
            rows.append({'path': p, 'oid': oid})
    dependency = []
    base = repo / 'node_modules'
    plain(base, True)
    def walk(folder, relative=''):
        for entry in sorted(folder.iterdir()):
            p = relative + entry.name
            s = entry.lstat()
            directory = stat.S_ISDIR(s.st_mode)
            if skip_dependency(p, directory):
                continue
            plain(entry, directory)
            if directory:
                walk(entry, p + '/')
            else:
                dependency.append({'path': p, 'identity': identity(s)})
    walk(base)
    if len(dependency) > 50000:
        raise RuntimeError('DEPENDENCY_FILE_LIMIT')
    by_path = {r['path']: r for r in dependency}
    frozen_lock = git('show', APP + ':package-lock.json')
    installed_lock = base / '.package-lock.json'
    package_lock = json.loads(frozen_lock)['packages']
    installed = json.loads(installed_lock.read_bytes())['packages']
    for key, item in installed.items():
        # Platform-specific optional packages may be absent. All installed lock
        # entries must match the frozen lock's exact package version.
        if key not in package_lock or package_lock[key].get('version') != item.get('version'):
            raise RuntimeError('INSTALLED_LOCK_VERSION_DRIFT')
    sqlite = [r for r in dependency if r['path'].startswith('expo-sqlite/local-maven-repo/')]
    if len(sqlite) != 25 or 'react-native/package.json' not in by_path:
        raise RuntimeError('PUBLIC_DEPENDENCY_INPUT_MISSING')
    archive = repo / ZIP_REL
    plain(archive)
    if archive.stat().st_size != 137037885 or digest(archive.read_bytes()) != ZIP_SHA:
        raise RuntimeError('GRADLE_ARCHIVE_CHECKSUM')
    count_bytes = sum(r['identity'][0] for r in dependency)
    value = {'sourceSha': APP, 'runnerSha': RUNNER, 'root': str(ROOT),
             'source': rows, 'dependencies': dependency, 'dependencyBytes': count_bytes,
             'sqliteMavenFiles': len(sqlite), 'installedLockPackages': len(installed),
             'archiveSha256': ZIP_SHA, 'estimatedNewStorageBytes': 7 * GiB,
             'estimatedNetworkReceiveUpperBytes': int(1.8 * GiB),
             'estimateBasis': 'TASK-018 actual root 5600970079 bytes; fresh QA variant plus 1.75GiB headroom; local Gradle ZIP avoids 137MB download; conservative whole-host NIC delta stop at 2GiB',
             'freeBytesBefore': shutil.disk_usage(ROOT.parent).free}
    save(evidence / 'plan.json', value)
    print(json.dumps({k:v for k,v in value.items() if k not in ('dependencies','source','root')}))

def execute(repo, evidence):
    data = json.loads((evidence / 'plan.json').read_text())
    if data['sourceSha'] != APP or data['runnerSha'] != RUNNER or data['root'] != str(ROOT):
        raise RuntimeError('PLAN_BINDING')
    plain(Path(ROOT.anchor), True)
    plain(ROOT.parent, True)
    if ROOT.exists() or ROOT.is_symlink():
        raise RuntimeError('ROOT_EXISTS')
    ROOT.mkdir()
    plain(ROOT, True)
    save(ROOT / 'claim.json', {'task': 'RELEASE-004-QA-AUTONOMOUS-06', 'sourceSha': APP, 'runnerSha': RUNNER})
    manifests = []
    def write(p, content):
        p.parent.mkdir(parents=True, exist_ok=True)
        with p.open('xb') as out:
            out.write(content)
        plain(p)
    # One cat-file batch; source bytes come from frozen public Git blobs only.
    batch = subprocess.check_output(['git', 'cat-file', '--batch'], input=('\n'.join(r['oid'] for r in data['source'])+'\n').encode())
    cursor = 0
    for row in data['source']:
        end = batch.index(b'\n', cursor)
        oid, kind, size = batch[cursor:end].decode().split()
        content = batch[end+1:end+1+int(size)]
        cursor = end+int(size)+2
        if oid != row['oid'] or kind != 'blob':
            raise RuntimeError('GIT_BATCH_MISMATCH')
        write(ROOT / row['path'], content)
        manifests.append(dict(row, bytes=len(content), sha256=digest(content)))
    for i, row in enumerate(data['dependencies']):
        source = repo / 'node_modules' / row['path']
        if identity(plain(source)) != row['identity']:
            raise RuntimeError('DEPENDENCY_DRIFT')
        content = source.read_bytes()
        if identity(plain(source)) != row['identity']:
            raise RuntimeError('DEPENDENCY_DRIFT')
        target = ROOT / 'node_modules' / row['path']
        write(target, content)
        if plain(target).st_ino == plain(source).st_ino:
            raise RuntimeError('SHARED_FILE')
        row['sha256'] = digest(content)
        if i % 5000 == 0:
            print('COPIED_PUBLIC_DEPENDENCIES=' + str(i), flush=True)
    control = ROOT / 'qa-control'
    control.mkdir()
    for name in ('qa-overlay.gradle','qa-guard.init.gradle'):
        write(control / name, (Path(__file__).parent / name).read_bytes())
    helper = git('show', RUNNER + ':scripts/playWindowsJob.cs')
    if digest(helper) != JOB_SHA:
        raise RuntimeError('JOB_HELPER_CHECKSUM')
    write(control / 'playWindowsJob.cs', helper)
    patches = []
    def modify(rel, transform):
        p = ROOT / rel
        before = p.read_bytes()
        after = transform(before.decode('utf-8')).encode('utf-8')
        p.write_bytes(after)  # Only this new copy is patched.
        patches.append({'path':rel, 'beforeSha256':digest(before), 'afterSha256':digest(after)})
    modify('android/app/local-fast-development.gradle', patch_local)
    modify('android/app/build.gradle', lambda s:s + "\napply from: rootProject.file('../qa-control/qa-overlay.gradle')\n")
    def official_repos(s):
        line = "    maven { url 'https://www.jitpack.io' }\n"
        if s.count(line) != 1:
            raise RuntimeError('REPOSITORY_LAYOUT')
        return s.replace(line, '')
    modify('android/build.gradle', official_repos)
    modify('android/gradle/wrapper/gradle-wrapper.properties', lambda s:s + '\ndistributionSha256Sum=' + ZIP_SHA + '\n')
    write(ROOT / 'gradle-home/wrapper/dists/gradle-9.3.1-bin/23ovyewtku6u96viwx3xl3oks/gradle-9.3.1-bin.zip', (repo / ZIP_REL).read_bytes())
    for name in ('home','appdata','localappdata','android-home','temp','npm-cache','metro-cache','logs'):
        (ROOT / name).mkdir(exist_ok=True)
    write(ROOT / 'home/empty.npmrc', b'')
    save(evidence / 'source-manifest.json', manifests)
    save(evidence / 'dependency-manifest.json', data['dependencies'])
    save(evidence / 'patches.json', patches)
    save(ROOT / 'prepared.json', {'sourceSha':APP, 'runnerSha':RUNNER, 'sourceFiles':len(manifests), 'dependencyFiles':len(data['dependencies']), 'dependencyBytes':data['dependencyBytes'], 'patches':patches, 'jobHelperSha256':JOB_SHA, 'publicGradleArchiveSha256':ZIP_SHA})
    print(json.dumps({'prepared':True, 'sourceFiles':len(manifests), 'dependencyFiles':len(data['dependencies']), 'dependencyBytes':data['dependencyBytes']}))

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('phase', choices=['plan','execute'])
    args = parser.parse_args()
    repository = Path.cwd()
    if repository != Path(__file__).resolve().parents[2]:
        raise RuntimeError('SCRIPT_WORKSPACE_REQUIRED')
    evidence_root = repository / 'artifacts/qa-autonomous-06'
    (plan if args.phase == 'plan' else execute)(repository, evidence_root)
