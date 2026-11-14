// Groovy execution only: inert repository doubles, no Gradle process or network.
import groovy.json.JsonOutput
import org.codehaus.groovy.control.CompilerConfiguration
import org.codehaus.groovy.control.customizers.ImportCustomizer
import java.security.MessageDigest

class MetadataSources {
    List names=[]
    void mavenPom() { names << 'mavenPom' }
    void artifact() { throw new AssertionError('ARTIFACT_ONLY_BYPASS') }
}
class MavenRepository {
    String name; Object url; MetadataSources metadata=new MetadataSources()
    void metadataSources(Closure action) { action.delegate=metadata;action.resolveStrategy=Closure.DELEGATE_FIRST;action.call() }
}
class RepositoryFilter {
    List versions=[]
    void includeVersion(String group,String module,String version) { versions << [group,module,version] }
}
class ExclusiveSpec {
    MavenRepository repository; RepositoryFilter filterSpec=new RepositoryFilter()
    void forRepository(Closure action) { action.delegate=this;action.resolveStrategy=Closure.DELEGATE_FIRST;repository=action.call() }
    void filter(Closure action) { action.delegate=filterSpec;action.resolveStrategy=Closure.DELEGATE_FIRST;action.call() }
}
class RepositoryHandler {
    List exclusive=[]; List created=[]
    MavenRepository maven(Closure action) {
        def repo=new MavenRepository();action.delegate=repo;action.resolveStrategy=Closure.DELEGATE_FIRST;action.call();created << repo;repo
    }
    void exclusiveContent(Closure action) {
        def spec=new ExclusiveSpec();action.delegate=spec;action.resolveStrategy=Closure.DELEGATE_FIRST;action.call();exclusive << spec
    }
}
class GradleDouble {
    Object startParameter;Closure callback
    void beforeProject(Closure action) { callback=action }
}

