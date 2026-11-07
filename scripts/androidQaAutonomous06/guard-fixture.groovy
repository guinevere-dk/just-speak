// Runs the REAL init-script closure in Groovy with Gradle model doubles.
// No Gradle launcher/API execution, downloads, app build, or signing.
def scriptFile = new File(args[0])
def primary = new File(args[1]).canonicalFile
System.setProperty('verory.qa.androidRoot', primary.path)
def source = 'class GradleException extends RuntimeException { GradleException(String s) { super(s) } }\n' + scriptFile.text
def checks = 0
def exercise = { Map options, String expected ->
    def key = [storeFile: new File(primary.parentFile, 'qa-debug.keystore')]
    def props = options.props ?: [:]
    def app = new Expando(android:[defaultConfig:[applicationId:options.id ?: 'com.justspeak.app',versionCode:options.version ?: 88,versionName:'1.1.9'],
        buildTypes:[qaDebug:[applicationIdSuffix:'.qa',signingConfig:key]],signingConfigs:[debug:key]],findProperty:{ props[it] })
    if (options.wrongKey) key.storeFile = new File(primary.parentFile, 'forbidden-existing-key')
    def lookups = 0
    def root = new Expando(projectDir:options.root ?: primary,findProject:{ String name ->
        lookups++
        if (options.noLookup) throw new AssertionError('INCLUDED_BUILD_LOOKED_UP_APP')
        assert name == ':app'
        options.missingApp ? null : app
    })
    Closure callback
    def gradleModel = new Expando(rootProject:root,startParameter:[taskNames:options.requests ?: [':app:assembleQaDebug']],
        taskGraph:[whenReady:{ Closure c -> callback=c }])
    def output = new StringWriter()
    def binding = new Binding([gradle:gradleModel,out:new PrintWriter(output)])
    String failure = null
    try {
        new GroovyShell(binding).evaluate(source)
        def tasks = options.tasks ?: ['preDevLocalBuild','createBundleQaDebugJsAndAssets','assembleQaDebug']
        callback.call([allTasks:tasks.collect { [project:app,name:it] }])
    } catch (RuntimeException e) { failure=e.message }
    assert failure == expected : "expected=$expected actual=$failure"
    if (options.noLookup) { assert lookups == 0; assert !output.toString().contains('QA06_MAIN_GRAPH_ACCEPTED') }
    else if (expected == null) { assert output.toString().trim() == 'QA06_MAIN_GRAPH_ACCEPTED' }
    else { assert !output.toString().contains('QA06_MAIN_GRAPH_ACCEPTED') }
    checks++
}
if (System.getenv('PLAY_UPLOAD_SIGNING_SYNTHETIC')) {
    exercise([:], 'QA06_SECRET_OR_FLAG_REJECTED')
} else {
    exercise([:],null)
    exercise([root:new File(primary,'../android/.')],null)
    exercise([root:new File(primary.parentFile,'node_modules/expo-modules-autolinking/android/expo-gradle-plugin'),noLookup:true],null)
    exercise([root:new File(primary.parentFile,'node_modules/@react-native/gradle-plugin'),noLookup:true],null)
    exercise([root:new File(primary.parentFile,'node_modules-evil/other'),noLookup:true], 'QA06_UNKNOWN_BUILD_ROOT')
    exercise([missingApp:true], 'QA06_MAIN_APP_MISSING')
    exercise([requests:[':app:assembleQaDebug',':app:bundleRelease']], 'QA06_TASK_SCOPE_REJECTED')
    for (bad in ['assembleRelease','assembleInternalPlayRelease','verifyPlayUploadSigning','verifyDksoftSigning','billingCheck','prodUpload','compileDevLocalJava']) {
        exercise([tasks:['createBundleQaDebugJsAndAssets',bad]], 'QA06_TASK_SCOPE_REJECTED')
    }
    exercise([tasks:['assembleQaDebug']], 'QA06_TASK_SCOPE_REJECTED')
    exercise([id:'com.justspeak.app.other'], 'QA06_IDENTITY_OR_KEY_REJECTED')
    exercise([version:87], 'QA06_IDENTITY_OR_KEY_REJECTED')
    exercise([wrongKey:true], 'QA06_IDENTITY_OR_KEY_REJECTED')
    for (flag in ['veroryDevelopmentAccountAuth','veroryInternalPlayAccountBilling','veroryInternalPlayAccountAiVerification']) {
        exercise([props:[(flag):'true']], 'QA06_SECRET_OR_FLAG_REJECTED')
    }
    exercise([props:[veroryFirebaseConfigFile:'synthetic-protected-input']], 'QA06_SECRET_OR_FLAG_REJECTED')
    System.clearProperty('verory.qa.androidRoot')
    exercise([root:new File(primary.parentFile,'node_modules/expo'),noLookup:true], 'QA06_ROOT_BINDING_MISSING')
}
println("GROOVY_CALLBACK_TESTS_PASS=$checks")
