"""Independent APK inspection only; no ADB, installation, Gradle, or old keys."""
from pathlib import Path
import hashlib, json, os, re, subprocess, zipfile

root=Path('C:/b/q06-99bc944')
sdk=Path(os.environ['LOCALAPPDATA'])/'Android/Sdk'
java=Path('C:/Program Files/Eclipse Adoptium/jdk-21.0.11.10-hotspot/bin')
apk=root/'android/app/build/outputs/apk/qaDebug/app-qaDebug.apk'
assert apk.is_file(), 'QA_APK_MISSING'
receipts=[json.loads(p.read_text()) for p in sorted(root.glob('build-receipt-*.json'))]
assert receipts and len(receipts)<=3
assert receipts[-1]['exitCode']==0 and receipts[-1]['mainGraphAccepted'] and receipts[-1]['activeDescendantsAfterStop']==0
env={'SystemRoot':os.environ['SystemRoot'],'PATH':str(java)+';'+os.environ['SystemRoot']+'/System32','TEMP':str(root/'temp'),'TMP':str(root/'temp'),'USERPROFILE':str(root/'home'),'HOME':str(root/'home')}
def run(args):
    p=subprocess.run([str(a) for a in args],cwd=root,env=env,capture_output=True,timeout=60)
    assert p.returncode==0, 'APK_INSPECTION_TOOL_FAILED'
    return p.stdout
badging=run([sdk/'build-tools/36.0.0/aapt.exe','dump','badging',apk]).decode('utf-8')
assert "package: name='com.justspeak.app.qa' versionCode='88' versionName='1.1.9.qa'" in badging
assert 'application-debuggable' in badging
assert "application-label:'My OPIc QA 88'" in badging
assert "native-code: 'arm64-v8a'" in badging
signature=run([java/'java.exe','-jar',sdk/'build-tools/36.0.0/lib/apksigner.jar','verify','--verbose','--print-certs',apk]).decode('utf-8')
fingerprint=re.search(r'Signer #1 certificate SHA-256 digest: ([a-fA-F0-9]+)',signature).group(1).lower()
cert=run([java/'keytool.exe','-exportcert','-keystore',root/'qa-debug.keystore','-storepass','android','-alias','androiddebugkey'])
assert hashlib.sha256(cert).hexdigest()==fingerprint, 'WRONG_DEBUG_SIGNER'
with zipfile.ZipFile(apk) as z:
    bundle=z.read('assets/index.android.bundle')
    assert bundle[:8].hex()=='c61fbc03c103191f', 'HERMES_HEADER_MISSING'
    libraries=[n for n in z.namelist() if n.startswith('lib/') and n.endswith('.so')]
    assert libraries and all(n.startswith('lib/arm64-v8a/') for n in libraries)
    assert any('hermes' in n for n in libraries)
    assert not any(n.endswith(('.jks','.keystore','.p12','.dpapi')) for n in z.namelist())
config=root/'android/app/build/generated/source/buildConfig/qaDebug/com/justspeak/app/BuildConfig.java'
flags=dict(re.findall(r'public static final boolean (VERORY_\w+) = (true|false);',config.read_text()))
assert flags.get('VERORY_QA_STANDALONE')=='true'
assert all(v=='false' for k,v in flags.items() if k!='VERORY_QA_STANDALONE')
result={'status':'QA_APK_READY','apkRelativePath':apk.relative_to(root).as_posix(),'bytes':apk.stat().st_size,'sha256':hashlib.sha256(apk.read_bytes()).hexdigest(),'package':'com.justspeak.app.qa','versionCode':88,'versionName':'1.1.9.qa','label':'My OPIc QA 88','debuggable':True,'apksignerVerified':True,'certSha256':fingerprint,'newQaCertificateMatches':True,'hermesBundleBytes':len(bundle),'hermesBundleSha256':hashlib.sha256(bundle).hexdigest(),'hermesMagic':bundle[:8].hex(),'abi':['arm64-v8a'],'nativeLibraryCount':len(libraries),'generatedBuildConfigFlags':flags,'deviceRuntimeTest':'NOT_RUN','sourceSha':'0e632c59d775e072936044d5dce247ae74fb8cc2','gradleInvocations':len(receipts)}
(root/'apk-verification.json').write_text(json.dumps(result,indent=2)+'\n')
(root/'logs/apk-badging.txt').write_text(badging)
(root/'logs/apk-signature.txt').write_text(signature)
print(json.dumps(result,indent=2))
