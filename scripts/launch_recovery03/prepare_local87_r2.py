"""Apply the owner-approved R2 public correction; never run Gradle or read keys."""
import hashlib
import json
from pathlib import Path
import subprocess

from scripts.androidQaAutonomous06.prepare import plain, save

ROOT = Path('C:/b/r03-w87-f8200aa')
APP = '0e632c59d775e072936044d5dce247ae74fb8cc2'
BEFORE = '31e43f092629148284b4dbf48ee2e13953bc8b9f9489eedbd744f4654d2a64bd'
AFTER = '4d6f7314381b6394cacef7807b06a9647d9f0dcdbe0b4c26ba0a791175c35e10'
CENTRAL = 'e8b4151ae1679f1abe7a14ee371ac9b3c651ae7b63290d1f586bdd0f78face9a'

def digest(raw):
    return hashlib.sha256(raw).hexdigest()

def create(path, raw):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('xb') as out:
        out.write(raw)
    plain(path)

def wrapper_r2(original):
    changes = (
        (b'sourceRevision = (& git -C $repoRoot rev-parse HEAD)',
         b"sourceRevision = '" + APP.encode() + b"' # Independently bound frozen source."),
        (b"'.local-beta\\verification-client-20261017\\signed'",
         b"'.local-beta\\verification-client-20261017\\signed-local87-r2'"),
        (b"    if ($InternalPlayCanary -and $Mode -eq 'Build') {",
         b"    $gradleArguments += @('-I','C:/b/r03-w87-f8200aa/control/local87-r2/local87-release-repository.init.gradle', '-Dmyopic.local87.taskRoot=C:/b/r03-w87-f8200aa')\n"
         b"    if ($InternalPlayCanary -and $Mode -eq 'Build') {"),
    )
    result = original
    for anchor, replacement in changes:
        if result.count(anchor) != 1:
            raise ValueError('FROZEN_WRAPPER_ANCHOR_CHANGED')
        result = result.replace(anchor, replacement)
    return result

def main():
    repo = Path.cwd(); control = ROOT / 'control'; attempt = control / 'local87-r2'
    plain(ROOT, True); plain(control, True)
    if attempt.exists():
        raise RuntimeError('R2_CONTROL_ALREADY_EXISTS')
    previous = json.loads((control / 'local87-launch-receipt.json').read_bytes())
    if not (previous['wrapperAttempts'] == 1 and previous['exitCode'] == 1 and
            previous['activeProcessesAfterStop'] == 0 and previous['privateInputsUnchanged'] is True):
        raise RuntimeError('PRIOR_ATTEMPT_NOT_SAFELY_STOPPED')
    attempt.mkdir()
    archive = attempt / 'prior-evidence'; archive.mkdir()
    preserved = []
    paths = [control / 'signed-build-attempt.json', control / 'local87-launch-receipt.json',
             control / 'launch-contract.json', control / 'wrapper.stdout.local.log',
             control / 'wrapper.stderr.local.log',
             ROOT / 'source/.local-beta/verification-client-20261017/signed/gradle-redacted.log']
    reports = ROOT / 'source/android/build/reports'
    if reports.exists():
        # Only the previous task's public build reports may be overwritten by
        # Gradle; preserve bytes separately before reusing the prepared root.
        pending = [reports]
        while pending:
            folder = pending.pop(); plain(folder, True)
            for p in folder.iterdir():
                if p.is_dir():
                    plain(p, True); pending.append(p)
                else:
                    plain(p); paths.append(p)
    for p in paths:
        plain(p); raw = p.read_bytes(); relative = p.relative_to(ROOT)
        create(archive / relative, raw)
        preserved.append({'path': relative.as_posix(), 'bytes': len(raw), 'sha256': digest(raw)})
    policy = ROOT / 'source/android/gradle/verification-metadata.xml'
    plain(policy); original_policy = policy.read_bytes()
    if digest(original_policy) != BEFORE:
        raise RuntimeError('APPLIED_POLICY_DRIFT')
    proposed = (repo / 'coordination/reports/RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE/transform-api-candidate-verification.xml').read_bytes()
    if digest(proposed) != AFTER:
        raise RuntimeError('APPROVED_CANDIDATE_DRIFT')
    create(archive / 'applied-verification-metadata.xml', original_policy)
    filename = 'transform-api-2.0.0-deprecated-use-gradle-api.jar'
    held = control / 'quarantine' / (CENTRAL + '-' + filename)
    plain(held); raw = held.read_bytes()
    if len(raw) != 261 or digest(raw) != CENTRAL:
        raise RuntimeError('OFFICIAL_CENTRAL_VARIANT_DRIFT')
    target = ROOT / 'home/.gradle/caches/modules-2/files-2.1/com.android.tools.build/transform-api/2.0.0-deprecated-use-gradle-api/85bee1acea9e27152b920746c68133b30b11431' / filename
    if not target.resolve().is_relative_to(ROOT.resolve()):
        raise RuntimeError('RESTORE_OUTSIDE_OWNED_ROOT')
    create(target, raw)
    # Only this task's derivative verification policy is changed. The failed
    # bytes remain archived above and committed in the preceding REVIEW.
    policy.write_bytes(proposed)
    if digest(policy.read_bytes()) != AFTER or digest(target.read_bytes()) != CENTRAL:
        raise RuntimeError('PUBLIC_CORRECTION_WRITE_MISMATCH')
    original = subprocess.check_output(['git','show',APP+':scripts/buildAndroidPlayBundle.ps1'])
    wrapper = wrapper_r2(original)
    create(ROOT / 'source/scripts/buildAndroidPlayBundle-local87-r2.ps1', wrapper)
    old_contract = json.loads((control / 'launch-contract.json').read_bytes())
    contract = dict(old_contract, attemptId='local87-r2', wrapperSha256=digest(wrapper),
                    strictPolicySha256=AFTER, originalWrapperSha256=digest(original))
    save(attempt / 'launch-contract.json', contract)
    save(attempt / 'public-correction.json', {
        'status':'R2_PUBLIC_CORRECTION_APPLIED', 'sourceSha':APP,
        'previousPolicySha256':BEFORE, 'appliedPolicySha256':AFTER,
        'restoredCentralJarSha256':CENTRAL, 'restoredBytes':261,
        'oldPolicyAndLogsPreserved':preserved, 'originalCacheChanges':0,
        'productSourceChanges':0, 'privateInputsRead':0, 'GradleCalls':0,
        'wrapperChanges':['fixed-source metadata','new attempt log directory','exact two-module local repository init'],
        'releaseRepositoryPrepared':False})
    print(json.dumps({'status':'R2_PUBLIC_CORRECTION_APPLIED','previousEvidenceFiles':len(preserved),
                      'restoredBytes':261,'privateInputsRead':0,'GradleCalls':0,'policySha256':AFTER}))

if __name__ == '__main__':
    main()
