// Executes the real init template in GroovyShell with inert Gradle DSL doubles.
// No Gradle launcher, plugin, build task, dependency resolution or network call.
import groovy.json.JsonOutput
import groovy.json.JsonSlurper
import org.codehaus.groovy.control.CompilerConfiguration
import org.codehaus.groovy.control.customizers.ImportCustomizer
import java.security.MessageDigest

class MetadataSources {
    List names=[]
    void gradleMetadata() { names << 'gradleMetadata' }
    void mavenPom() { names << 'mavenPom' }
    void artifact() { throw new AssertionError('ARTIFACT_ONLY_BYPASS') }
}
class MavenRepository {
    String name; Object url; MetadataSources metadata=new MetadataSources()
    void metadataSources(Closure action) {
        action.delegate=metadata; action.resolveStrategy=Closure.DELEGATE_FIRST; action.call()
    }
}
class RepositoryFilter {
    List versions=[]
    void includeVersion(String group,String module,String version) { versions << [group,module,version] }
    boolean includes(String group,String module,String version) { versions.contains([group,module,version]) }
}
class ExclusiveContentRepositorySpec {
    MavenRepository repository; RepositoryFilter filterSpec=new RepositoryFilter()
    void forRepository(Closure factory) {
        // Matches the delegate that rejected unqualified maven() in actual R2.
        factory.delegate=this; factory.resolveStrategy=Closure.DELEGATE_FIRST
        repository=factory.call()
    }
    void filter(Closure action) {
        action.delegate=filterSpec; action.resolveStrategy=Closure.DELEGATE_FIRST; action.call()
    }
}
class RepositoryHandler {
    List exclusive=[]; List created=[]
    MavenRepository maven(Closure action) {
        def repository=new MavenRepository()
        action.delegate=repository; action.resolveStrategy=Closure.DELEGATE_FIRST; action.call()
        created << repository
        repository
    }
    void exclusiveContent(Closure action) {
        def spec=new ExclusiveContentRepositorySpec()
        action.delegate=spec; action.resolveStrategy=Closure.DELEGATE_FIRST; action.call()
        exclusive << spec
    }
}
class GradleDouble {
    Object startParameter; Closure callback
    void beforeProject(Closure action) { callback=action }
}

assert args.length==4
def template=new File(args[0]).text
def publicPolicy=new File(args[1]).bytes
def outputRoot=new File(args[2]).canonicalFile
assert !outputRoot.exists()
assert outputRoot.mkdirs()
def digest={byte[] raw -> MessageDigest.getInstance('SHA-256').digest(raw).encodeHex().toString()}
assert digest(publicPolicy)=='4d6f7314381b6394cacef7807b06a9647d9f0dcdbe0b4c26ba0a791175c35e10'
def loader=new GroovyClassLoader(this.class.classLoader)
loader.parseClass('package org.gradle.api; class GradleException extends RuntimeException { GradleException(String message) { super(message) } }')
def verificationEnum=loader.parseClass('package org.gradle.api.artifacts.verification; enum DependencyVerificationMode { STRICT, LENIENT, OFF }')
def config=new CompilerConfiguration()
config.addCompilationCustomizers(new ImportCustomizer().addImports('org.gradle.api.GradleException'))
def results=[]

