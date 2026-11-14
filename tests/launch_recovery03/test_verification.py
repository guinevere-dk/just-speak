from pathlib import Path
import hashlib
import io
import json
import os
import tempfile
import unittest
from unittest.mock import patch
import zipfile
import xml.etree.ElementTree as ET

from scripts.launch_recovery03 import verification as v

ROOT=Path(__file__).resolve().parents[2]


class OfficialCacheTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.base=(ROOT/'coordination/reports/RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-EVIDENCE/verification-metadata-a3-candidate.xml').read_bytes().replace(b'\r\n',b'\n')

    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name).resolve();self.calls=[]
        self.addCleanup(self.tmp.cleanup)
        self.key=('example.public','library','1.2.3','library-1.2.3.aar');self.body=b'public fixture archive'
        self.path=self.add(self.key,self.body)

    def add(self,key,raw):
        g,m,version,name=key;p=self.root/g/m/version/hashlib.sha1(raw).hexdigest()/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(raw);return p

    def fetch(self,url,limit):
        self.calls.append(url)
        if url.endswith('.sha256'):body=hashlib.sha256(self.body).hexdigest().encode()
        elif url.endswith('.sha1'):body=hashlib.sha1(self.body).hexdigest().encode()
        else:body=self.body
        return {'url':url,'status':200,'body':body}

    def test_new_official_artifact_preserves_all821_and_three_alternatives(self):
        out=v.verify_observed_cache(self.root,self.base,self.fetch)
        old=v._pins(self.base);new=v._pins(out['xml_bytes'])
        self.assertTrue(all(new[k]==x for k,x in old.items()));self.assertEqual(new[self.key],(hashlib.sha256(self.body).hexdigest(),))
        self.assertEqual(out['summary']['checksumCount'],822);self.assertEqual(out['summary']['requests'],3)
        self.assertFalse(out['summary']['generatedGradleMetadataTrusted']);self.assertFalse(out['summary']['AAB_READY'])
        self.assertEqual(self.path.read_bytes(),self.body)

    def test_existing_pin_match_causes_no_download(self):
        # Bind a reviewed real file body without modifying the production pin.
        key=('org.jetbrains.kotlin.plugin.serialization','org.jetbrains.kotlin.plugin.serialization.gradle.plugin',
             '1.9.24','org.jetbrains.kotlin.plugin.serialization.gradle.plugin-1.9.24.pom')
        p=ROOT/'coordination/reports/RELEASE-004-LAUNCH-RECOVERY-02-POM-REVIEW-EVIDENCE/official-pom-bytes.json'
        raw=json.loads(p.read_bytes())['maven-central']['utf8'].encode()
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder).resolve();target=root/key[0]/key[1]/key[2]/hashlib.sha1(raw).hexdigest()/key[3];target.parent.mkdir(parents=True);target.write_bytes(raw)
            out=v.verify_observed_cache(root,self.base,lambda *_:self.fail('existing pins must not redownload'))
        self.assertEqual(out['summary']['requests'],0);self.assertEqual(out['summary']['addedArtifacts'],0)

    def test_unpadded_gradle_sha1_address_is_verified_without_path_mutation(self):
        raw=next(str(i).encode() for i in range(1000) if hashlib.sha1(str(i).encode()).hexdigest().startswith('0'))
        full=hashlib.sha1(raw).hexdigest()
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder).resolve();target=root/'example.public/library/1.2.3'/full.lstrip('0')/'library-1.2.3.aar'
            target.parent.mkdir(parents=True);target.write_bytes(raw)
            original=self.body;self.body=raw
            try:out=v.verify_observed_cache(root,self.base,self.fetch)
            finally:self.body=original
            self.assertEqual(out['summary']['addedArtifacts'],1)
            self.assertEqual(target.read_bytes(),raw)
            self.assertEqual(v._pins(out['xml_bytes'])[self.key],(hashlib.sha256(raw).hexdigest(),))
            self.assertFalse((target.parent.parent/full).exists())

    def test_unpadded_sha1_address_does_not_accept_different_bytes(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder).resolve();target=root/'example.public/library/1.2.3/1/library-1.2.3.aar'
            target.parent.mkdir(parents=True);target.write_bytes(self.body)
            with self.assertRaisesRegex(v.VerificationError,'CACHE_CONTENT_ADDRESS_MISMATCH'):
                v.verify_observed_cache(root,self.base,self.fetch)
            self.assertEqual(self.calls,[])

    def test_two_previously_approved_pom_variants_both_keep_exact_pins(self):
        key=('org.jetbrains.kotlin.plugin.serialization','org.jetbrains.kotlin.plugin.serialization.gradle.plugin',
             '1.9.24','org.jetbrains.kotlin.plugin.serialization.gradle.plugin-1.9.24.pom')
        bodies=json.loads((ROOT/'coordination/reports/RELEASE-004-LAUNCH-RECOVERY-02-POM-REVIEW-EVIDENCE/official-pom-bytes.json').read_bytes())
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder).resolve()
            for row in bodies.values():
                raw=row['utf8'].encode();p=root/key[0]/key[1]/key[2]/hashlib.sha1(raw).hexdigest()/key[3]
                p.parent.mkdir(parents=True);p.write_bytes(raw)
            out=v.verify_observed_cache(root,self.base,lambda *_:self.fail('already approved variants must not redownload'))
            self.assertEqual(out['summary']['observedFiles'],2)
            self.assertEqual(out['summary']['observedUniqueArtifacts'],1)
            self.assertEqual(v._pins(out['xml_bytes'])[key],v._pins(self.base)[key])

    def test_authenticated_module_maps_only_same_coordinate_filename(self):
        modulekey=self.key[:3]+('library-1.2.3.module',)
        remote='library-release.aar'
        module=json.dumps({'variants':[{'files':[{'name':self.key[3],'url':remote,'size':len(self.body),'sha256':hashlib.sha256(self.body).hexdigest()}]}]}).encode()
        self.add(modulekey,module)
        def fetch(url,limit):
            self.calls.append(url);name=url.rsplit('/',1)[-1]
            raw=module if name.startswith(modulekey[3]) else self.body
            if name.endswith('.sha256'):raw=hashlib.sha256(raw).hexdigest().encode()
            elif name.endswith('.sha1'):raw=hashlib.sha1(raw).hexdigest().encode()
            return {'url':url,'status':200,'body':raw}
        out=v.verify_observed_cache(self.root,self.base,fetch)
        artifact=next(r for r in out['provenance'] if r['name']==self.key[3])
        self.assertTrue(artifact['officialUrl'].endswith('/'+remote))
        self.assertEqual(artifact['moduleFileMapping']['moduleSha256'],hashlib.sha256(module).hexdigest())
        self.assertTrue(self.calls[0].endswith('.module'))
        self.assertEqual(v._pins(out['xml_bytes'])[self.key],(hashlib.sha256(self.body).hexdigest(),))

    def test_module_alias_rejects_url_escape_or_checksum_change(self):
        for url in ('../other.aar','https://other.example/a.aar','dir/a.aar'):
            raw=json.dumps({'variants':[{'files':[{'name':'a.aar','url':url,'size':1,'sha256':'0'*64}]}]}).encode()
            with self.assertRaisesRegex(v.VerificationError,'MODULE_ALIAS_FILENAME'):
                v._module_file_aliases(('g','a','1','a.module'),raw)
            self.assertEqual(v._module_file_aliases(('g','a','1','a.module'),raw,{('g','a','1','different.aar')}),{})
            with self.assertRaisesRegex(v.VerificationError,'MODULE_ALIAS_FILENAME'):
                v._module_file_aliases(('g','a','1','a.module'),raw,{('g','a','1','a.aar')})

    def test_conflicting_aliases_from_separate_modules_are_rejected(self):
        def module(name,url):
            raw=json.dumps({'variants':[{'files':[{'name':'cached.aar','url':url,'size':1,'sha256':'a'*64}]}]}).encode()
            return v._module_file_aliases(('g','a','1',name),raw)
        aliases={};v._merge_module_aliases(aliases,module('first.module','first.aar'))
        before=dict(aliases)
        with self.assertRaisesRegex(v.VerificationError,'MODULE_ALIAS_CONFLICT'):
            v._merge_module_aliases(aliases,module('second.module','second.aar'))
        self.assertEqual(aliases,before)

    def test_gnu_checksum_format_requires_exact_digest_and_filename(self):
        h=hashlib.sha1(self.body).hexdigest()
        self.assertEqual(v._parse_published_checksum((h+'  /public/repository/library-1.2.3.aar\n').encode(),'sha1',self.key[3]),h)
        for body in ((h+'  different.aar').encode(),(h+'  ../library-1.2.3.aar').encode(),(h+'\n'+h).encode()):
            with self.assertRaises(v.VerificationError):v._parse_published_checksum(body,'sha1',self.key[3])
        def fetch(url,limit):
            r=self.fetch(url,limit)
            if url.endswith('.sha1'):r['body']=('0'*40+'  '+self.key[3]).encode()
            return r
        with self.assertRaisesRegex(v.VerificationError,'OFFICIAL_CHECKSUM_MISMATCH'):
            v.verify_observed_cache(self.root,self.base,fetch)

    def test_official_byte_mismatch_stops_without_fallback(self):
        def fetch(url,limit):self.calls.append(url);return {'url':url,'status':200,'body':b'different'}
        with self.assertRaisesRegex(v.VerificationError,'OFFICIAL_CACHE_BYTES_MISMATCH'):v.verify_observed_cache(self.root,self.base,fetch)
        self.assertEqual(len(self.calls),1)

    def test_official_404_can_try_next_exact_repository(self):
        def fetch(url,limit):
            if url.startswith(v.REPOSITORIES[0]):self.calls.append(url);return {'url':url,'status':404,'body':b''}
            return self.fetch(url,limit)
        out=v.verify_observed_cache(self.root,self.base,fetch)
        self.assertTrue(out['provenance'][0]['officialUrl'].startswith(v.REPOSITORIES[1]));self.assertEqual(len(self.calls),4)

    def test_redirect_or_error_rejected(self):
        for response in ({'url':'https://untrusted.example/file','status':200,'body':self.body},{'url':'same','status':302,'body':b''}):
            def fetch(url,limit):return {**response,'url':url if response['url']=='same' else response['url']}
            with self.assertRaises(v.VerificationError):v.verify_observed_cache(self.root,self.base,fetch)

    def test_no_published_checksum_stops(self):
        def fetch(url,limit):return {'url':url,'status':404,'body':b''} if url.endswith(('.sha1','.sha256')) else self.fetch(url,limit)
        with self.assertRaisesRegex(v.VerificationError,'OFFICIAL_CHECKSUM_ABSENT'):v.verify_observed_cache(self.root,self.base,fetch)

    def test_portal_cdn_redirect_requires_official_bytes_and_sidecars(self):
        def fetch(url,limit):
            if not url.startswith(v.REPOSITORIES[2]):return {'url':url,'status':404,'body':b''}
            result=self.fetch(url,limit)
            final=url.replace(v.REPOSITORIES[2]+'/example/public/','https://plugins-artifacts.gradle.org/example.public/')
            return {**result,'url':final,'redirects':[{'from':url,'to':final,'status':303}]}
        out=v.verify_observed_cache(self.root,self.base,fetch)
        row=out['provenance'][0]
        self.assertEqual(len(row['originAttempts'][-1]['redirects']),1)
        self.assertTrue(row['officialFinalUrl'].startswith('https://plugins-artifacts.gradle.org/'))
        self.assertEqual(out['summary']['requests'],8)
        self.assertFalse(row['independentPublisherSignatureVerified'])
        def bad_checksum(url,limit):
            result=fetch(url,limit)
            if url.endswith('.sha256') and result['status']==200:result['body']=b'0'*64
            return result
        with self.assertRaisesRegex(v.VerificationError,'OFFICIAL_CHECKSUM_MISMATCH'):
            v.verify_observed_cache(self.root,self.base,bad_checksum)

    def test_redirect_contract_rejects_host_path_credentials_cycles_and_four_hops(self):
        start=v.REPOSITORIES[2]+'/example/public/library/1.2.3/library-1.2.3.aar'
        good='https://plugins-artifacts.gradle.org/example.public/library/1.2.3/library-1.2.3.aar'
        central=v.REPOSITORIES[0]+'/example/public/library/1.2.3/library-1.2.3.aar'
        v.validate_redirect_chain(start,central,[{'from':start,'to':good,'status':303},{'from':good,'to':central,'status':302}])
        for target in (good.replace('https:','http:'),good+'?token=x',good+'#fragment',good.replace('https://','https://user@'),good.replace('plugins-artifacts.gradle.org','unknown.invalid'),good.replace('/1.2.3/','/9.9.9/'),good.replace('.aar','.pom'),good.replace('example.public','different.group')):
            with self.subTest(target=target),self.assertRaises(v.VerificationError):
                v.validate_redirect_chain(start,target,[{'from':start,'to':target,'status':302}])
        with self.assertRaises(v.VerificationError):v.validate_redirect_chain(start,good,[{'from':start,'to':good,'status':302}]*4)
        with self.assertRaises(v.VerificationError):v.validate_redirect_chain(central,good,[{'from':central,'to':good,'status':302}])
        with self.assertRaises(v.VerificationError):v.validate_redirect_chain(start,good,[{'from':start,'to':good,'status':302},{'from':good,'to':good,'status':302}])

    def content_address_fetch(self,url,limit,wrong_hash=False,no_sidecar=False):
        if not url.startswith(v.REPOSITORIES[2]):return {'url':url,'status':404,'body':b''}
        if no_sidecar and url.endswith(('.sha256','.sha1')):return {'url':url,'status':404,'body':b''}
        result=self.fetch(url,limit);pin='0'*64 if wrong_hash else hashlib.sha256(result['body']).hexdigest()
        suffix=url[len(v.REPOSITORIES[2]):];head,name=suffix.rsplit('/',1)
        final='https://plugins-artifacts.gradle.org'+head.replace('/example/public/','/example.public/')+'/'+pin+'/'+name
        return {**result,'url':final,'redirects':[{'from':url,'to':final,'status':303}]}

    def test_exact_cdn_content_address_preserves_pins_and_publisher_checks(self):
        out=v.verify_observed_cache(self.root,self.base,self.content_address_fetch)
        old=v._pins(self.base);new=v._pins(out['xml_bytes'])
        self.assertTrue(all(new[k]==pin for k,pin in old.items()))
        row=out['provenance'][0]
        self.assertEqual(row['originAttempts'][-1]['redirectContentAddresses'],[hashlib.sha256(self.body).hexdigest()])
        self.assertEqual(set(row['publishedChecksums']),{'sha256','sha1'})
        self.assertEqual(out['summary']['originalPinsPreserved'],821)
        self.assertEqual(out['summary']['originalAlternativesPreserved'],3)
        # A CDN content address is not an automatic replacement for sidecars.
        with self.assertRaisesRegex(v.VerificationError,'OFFICIAL_CHECKSUM_ABSENT'):
            v.verify_observed_cache(self.root,self.base,lambda url,limit:self.content_address_fetch(url,limit,no_sidecar=True))

    def test_cdn_content_address_body_mismatch_stops(self):
        with self.assertRaisesRegex(v.VerificationError,'OFFICIAL_CONTENT_ADDRESS_MISMATCH'):
            v.verify_observed_cache(self.root,self.base,lambda url,limit:self.content_address_fetch(url,limit,wrong_hash=True))

    def test_cdn_content_address_extra_or_wrong_shape_rejected(self):
        start=v.REPOSITORIES[2]+'/example/public/library/1.2.3/library-1.2.3.aar'
        base='https://plugins-artifacts.gradle.org/example.public/library/1.2.3/'
        for segment in ('a'*63,'a'*65,'a'*64+'/'+('b'*64),'0'*64+'/different'):
            target=base+segment+'/library-1.2.3.aar'
            with self.subTest(segment=segment),self.assertRaises(v.VerificationError):
                v.validate_redirect_chain(start,target,[{'from':start,'to':target,'status':303}])

    def test_sha1_only_is_not_pgp_verified(self):
        def fetch(url,limit):return {'url':url,'status':404,'body':b''} if url.endswith('.sha256') else self.fetch(url,limit)
        out=v.verify_observed_cache(self.root,self.base,fetch)
        self.assertEqual(set(out['provenance'][0]['publishedChecksums']),{'sha1'});self.assertFalse(out['summary']['independentPublisherSignatureVerified'])

    def test_bad_sidecar_fails(self):
        def fetch(url,limit):return {'url':url,'status':200,'body':b'0'*64} if url.endswith('.sha256') else self.fetch(url,limit)
        with self.assertRaisesRegex(v.VerificationError,'OFFICIAL_CHECKSUM_MISMATCH'):v.verify_observed_cache(self.root,self.base,fetch)

    def test_existing_mismatch_never_becomes_new_alternative(self):
        key=('com.google.code.gson','gson-parent','2.8.9','gson-parent-2.8.9.pom');self.add(key,self.body)
        with self.assertRaisesRegex(v.VerificationError,'EXISTING_POLICY_HASH_MISMATCH'):v.verify_observed_cache(self.root,self.base,self.fetch)

    def test_cache_content_address_tampering(self):
        self.path.write_bytes(self.body+b' changed')
        with self.assertRaisesRegex(v.VerificationError,'CACHE_CONTENT_ADDRESS_MISMATCH'):v.verify_observed_cache(self.root,self.base,self.fetch)
        self.assertEqual(self.calls,[])

    def test_existing_hash_alternatives_and_base_pin_cannot_be_changed(self):
        with self.assertRaisesRegex(v.VerificationError,'BASE_POLICY_PIN'):v.verify_observed_cache(self.root,self.base+b' ',self.fetch)

    def test_duplicate_identity_different_bytes_rejected(self):
        self.add(self.key,b'secondcontent')
        with self.assertRaises(v.VerificationError):v.verify_observed_cache(self.root,self.base,self.fetch)

    def test_bounds_and_hardlinks_fail_before_fetch(self):
        with patch.object(v,'MAX_FILES',0):
            with self.assertRaisesRegex(v.VerificationError,'CACHE_TOTAL_LIMIT'):v.verify_observed_cache(self.root,self.base,self.fetch)
        with patch.object(v,'MAX_BYTES',1):
            with self.assertRaisesRegex(v.VerificationError,'CACHE_TOTAL_LIMIT'):v.verify_observed_cache(self.root,self.base,self.fetch)
        link=self.path.with_name('linked-1.2.3.aar');os.link(self.path,link)
        with self.assertRaisesRegex(v.VerificationError,'CACHE_SPECIAL_OR_HARDLINK'):v.verify_observed_cache(self.root,self.base,self.fetch)


