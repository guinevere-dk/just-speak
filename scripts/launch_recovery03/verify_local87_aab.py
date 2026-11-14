"""Read-only verification of an already produced local v88 signed AAB.

No Gradle, signing, APK creation, device access, configuration/key reads or
network acquisition. Raw public-tool output stays in the caller's new local
output directory; the JSON receipt contains only an explicit public allowlist.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
import zipfile

APP_SHA = '0e632c59d775e072936044d5dce247ae74fb8cc2'
ALPHA87_SHA256 = 'dc252905989b66a9786ed4562168fe8feda5c69b6549203d7e492d8903643a63'
UPLOAD_CERT = 'E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0'
TOOL_RECEIPT_SHA256 = '16610a05a0fd95cb6c288b39783a46b186c1f62936d949827a45635e67391f11'
BOOL_NAMES = ('verory_auth_enabled', 'verory_account_vault_enabled',
              'verory_google_auth_enabled', 'verory_internal_play_account_canary_enabled')
STRING_NAMES = ('google_app_id', 'google_api_key', 'project_id', 'gcm_defaultSenderId',
                'verory_auth_project_id', 'default_web_client_id')


class VerificationFailure(Exception):
    pass


def require(condition, code):
    if not condition:
        raise VerificationFailure(code)


def digest(path):
    info = path.lstat()
    require(stat.S_ISREG(info.st_mode) and not getattr(info, 'st_file_attributes', 0) & 0x400,
            'INPUT_NOT_REGULAR_FILE')
    with path.open('rb') as stream:
        result = hashlib.file_digest(stream, 'sha256').hexdigest()
    after = path.lstat()
    require((info.st_size, info.st_mtime_ns, info.st_ino) ==
            (after.st_size, after.st_mtime_ns, after.st_ino), 'INPUT_CHANGED_DURING_READ')
    return result


def manifest_checks(xml_bytes):
    require(0 < len(xml_bytes) <= 2 * 1024**2 and b'<!' not in xml_bytes and b'\0' not in xml_bytes,
            'MANIFEST_XML_BOUNDARY')
    try:
        root = ET.fromstring(xml_bytes)
    except ET.ParseError:
        raise VerificationFailure('MANIFEST_XML_INVALID') from None
    ns = '{http://schemas.android.com/apk/res/android}'
    require(root.tag == 'manifest' and root.get('package') == 'com.justspeak.app' and
            root.get(ns + 'versionCode') == '88' and root.get(ns + 'versionName') == '1.1.9',
            'MANIFEST_IDENTITY')
    app = root.find('application')
    require(app is not None and app.get(ns + 'debuggable', 'false') == 'false' and
            app.get(ns + 'testOnly', 'false') == 'false' and app.get(ns + 'allowBackup') == 'false',
            'MANIFEST_RELEASE_FLAGS')
    sdk = root.find('uses-sdk')
    return {'package': 'com.justspeak.app', 'versionCode': 88, 'versionName': '1.1.9',
            'debuggable': False, 'testOnly': False, 'allowBackup': False,
            'minSdk': sdk.get(ns + 'minSdkVersion') if sdk is not None else None,
            'targetSdk': sdk.get(ns + 'targetSdkVersion') if sdk is not None else None,
            'manifestXmlSha256': hashlib.sha256(xml_bytes).hexdigest()}


def inspect_zip(path):
    require(0 < path.stat().st_size <= 512 * 1024**2, 'AAB_SIZE')
    with zipfile.ZipFile(path) as archive:
        infos = archive.infolist()
        names = [item.filename for item in infos]
        require(0 < len(infos) <= 60000 and len(set(n.casefold() for n in names)) == len(names),
                'ZIP_DUPLICATE_OR_ENTRY_LIMIT')
        require(sum(x.file_size for x in infos) <= 2 * 1024**3, 'ZIP_EXPANSION_LIMIT')
        signature_blocks = []
        for item in infos:
            name = item.filename
            relative = PurePosixPath(name.rstrip('/'))
            require(not relative.is_absolute() and '\\' not in name and ':' not in name and
                    '..' not in relative.parts and str(relative) == name.rstrip('/') and
                    stat.S_IFMT(item.external_attr >> 16) in (0, stat.S_IFREG, stat.S_IFDIR) and
                    not item.flag_bits & 1 and item.file_size <= 256 * 1024**2, 'ZIP_UNSAFE_MEMBER')
            require(not name.lower().endswith(('.p12', '.pfx', '.jks', '.keystore', '.dpapi', '.pem',
                                               '.key', '.db', '.sqlite', '.sqlite3', '.verorybackup')) and
                    not name.lower().endswith('google-services.json'), 'PROTECTED_FILENAME_IN_AAB')
            if re.fullmatch(r'META-INF/[^/]+\.(RSA|DSA|EC)', name, re.IGNORECASE):
                signature_blocks.append(name)
            # Stream all members to EOF: ZipExtFile checks CRC. Keep a suffix so
            # a private-key marker cannot escape by spanning a read boundary.
            suffix = b''
            with archive.open(item) as stream:
                while block := stream.read(1024**2):
                    sample = suffix + block
                    require(not re.search(rb'-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----', sample),
                            'PRIVATE_KEY_MARKER_IN_AAB')
                    suffix = sample[-96:]
        require('META-INF/MANIFEST.MF' in names and len(signature_blocks) == 1, 'JAR_SIGNATURE_STRUCTURE')
        require({'BundleConfig.pb', 'base/manifest/AndroidManifest.xml', 'base/resources.pb',
                 'base/assets/index.android.bundle'} <= set(names), 'AAB_REQUIRED_MEMBER')
        require(any(re.fullmatch(r'base/dex/classes\d*\.dex', n) for n in names), 'DEX_MISSING')
        libraries = [n for n in names if re.fullmatch(r'[^/]+/lib/[^/]+/[^/]+\.so', n)]
        require(libraries and all(n.split('/')[2] == 'arm64-v8a' for n in libraries) and
                any('hermes' in n.lower() for n in libraries), 'ARM64_OR_HERMES_LIBRARY')
        bundle = archive.read('base/assets/index.android.bundle')
        require(bundle[:8].hex() == 'c61fbc03c103191f', 'HERMES_BYTECODE_MAGIC')
        return {'entryCount': len(infos), 'crcAllMembersRead': True,
                'abi': ['arm64-v8a'], 'nativeLibraryCount': len(libraries),
                'hermesMagic': bundle[:8].hex(), 'hermesBytecodeBytes': len(bundle),
                'hermesBytecodeSha256': hashlib.sha256(bundle).hexdigest(),
                'signatureBlockCount': len(signature_blocks), 'protectedFilenameMatches': 0,
                'privateKeyMarkerMatches': 0,
                'scanLimit': 'Filename and explicit private-key marker checks; not a universal secret detector.'}


def signature_summary(code, raw):
    text = raw.decode('utf-8', errors='replace').lower()
    require(code in (0, 4) and 'jar verified' in text and 'unsigned entries' not in text,
            'JARSIGNER_REJECTED')
    require(not any(word in text for word in ('signature is invalid', 'digest error',
                'has expired', 'is not yet valid', 'disabled algorithm', 'treated as unsigned')),
            'JARSIGNER_UNSAFE_WARNING')
    if code == 4:
        require('self-signed' in text and 'certificate chain is invalid' in text,
                'JARSIGNER_UNEXPECTED_STRICT_ERROR')
    return {'strictExit': code, 'jarVerified': True, 'unsignedEntriesWarning': False,
            'selfSignedWarning': 'self-signed' in text,
            'certificateChainWarning': 'certificate chain is invalid' in text,
            'jarInputStreamWarning': 'jarinputstream' in text,
            'timestampWarning': 'timestamp' in text,
            'warningFree': code == 0 and 'warning:' not in text,
            'stdoutAndStderrSha256': hashlib.sha256(raw).hexdigest()}


# Uses the already pinned aapt2-proto generated parser; no new binary parser.
# Certificates are public and read only from the AAB. Neither JSON configuration
# values nor certificate subjects are printed.
JAVA_SOURCE = r'''import java.io.*;
import java.nio.file.*;
import java.security.*;
import java.util.*;
import java.util.jar.*;
import com.android.aapt.Resources;
class VerifyLocal87Aab {
 static void need(boolean ok,String code) { if(!ok)throw new IllegalStateException(code); }
 static String sha(Path p)throws Exception { MessageDigest d=MessageDigest.getInstance("SHA-256");try(InputStream in=Files.newInputStream(p)){byte[] b=new byte[1048576];int n;while((n=in.read(b))!=-1)d.update(b,0,n);}return HexFormat.of().formatHex(d.digest()); }
 static Resources.Item item(Resources.ResourceTable table,String type,String name) {
  List<Resources.Item> hits=new ArrayList<>();
  for(Resources.Package p:table.getPackageList())if(p.getPackageName().equals("com.justspeak.app"))
   for(Resources.Type t:p.getTypeList())if(t.getName().equals(type))
    for(Resources.Entry e:t.getEntryList())if(e.getName().equals(name)) {
     need(e.getConfigValueCount()==1,"RESOURCE_CONFIG_COUNT");
     Resources.Value v=e.getConfigValue(0).getValue();need(v.hasItem(),"RESOURCE_ITEM");hits.add(v.getItem());
    }
  need(hits.size()==1,"RESOURCE_ENTRY_COUNT");return hits.get(0);
 }
 public static void main(String[] args) {
  try {
   need(args.length==4,"ARGUMENTS");Path candidate=Path.of(args[0]);Path prior=Path.of(args[1]);
   need(args[2].matches("[A-F0-9]{64}")&&args[3].matches("[a-f0-9]{64}"),"EXPECTED_PINS");
   need(sha(prior).equals(args[3]),"PRIOR_AAB_DIGEST");String before=sha(candidate);
   int entries=0,payload=0,signed=0;Set<String> signers=new TreeSet<>();Resources.ResourceTable fresh,old;
   try(JarFile jar=new JarFile(candidate.toFile(),true)) {
    Enumeration<JarEntry> all=jar.entries();byte[] block=new byte[1048576];
    while(all.hasMoreElements()) {
     JarEntry entry=all.nextElement();entries++;if(entry.isDirectory())continue;
     try(InputStream in=jar.getInputStream(entry)){while(in.read(block)!=-1){}}
     String upper=entry.getName().toUpperCase(Locale.ROOT);
     boolean metadata=upper.equals("META-INF/MANIFEST.MF")||upper.matches("META-INF/[^/]+\\.(SF|RSA|DSA|EC)")||upper.startsWith("META-INF/SIG-");
     if(metadata)continue;payload++;CodeSigner[] code=entry.getCodeSigners();need(code!=null&&code.length==1,"UNSIGNED_OR_MULTISIGNED_PAYLOAD");
     byte[] cert=code[0].getSignerCertPath().getCertificates().get(0).getEncoded();String pin=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(cert)).toUpperCase(Locale.ROOT);
     need(pin.equals(args[2]),"PAYLOAD_SIGNER_MISMATCH");signers.add(pin);signed++;
    }
    try(InputStream in=jar.getInputStream(jar.getJarEntry("base/resources.pb"))){fresh=Resources.ResourceTable.parseFrom(in);}
   }
   need(payload>0&&payload==signed&&signers.size()==1,"JAR_PAYLOAD_COVERAGE");
   try(JarFile jar=new JarFile(prior.toFile(),true);InputStream in=jar.getInputStream(jar.getJarEntry("base/resources.pb"))){old=Resources.ResourceTable.parseFrom(in);}
   String[] bools={"verory_auth_enabled","verory_account_vault_enabled","verory_google_auth_enabled","verory_internal_play_account_canary_enabled"};
   for(String name:bools){Resources.Item i=item(fresh,"bool",name);need(i.hasPrim()&&i.getPrim().getBooleanValue(),"RELEASE_RESOURCE_BOOL_FALSE");}
   String[] strings={"google_app_id","google_api_key","project_id","gcm_defaultSenderId","verory_auth_project_id","default_web_client_id"};
   for(String name:strings){Resources.Item a=item(fresh,"string",name),b=item(old,"string",name);need(a.hasStr()&&b.hasStr()&&!a.getStr().getValue().isEmpty()&&a.getStr().getValue().equals(b.getStr().getValue()),"FIREBASE_RESOURCE_MISMATCH");}
   need(before.equals(sha(candidate)),"AAB_CHANGED_DURING_JAVA_VERIFY");
   System.out.print("{\"status\":\"SIGNED_PAYLOAD_AND_RESOURCES_VERIFIED\",\"aabSha256\":\""+before+"\",\"allFileEntriesRead\":true,\"entryCount\":"+entries+",\"payloadEntries\":"+payload+",\"signedPayloadEntries\":"+signed+",\"unsignedPayloadEntries\":0,\"signerCertificateSha256\":\""+args[2]+"\",\"trueResourceBooleans\":4,\"firebaseResourceValuesMatchedAlpha87\":6,\"privateInputsRead\":0}");
  } catch(Throwable e){String code=e instanceof IllegalStateException?e.getMessage():e.getClass().getSimpleName();if(code==null||!code.matches("[A-Za-z0-9_]{1,80}"))code="VERIFICATION_FAILED";System.out.print("{\"status\":\"FAILED\",\"error\":\""+code+"\"}");System.exit(1);}
 }
}
'''


def verify(args):
    repo = Path(__file__).resolve().parents[2]
    aab = Path(args.aab).resolve(strict=True)
    prior = Path(args.prior_aab).resolve(strict=True)
    out = Path(args.output_dir)
    require(not out.exists(), 'OUTPUT_DIRECTORY_MUST_BE_NEW')
    initial = digest(aab)
    require(digest(prior) == ALPHA87_SHA256, 'ALPHA87_INPUT_HASH')
    policy = json.loads(Path(args.policy).read_text(encoding='utf-8-sig'))
    require(policy.get('applicationId') == 'com.justspeak.app' and
            policy.get('certificateSha256') == UPLOAD_CERT, 'PUBLIC_SIGNING_POLICY')
    receipt_path = repo / 'artifacts/release004-alpha87-offline-qa-20261105/bundletool-runtime-official-sha1.json'
    require(digest(receipt_path) == TOOL_RECEIPT_SHA256, 'TOOL_RECEIPT_HASH')
    records = json.loads(receipt_path.read_bytes())
    require(len(records) == 13 and all(r['officialChecksumMatches'] for r in records), 'TOOL_RECEIPT')
    jars = []
    for record in records:
        group, name, version = record['coordinate'].split(':')
        jar = Path(args.cache_root) / group / name / version / record['sha1'] / (name + '-' + version + '.jar')
        require(jar.stat().st_size == record['bytes'] and digest(jar) == record['sha256'], 'PUBLIC_TOOL_DIGEST')
        jars.append(str(jar))
    jdk = Path(args.jdk)
    require((jdk / 'bin/java.exe').is_file() and (jdk / 'bin/jarsigner.exe').is_file(), 'JDK_MISSING')
    out.mkdir(parents=False)
    (out / 'home').mkdir()
    (out / 'temp').mkdir()
    report = {'schemaVersion': 1, 'status': 'VERIFYING', 'sourceSha': APP_SHA,
              'aabSha256': initial, 'aabBytes': aab.stat().st_size,
              'verificationTools': {'bundletool': '1.18.1', 'verifiedRuntimeJars': 13},
              'privateKeyReads': 0, 'passwordReads': 0, 'firebaseConfigurationReads': 0,
              'gradleCalls': 0, 'signingCalls': 0, 'deviceCalls': 0,
              'AAB_READY': False, 'PRODUCTION_NO_GO': True}
    environment = {'SystemRoot': os.environ['SystemRoot'], 'WINDIR': os.environ['SystemRoot'],
                   'PATH': str(jdk / 'bin') + os.pathsep + str(Path(os.environ['SystemRoot']) / 'System32'),
                   'JAVA_HOME': str(jdk), 'USERPROFILE': str(out / 'home'), 'HOME': str(out / 'home'),
                   'TEMP': str(out / 'temp'), 'TMP': str(out / 'temp')}
    started = time.monotonic()

    def run(name, command):
        result = subprocess.run(command, cwd=out, env=environment, stdin=subprocess.DEVNULL,
                                capture_output=True, timeout=90,
                                creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        require(len(result.stdout) + len(result.stderr) <= 8 * 1024**2, 'TOOL_OUTPUT_LIMIT')
        for suffix, body in [('stdout.local.log', result.stdout), ('stderr.local.log', result.stderr)]:
            with (out / (name + '.' + suffix)).open('xb') as stream:
                stream.write(body)
        return result

    try:
        report['zip'] = inspect_zip(aab)
        helper = out / 'VerifyLocal87Aab.java'
        with helper.open('x', encoding='utf-8') as stream:
            stream.write(JAVA_SOURCE)
        java = [str(jdk / 'bin/java.exe'), '-Duser.home=' + str(out / 'home'),
                '-Djava.io.tmpdir=' + str(out / 'temp'), '-Duser.language=en', '-Duser.country=US']
        proof = run('jar-payload-resources', java + ['-cp', os.pathsep.join(jars), str(helper),
                    str(aab), str(prior), UPLOAD_CERT, ALPHA87_SHA256])
        require(proof.returncode == 0, 'JAVA_PAYLOAD_RESOURCE_VERIFICATION_FAILED')
        report['jarPayloadAndResources'] = json.loads(proof.stdout)
        require(report['jarPayloadAndResources']['aabSha256'] == initial and
                report['jarPayloadAndResources']['entryCount'] == report['zip']['entryCount'], 'JAVA_PROOF_BINDING')
        signer = run('jarsigner', [str(jdk / 'bin/jarsigner.exe'), '-J-Duser.language=en',
                     '-J-Duser.country=US', '-J-Duser.home=' + str(out / 'home'),
                     '-J-Djava.io.tmpdir=' + str(out / 'temp'), '-J-Dcom.sun.security.enableCRLDP=false',
                     '-verify', '-strict', '-verbose', '-certs', str(aab)])
        report['jarsigner'] = signature_summary(signer.returncode, signer.stdout + signer.stderr)
        manifest = run('manifest', java + ['-cp', os.pathsep.join(jars),
                       'com.android.tools.build.bundletool.BundleToolMain', 'dump', 'manifest',
                       '--bundle=' + str(aab), '--module=base'])
        require(manifest.returncode == 0, 'BUNDLETOOL_MANIFEST_FAILED')
        report['manifest'] = manifest_checks(manifest.stdout)
        report['resourceBooleanNames'] = list(BOOL_NAMES)
        report['firebaseComparedResourceNames'] = list(STRING_NAMES)
        report['postVerificationAabSha256'] = digest(aab)
        require(report['postVerificationAabSha256'] == initial, 'AAB_CHANGED')
        report['status'] = 'SIGNED_AAB_ARTIFACT_VERIFIED'
        report['limitation'] = 'Artifact verification is not device QA, production approval or confirmation of all BuildConfig feature fields.'
    except Exception as error:
        report['status'] = 'VERIFICATION_FAILED'
        report['failureCode'] = str(error) if isinstance(error, VerificationFailure) else type(error).__name__
    finally:
        report['elapsedSeconds'] = round(time.monotonic() - started, 3)
        with (out / 'aab-verification.json').open('x', encoding='utf-8') as stream:
            json.dump(report, stream, ensure_ascii=False, indent=2)
            stream.write('\n')
    print(json.dumps(report, ensure_ascii=False, separators=(',', ':')))
    return 0 if report['status'] == 'SIGNED_AAB_ARTIFACT_VERIFIED' else 1


def main():
    repo = Path(__file__).resolve().parents[2]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--aab', required=True)
    parser.add_argument('--output-dir', required=True)
    parser.add_argument('--prior-aab', default=str(repo / 'artifacts/notes-header-release-20261026/Maeil_OPIc_v87_notes_header.aab'))
    parser.add_argument('--policy', default=str(repo / 'android/play-upload-signing-policy.json'))
    parser.add_argument('--jdk', default='C:/Program Files/Eclipse Adoptium/jdk-21.0.11.10-hotspot')
    parser.add_argument('--cache-root', default='C:/opbuild/myopic-e091cb37/gradle-home/caches/modules-2/files-2.1')
    args = parser.parse_args()
    try:
        return verify(args)
    except Exception as error:
        # Preflight can fail before a new output directory exists. Do not emit
        # a traceback containing local paths or raw public-tool/config details.
        code = str(error) if isinstance(error, VerificationFailure) else type(error).__name__
        print(json.dumps({'status': 'VERIFICATION_PREFLIGHT_FAILED', 'failureCode': code,
                          'gradleCalls': 0, 'signingCalls': 0, 'privateInputsRead': 0}))
        return 1


if __name__ == '__main__':
    sys.exit(main())
