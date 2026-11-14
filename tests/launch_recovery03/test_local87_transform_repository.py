import hashlib,json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from scripts.launch_recovery03 import local87_transform_repository as m

class TransformRepositoryTests(unittest.TestCase):
    def fixture(self,root):
        pins={};proof=[];origins={'origins':{'central':{}}};hashes={}
        for suffix in ('pom','jar'):
            raw=('central public '+suffix).encode();sha=hashlib.sha256(raw).hexdigest();hashes[suffix]=sha
            name=m.GAV[1]+'-'+m.GAV[2]+'.'+suffix;key=(*m.GAV,name)
            source=root.joinpath(*m.GAV,hashlib.sha1(raw).hexdigest(),name)
            source.parent.mkdir(parents=True);source.write_bytes(raw);pins[key]=(sha,)
            proof.append(dict(zip(('group','module','version','name'),key))|{'sha256':sha,'bytes':len(raw),'status':'EXISTING_REVIEWED_PIN_MATCH'})
            origins['origins']['central'][suffix]={'sha256':sha,'bytes':len(raw),'sha1':hashlib.sha1(raw).hexdigest(),'checksumMatch':True,'publishedChecksums':{'sha1':hashlib.sha1(raw).hexdigest()}}
        return pins,proof,origins,hashes

    def select(self,root,pins,proof,origins,hashes):
        with patch.object(m,'POM_SHA',hashes['pom']),patch.object(m,'CENTRAL_SHA',hashes['jar']):
            return m.select_files(root,pins,proof,origins)

    def test_exact_central_pair_selected_preserving_other_variant(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td);args=self.fixture(root);jar=next(root.glob('*/*/*/*/*.jar'))
            other=jar.parent.parent/'other'/jar.name;other.parent.mkdir();other.write_bytes(b'other reviewed variant')
            before={p:p.read_bytes() for p in root.glob('*/*/*/*/*')}
            rows=self.select(root,*args)
            self.assertEqual([r['relativePath'].split('.')[-1] for r in rows],['pom','jar'])
            self.assertEqual(before,{p:p.read_bytes() for p in before})
            self.assertTrue(all(r['relativePath'].startswith('com/android/tools/build/transform-api/') for r in rows))

    def test_pin_provenance_checksum_and_tamper_rejected(self):
        for defect,code in [('pin','REVIEWED_POLICY_DIGEST'),('proof','POM_REVIEWED_PROVENANCE'),('checksum','CENTRAL_OFFICIAL_PROVENANCE'),('tamper','EXACT_ONE_CENTRAL_SOURCE')]:
            with self.subTest(defect=defect),tempfile.TemporaryDirectory() as td:
                root=Path(td);pins,proof,origins,hashes=self.fixture(root)
                if defect=='pin':pins.clear()
                if defect=='proof':proof.clear()
                if defect=='checksum':origins['origins']['central']['pom']['checksumMatch']=False
                if defect=='tamper':next(root.glob('*/*/*/*/*.pom')).write_bytes(b'tampered')
                with self.assertRaisesRegex(ValueError,code):self.select(root,pins,proof,origins,hashes)

    def test_duplicate_matching_source_rejected(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td);args=self.fixture(root);p=next(root.glob('*/*/*/*/*.pom'))
            duplicate=p.parent.parent/'duplicate'/p.name;duplicate.parent.mkdir();duplicate.write_bytes(p.read_bytes())
            with self.assertRaisesRegex(ValueError,'EXACT_ONE_CENTRAL_SOURCE'):self.select(root,*args)

    def test_create_never_overwrites(self):
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/'manifest.json';m.create(p,b'first')
            with self.assertRaises(FileExistsError):m.create(p,b'second')
            self.assertEqual(p.read_bytes(),b'first')

    def test_frozen_public_inputs_select_without_mutation(self):
        root=Path(__file__).resolve().parents[2];proof=root/m.PROOF
        policy=(proof/'transform-api-candidate-verification.xml').read_bytes()
        origins=(proof/'transform-api-official-origins.json').read_bytes();provenance=(proof/'cache-provenance.json').read_bytes()
        self.assertEqual(m.digest(policy),m.POLICY_SHA);self.assertEqual(m.digest(origins),m.ORIGINS_SHA);self.assertEqual(m.digest(provenance),m.PROVENANCE_SHA)
        pins=m.v._pins(policy)
        self.assertIn(m.CENTRAL_SHA,pins[(*m.GAV,m.GAV[1]+'-'+m.GAV[2]+'.jar')])
        self.assertIn(m.POM_SHA,pins[(*m.GAV,m.GAV[1]+'-'+m.GAV[2]+'.pom')])

    def test_verify_ready_accepts_complete_repository_and_rejects_drift(self):
        for defect,code in [(None,None),('file','TRANSFORM_INPUT_DIGEST'),('init','TRANSFORM_INIT_IDENTITY'),('scope','TRANSFORM_MANIFEST_SCOPE')]:
            with self.subTest(defect=defect),tempfile.TemporaryDirectory() as td:
                root=Path(td);policy=b'public policy fixture';rows=[];hashes={}
                m.create(root/'source/android/gradle/verification-metadata.xml',policy)
                control=root/m.CONTROL
                for suffix,size in [('pom',1083),('jar',261)]:
                    data=(suffix.encode()*size)[:size];hashes[suffix]=m.digest(data)
                    name=m.GAV[1]+'-'+m.GAV[2]+'.'+suffix
                    relative='/'.join((m.GAV[0].replace('.','/'),m.GAV[1],m.GAV[2],name))
                    rows.append({'relativePath':relative,'bytes':size,'sha256':m.digest(data),'key':list((*m.GAV,name))})
                    m.create(control/'public-maven'/relative,data)
                manifest={'schema':1,'scope':'EXACT_TRANSFORM_API_CENTRAL','fileCount':2,'bytes':1344,
                          'reviewedPolicySha256':m.digest(policy),'officialOriginsSha256':m.ORIGINS_SHA,
                          'cacheProvenanceSha256':m.PROVENANCE_SHA,'files':rows}
                if defect=='scope':manifest['scope']='other'
                raw=json.dumps(manifest).encode();m.create(control/'public-repository-manifest.json',raw)
                template=Path(m.__file__).with_name('local87-transform-repository.init.gradle').read_text()
                init=template.replace('__TRANSFORM_MANIFEST_SHA256__',m.digest(raw)).encode()
                m.create(control/'local87-transform-repository.init.gradle',init+(b'changed' if defect=='init' else b''))
                if defect=='file':(control/'public-maven'/rows[0]['relativePath']).write_bytes(b'changed')
                with patch.object(m,'POLICY_SHA',m.digest(policy)),patch.object(m,'POM_SHA',hashes['pom']),patch.object(m,'CENTRAL_SHA',hashes['jar']):
                    if code:
                        with self.assertRaisesRegex(ValueError,code):m.verify_ready(root)
                    else:self.assertEqual(m.verify_ready(root),{'manifestSha256':m.digest(raw),'initSha256':m.digest(init)})

if __name__=='__main__':unittest.main()