class UnsignedAabTests(unittest.TestCase):
    manifest=b'<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.justspeak.app" android:versionCode="88" android:versionName="1.1.9"><application android:debuggable="false"/></manifest>'
    def fixture(self,extra=None,remove=()):
        data={'BundleConfig.pb':b'fixture','base/manifest/AndroidManifest.xml':b'fixture','base/resources.pb':b'fixture',
            'base/dex/classes.dex':b'dex fixture','base/assets/index.android.bundle':bytes.fromhex('c61fbc03c103191f')+b'Hermes fixture',
            'base/lib/arm64-v8a/libhermes.so':b'native fixture'}
        data.update(extra or {})
        for k in remove:data.pop(k)
        buf=io.BytesIO()
        with zipfile.ZipFile(buf,'w') as z:
            for name,raw in data.items():z.writestr(name,raw)
        raw=buf.getvalue();proof={'aabSha256':hashlib.sha256(raw).hexdigest(),'allEntriesRead':True,'signedEntryCount':0,'entryCount':len(data),'verifier':'java.util.jar.JarFile'}
        return raw,proof

    def test_unsigned_structural_candidate_not_play_go(self):
        raw,proof=self.fixture();out=v.inspect_unsigned_aab(raw,self.manifest,proof)
        self.assertEqual(out['status'],'UNSIGNED_AAB_CANDIDATE');self.assertFalse(out['AAB_READY']);self.assertTrue(out['PRODUCTION_NO_GO'])

    def test_signature_metadata_keys_and_other_abi_rejected(self):
        for name in ('META-INF/CERT.RSA','META-INF/CERT.SF','META-INF/SIG-KEY','base/assets/key.p12','base/lib/x86/libhermes.so','../bad'):
            raw,proof=self.fixture({name:b'fixture'})
            with self.subTest(name=name),self.assertRaises(v.VerificationError):v.inspect_unsigned_aab(raw,self.manifest,proof)

    def test_wrong_manifest_identity_debug_or_dtd_rejected(self):
        raw,proof=self.fixture()
        for xml in (self.manifest.replace(b'"88"',b'"87"'),self.manifest.replace(b'com.justspeak.app',b'com.justspeak.app.qa'),self.manifest.replace(b'debuggable="false"',b'debuggable="true"'),b'<!DOCTYPE manifest>'+self.manifest):
            with self.assertRaises(v.VerificationError):v.inspect_unsigned_aab(raw,xml,proof)

    def test_missing_hermes_dex_bundle_and_corrupt_zip_rejected(self):
        for remove in ('base/assets/index.android.bundle','base/dex/classes.dex','BundleConfig.pb'):
            raw,proof=self.fixture(remove=(remove,))
            with self.assertRaises(v.VerificationError):v.inspect_unsigned_aab(raw,self.manifest,proof)
        raw,proof=self.fixture({'base/assets/index.android.bundle':b'javascript text'})
        with self.assertRaisesRegex(v.VerificationError,'AAB_HERMES_MAGIC'):v.inspect_unsigned_aab(raw,self.manifest,proof)

    def test_jar_proof_must_bind_exact_aab_and_every_entry(self):
        raw,proof=self.fixture()
        for key,value in (('aabSha256','0'*64),('allEntriesRead',False),('signedEntryCount',1),('entryCount',1),('verifier','jarsigner exit0')):
            with self.subTest(key=key),self.assertRaises(v.VerificationError):v.inspect_unsigned_aab(raw,self.manifest,{**proof,key:value})


if __name__=='__main__':unittest.main()
