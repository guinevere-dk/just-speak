"""Execute real Groovy callback with model doubles; does NOT invoke Gradle."""
from pathlib import Path
import hashlib, json, os, subprocess, zipfile

repo = Path(__file__).resolve().parents[2]
folder = repo / 'artifacts/qa-autonomous-06/groovy-fixture'
folder.mkdir(parents=True, exist_ok=True)
archive = repo / 'artifacts/release-004-a-public-deps-0e632c59-20261104/downloads/gradle-9.3.1-bin.zip'
assert hashlib.sha256(archive.read_bytes()).hexdigest() == 'b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06'
with zipfile.ZipFile(archive) as z:
    matches=[n for n in z.namelist() if '/lib/groovy-' in n and n.rsplit('/',1)[-1].split('-')[1][0].isdigit() and n.endswith('.jar')]
    assert len(matches)==1
    jar = folder / Path(matches[0]).name
    content=z.read(matches[0])
    if jar.exists(): assert jar.read_bytes()==content
    else: jar.write_bytes(content)
env={'SystemRoot':os.environ['SystemRoot'],'TEMP':str(folder),'TMP':str(folder),'USERPROFILE':str(folder),'HOME':str(folder)}
command=['C:/Program Files/Eclipse Adoptium/jdk-21.0.11.10-hotspot/bin/java.exe', '-Duser.home='+str(folder),'-cp',str(jar),'groovy.ui.GroovyMain',str(Path(__file__).with_name('guard-fixture.groovy')),str(Path(__file__).with_name('qa-guard.init.gradle')),'C:/b/q06-99bc944/android']
results=[]
for secret in (False,True):
    test_env=dict(env)
    if secret:test_env['PLAY_UPLOAD_SIGNING_SYNTHETIC']='NON_SECRET_TEST_SENTINEL'
    run=subprocess.run(command,env=test_env,cwd=folder,capture_output=True,text=True,timeout=45)
    if run.returncode:
        print(run.stderr.replace(str(repo),'<WORKSPACE>').replace(str(folder),'<FIXTURE>'))
        raise RuntimeError('GROOVY_TEST_FAILED')
    print(run.stdout.strip())
    results.append({'syntheticSecret':secret,'exitCode':run.returncode,'result':run.stdout.strip()})
(folder/'result.json').write_text(json.dumps({'groovyJarSha256':hashlib.sha256(content).hexdigest(),'results':results},indent=2))
