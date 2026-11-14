import unittest
from scripts.launch_recovery03.local87_lint_closure import DeclaredClosure,interpolate

def pom(g,a,v,body=''):
    return ('<project xmlns="http://maven.apache.org/POM/4.0.0"><groupId>'+g+'</groupId><artifactId>'+a+'</artifactId><version>'+v+'</version>'+body+'</project>').encode()

def dep(g,a,v='',extra=''):
    return '<dependency><groupId>'+g+'</groupId><artifactId>'+a+'</artifactId>'+('<version>'+v+'</version>' if v else '')+extra+'</dependency>'

def parent(g,a,v):return '<parent><groupId>'+g+'</groupId><artifactId>'+a+'</artifactId><version>'+v+'</version></parent>'

class DeclaredLintClosureTests(unittest.TestCase):
    def closure(self,files,root,inactive=()):
        def load(gav):
            if gav not in files:raise FileNotFoundError('POM_ABSENT:'+':'.join(gav))
            return files[gav]
        c=DeclaredClosure(load,inactive);return c,c.walk(root)

    def test_guava_inherited_errorprone_version_is_exact_228(self):
        guava=('com.google.guava','guava','33.3.1-jre');par=('com.google.guava','guava-parent','33.3.1-jre');error=('com.google.errorprone','error_prone_annotations','2.28.0')
        files={guava:pom(*guava,parent(*par)+'<dependencies>'+dep(*error[:2])+'</dependencies>'),
               par:pom(*par,'<packaging>pom</packaging><properties><errorprone.version>2.28.0</errorprone.version></properties><dependencyManagement><dependencies>'+dep(*error[:2],'${errorprone.version}')+'</dependencies></dependencyManagement>'),
               error:pom(*error),('com.google.errorprone','error_prone_annotations','2.30.0'):pom('com.google.errorprone','error_prone_annotations','2.30.0')}
        c,r=self.closure(files,guava);self.assertEqual(r['status'],'DECLARED_POM_GRAPH_COMPLETE');self.assertIn(list(error),r['runtimeGavs']);self.assertNotIn(['com.google.errorprone','error_prone_annotations','2.30.0'],r['runtimeGavs']);self.assertIn(list(par),r['metadataOnlyGavs'])

    def test_httpmime_project_version_456_and_inherited_httpcore_4410(self):
        mime=('org.apache.httpcomponents','httpmime','4.5.6');par=('org.apache.httpcomponents','httpcomponents-client','4.5.6');client=('org.apache.httpcomponents','httpclient','4.5.6');core=('org.apache.httpcomponents','httpcore','4.4.10')
        files={mime:pom(*mime,parent(*par)+'<dependencies>'+dep(*client[:2],'${project.version}')+'</dependencies>'),client:pom(*client,parent(*par)+'<dependencies>'+dep(*core[:2])+'</dependencies>'),
               par:pom(*par,'<packaging>pom</packaging><properties><httpcore.version>4.4.10</httpcore.version></properties><dependencyManagement><dependencies>'+dep(*core[:2],'${httpcore.version}')+'</dependencies></dependencyManagement>'),core:pom(*core)}
        _,r=self.closure(files,mime);self.assertEqual(r['status'],'DECLARED_POM_GRAPH_COMPLETE');self.assertIn(list(client),r['runtimeGavs']);self.assertIn(list(core),r['runtimeGavs'])

    def test_bom_import_default_compile_and_managed_test_scope(self):
        root=('g','root','1');bom=('g','bom','2');library=('g','library','3')
        body='<dependencyManagement><dependencies>'+dep(*bom,'<type>pom</type><scope>import</scope>')+'</dependencies></dependencyManagement><dependencies>'+dep('g','library')+dep('g','testing')+'</dependencies>'
        bom_body='<packaging>pom</packaging><dependencyManagement><dependencies>'+dep(*library)+dep('g','testing','4','<scope>test</scope>')+'</dependencies></dependencyManagement>'
        _,r=self.closure({root:pom(*root,body),bom:pom(*bom,bom_body),library:pom(*library)},root)
        self.assertEqual(r['status'],'DECLARED_POM_GRAPH_COMPLETE');self.assertIn(list(bom),r['metadataOnlyGavs']);self.assertEqual(len(r['runtimeGavs']),2)

    def test_optional_and_path_exclusion_preserve_other_path(self):
        root=('g','root','1');left=('g','left','1');right=('g','right','1');leaf=('g','leaf','1')
        exclusion='<exclusions><exclusion><groupId>g</groupId><artifactId>leaf</artifactId></exclusion></exclusions>'
        files={root:pom(*root,'<dependencies>'+dep(*left,exclusion)+dep(*right)+dep('g','optional','1','<optional>true</optional>')+'</dependencies>'),left:pom(*left,'<dependencies>'+dep(*leaf)+'</dependencies>'),right:pom(*right,'<dependencies>'+dep(*leaf)+'</dependencies>'),leaf:pom(*leaf)}
        _,r=self.closure(files,root);self.assertEqual(r['status'],'DECLARED_POM_GRAPH_COMPLETE');self.assertIn(list(leaf),r['runtimeGavs']);self.assertFalse(any(e['from']==list(left) and e['to']==list(leaf) for e in r['edges']))

    def test_distinct_declared_versions_are_not_evicted(self):
        root=('g','root','1');a=('g','a','1');low=('g','lib','1');high=('g','lib','2')
        files={root:pom(*root,'<dependencies>'+dep(*a)+dep(*high)+'</dependencies>'),a:pom(*a,'<dependencies>'+dep(*low)+'</dependencies>'),low:pom(*low),high:pom(*high)}
        _,r=self.closure(files,root);self.assertIn(list(low),r['runtimeGavs']);self.assertIn(list(high),r['runtimeGavs']);self.assertFalse(r['versionEvictionApplied'])

    def test_unresolved_property_and_profiles_remain_incomplete(self):
        root=('g','root','1');_,r=self.closure({root:pom(*root,'<dependencies>'+dep('g','lib','${missing}')+'</dependencies>')},root)
        self.assertEqual(r['status'],'DECLARED_POM_GRAPH_INCOMPLETE');self.assertIn('UNRESOLVED_PROPERTY',r['failures'][0]['code'])
        profile='<profiles><profile><id>coverage</id><dependencies>'+dep('g','coverage','1')+'</dependencies></profile></profiles>'
        _,r=self.closure({root:pom(*root,profile)},root);self.assertEqual(r['status'],'DECLARED_POM_GRAPH_INCOMPLETE')
        _,r=self.closure({root:pom(*root,profile)},root,[(root,'coverage')]);self.assertEqual(r['status'],'DECLARED_POM_GRAPH_COMPLETE')

if __name__=='__main__':unittest.main()