def runCase={String name,Map changes,Closure assertions ->
    def root=new File(outputRoot,name); assert root.mkdirs()
    def android=new File(root,'source/android'); assert new File(android,'gradle').mkdirs()
    def policy=new File(android,'gradle/verification-metadata.xml'); policy.bytes=publicPolicy
    def control=new File(root,'control/local87-r2'); assert control.mkdirs()
    def repo=new File(control,'public-maven'); assert repo.mkdirs()
    def files=(1..6).collect { index ->
        def f=new File(repo,"fixture-${index}.txt"); f.text="public fixture ${index}"
        [relativePath:f.name,bytes:f.length(),sha256:digest(f.bytes)]
    }
    def manifest=new File(control,'public-repository-manifest.json')
    manifest.text=JsonOutput.toJson([fileCount:6,files:files])
    def expected=digest(manifest.bytes)
    if(changes.badManifest) manifest << 'changed'
    if(changes.badPolicy) policy.text='changed public policy fixture'
    if(changes.badInput) new File(repo,files[0].relativePath).text='changed'
    if(changes.badCount) {
        manifest.text=JsonOutput.toJson([fileCount:5,files:files]); expected=digest(manifest.bytes)
    }
    def script=template.replace('__MANIFEST_SHA256__',expected)
    if(changes.original) script=script.replace('project.repositories.maven {','maven {')
    if(changes.artifactOnly) script=script.replace('gradleMetadata(); mavenPom()','artifact()')
    def mode=verificationEnum.enumConstants.find { it.name()==(changes.mode ?: 'STRICT') }
    def gradle=new GradleDouble(startParameter:[taskNames:changes.tasks ?: [':app:bundleInternalPlayRelease'],
        offline:changes.containsKey('offline') ? changes.offline : true,dependencyVerificationMode:mode])
    def project=new Expando(projectDir:changes.included ? new File(root,'plugin-build') : android,repositories:new RepositoryHandler())
    project.rootProject=project
    System.setProperty('myopic.local87.taskRoot',root.path)
    Throwable failure=null
    try {
        new GroovyShell(loader,new Binding([gradle:gradle]),config).evaluate(script,'local87-init-under-test.gradle')
        gradle.callback.call(project)
    } catch(Throwable e) { failure=e }
    assertions(failure,project,gradle)
    results << [caseName:name,status:'PASS',failureType:failure?.class?.simpleName,
        failureMessage:failure?.message?.take(160),repositoryCount:project.repositories.exclusive.size()]
}
runCase('original_delegate_failure',[original:true]) { failure,project,gradle ->
    assert failure instanceof MissingMethodException
    assert failure.message.contains('maven')
    assert project.repositories.created.empty
}
runCase('fixed_exact_repository_and_filters',[:]) { failure,project,gradle ->
    assert failure==null
    assert project.repositories.exclusive.size()==1
    def spec=project.repositories.exclusive[0]
    assert spec.repository.metadata.names==['gradleMetadata','mavenPom']
    assert spec.filterSpec.versions==[['com.facebook.react','react-android','0.86.3'],['com.facebook.hermes','hermes-android','250829098.0.17']]
    assert spec.filterSpec.includes('com.facebook.react','react-android','0.86.3')
    assert !spec.filterSpec.includes('com.facebook.react','react-android','0.86.2')
    assert !spec.filterSpec.includes('other.group','react-android','0.86.3')
    assert !spec.filterSpec.includes('com.facebook.hermes','other-module','250829098.0.17')
    def child=new Expando(rootProject:project,projectDir:new File(project.projectDir,'app'),repositories:new RepositoryHandler())
    gradle.callback.call(child)
    assert child.repositories.exclusive.size()==1
}
[
    ['online_rejected',[offline:false],'LOCAL87_OFFLINE_REQUIRED'],
    ['wrong_task_rejected',[tasks:[':app:bundleDebug']],'LOCAL87_EXACT_TASK_REQUIRED'],
    ['additional_task_rejected',[tasks:[':app:bundleInternalPlayRelease',':app:assembleDebug']],'LOCAL87_EXACT_TASK_REQUIRED'],
    ['lenient_rejected',[mode:'LENIENT'],'LOCAL87_STRICT_VERIFICATION_REQUIRED'],
    ['wrong_policy_rejected',[badPolicy:true],'LOCAL87_POLICY_IDENTITY'],
    ['changed_manifest_rejected',[badManifest:true],'LOCAL87_PUBLIC_MANIFEST_IDENTITY'],
    ['changed_input_rejected',[badInput:true],'LOCAL87_PUBLIC_INPUT_DIGEST'],
    ['wrong_input_count_rejected',[badCount:true],'LOCAL87_PUBLIC_INPUT_COUNT'],
    ['artifact_only_rejected',[artifactOnly:true],'ARTIFACT_ONLY_BYPASS']
].each { row -> runCase(row[0],row[1]) { failure,project,gradle ->
    assert failure!=null && failure.message.contains(row[2])
    assert project.repositories.exclusive.empty
} }
runCase('included_build_skipped',[included:true,offline:false,tasks:['unrelated']]) { failure,project,gradle ->
    assert failure==null && project.repositories.exclusive.empty
}
def result=[status:'PASS',cases:results.size(),results:results,GradleInvocations:0,buildTasks:0,
    engine:'GroovyShell 4.0.29 with inert Gradle DSL doubles',actualGradleCompatibilityProven:false]
new File(args[3]).text=JsonOutput.prettyPrint(JsonOutput.toJson(result))+'\n'
println JsonOutput.toJson(result)
