"""Read-only bounded comparison of the two published marker POMs; never grants trust."""
from pathlib import Path
import copy,hashlib,io,json,unittest,xml.etree.ElementTree as ET
OUT=Path(__file__).resolve().parent
NS='http://maven.apache.org/POM/4.0.0'; XSI='http://www.w3.org/2001/XMLSchema-instance'
IDENTITY=('modelVersion','groupId','artifactId','version','packaging')
META={'name','description','url','licenses','developers','scm'}
META_PATHS={'name','description','url','licenses','licenses/license','licenses/license/name','licenses/license/url','developers','developers/developer','developers/developer/name','developers/developer/organization','developers/developer/organizationUrl','scm','scm/connection','scm/developerConnection','scm/url'}
def sha(b):return hashlib.sha256(b).hexdigest()
def tag(e):
 if not e.tag.startswith('{'+NS+'}'):raise ValueError('NAMESPACE')
 return e.tag[len(NS)+2:]
def leaf(e):
 if list(e) or e.attrib:raise ValueError('NON_LITERAL_FIELD')
 value=(e.text or '').strip()
 if '${' in value:raise ValueError('PROPERTY_EXPRESSION')
 return value
def model(raw):
 if len(raw)>131072 or b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():raise ValueError('UNSAFE_XML')
 root=ET.fromstring(raw)
 if tag(root)!='project' or set(root.attrib)-{'{'+XSI+'}schemaLocation'}:raise ValueError('ROOT')
 children={}
 for e in root:
  name=tag(e)
  if name in children:raise ValueError('DUPLICATE_FIELD')
  if name not in set(IDENTITY)|META|{'dependencies'}:raise ValueError('UNSUPPORTED_SEMANTIC_FIELD')
  children[name]=e
 if not set(IDENTITY)|{'dependencies'}<=set(children):raise ValueError('MISSING_FIELD')
 identity={name:leaf(children[name]) for name in IDENTITY}
 deps=children['dependencies']
 if deps.attrib or (deps.text or '').strip():raise ValueError('DEPENDENCIES_SHAPE')
 normalized=[]
 for dep in deps:
  if tag(dep)!='dependency' or dep.attrib:raise ValueError('DEPENDENCY_SHAPE')
  fields={}
  for e in dep:
   name=tag(e)
   if name in fields or name not in {'groupId','artifactId','version'}:raise ValueError('DEPENDENCY_FIELDS')
   fields[name]=leaf(e)
  if set(fields)!={'groupId','artifactId','version'}:raise ValueError('DEPENDENCY_FIELDS')
  normalized.append(fields)
 if len(normalized)!=1:raise ValueError('DEPENDENCY_COUNT')
 descriptive={}
 def collect(e,path):
  if path not in META_PATHS or e.attrib:raise ValueError('UNSUPPORTED_METADATA')
  if not list(e):descriptive[path]=leaf(e)
  elif (e.text or '').strip():raise ValueError('METADATA_TEXT')
  else:
   for child in e:collect(child,path+'/'+tag(child))
 for name in META&set(children):collect(children[name],name)
 return {'identity':identity,'dependencies':normalized,'descriptive':descriptive,'schemaLocation':root.attrib.get('{'+XSI+'}schemaLocation')}
def compare(a,b):
 left,right=model(a),model(b)
 return {'sameDeclaredResolutionFields':left['identity']==right['identity'] and left['dependencies']==right['dependencies'],'left':left,'right':right,'metadataOnlyInRight':sorted(set(right['descriptive'])-set(left['descriptive'])),'schemaLocationDifferent':left['schemaLocation']!=right['schemaLocation'],'scope':'Declared literal marker identity/packaging/one dependency only; no execution, transitive closure or trust decision','trustApplied':False,'GradleCalls':0,'AAB_READY':False}
PUBLISHED=json.loads((OUT/'official-pom-bytes.json').read_text(encoding='utf-8'))
A=PUBLISHED['plugin-portal']['utf8'].encode('utf-8');B=PUBLISHED['maven-central']['utf8'].encode('utf-8')
class Checks(unittest.TestCase):
 def test_real_official_poms(self):self.assertTrue(compare(A,B)['sameDeclaredResolutionFields'])
 def test_changed_version_detected(self):self.assertFalse(compare(A,B.replace(b'1.9.24',b'1.9.25'))['sameDeclaredResolutionFields'])
 def test_changed_dependency_detected(self):self.assertFalse(compare(A,B.replace(b'<artifactId>kotlin-serialization</artifactId>',b'<artifactId>different</artifactId>'))['sameDeclaredResolutionFields'])
 def test_changed_packaging_detected(self):self.assertFalse(compare(A,B.replace(b'<packaging>pom',b'<packaging>jar'))['sameDeclaredResolutionFields'])
 def test_whitespace_does_not_change_declarations(self):self.assertTrue(compare(A,A.replace(b'\n',b'\r\n'))['sameDeclaredResolutionFields'])
 def reject(self,raw):
  with self.assertRaises(ValueError):model(raw)
 def test_profiles_rejected(self):self.reject(B.replace(b'</project>',b'<profiles/></project>'))
 def test_repository_injection_rejected(self):self.reject(B.replace(b'</project>',b'<repositories/></project>'))
 def test_parent_rejected(self):self.reject(B.replace(b'</project>',b'<parent/></project>'))
 def test_doctype_rejected(self):self.reject(b'<!DOCTYPE project [<!ENTITY x SYSTEM "file:///not-read">]>'+A)
 def test_duplicate_identity_rejected(self):self.reject(A.replace(b'</project>',b'<version>1.9.24</version></project>'))
 def test_dependency_extra_rejected(self):self.reject(B.replace(b'</dependency>',b'<exclusions/></dependency>'))
 def test_property_rejected(self):self.reject(A.replace(b'1.9.24',b'${version}'))
if __name__=='__main__':
 assert sha(A)=='e15425b74ed3c48d6aee0f21deef4c4399e96d5e25677bf155954d3816116482'
 assert sha(B)=='b24f5df79d10a8df52b0c7fc2766ec4907ab8c3cefe2b95082c95f3f870a0327'
 stream=io.StringIO();result=unittest.TextTestRunner(stream=stream).run(unittest.defaultTestLoader.loadTestsFromTestCase(Checks))
 print(stream.getvalue());assert result.wasSuccessful()
 comparison=compare(A,B);comparison['tests']={'run':result.testsRun,'failures':len(result.failures),'errors':len(result.errors),'skipped':len(result.skipped)}
 # Review reproduction writes no files and never invokes a trust policy generator.
 print(json.dumps({'sameDeclaredResolutionFields':comparison['sameDeclaredResolutionFields'],'tests':comparison['tests'],'trustApplied':False}))