assert args.length==4
def template=new File(args[0]).text
def policyBytes=new File(args[1]).bytes
def outputRoot=new File(args[2]).canonicalFile
assert !outputRoot.exists();assert outputRoot.mkdirs()
def digest={ byte[] raw -> MessageDigest.getInstance('SHA-256').digest(raw).encodeHex().toString() }
assert digest(policyBytes)=='4d6f7314381b6394cacef7807b06a9647d9f0dcdbe0b4c26ba0a791175c35e10'
def loader=new GroovyClassLoader(this.class.classLoader)
loader.parseClass('package org.gradle.api; class GradleException extends RuntimeException { GradleException(String message) { super(message) } }')
def verificationEnum=loader.parseClass('package org.gradle.api.artifacts.verification; enum DependencyVerificationMode { STRICT, LENIENT, OFF }')
def config=new CompilerConfiguration();config.addCompilationCustomizers(new ImportCustomizer().addImports('org.gradle.api.GradleException'))
def results=[]
def runCase={String name,Map changes,Closure assertions ->
    def root=new File(outputRoot,name);assert root.mkdirs()
    def android=new File(root,'source/android');assert new File(android,'gradle').mkdirs()
    def policy=new File(android,'gradle/verification-metadata.xml');policy.bytes=policyBytes
    def control=new File(root,'control/local87-lint');assert control.mkdirs()
    def repo=new File(control,'public-maven');assert repo.mkdirs()
    def files=(1..18).collect { suffix ->
        def f=new File(repo,"fixture.${suffix}");f.text="public fixture ${suffix}"
        [relativePath:f.name,bytes:f.length(),sha256:digest(f.bytes)]
    }
    def manifest=new File(control,'public-repository-manifest.json')
    manifest.text=JsonOutput.toJson([fileCount:changes.badCount ? 19 : 18,files:files])
    def expected=digest(manifest.bytes)
    if(changes.badManifest) manifest << 'changed'
    if(changes.badPolicy) policy.text='changed'
    if(changes.badInput) new File(repo,files[0].relativePath).text='changed'
    def script=template.replace('__LINT_MANIFEST_SHA256__',expected).replace('__LINT_POLICY_SHA256__',digest(policyBytes))
    if(changes.original) script=script.replace('project.repositories.maven {','maven {')
    def mode=verificationEnum.enumConstants.find { it.name()==(changes.mode ?: 'STRICT') }
    def gradle=new GradleDouble(startParameter:[taskNames:changes.tasks ?: [':app:bundleInternalPlayRelease'],
        offline:changes.containsKey('offline') ? changes.offline : true,dependencyVerificationMode:mode])
    def project=new Expando(projectDir:changes.included ? new File(root,'plugin-build') : android,
        repositories:new RepositoryHandler(),buildscript:new Expando(repositories:new RepositoryHandler()))
    project.rootProject=project
    System.setProperty('myopic.local87.taskRoot',root.path)
    Throwable failure=null
    try { new GroovyShell(loader,new Binding([gradle:gradle]),config).evaluate(script,'transform-init.gradle');gradle.callback.call(project) }
    catch(Throwable e) { failure=e }
    assertions(failure,project,gradle)
    results << [caseName:name,status:'PASS',failureType:failure?.class?.simpleName,failureMessage:failure?.message?.take(160)]
}
runCase('explicit_project_receiver_exact_nine_versions',[:]) { failure,project,gradle ->
    assert failure==null
    assert project.buildscript.repositories.created.empty
    def handler=project.repositories
    assert handler.created.size()==1 && handler.exclusive.size()==1
    assert handler.exclusive[0].repository.is(handler.created[0])
    assert handler.created[0].metadata.names==['mavenPom']
    def expected=[['com.android.tools.lint','lint-gradle','31.12.0'],['com.android.tools.lint','lint','31.12.0'],
      ['com.android.tools.lint','lint-api','31.12.0'],['com.android.tools.lint','lint-checks','31.12.0'],
      ['com.android.tools.external.com-intellij','intellij-core','31.12.0'],['com.android.tools.external.com-intellij','kotlin-compiler','31.12.0'],
      ['com.android.tools.external.org-jetbrains','uast','31.12.0'],['com.android.tools','play-sdk-proto','31.12.0'],['org.codehaus.groovy','groovy','3.0.22']]
    assert handler.exclusive[0].filterSpec.versions==expected
    assert handler.created[0].name=='Local87PinnedLintRuntime'
    def child=new Expando(rootProject:project,projectDir:new File(project.projectDir,'app'),
        repositories:new RepositoryHandler(),buildscript:new Expando(repositories:new RepositoryHandler()))
    gradle.callback.call(child)
    assert child.buildscript.repositories.created.empty && child.repositories.exclusive.size()==1
}
runCase('unqualified_maven_reproduces_delegate_error',[original:true]) { failure,project,gradle ->
    assert failure instanceof MissingMethodException && failure.message.contains('maven')
    assert project.repositories.created.empty && project.buildscript.repositories.created.empty
}
[
    ['online_rejected',[offline:false],'LOCAL87_OFFLINE_REQUIRED'],
    ['wrong_task_rejected',[tasks:[':app:bundleDebug']],'LOCAL87_EXACT_TASK_REQUIRED'],
    ['additional_task_rejected',[tasks:[':app:bundleInternalPlayRelease',':app:assembleDebug']],'LOCAL87_EXACT_TASK_REQUIRED'],
    ['lenient_rejected',[mode:'LENIENT'],'LOCAL87_STRICT_VERIFICATION_REQUIRED'],
    ['changed_policy_rejected',[badPolicy:true],'LOCAL87_POLICY_IDENTITY'],
    ['changed_manifest_rejected',[badManifest:true],'LOCAL87_LINT_MANIFEST_IDENTITY'],
    ['changed_input_rejected',[badInput:true],'LOCAL87_LINT_INPUT_DIGEST'],
    ['wrong_count_rejected',[badCount:true],'LOCAL87_LINT_INPUT_COUNT']
].each { row -> runCase(row[0],row[1]) { failure,project,gradle ->
    assert failure!=null && failure.message.contains(row[2])
    assert project.repositories.created.empty && project.buildscript.repositories.created.empty
} }
runCase('included_build_untouched',[included:true,offline:false,tasks:['unrelated']]) { failure,project,gradle ->
    assert failure==null && project.repositories.created.empty && project.buildscript.repositories.created.empty
}
def result=[status:'PASS',cases:results.size(),results:results,GradleInvocations:0,buildTasks:0,
    engine:'GroovyShell 4.0.29 with inert Gradle DSL doubles',actualGradleCompatibilityProven:false]
new File(args[3]).text=JsonOutput.prettyPrint(JsonOutput.toJson(result))+'\n'
println JsonOutput.toJson(result)
