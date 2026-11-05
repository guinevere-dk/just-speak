# Public proof gate. ManifestSha must be the out-of-band digest of the reviewed
# complete manifest; the existing partial public-input receipt cannot pass.
$script:PlayJobLoaded = $false
$script:PlayJobType = $null
function Stop-PlayIsolated([string]$Code) { throw ('PLAY_ISOLATED_' + $Code) }
function Assert-PlayAbsolutePath([string]$Path) {
    if (!$Path -or $Path -notmatch '^[A-Za-z]:\\' -or $Path -match '["%!?&|<>^;\x60~\x00-\x1f]' -or
        $Path.Substring(2) -match ':' -or $Path -match '(^|[\\/])(\.\.?|[^\\/]*[ .])([\\/]|$)' -or $Path.Contains('/')) { Stop-PlayIsolated 'PATH' }
    $full = [IO.Path]::GetFullPath($Path).TrimEnd('\')
    if ($full -ine $Path.TrimEnd('\')) { Stop-PlayIsolated 'PATH' }
    $cursor = $full
    while ($cursor) {
        if (Test-Path -LiteralPath $cursor) {
            $item = Get-Item -LiteralPath $cursor -Force
            if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $item.LinkType) { Stop-PlayIsolated 'LINK' }
        }
        $next = Split-Path -Parent $cursor
        if ($next -eq $cursor) { break }; $cursor = $next
    }
    return $full
}
function Join-PlayPublicPath([string]$Root, [string]$Relative) {
    if (!$Relative -or $Relative -notmatch '^[A-Za-z0-9_@.+/-]+$' -or $Relative -match '(^|/)(\.{1,2}|[^/]*[.])(/|$)' -or
        $Relative.StartsWith('/') -or $Relative.Contains('//')) { Stop-PlayIsolated 'PATH' }
    return (Assert-PlayAbsolutePath (Join-Path $Root $Relative.Replace('/','\')))
}
function Get-PlayPublicFiles([string]$Root) {
    $pending = New-Object 'System.Collections.Generic.Stack[string]'
    $pending.Push((Assert-PlayAbsolutePath $Root))
    while ($pending.Count) {
        foreach ($item in @(Get-ChildItem -LiteralPath $pending.Pop() -Force)) {
            if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $item.LinkType) { Stop-PlayIsolated 'LINK' }
            $null = Assert-PlayAbsolutePath $item.FullName
            if ($item.PSIsContainer) { $pending.Push($item.FullName) } else { $item }
        }
    }
}
function Assert-PlayPublicTree($Context, $Manifest) {
    $index = @{}
    foreach ($entry in @($Manifest.files)) {
        $uri = $null
        if ($entry.root -notin @('node','gradle','tools') -or $entry.sha256 -notmatch '^[0-9a-fA-F]{64}$' -or
            $null -eq $entry.size -or [long]$entry.size -lt 0) { Stop-PlayIsolated 'INVENTORY' }
        if (![Uri]::TryCreate($entry.origin,[UriKind]::Absolute,[ref]$uri) -or $uri.Scheme -cne 'https' -or
            $uri.UserInfo -or $uri.Query -or $uri.Fragment -or !$uri.IsDefaultPort -or
            $uri.Host -notin @('registry.npmjs.org','downloads.gradle.org','services.gradle.org','repo.maven.apache.org',
                'repo1.maven.org','dl.google.com','maven.google.com','plugins.gradle.org','plugins-artifacts.gradle.org',
                'www.jitpack.io','jitpack.io','nodejs.org','github.com','objects.githubusercontent.com','api.adoptium.net')) { Stop-PlayIsolated 'ORIGIN' }
        $path = Join-PlayPublicPath $Context.Roots[$entry.root] $entry.path
        $id = $entry.root + '/' + $entry.path
        if ($index.ContainsKey($id) -or !(Test-Path -LiteralPath $path -PathType Leaf)) { Stop-PlayIsolated 'INVENTORY' }
        if ((Get-Item -LiteralPath $path -Force).Length -ne [long]$entry.size -or
            (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ine $entry.sha256) { Stop-PlayIsolated 'HASH' }
        $index[$id] = $entry
    }
    foreach ($root in @('node','gradle','tools')) {
        $prefix = $Context.Roots[$root].TrimEnd('\') + '\'; $actual = @(Get-PlayPublicFiles $Context.Roots[$root])
        if (!$actual.Count -or @($Manifest.files | Where-Object { $_.root -eq $root }).Count -ne $actual.Count) { Stop-PlayIsolated 'INVENTORY' }
        foreach ($file in $actual) {
            if (!$index.ContainsKey($root + '/' + $file.FullName.Substring($prefix.Length).Replace('\','/'))) { Stop-PlayIsolated 'INVENTORY' }
        }
    }
    return $index
}
function ConvertTo-PlayProcessArgument([string]$Value) {
    if ($Value -match '["%!?&|<>^;\x60\r\n]') { Stop-PlayIsolated 'ARGUMENT' }
    return '"' + $Value.TrimEnd('\') + '"'
}
function Initialize-PlayWindowsJob($Context) {
    # Bootstrap before Git/source checks or secrets. Pin normalized source bytes;
    # a preloaded, caller-supplied type is not an acceptable launcher substitute.
    $sourcePath = Assert-PlayAbsolutePath (Join-Path $PSScriptRoot 'playWindowsJob.cs')
    $source = [IO.File]::ReadAllText($sourcePath,(New-Object Text.UTF8Encoding($false,$true))).Replace("`r`n","`n")
    $hash = [Security.Cryptography.SHA256]::Create()
    try { $digest = [BitConverter]::ToString($hash.ComputeHash([Text.Encoding]::UTF8.GetBytes($source))).Replace('-','').ToLowerInvariant() } finally { $hash.Dispose() }
    if ($digest -cne '62394a18101141ba23750f6c4929a76b8c165084f6d6d96d2dd8e789efd71d22') { Stop-PlayIsolated 'JOB_SOURCE' }
    if ($script:PlayJobLoaded) {
        if ($script:PlayJobType -ne ('PlayIsolated.JobProcessRunner' -as [type])) { Stop-PlayIsolated 'JOB_TYPE' }
        return
    }
    if ('PlayIsolated.JobProcessRunner' -as [type]) { Stop-PlayIsolated 'JOB_TYPE' }
    $compilerTemp = Assert-PlayAbsolutePath (Join-Path $Context.RepoRoot 'artifacts\release-004-isolated\compiler')
    if ((Test-Path -LiteralPath $compilerTemp) -and @(Get-ChildItem -LiteralPath $compilerTemp -Force).Count) { Stop-PlayIsolated 'OUTPUT_COLLISION' }
    $null = New-Item -ItemType Directory -Path $compilerTemp -Force
    $saved = @{}
    foreach ($name in [Environment]::GetEnvironmentVariables('Process').Keys) { $saved[$name] = [Environment]::GetEnvironmentVariable($name,'Process') }
    try {
        # PS5 may launch the framework compiler. Give it only public environment
        # values and a fresh compiler directory, before any signing input exists.
        foreach ($name in @([Environment]::GetEnvironmentVariables('Process').Keys)) { [Environment]::SetEnvironmentVariable($name,$null,'Process') }
        foreach ($name in $Context.Environment.Keys) { [Environment]::SetEnvironmentVariable($name,[string]$Context.Environment[$name],'Process') }
        $env:TEMP=$compilerTemp; $env:TMP=$compilerTemp; $env:PSModulePath=[IO.Path]::Combine($PSHOME,'Modules')
        Add-Type -TypeDefinition $source -Language CSharp -ErrorAction Stop -WarningAction Stop
        $script:PlayJobType = 'PlayIsolated.JobProcessRunner' -as [type]
        $script:PlayJobLoaded = $true
    } catch { Stop-PlayIsolated 'JOB_LOAD' }
    finally {
        foreach ($name in @([Environment]::GetEnvironmentVariables('Process').Keys)) { [Environment]::SetEnvironmentVariable($name,$null,'Process') }
        foreach ($name in $saved.Keys) { [Environment]::SetEnvironmentVariable($name,[string]$saved[$name],'Process') }
        $saved.Clear(); $source=$null
    }
}
function Invoke-PlayIsolatedProcess($Context, [string]$Executable, [string[]]$Arguments, [hashtable]$ExtraEnvironment = @{}, [int]$TimeoutMilliseconds = 3600000) {
    if (!$script:PlayJobLoaded -and $ExtraEnvironment.Count) { Stop-PlayIsolated 'JOB_NOT_INITIALIZED' }
    Initialize-PlayWindowsJob $Context
    $environment = New-Object 'System.Collections.Generic.Dictionary[string,string]' ([StringComparer]::OrdinalIgnoreCase)
    foreach ($name in $Context.Environment.Keys) { $environment[$name] = [string]$Context.Environment[$name] }
    foreach ($name in $ExtraEnvironment.Keys) {
        if ($name -notin @('PLAY_UPLOAD_SIGNING_STORE_FILE','PLAY_UPLOAD_SIGNING_STORE_PASSWORD','PLAY_UPLOAD_SIGNING_KEY_ALIAS','PLAY_UPLOAD_SIGNING_KEY_PASSWORD')) { Stop-PlayIsolated 'ENVIRONMENT' }
        $environment[$name] = [string]$ExtraEnvironment[$name]
    }
    $quoted = @($Arguments | ForEach-Object { ConvertTo-PlayProcessArgument $_ }) -join ' '
    $commandArguments = if ($Executable -ieq $Context.Cmd) { '/d /v:off /s /c "' + $quoted + '"' } else { $quoted }
    $cancellation=New-Object Threading.CancellationTokenSource; $task=$null
    try {
        # Keep the PowerShell pipeline interruptible. Pipeline stop executes this
        # finally, which cancels the native worker and waits for bounded cleanup.
        $task = [PlayIsolated.JobProcessRunner]::Start($Executable,$commandArguments,(Join-Path $Context.RepoRoot 'android'),$environment,$TimeoutMilliseconds,1048576,$cancellation.Token)
        while (!$task.Wait(20)) { }
        $result = $task.GetAwaiter().GetResult()
        if ($result.ActiveProcessesAfterStop -ne 0) { Stop-PlayIsolated 'JOB_CLEANUP' }
        return @{ ExitCode=$result.ExitCode; Stdout=$result.Stdout; Stderr=$result.Stderr }
    } catch {
        $failure=$_.Exception
        while ($failure.InnerException) { $failure=$failure.InnerException }
        if ($failure.Message -cmatch '^PLAY_ISOLATED_[A-Z_]+$') { throw $failure.Message }
        Stop-PlayIsolated 'CHILD_FAILED'
    } finally {
        $cancellation.Cancel(); $stopped=$true
        if ($null -ne $task) {
            try { $stopped=$task.Wait(6000) } catch { $stopped=$task.IsCompleted }
        }
        $cancellation.Dispose(); $environment.Clear()
        if (!$stopped) { Stop-PlayIsolated 'JOB_CLEANUP' }
    }
}
function Invoke-PlayIsolatedGit($Context, [string[]]$GitArguments) {
    $args = @('-c','core.fsmonitor=false','-c','core.hooksPath=NUL','-c','core.attributesFile=NUL','-c','core.quotePath=false','-C',$Context.RepoRoot) + $GitArguments
    $result = Invoke-PlayIsolatedProcess $Context $Context.Git $args @{} 30000
    if ($result.ExitCode -ne 0) { Stop-PlayIsolated 'SOURCE' }
    return $result.Stdout.TrimEnd([char]13,[char]10)
}
function Assert-PlayIsolatedSource($Context, [string]$SourceSha) {
    # Git can run local clean/process filters even during a read-only status.
    # Inspect names without following includes before asking Git to inspect files.
    $config = Invoke-PlayIsolatedGit $Context @('config','--no-includes','--name-only','--list')
    if ($config -match '(?im)^(filter\.|include\.|includeif\.|extensions\.worktreeconfig$)') { Stop-PlayIsolated 'SOURCE_CONFIG' }
    if ((Invoke-PlayIsolatedGit $Context @('symbolic-ref','--short','HEAD')) -cne 'release/isolated-play-signing-20261104' -or
        (Invoke-PlayIsolatedGit $Context @('rev-parse','HEAD')) -cne $SourceSha -or
        (Invoke-PlayIsolatedGit $Context @('rev-parse','--show-toplevel')).Replace('/','\') -ine $Context.RepoRoot -or
        (Invoke-PlayIsolatedGit $Context @('status','--porcelain=v1','--untracked-files=all'))) { Stop-PlayIsolated 'SOURCE' }
    if ((Invoke-PlayIsolatedGit $Context @('ls-files','-v')) -match '(?m)^[a-zS] ') { Stop-PlayIsolated 'SOURCE' }
    $changed = Invoke-PlayIsolatedGit $Context @('diff','--no-ext-diff','--no-textconv','--name-only','0e632c59d775e072936044d5dce247ae74fb8cc2','HEAD','--')
    foreach ($path in ($changed -split '\r?\n')) {
        if ($path -and $path -cnotin @('scripts/buildAndroidPlayBundle.ps1','scripts/playIsolatedPreflight.ps1','scripts/playWindowsJob.cs',
            'tests/security/internalPlayBuildWrapper.test.ts','tests/security/androidSigning.test.ts','tests/helpers/playIsolatedFixture.ts',
            'tests/security/playWindowsJob.test.ts','tests/helpers/playWindowsJobFixture.ts')) { Stop-PlayIsolated 'PRODUCT_DRIFT' }
    }
}
function Assert-PlayNodeRanges($Context, [object[]]$Checks) {
    # Use the source-locked public npm implementation rather than inventing a
    # partial semver parser. This runs only after inventory, lock and edge proof.
    $nodeExecutable = Join-PlayPublicPath $Context.Roots.tools 'node/node.exe'
    $semverModule = Join-PlayPublicPath $Context.Roots.node 'semver/index.js'
    $code = "process.stdout.write(JSON.stringify(JSON.parse(Buffer.from(process.argv[2],'base64').toString('utf8')).map(function(x){return [require(process.argv[1]).valid(x.v),require(process.argv[1]).validRange(x.r),require(process.argv[1]).satisfies(x.v,x.r)].every(Boolean)})))"
    for ($offset=0; $offset -lt $Checks.Count; $offset+=64) {
        $last=[Math]::Min($offset+63,$Checks.Count-1); $batch=@($Checks[$offset..$last])
        foreach ($check in $batch) {
            if ($check.v -isnot [string] -or $check.r -isnot [string] -or !$check.v -or !$check.r -or $check.v.Length -gt 128 -or $check.r.Length -gt 512) { Stop-PlayIsolated 'NODE_RANGE' }
        }
        $encoded=[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -InputObject $batch -Compress -Depth 4)))
        if ($encoded.Length+$semverModule.Length+$nodeExecutable.Length+$code.Length -gt 24000) { Stop-PlayIsolated 'NODE_RANGE' }
        $result=Invoke-PlayIsolatedProcess $Context $nodeExecutable @('--eval',$code,$semverModule,$encoded) @{} 10000
        if ($result.ExitCode -ne 0 -or $result.Stderr -or $result.Stdout.Length -gt 1024 -or $result.Stdout -cnotmatch '^\[(true|false)(,(true|false))*\]$') { Stop-PlayIsolated 'NODE_RANGE' }
        # PS5 emits a JSON array as one pipeline object; PS7 enumerates it.
        # Assign first, then normalize scalars, to preserve the true item count.
        $answers=ConvertFrom-Json -InputObject $result.Stdout; $answers=@($answers)
        if ($answers.Count -ne $batch.Count -or @($answers | Where-Object { $_ -isnot [bool] -or !$_ }).Count) { Stop-PlayIsolated 'NODE_RANGE' }
    }
}
function Assert-PlayNodeClosure($Context, $Manifest, $Index) {
    $lockPath = Join-Path $Context.RepoRoot 'package-lock.json'
    if ((Get-FileHash -LiteralPath $lockPath -Algorithm SHA256).Hash -ine $Manifest.lockSha256) { Stop-PlayIsolated 'LOCK' }
    if ((Get-Item -LiteralPath $lockPath).Length -gt 16777216) { Stop-PlayIsolated 'LOCK' }
    $lockText = Get-Content -Raw -LiteralPath $lockPath
    # npm's packages[""] root is valid JSON but PS5's PSCustomObject conversion
    # rejects an empty property name. Both paths preserve it as a dictionary key.
    if ($PSVersionTable.PSVersion.Major -ge 7) { $lock = ConvertFrom-Json -InputObject $lockText -AsHashtable }
    else {
        Add-Type -AssemblyName System.Web.Extensions
        $serializer = New-Object Web.Script.Serialization.JavaScriptSerializer
        $serializer.MaxJsonLength = 16777216; $serializer.RecursionLimit = 100
        $lock = $serializer.DeserializeObject($lockText)
    }
    if ($lock.lockfileVersion -ne 3) { Stop-PlayIsolated 'NODE_CLOSURE' }; $nodes = @{}; $packageManifests=@{}
    foreach ($node in @($Manifest.node)) {
        $null = Join-PlayPublicPath $Context.RepoRoot $node.path
        if ($node.path -notmatch '^node_modules/' -or $nodes.ContainsKey($node.path)) { Stop-PlayIsolated 'NODE_CLOSURE' }; $nodes[$node.path] = $node
    }
    $packages = @($lock.packages.Keys | Where-Object { $_ })
    if ($packages.Count -ne $nodes.Count) { Stop-PlayIsolated 'NODE_CLOSURE' }
    foreach ($location in $packages) {
        $locked = $lock.packages[$location]; $node = $nodes[$location]
        if (!$node -or $node.version -cne $locked.version -or $node.resolved -cne $locked.resolved -or
            $node.integrity -cne $locked.integrity -or $node.integrity -notmatch '^sha512-[A-Za-z0-9+/]+={0,2}$' -or
            $node.resolved -notmatch '^https://registry\.npmjs\.org/' -or $locked.link) { Stop-PlayIsolated 'NODE_CLOSURE' }
        $relative = $location.Substring('node_modules/'.Length) + '/package.json'
        if (!$Index.ContainsKey('node/' + $relative)) { Stop-PlayIsolated 'NODE_CLOSURE' }
        $packageManifests[$location]=Get-Content -Raw -LiteralPath (Join-PlayPublicPath $Context.Roots.node $relative) | ConvertFrom-Json
        if ($packageManifests[$location].version -cne $node.version) { Stop-PlayIsolated 'NODE_CLOSURE' }
    }
    foreach ($required in @(@('node_modules/react-native','0.86.3'),@('node_modules/@react-native/gradle-plugin','0.86.3'),@('node_modules/semver','7.8.5'),@('node_modules/lodash.debounce','4.0.8'),@('node_modules/lodash.throttle','4.1.1'))) {
        if (!$nodes.ContainsKey($required[0]) -or $nodes[$required[0]].version -cne $required[1]) { Stop-PlayIsolated 'NODE_CLOSURE' }
    }
    if (!$Index.ContainsKey('node/semver/index.js')) { Stop-PlayIsolated 'NODE_CLOSURE' }
    $checks=New-Object 'System.Collections.Generic.List[object]'
    # Only absent optional PEERS may be omitted. Full lock inventory and optional
    # dependency/platform packages remain required; no generic platform bypass.
    foreach ($location in $lock.packages.Keys) {
        $locked = $lock.packages[$location]
        foreach ($kind in @('dependencies','devDependencies','optionalDependencies','peerDependencies')) {
            if (!$locked[$kind]) { continue }
            foreach ($dependency in $locked[$kind].Keys) {
                if ($dependency -notmatch '^(@[A-Za-z0-9_.-]+/)?[A-Za-z0-9_.-]+$') { Stop-PlayIsolated 'NODE_CLOSURE' }
                $base = $location; $resolved = $false; $candidate = $null
                while ($true) {
                    $candidate = $(if ($base) { $base + '/' } else { '' }) + 'node_modules/' + $dependency
                    if ($nodes.ContainsKey($candidate)) { $resolved = $true; break }; if (!$base) { break }
                    $cut = $base.LastIndexOf('/node_modules/'); $base = if ($cut -ge 0) { $base.Substring(0,$cut) } else { '' }
                }
                if (!$resolved) {
                    $optional=$false
                    if ($kind -ceq 'peerDependencies' -and $locked.peerDependenciesMeta -and $locked.peerDependenciesMeta.ContainsKey($dependency)) { $optional=$locked.peerDependenciesMeta[$dependency].optional }
                    if ($kind -ceq 'peerDependencies' -and $optional -is [bool] -and $optional -eq $true) { continue }
                    Stop-PlayIsolated 'NODE_CLOSURE'
                }
                $range=[string]$locked[$kind][$dependency]
                if ($range.StartsWith('npm:',[StringComparison]::Ordinal)) {
                    $alias=[regex]::Match($range,'^npm:((?:@[A-Za-z0-9_.-]+/)?[A-Za-z0-9_.-]+)@(.+)$')
                    if (!$alias.Success -or $packageManifests[$candidate].name -cne $alias.Groups[1].Value) { Stop-PlayIsolated 'NODE_RANGE' }
                    $range=$alias.Groups[2].Value
                }
                $checks.Add(@{v=[string]$nodes[$candidate].version;r=$range})
            }
        }
    }
    foreach ($entry in @($Manifest.files | Where-Object { $_.root -eq 'node' })) {
        $location = 'node_modules/' + $entry.path
        $owners = @($nodes.Keys | Where-Object { $location.StartsWith($_ + '/',[StringComparison]::Ordinal) } | Sort-Object Length -Descending)
        if (!$owners.Count -or $entry.origin -cne $nodes[$owners[0]].resolved) { Stop-PlayIsolated 'NODE_CLOSURE' }
    }
    foreach ($location in @('node_modules/react-native','node_modules/@react-native/gradle-plugin')) {
        if ($packageManifests[$location].engines.node -cne '^20.19.4 || ^22.13.0 || ^24.3.0 || >= 25.0.0') { Stop-PlayIsolated 'TOOLCHAIN' }
        $checks.Add(@{v=[string]$Manifest.toolchain.nodeVersion;r=[string]$packageManifests[$location].engines.node})
    }
    Assert-PlayNodeRanges $Context $checks.ToArray()
}
function Assert-PlayReactNativeContract($Context,$Index) {
    # RN pins are from the previously verified 0.86.3 archive. Plugin pins are
    # from the official 0.86.3 archive verified against the unchanged npm lock SRI.
    # These establish static selection, never an executed release graph.
    $pins=@{
        'react-native/ReactAndroid/gradle.properties'='901e87a253abed42f00e06c730f74641d442606aa061e58024968a02f87de5ad'
        'react-native/sdks/hermes-engine/version.properties'='3b83e21d08ae2c2c1e77e747545f89f381020d5cb11d8496b215cbffa900a750'
        'react-native/gradle/libs.versions.toml'='0fbabedc2b772460dea0f516f903a940026f7e35985eb7e257216732acd63e7e'
        '@react-native/gradle-plugin/package.json'='487cecb41b18638297ba47869a4ba518d149c81234138d6b1414d5c2e24f743f'
        '@react-native/gradle-plugin/settings.gradle.kts'='819ba27b5bc1d5db25b8fcb44f0b5361a8946fbba601cd9ca3a8026723719c1e'
        '@react-native/gradle-plugin/build.gradle.kts'='ee786a7e536c0ded0ace21a08f066868f542706cff989b5ea589c3265bc89e99'
        '@react-native/gradle-plugin/react-native-gradle-plugin/build.gradle.kts'='b45b3f39996d9db2b54c68cca073063c605d313aae548f633b6a00fc6df556b0'
        '@react-native/gradle-plugin/react-native-gradle-plugin/src/main/kotlin/com/facebook/react/utils/DependencyUtils.kt'='9ac5075f337a243ca019484f972c705fd8dfa094f641610f2a25a063872ae2b5'
        '@react-native/gradle-plugin/react-native-gradle-plugin/src/main/kotlin/com/facebook/react/utils/ProjectUtils.kt'='bb1e5eac372768d98085cc5b94924456d1b7ca7efcac6e4fdd74a3553e4d2934'
        '@react-native/gradle-plugin/react-native-gradle-plugin/src/main/kotlin/com/facebook/react/utils/PropertyUtils.kt'='6997c9f86c7085fc2e669c5fdbee9118a96d6bbd42f30b78d0950acc221a550a'
        '@react-native/gradle-plugin/react-native-gradle-plugin/src/main/kotlin/com/facebook/react/utils/NdkConfiguratorUtils.kt'='6d1c4b56501156d5e7ee658ee8c461e63519918625ece138006ae2627ae78e66'
        '@react-native/gradle-plugin/react-native-gradle-plugin/src/main/kotlin/com/facebook/react/ReactPlugin.kt'='bd0031df1cc46129c55c68287134b89c27468151329996b0046e837984c26752'
        '@react-native/gradle-plugin/react-native-gradle-plugin/src/main/kotlin/com/facebook/react/internal/PrivateReactExtension.kt'='5e21352f17d18d2f83d7de48464fa884a1a26e8bdb02ffb1e5d14d676372abdd'
    }
    foreach ($relative in $pins.Keys) {
        if (!$Index.ContainsKey('node/'+$relative) -or $Index['node/'+$relative].sha256 -ine $pins[$relative]) { Stop-PlayIsolated 'RN_CONTRACT' }
    }
    $properties=Get-Content -Raw -LiteralPath (Join-Path $Context.RepoRoot 'android\gradle.properties')
    if ($properties -notmatch '(?m)^hermesEnabled=true\s*$' -or $properties -match '(?m)^\s*(react\.)?(hermesV1Enabled|internal\.hermesPublishingGroup|internal\.useHermesNightly)\s*=') { Stop-PlayIsolated 'RN_CONTRACT' }
}
function Assert-PlayMavenClosure($Context, $Manifest, $Index) {
    $nodes = @{}
    foreach ($node in @($Manifest.maven)) {
        if ($node.coordinate -notmatch '^[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+$' -or $nodes.ContainsKey($node.coordinate)) { Stop-PlayIsolated 'MAVEN_CLOSURE' }
        $nodes[$node.coordinate] = $node
    }
    Assert-PlayReactNativeContract $Context $Index
    foreach ($required in @('com.facebook.react:react-android:0.86.3','com.facebook.hermes:hermes-android:250829098.0.17')) {
        if (!$nodes.ContainsKey($required) -or $required -cnotin @($Manifest.mavenRoots)) { Stop-PlayIsolated 'MAVEN_CLOSURE' }
    }
    $foojay='org.gradle.toolchains.foojay-resolver-convention:org.gradle.toolchains.foojay-resolver-convention.gradle.plugin:1.0.0'
    if ($foojay -cnotin @($Manifest.mavenRoots)) { Stop-PlayIsolated 'MAVEN_CLOSURE' }
    foreach ($node in $nodes.Values) {
        $parts = $node.coordinate.Split(':'); $prefix = 'caches/modules-2/files-2.1/' + ($parts -join '/') + '/'
        if (!$node.pom.StartsWith($prefix,[StringComparison]::Ordinal) -or !$node.pom.EndsWith('.pom') -or
            !$Index.ContainsKey('gradle/' + $node.pom) -or !@($node.artifacts).Count) { Stop-PlayIsolated 'MAVEN_CLOSURE' }
        foreach ($artifact in @($node.artifacts)) {
            if (!$artifact.StartsWith($prefix,[StringComparison]::Ordinal) -or !$Index.ContainsKey('gradle/' + $artifact)) { Stop-PlayIsolated 'MAVEN_CLOSURE' }
        }
        $settings = New-Object Xml.XmlReaderSettings; $settings.DtdProcessing = [Xml.DtdProcessing]::Prohibit; $settings.XmlResolver = $null
        $reader = [Xml.XmlReader]::Create((Join-PlayPublicPath $Context.Roots.gradle $node.pom),$settings)
        $xml = New-Object Xml.XmlDocument; $xml.XmlResolver = $null
        try { $xml.Load($reader) } finally { $reader.Dispose() }; $project = $xml.DocumentElement
        $coordinate = @('groupId','artifactId','version') | ForEach-Object { $project.SelectSingleNode("*[local-name()='$_']").InnerText }
        if (($coordinate -join ':') -cne $node.coordinate -or $project.SelectSingleNode("*[local-name()='parent']")) { Stop-PlayIsolated 'MAVEN_CLOSURE' }
        $edges = @()
        foreach ($dependency in @($project.SelectNodes(".//*[local-name()='dependency']"))) {
            $edge = @('groupId','artifactId','version') | ForEach-Object { $dependency.SelectSingleNode("*[local-name()='$_']").InnerText }
            if (($edge -join ':') -notmatch '^[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+$') { Stop-PlayIsolated 'MAVEN_CLOSURE' }; $edges += $edge -join ':'
        }
        foreach ($artifact in @($node.artifacts | Where-Object { $_.EndsWith('.module') })) {
            $module = Get-Content -Raw -LiteralPath (Join-PlayPublicPath $Context.Roots.gradle $artifact) | ConvertFrom-Json
            if ($module.component.group -cne $parts[0] -or $module.component.module -cne $parts[1] -or $module.component.version -cne $parts[2]) { Stop-PlayIsolated 'MAVEN_CLOSURE' }
            foreach ($variant in @($module.variants)) {
                if ($variant.'available-at' -or $variant.dependencyConstraints) { Stop-PlayIsolated 'MAVEN_CLOSURE' }
                foreach ($dependency in @($variant.dependencies)) {
                    $edge = $dependency.group + ':' + $dependency.module + ':' + $dependency.version.requires
                    if ($edge -notmatch '^[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+$') { Stop-PlayIsolated 'MAVEN_CLOSURE' }; $edges += $edge
                }
            }
        }
        if ((@($edges | Sort-Object -Unique) -join ';') -cne (@($node.dependencies | Sort-Object -Unique) -join ';')) { Stop-PlayIsolated 'MAVEN_CLOSURE' }
        foreach ($edge in @($node.dependencies)) { if (!$nodes.ContainsKey($edge)) { Stop-PlayIsolated 'MAVEN_CLOSURE' } }
    }
    foreach ($root in @($Manifest.mavenRoots)) { if (!$nodes.ContainsKey($root)) { Stop-PlayIsolated 'MAVEN_CLOSURE' } }
}
function Test-PlayIsolatedPreflight(
    [string]$RepoRoot,[string]$GradleHome,[string]$ManifestPath,[string]$SourceSha,[string]$ManifestSha,
    [string]$FirebasePath,[string]$KeystorePath,[string]$CredentialPath,[string]$NativeStagingPath
) {
    if ($SourceSha -notmatch '^[0-9a-f]{40}$' -or $ManifestSha -notmatch '^[0-9a-fA-F]{64}$') { Stop-PlayIsolated 'INPUT' }
    $RepoRoot = Assert-PlayAbsolutePath $RepoRoot; $stage = Join-Path $RepoRoot 'artifacts\release-004-isolated'
    # Reject caller paths lexically before inspecting any external/cache metadata.
    if ($GradleHome -ine (Join-Path $stage 'gradle') -or $ManifestPath -ine (Join-Path $stage 'public-dependencies.json') -or
        $NativeStagingPath -ine (Join-Path $stage 'native')) { Stop-PlayIsolated 'PATH' }
    foreach ($path in @($GradleHome,$ManifestPath,$NativeStagingPath)) { $null = Assert-PlayAbsolutePath $path }
    if (!(Test-Path -LiteralPath $ManifestPath -PathType Leaf) -or
        (Get-FileHash -LiteralPath $ManifestPath -Algorithm SHA256).Hash -ine $ManifestSha) { Stop-PlayIsolated 'MANIFEST' }
    $manifest = Get-Content -Raw -LiteralPath $ManifestPath | ConvertFrom-Json
    if ($manifest.schemaVersion -ne 1 -or $manifest.review -cne 'REVIEWED_OFFLINE_CLOSURE' -or
        $manifest.sourceSha -cne $SourceSha -or $manifest.baselineSha -cne '0e632c59d775e072936044d5dce247ae74fb8cc2' -or
        $manifest.branch -cne 'release/isolated-play-signing-20261104' -or $manifest.gradleVersion -cne '9.3.1' -or
        $manifest.lockSha256 -notmatch '^[0-9a-fA-F]{64}$' -or $manifest.systemCmdSha256 -notmatch '^[0-9a-fA-F]{64}$') { Stop-PlayIsolated 'MANIFEST' }
    foreach ($name in [Environment]::GetEnvironmentVariables('Process').Keys) {
        if ($name -match '^(JAVA_OPTS|GRADLE_OPTS|_JAVA_OPTIONS|JAVA_TOOL_OPTIONS|JDK_JAVA_OPTIONS|NODE_OPTIONS|NODE_PATH|NPM_CONFIG_.*|CLASSPATH|HOME|ANDROID_JAVA_HOME|EXPO_USE_COMMUNITY_AUTOLINKING|GIT_.*|ORG_GRADLE_PROJECT_.*|PLAY_UPLOAD_SIGNING_.*)$' -and
            [Environment]::GetEnvironmentVariable($name,'Process')) { Stop-PlayIsolated 'ENVIRONMENT' }
    }
    $profile = [Environment]::GetFolderPath('UserProfile'); $windows = [Environment]::GetFolderPath('Windows')
    if ($env:USERPROFILE -ine $profile) { Stop-PlayIsolated 'ENVIRONMENT' }
    $cmd = Join-Path $windows 'System32\cmd.exe'
    $null = Assert-PlayAbsolutePath ([IO.Path]::GetDirectoryName($cmd))
    # Windows servicing normally hardlinks this fixed OS binary to WinSxS.
    # This leaf-only exception never applies to supplied paths or staged inputs.
    $cmdFile = Get-Item -LiteralPath $cmd -Force
    if ($cmdFile.PSIsContainer -or $cmdFile.FullName -ine $cmd -or
        ($cmdFile.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
        ($cmdFile.LinkType -and $cmdFile.LinkType -cne 'HardLink') -or
        (Get-FileHash -LiteralPath $cmd -Algorithm SHA256).Hash -ine $manifest.systemCmdSha256) { Stop-PlayIsolated 'TOOLCHAIN' }
    $tools = Join-Path $stage 'tools'
    $context = @{
        RepoRoot=$RepoRoot; GradleHome=$GradleHome; Cmd=$cmd; Git=(Join-Path $tools 'git\cmd\git.exe')
        JdkBin=(Join-Path $tools 'jdk\bin'); LogDir=(Join-Path $RepoRoot '.local-beta\release-004-isolated\signed')
        Roots=@{ node=(Join-Path $RepoRoot 'node_modules'); gradle=$GradleHome; tools=$tools }
        Environment=@{
            SystemRoot=$windows; WINDIR=$windows; ComSpec=$cmd; USERPROFILE=$profile
            PATH=((Join-Path $tools 'node')+';'+(Join-Path $tools 'jdk\bin')+';'+(Join-Path $windows 'System32'))
            JAVA_HOME=(Join-Path $tools 'jdk'); ANDROID_HOME=(Join-Path $tools 'android-sdk'); ANDROID_SDK_ROOT=(Join-Path $tools 'android-sdk')
            ANDROID_USER_HOME=(Join-Path $stage 'android-user'); GRADLE_USER_HOME=$GradleHome; TEMP=(Join-Path $stage 'tmp'); TMP=(Join-Path $stage 'tmp')
            EXPO_NO_DOTENV='1'; EXPO_OFFLINE='1'; EXPO_NO_TELEMETRY='1'; GIT_CONFIG_NOSYSTEM='1'; GIT_CONFIG_SYSTEM='NUL'; GIT_CONFIG_GLOBAL='NUL'; GIT_OPTIONAL_LOCKS='0'; GIT_NO_REPLACE_OBJECTS='1'
        }
    }
    $index = Assert-PlayPublicTree $context $manifest
    foreach ($required in @('git/cmd/git.exe','node/node.exe','jdk/bin/java.exe','jdk/bin/keytool.exe','jdk/bin/jarsigner.exe',
        'android-sdk/platform-tools/adb.exe','jdk/release','node/include/node/node_version.h')) {
        if (!$index.ContainsKey('tools/'+$required)) { Stop-PlayIsolated 'TOOLCHAIN' }
    }
    if ($manifest.toolchain.javaVersion -notmatch '^17\.[0-9]+\.[0-9]+$' -or $manifest.toolchain.nodeVersion -notmatch '^[0-9]+\.[0-9]+\.[0-9]+$' -or
        $manifest.toolchain.compileSdk -cne '36' -or $manifest.toolchain.buildTools -cne '36.0.0' -or $manifest.toolchain.ndk -cne '27.1.12297006' -or
        (Get-Content -Raw -LiteralPath (Join-Path $tools 'jdk\release')) -notmatch ('(?m)^JAVA_VERSION="'+[regex]::Escape($manifest.toolchain.javaVersion)+'"\r?$')) { Stop-PlayIsolated 'TOOLCHAIN' }
    $nodeHeader = Get-Content -Raw -LiteralPath (Join-Path $tools 'node\include\node\node_version.h')
    $nodeParts = $manifest.toolchain.nodeVersion.Split('.'); if ($nodeParts.Count -ne 3) { Stop-PlayIsolated 'TOOLCHAIN' }; $part = 0
    foreach ($label in @('MAJOR','MINOR','PATCH')) {
        if ($nodeHeader -notmatch ('(?m)^#define NODE_'+$label+'_VERSION '+[regex]::Escape($nodeParts[$part])+'\r?$')) { Stop-PlayIsolated 'TOOLCHAIN' }; $part++
    }
    foreach ($sdk in @(@('compileSdk','platforms/android-','AndroidVersion.ApiLevel'),@('buildTools','build-tools/','Pkg.Revision'),@('ndk','ndk/','Pkg.Revision'),@('cmake','cmake/','Pkg.Revision'))) {
        $version = [string]$manifest.toolchain.($sdk[0]); if ($version -notmatch '^[0-9]+(\.[0-9]+)*$') { Stop-PlayIsolated 'TOOLCHAIN' }
        $relative = 'android-sdk/'+$sdk[1]+$version+'/source.properties'
        if (!$index.ContainsKey('tools/'+$relative) -or (Get-Content -Raw -LiteralPath (Join-PlayPublicPath $tools $relative)) -notmatch ('(?m)^'+[regex]::Escape($sdk[2])+'\s*=\s*'+[regex]::Escape($version)+'\s*$')) { Stop-PlayIsolated 'TOOLCHAIN' }
    }
    if ($manifest.bootstrap -cne 'wrapper/dists/gradle-9.3.1-bin/23ovyewtku6u96viwx3xl3oks/gradle-9.3.1' -or
        $manifest.distributionZip -cne ($manifest.bootstrap+'-bin.zip') -or !$index.ContainsKey('gradle/'+$manifest.distributionZip) -or
        $index['gradle/'+$manifest.distributionZip].sha256 -ine 'b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06') { Stop-PlayIsolated 'BOOTSTRAP' }
    foreach ($required in @(($manifest.bootstrap+'/bin/gradle.bat'),($manifest.bootstrap+'/lib/gradle-launcher-9.3.1.jar'),($manifest.distributionZip+'.ok'))) {
        if (!$index.ContainsKey('gradle/'+$required)) { Stop-PlayIsolated 'BOOTSTRAP' }
    }
    # Match the entire extracted distribution against the pinned official ZIP.
    # Hashing two launcher files alone cannot establish an offline bootstrap.
    Add-Type -AssemblyName System.IO.Compression
    $zipStream = [IO.File]::OpenRead((Join-PlayPublicPath $GradleHome $manifest.distributionZip))
    $zip = New-Object IO.Compression.ZipArchive($zipStream,[IO.Compression.ZipArchiveMode]::Read)
    $zipFiles = @{}
    try {
        foreach ($entry in $zip.Entries) {
            if ($entry.FullName.EndsWith('/')) { continue }
            if (!$entry.FullName.StartsWith('gradle-9.3.1/',[StringComparison]::Ordinal)) { Stop-PlayIsolated 'BOOTSTRAP' }
            $relative = $manifest.bootstrap + '/' + $entry.FullName.Substring('gradle-9.3.1/'.Length)
            $null = Join-PlayPublicPath $GradleHome $relative
            if ($zipFiles.ContainsKey($relative) -or !$index.ContainsKey('gradle/'+$relative) -or
                $index['gradle/'+$relative].size -ne $entry.Length) { Stop-PlayIsolated 'BOOTSTRAP' }
            $hash = [Security.Cryptography.SHA256]::Create(); $input = $entry.Open()
            try { $digest = [BitConverter]::ToString($hash.ComputeHash($input)).Replace('-','') } finally { $input.Dispose(); $hash.Dispose() }
            if ($digest -ine $index['gradle/'+$relative].sha256) { Stop-PlayIsolated 'BOOTSTRAP' }
            $zipFiles[$relative] = $true
        }
        if (!$zipFiles.Count -or @($manifest.files | Where-Object { $_.root -eq 'gradle' -and $_.path.StartsWith($manifest.bootstrap+'/') }).Count -ne $zipFiles.Count -or
            $index['gradle/'+$manifest.distributionZip+'.ok'].size -ne 0) { Stop-PlayIsolated 'BOOTSTRAP' }
    } finally { $zip.Dispose(); $zipStream.Dispose() }
    foreach ($entry in @($manifest.files | Where-Object { $_.root -eq 'gradle' })) {
        if (!$entry.path.StartsWith($manifest.bootstrap+'/',[StringComparison]::Ordinal) -and
            $entry.path -match '(^|/)(init\.d|init\.gradle(\.kts)?|gradle\.properties)(/|$)') { Stop-PlayIsolated 'ENVIRONMENT' }
    }
    # Windows may consult the working directory before PATH or for DLL loads.
    # Reject that fallback before the first Git child as well as before signing.
    foreach ($directory in @($RepoRoot,(Join-Path $RepoRoot 'android'))) {
        foreach ($file in @(Get-ChildItem -LiteralPath $directory -Force -File)) {
            if ($file.Extension -imatch '^\.(exe|dll|com|cmd|bat)$' -and
                !($directory -ieq (Join-Path $RepoRoot 'android') -and $file.Name -ceq 'gradlew.bat')) { Stop-PlayIsolated 'TOOLCHAIN' }
        }
    }
    Assert-PlayIsolatedSource $context $SourceSha
    Assert-PlayNodeClosure $context $manifest $index
    Assert-PlayMavenClosure $context $manifest $index
    $writable = @($context.LogDir,(Join-Path $stage 'tmp'),(Join-Path $stage 'android-user'),$NativeStagingPath,
        (Join-Path $RepoRoot 'android\.gradle'),(Join-Path $RepoRoot 'android\build'),(Join-Path $RepoRoot 'android\app\build'),(Join-Path $RepoRoot 'android\app\.cxx'))
    foreach ($path in $writable) {
        $null = Assert-PlayAbsolutePath $path
        if ((Test-Path -LiteralPath $path) -and (!(Test-Path -LiteralPath $path -PathType Container) -or @(Get-ChildItem -LiteralPath $path -Force).Count)) { Stop-PlayIsolated 'OUTPUT_COLLISION' }
    }
    if (Test-Path -LiteralPath (Join-Path $RepoRoot 'android\local.properties')) { Stop-PlayIsolated 'ENVIRONMENT' }
    # Protected path metadata only, after all public proof. Existing Gradle
    # signing/Firebase semantics remain mandatory; no Firebase content is read here.
    $protected = @()
    foreach ($path in @($KeystorePath,$CredentialPath,$FirebasePath)) {
        $absolute = Assert-PlayAbsolutePath $path
        if ($absolute.StartsWith($RepoRoot+'\',[StringComparison]::OrdinalIgnoreCase) -or
            $absolute.StartsWith((Join-Path $profile '.gradle')+'\',[StringComparison]::OrdinalIgnoreCase) -or
            !(Test-Path -LiteralPath $absolute -PathType Leaf) -or $absolute -iin $protected) { Stop-PlayIsolated 'PROTECTED_PATH' }; $protected += $absolute
    }
    $context.Writable = $writable
    return $context
}
