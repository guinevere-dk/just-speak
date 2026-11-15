"""Use the unchanged successful R8 verifier with an exact v89 identity adapter.

No private inputs, build, signing, network or device actions. Original verifier
source is hash-pinned and unchanged; the two identity inputs are process-local.
"""
import argparse,hashlib,importlib.util,json,xml.etree.ElementTree as ET
from pathlib import Path
from scripts.overnight_v89.prepare import APP,ROOT,read,require

VERIFIER='4f59cce61451f8f77cdf87aa43b6d0116ed1f16383afb8d9523e5b007a30bae8'

def verified_source(raw):
    normalized=raw.replace(b'\r\n',b'\n')
    require(hashlib.sha256(normalized).hexdigest()==VERIFIER,'VERIFIER_SOURCE_HASH')
    return normalized

class ManifestError(ValueError):pass

def manifest_checks(raw):
    def need(ok,code):
        if not ok:raise ManifestError(code)
    need(0<len(raw)<=2*1024**2 and b'<!' not in raw and b'\0' not in raw,'MANIFEST_XML_BOUNDARY')
    try:root=ET.fromstring(raw)
    except ET.ParseError:raise ManifestError('MANIFEST_XML_INVALID') from None
    ns='{http://schemas.android.com/apk/res/android}'
    need(root.tag=='manifest' and root.get('package')=='com.justspeak.app' and root.get(ns+'versionCode')=='89' and root.get(ns+'versionName')=='1.1.10','MANIFEST_IDENTITY')
    app=root.find('application')
    need(app is not None and app.get(ns+'debuggable','false')=='false' and app.get(ns+'testOnly','false')=='false' and app.get(ns+'allowBackup')=='false','MANIFEST_RELEASE_FLAGS')
    sdk=root.find('uses-sdk')
    need(sdk is not None and sdk.get(ns+'minSdkVersion')=='24' and sdk.get(ns+'targetSdkVersion')=='36','MANIFEST_SDK')
    return {'package':'com.justspeak.app','versionCode':89,'versionName':'1.1.10','debuggable':False,'testOnly':False,'allowBackup':False,
            'minSdk':'24','targetSdk':'36','manifestXmlSha256':hashlib.sha256(raw).hexdigest()}

def verify(args):
    canonical=Path(args.evidence_repo).resolve(strict=True)
    contract=json.loads(read(ROOT/'control/launch-contract.json',args.contract_sha256))
    require(contract['appSha']==APP and contract['versionCode']==89 and contract['versionName']=='1.1.10','VERIFY_CONTRACT')
    path=canonical/'scripts/launch_recovery03/verify_local87_aab.py';raw=verified_source(read(path))
    spec=importlib.util.spec_from_file_location('v89_readonly_previous_verifier',path)
    module=importlib.util.module_from_spec(spec)
    # Execute exactly the hash-checked source; never an existing unchecked pyc.
    exec(compile(raw,str(path),'exec'),module.__dict__)
    # This process imports a fresh module; neither the old code nor old receipt is edited.
    module.APP_SHA=APP
    def bound(raw):
        try:return manifest_checks(raw)
        except ManifestError as e:raise module.VerificationFailure(str(e)) from None
    module.manifest_checks=bound
    args.aab=str(ROOT/'source/android/app/build/outputs/bundle/internalPlayRelease/app-internalPlayRelease.aab')
    args.prior_aab=str(canonical/'artifacts/notes-header-release-20261026/Maeil_OPIc_v87_notes_header.aab')
    args.policy=str(ROOT/'source/android/play-upload-signing-policy.json')
    return module.verify(args)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--evidence-repo',required=True)
    parser.add_argument('--contract-sha256',required=True);parser.add_argument('--output-dir',required=True)
    parser.add_argument('--jdk',default='C:/Program Files/Eclipse Adoptium/jdk-21.0.11.10-hotspot')
    parser.add_argument('--cache-root',default='C:/opbuild/myopic-e091cb37/gradle-home/caches/modules-2/files-2.1')
    raise SystemExit(verify(parser.parse_args()))
