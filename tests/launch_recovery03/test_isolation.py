"""Pure/fake-host controls: never starts Docker, Gradle, npm or network."""
import copy
import datetime as dt
import io
import json
from pathlib import Path
import subprocess
import tempfile
import stat
import unittest
from unittest.mock import patch

from scripts.launch_recovery03 import isolation as m


def fixture(prior_stored_bytes=0,prior_storage_complete=True,prior_gradle_starts=0):
    commands={
      'npm':['/tools/node/bin/node','/tools/node/lib/node_modules/npm/bin/npm-cli.js',
             'ci','--ignore-scripts','--no-audit','--no-fund','--fetch-retries=0'],
      'gradle-observation':['/work/gradle/gradle-9.3.1/bin/gradle','--no-daemon','--console=plain',
                           '--project-dir','/work/source/android','--write-verification-metadata','sha256',':app:bundleRelease'],
      'gradle-strict':['/work/gradle/gradle-9.3.1/bin/gradle','--no-daemon','--console=plain',
                      '--project-dir','/work/source/android','--dependency-verification=strict',':app:bundleRelease']}
    return m.make_plan(image_digest='sha256:'+'a'*64,work_root='/mnt/lr03-fixture',
       tool_mounts={'jdk17':'/usr/lib/jvm/jdk17','jdk21':'/usr/lib/jvm/jdk21',
                    'node':'/opt/hostedtoolcache/node/22/x64','sdk':'/usr/local/lib/android/sdk'},
       environment={'HOME':'/work/home','GRADLE_USER_HOME':'/work/gradle-home','JAVA_HOME':'/tools/jdk17',
                    'ANDROID_HOME':'/tools/sdk','ANDROID_USER_HOME':'/work/android-user-home',
                    'PATH':'/tools/node/bin:/usr/bin:/bin'},
       commands=commands,task_started_utc=dt.datetime.now(dt.timezone.utc).isoformat(),
       baseline={'images':{},'physicalInterfaces':['eth0']},prior_received_bytes=100,
       prior_stored_bytes=prior_stored_bytes,prior_storage_complete=prior_storage_complete,
       prior_gradle_starts=prior_gradle_starts)


def public_ca_fixture(ca_sha='a'*64,java_options=m.PUBLIC_CA_OPTION,
                      ca_path='/mnt/lr03-fixture/tools/publicca'):
    p=fixture()
    return m.make_plan(image_digest=p['imageId'],work_root='/mnt/lr03-fixture/work',
        task_storage_root='/mnt/lr03-fixture',tool_mounts={**p['toolMounts'],'publicca':ca_path},
        environment={**p['environment'],'JAVA_TOOL_OPTIONS':java_options},commands=p['commands'],
        task_started_utc=p['taskStartedUtc'],baseline=p['baseline'],prior_stored_bytes=0,
        prior_storage_complete=True,prior_gradle_starts=0,public_ca_sha256=ca_sha)


def inspection(p):
    c={'Id':'b'*64,'Image':p['imageId'],
       'Config':{'User':'10001:10001','Entrypoint':['/bin/sh'],'Cmd':['-c','exec sleep infinity'],
                 'Env':[k+'='+v for k,v in p['environment'].items()]},
       'HostConfig':{'ReadonlyRootfs':True,'Privileged':False,'PidMode':'','IpcMode':'private',
                    'CgroupnsMode':'private','NetworkMode':'lr03-test','CapDrop':['ALL'],'CapAdd':None,
                    'SecurityOpt':['no-new-privileges:true'],'PidsLimit':512,'RestartPolicy':{'Name':'no'},
                    'Devices':[],'DeviceRequests':None,'LogConfig':{'Type':'none'},
                    'Tmpfs':{'/tmp':'rw,nosuid,nodev,size=67108864'}},
       'Mounts':[{'Type':'bind','Destination':'/work','Source':p['workRoot'],'RW':True}]+
                [{'Type':'bind','Destination':'/tools/'+k,'Source':v,'RW':False} for k,v in p['toolMounts'].items()],
       'NetworkSettings':{'Networks':{'lr03-test':{}}}}
    n={'Name':'lr03-test','Driver':'bridge','EnableIPv6':False,
       'Options':{'com.docker.network.bridge.name':'br-lr03test'}}
    return c,n


class PlanTests(unittest.TestCase):
    def test_valid_plan_is_public(self):
        p=fixture();self.assertEqual(p['limits']['gradleInvocations'],2)
        self.assertEqual(p['commandsSha256'],m.digest(p['commands']))

    def test_no_real_localhost_execution(self):
        with patch.object(m.platform,'system',return_value='Windows'),patch.object(m,'json_command') as call:
            with self.assertRaisesRegex(m.IsolationError,'EPHEMERAL_HOST_REQUIRED'):m.assert_host()
            call.assert_not_called()

    def test_android_preferences_environment_is_exact_and_cannot_fall_back_to_home(self):
        p=fixture()
        args=dict(image_digest=p['imageId'],work_root=p['workRoot'],tool_mounts=p['toolMounts'],
                  commands=p['commands'],task_started_utc=p['taskStartedUtc'],baseline=p['baseline'],
                  prior_stored_bytes=0,prior_storage_complete=True,prior_gradle_starts=0)
        for value in (None,'/work/home/.android','/home/runner/.android','/tools/sdk'):
            env=dict(p['environment'])
            if value is None:env.pop('ANDROID_USER_HOME')
            else:env['ANDROID_USER_HOME']=value
            with self.subTest(value=value),self.assertRaisesRegex(m.IsolationError,'ENVIRONMENT_PATHS'):
                m.make_plan(environment=env,**args)

    def test_unapproved_commands(self):
        for kind,addition in [('npm','--ignore-scripts=false'),('gradle-strict','assembleRelease'),
                              ('gradle-observation',':app:installRelease')]:
            p=fixture();p['commands'][kind].append(addition)
            with self.subTest(kind=kind),self.assertRaises(m.IsolationError):m.validate_commands(p['commands'])

    def test_no_task_alias_or_two_tasks(self):
        p=fixture();p['commands']['gradle-strict'][-1]='bundleRelease'
        with self.assertRaises(m.IsolationError):m.validate_commands(p['commands'])

    def test_observation_needs_sha256_not_pgp(self):
        p=fixture();p['commands']['gradle-observation'][-2]='pgp'
        with self.assertRaises(m.IsolationError):m.validate_commands(p['commands'])

    def test_strict_cannot_write_metadata(self):
        p=fixture();p['commands']['gradle-strict']+=['--write-verification-metadata','sha256']
        with self.assertRaises(m.IsolationError):m.validate_commands(p['commands'])

    def test_missing_flag_value(self):
        p=fixture();p['commands']['gradle-strict']+=['--init-script']
        with self.assertRaises(m.IsolationError):m.validate_commands(p['commands'])

    def test_path_syntax_rejects_escape(self):
        for value in ('/a/../b','/a,b','relative','/a\\b','/a\nother'):
            with self.subTest(value=value):
                with self.assertRaises(m.IsolationError):m._path(value)

    def test_sibling_new_tools_outside_mutable_mount(self):
        p=fixture();kwargs=dict(image_digest=p['imageId'],work_root='/mnt/lr03-fixture/work',
             task_storage_root='/mnt/lr03-fixture',tool_mounts={**p['toolMounts'],
              'sdk':'/mnt/lr03-fixture/tools/sdk','gradle':'/mnt/lr03-fixture/tools/gradle/gradle-9.3.1'},
             environment=p['environment'],commands=p['commands'],task_started_utc=p['taskStartedUtc'],baseline=p['baseline'],
             prior_stored_bytes=0,prior_storage_complete=True,prior_gradle_starts=0)
        result=m.make_plan(**kwargs);self.assertEqual(result['taskStorageRoot'],'/mnt/lr03-fixture')
        kwargs['tool_mounts']['sdk']='/mnt/lr03-fixture/work/sdk'
        with self.assertRaises(m.IsolationError):m.make_plan(**kwargs)

    def test_fixed_audit_commands(self):
        p=fixture();aab='/work/source/android/app/build/outputs/bundle/release/app-release.aab'
        p['commands'].update({
          'aab-validate':['/tools/jdk17/bin/java','-jar','/work/audit/bundletool.jar','validate','--bundle='+aab],
          'aab-manifest':['/tools/jdk17/bin/java','-jar','/work/audit/bundletool.jar','dump','manifest','--bundle='+aab,'--module=base'],
          'aab-certificates':['/tools/jdk17/bin/java','/work/audit/UnsignedRead.java',aab]})
        m.validate_commands(p['commands'])
        for kind in m.AUDIT_KINDS:
            bad=copy.deepcopy(p['commands']);bad[kind].append('-javaagent:/private/evil.jar')
            with self.subTest(kind=kind),self.assertRaises(m.IsolationError):m.validate_commands(bad)

    def test_prior_storage_requires_explicit_nonnegative_integer(self):
        for value in (-1,True,1.0,'0',None,10*m.GIB):
            with self.subTest(value=value),self.assertRaisesRegex(m.IsolationError,'STORAGE_PRIOR'):
                fixture(value)
        self.assertEqual(fixture(123)['priorStoredBytes'],123)

    def test_prior_gradle_and_storage_coverage_types_are_strict(self):
        for value in (-1,True,1.0,'0',None,3):
            with self.subTest(value=value),self.assertRaisesRegex(m.IsolationError,'GRADLE_PRIOR'):
                fixture(prior_gradle_starts=value)
        for value in (0,1,'true',None):
            with self.subTest(value=value),self.assertRaisesRegex(m.IsolationError,'STORAGE_PRIOR_COVERAGE'):
                fixture(prior_storage_complete=value)

    def test_public_ca_binding_rejects_missing_hash_or_extra_java_option(self):
        for pin in (None,'not-a-sha',True):
            with self.subTest(pin=pin),self.assertRaisesRegex(m.IsolationError,'PUBLIC_CA_BINDING'):
                public_ca_fixture(ca_sha=pin)
        for option in ('',m.PUBLIC_CA_OPTION+' -javaagent:/work/agent.jar','-Djavax.net.ssl.trustStore=/private/keys'):
            with self.subTest(option=option),self.assertRaisesRegex(m.IsolationError,'PUBLIC_CA_BINDING'):
                public_ca_fixture(java_options=option)

    def test_public_ca_mount_is_exact_new_tool_directory(self):
        p=public_ca_fixture();self.assertEqual(p['publicCaSha256'],'a'*64)
        for path in ('/etc/ssl/certs','/mnt/lr03-fixture/work/publicca','/mnt/lr03-fixture/tools/publicca-other'):
            with self.subTest(path=path),self.assertRaises(m.IsolationError):public_ca_fixture(ca_path=path)

    def test_audit_arbitrary_path_forbidden(self):
        p=fixture();p['commands']['aab-certificates']=['/tools/jdk17/bin/java','/work/source/Evil.java','/work/a.aab']
        with self.assertRaises(m.IsolationError):m.validate_commands(p['commands'])

    def test_work_root_cannot_be_renamed_by_child(self):
        def info(uid,gid,mode):return type('S',(),{'st_uid':uid,'st_gid':gid,'st_mode':stat.S_IFDIR|mode})()
        m.assert_protected_work_root(info(1001,1001,0o755))
        for row in (info(1001,1001,0o777),info(10001,1001,0o755),info(1001,10001,0o775)):
            with self.assertRaisesRegex(m.IsolationError,'WORK_ROOT_CHILD_WRITABLE'):m.assert_protected_work_root(row)

    def test_storage_scan_uses_nofollow_dirfd(self):
        entries=[type('E',(),{'name':'regular'})(),type('E',(),{'name':'link'})()]
        scan=unittest.mock.MagicMock();scan.__enter__.return_value=iter(entries)
        values=[type('S',(),{'st_mode':stat.S_IFREG,'st_size':17})(),type('S',(),{'st_mode':stat.S_IFLNK,'st_size':23})()]
        with patch.object(m.os,'O_DIRECTORY',1,create=True),patch.object(m.os,'O_NOFOLLOW',2,create=True),patch.object(m.os,'open',return_value=100) as opening,patch.object(m.os,'close'),patch.object(m.os,'scandir',return_value=scan),patch.object(m.os,'stat',side_effect=values) as stating:
            self.assertEqual(m.tree_bytes('/synthetic-root'),40)
        self.assertEqual(opening.call_count,1)
        self.assertTrue(all(x.kwargs=={'dir_fd':100,'follow_symlinks':False} for x in stating.call_args_list))


class InspectionTests(unittest.TestCase):
    def proof(self,p,c,n):
        return m.inspect_proof(p,c,n,'b'*64,'lr03-test','br-lr03test')

    def test_good_inspection(self):
        p=fixture();c,n=inspection(p);self.assertTrue(self.proof(p,c,n)['nonRoot'])

    def test_security_mutations_rejected(self):
        mutations={'ReadonlyRootfs':False,'Privileged':True,'PidMode':'host','IpcMode':'host',
                   'CgroupnsMode':'host','NetworkMode':'host','CapDrop':[], 'CapAdd':['SYS_ADMIN'],
                   'SecurityOpt':['seccomp=unconfined'],'PidsLimit':-1,
                   'RestartPolicy':{'Name':'always'},'Devices':[{'PathOnHost':'/dev/sda'}],
                   'DeviceRequests':[{}],'LogConfig':{'Type':'json-file'}}
        for key,value in mutations.items():
            p=fixture();c,n=inspection(p);c['HostConfig'][key]=value
            with self.subTest(key=key),self.assertRaises(m.IsolationError):self.proof(p,c,n)

    def test_user_root_rejected(self):
        p=fixture();c,n=inspection(p);c['Config']['User']='root'
        with self.assertRaises(m.IsolationError):self.proof(p,c,n)

    def test_token_env_rejected(self):
        p=fixture();c,n=inspection(p);c['Config']['Env'].append('ACTIONS_RUNTIME_TOKEN=SYNTHETIC')
        with self.assertRaisesRegex(m.IsolationError,'ENVIRONMENT_LEAK'):self.proof(p,c,n)

    def test_private_mount_rejected(self):
        for source,destination in [('/home/runner','/home/runner'),('/var/run/docker.sock','/var/run/docker.sock')]:
            p=fixture();c,n=inspection(p);c['Mounts'].append({'Type':'bind','Source':source,'Destination':destination,'RW':True})
            with self.assertRaisesRegex(m.IsolationError,'MOUNT_ALLOWLIST'):self.proof(p,c,n)

    def test_public_tool_must_be_readonly(self):
        p=fixture();c,n=inspection(p);c['Mounts'][1]['RW']=True
        with self.assertRaises(m.IsolationError):self.proof(p,c,n)

    def test_extra_volume_rejected(self):
        p=fixture();c,n=inspection(p);c['Mounts'].append({'Type':'volume','Destination':'/secret'})
        with self.assertRaises(m.IsolationError):self.proof(p,c,n)

    def test_extra_network_rejected(self):
        p=fixture();c,n=inspection(p);c['NetworkSettings']['Networks']['host']={}
        with self.assertRaises(m.IsolationError):self.proof(p,c,n)

    def test_ipv6_and_image_drift_rejected(self):
        for field in ('ipv6','image'):
            p=fixture();c,n=inspection(p)
            if field=='ipv6':n['EnableIPv6']=True
            else:c['Image']='sha256:'+'c'*64
            with self.assertRaises(m.IsolationError):self.proof(p,c,n)

    def test_tmpfs_unbounded_rejected(self):
        p=fixture();c,n=inspection(p);c['HostConfig']['Tmpfs']['/tmp']='rw'
        with self.assertRaises(m.IsolationError):self.proof(p,c,n)

    def test_image_entrypoint_cannot_run_before_proof(self):
        p=fixture();c,n=inspection(p);c['Config']['Entrypoint']=['/evil']
        with self.assertRaises(m.IsolationError):self.proof(p,c,n)


class ControllerTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.controller=m.IsolatedDockerController(fixture(),str(Path(self.temp.name)/'trusted-control'))

    def ready(self):
        c=self.controller;c.cid='b'*64;c.preflight={'status':'ISOLATION_PREFLIGHT_PASSED',
            'gradleProjectDirectories':{'status':'PROJECT_DIRECTORIES_WRITABLE_INPUTS_FROZEN'},
            'androidPreferences':{'status':'ANDROID_PREFERENCES_WRITABLE_HOME_FROZEN'}}
        c.native_tools_proof={'status':'FIXED_NATIVE_VERSION_CANARIES_PASSED','imageId':c.plan['imageId']}
        return c

    def test_native_loader_proof_required_before_gradle(self):
        c=self.ready();del c.native_tools_proof
        with patch.object(m.subprocess,'Popen') as call:
            with self.assertRaisesRegex(m.IsolationError,'NATIVE_VERSION_PROOF_REQUIRED'):c.run('gradle-observation')
            call.assert_not_called()
        self.assertEqual(c.counts['gradle'],0)

    def test_native_probe_retains_sanitized_loader_failure(self):
        from types import SimpleNamespace
        error=OSError(8,'Exec format error','/tools/sdk/private-binary')
        output=io.StringIO()
        spec={'command':['/tools/sdk/cmake/3.22.1/bin/cmake','--version'],'pattern':m.NATIVE_TOOLS['cmake'][2]}
        with patch('sys.argv',['probe',json.dumps(spec)]),patch('sys.stdout',output),patch.object(m.subprocess,'Popen',side_effect=error):
            exec(compile(m.NATIVE_TOOL_PROBE,'<synthetic-native-loader>','exec'),{})
        result=json.loads(output.getvalue());self.assertEqual(result['failure'],'OSError')
        self.assertIn('Exec format error',result['safeError']);self.assertNotIn('/tools/',result['safeError'])
        self.assertLessEqual(result['outputBytes'],4096)

    def test_fixed_native_version_parsers_accept_tools_and_reject_wrong_cmake(self):
        cases={'cmake':'cmake version 3.22.1-g37088a8\n','ninja':'1.10.2\n',
          'clang':'Android clang version 18.0.1 (https://example.invalid/public)',
          'aapt2':'Android Asset Packaging Tool (aapt) 2.19-12345678',
          'hermes':'Hermes JavaScript compiler\n  Hermes release version: 250829098.0.17\n'}
        for key,text in cases.items():
            with self.subTest(tool=key):self.assertIsNotNone(m.re.search(m.NATIVE_TOOLS[key][2],text))
        self.assertIsNone(m.re.search(m.NATIVE_TOOLS['cmake'][2],'cmake version 3.22.2'))

    def test_gradle_directory_canary_required_before_counter_or_process(self):
        c=self.ready();del c.preflight['gradleProjectDirectories']
        with patch.object(m.subprocess,'Popen') as call:
            with self.assertRaisesRegex(m.IsolationError,'PROJECT_DIRECTORY_PROOF_REQUIRED'):c.run('gradle-observation')
            call.assert_not_called()
        self.assertEqual(c.counts['gradle'],0)

    def test_actual_project_directory_metadata_contract(self):
        c=self.ready();c.preflight.pop('gradleProjectDirectories')
        rows=[{'path':p,'directorySafe':True,'buildFileCount':1,'buildFilesFrozen':True} for p in m.GRADLE_PROJECT_CANARIES]
        with patch.object(m,'command',return_value=subprocess.CompletedProcess([],0,json.dumps(rows).encode(),b'')) as call:
            proof=c.project_directory_checks()
        self.assertEqual(proof['sourceMutations'],0)
        self.assertEqual(call.call_args.args[0][:4],['docker','exec',c.cid,'python3'])
        self.assertEqual(c.preflight['gradleProjectDirectories'],proof)

    def test_gradle_requires_preferences_write_and_immutable_home_proof(self):
        c=self.ready();c.preflight.pop('androidPreferences')
        with patch.object(m.subprocess,'Popen') as call:
            with self.assertRaisesRegex(m.IsolationError,'ANDROID_PREFERENCES_PROOF_REQUIRED'):
                c.run('gradle-observation')
            call.assert_not_called()
        self.assertEqual(c.counts['gradle'],0)

    def test_android_preferences_probe_requires_every_boundary(self):
        c=self.ready()
        good={'preferencesPath':'/work/android-user-home','environmentBound':True,'preferencesPrivate':True,
              'preferencesWritable':True,'homeReadOnly':True,'homeEmpty':True}
        with patch.object(m,'command',return_value=subprocess.CompletedProcess([],0,json.dumps(good).encode(),b'')) as call:
            proof=c.android_preferences_checks()
        self.assertEqual(proof['retainedSyntheticCanaryFiles'],1)
        self.assertEqual(proof['protectedHomeWrites'],0)
        self.assertEqual(call.call_args.args[0],['docker','exec',c.cid,'python3','-c',m.ANDROID_PREFERENCES_PROBE,c.cid[:12]])
        for key in good:
            bad={**good,key:'/unapproved' if key=='preferencesPath' else False}
            with self.subTest(key=key),patch.object(m,'command',return_value=subprocess.CompletedProcess([],0,json.dumps(bad).encode(),b'')):
                with self.assertRaisesRegex(m.IsolationError,'ANDROID_PREFERENCES_PROOF'):
                    c.android_preferences_checks()

    def test_preferences_canary_performs_real_synthetic_io_and_rejects_readonly_target(self):
        import errno
        from types import SimpleNamespace
        prefs=Path('/work/android-user-home');home=Path('/work/home')
        real_open=m.os.open;real_fstat=m.os.fstat
        def probe(deny_prefs=False):
            with tempfile.TemporaryDirectory() as tmp:
                output=io.StringIO();opened=[]
                def metadata(path):
                    return SimpleNamespace(st_mode=stat.S_IFDIR|(0o700 if path==prefs else 0o555),
                                           st_uid=10001 if path==prefs else 0,st_nlink=1)
                def opening(path,flags,mode=0o777):
                    path=Path(path);opened.append(path)
                    if path.parent==home or deny_prefs:raise PermissionError(errno.EACCES,'synthetic denied')
                    return real_open(Path(tmp)/path.name,flags&~getattr(m.os,'O_NOFOLLOW',0),mode)
                def fstat(fd):
                    s=real_fstat(fd)
                    return SimpleNamespace(st_mode=stat.S_IFREG|0o600,st_uid=10001,st_nlink=s.st_nlink)
                with patch('sys.argv',['probe','a'*12]),patch('sys.stdout',output),patch.object(m.os,'environ',{'HOME':str(home),'ANDROID_USER_HOME':str(prefs)}),patch.object(m.os,'getuid',return_value=10001,create=True),patch.object(Path,'lstat',metadata),patch.object(Path,'resolve',lambda p,**kw:p),patch.object(Path,'iterdir',return_value=iter(())),patch.object(m.os,'access',return_value=False),patch.object(m.os,'open',opening),patch.object(m.os,'fstat',fstat),patch.object(m.os,'O_NOFOLLOW',getattr(m.os,'O_NOFOLLOW',0),create=True):
                    exec(compile(m.ANDROID_PREFERENCES_PROBE,'<synthetic-android-preferences>','exec'),{})
                return json.loads(output.getvalue()),opened
        good,opened=probe();self.assertTrue(good['preferencesWritable']);self.assertTrue(good['homeReadOnly'])
        self.assertTrue(good['homeEmpty']);self.assertEqual(opened[0].parent,home)
        bad,_=probe(True);self.assertFalse(bad['preferencesWritable']);self.assertTrue(bad['homeReadOnly'])

    def test_project_directory_metadata_rejects_nonwritable_or_mutable_inputs(self):
        c=self.ready()
        for field,value in [('directorySafe',False),('buildFilesFrozen',False),('buildFileCount',0)]:
            rows=[{'path':p,'directorySafe':True,'buildFileCount':1,'buildFilesFrozen':True} for p in m.GRADLE_PROJECT_CANARIES]
            rows[-1][field]=value
            with self.subTest(field=field),patch.object(m,'command',return_value=subprocess.CompletedProcess([],0,json.dumps(rows).encode(),b'')):
                with self.assertRaisesRegex(m.IsolationError,'PROJECT_DIRECTORY_PROOF'):c.project_directory_checks()

    def test_synthetic_posix_project_directory_and_frozen_file_modes(self):
        from types import SimpleNamespace
        root=Path('/synthetic/project')
        def probe(directory_mode,file_mode):
            def metadata(path):
                return SimpleNamespace(st_mode=(stat.S_IFDIR|directory_mode) if path==root else stat.S_IFREG|file_mode,st_uid=0,st_nlink=1)
            def access(path,kind):return path==root and bool(directory_mode&(0o222 if kind==m.os.W_OK else 0o111)) or path!=root and bool(file_mode&0o222)
            output=io.StringIO()
            with patch('sys.argv',['probe',str(root)]),patch('sys.stdout',output),patch.object(Path,'lstat',metadata),patch.object(Path,'resolve',lambda p,**kw:p),patch.object(Path,'exists',lambda p:p.name=='build.gradle'),patch.object(m.os,'access',access),patch.object(Path,'open',side_effect=AssertionError('metadata only')):
                exec(compile(m.PROJECT_DIRECTORY_PROBE,'<synthetic-project-metadata>','exec'),{})
            return json.loads(output.getvalue())[0]
        good=probe(0o1777,0o444);self.assertTrue(good['directorySafe']);self.assertTrue(good['buildFilesFrozen'])
        self.assertFalse(probe(0o555,0o444)['directorySafe'])
        self.assertFalse(probe(0o777,0o444)['directorySafe'])
        self.assertFalse(probe(0o1777,0o666)['buildFilesFrozen'])

    def test_unprepared_cannot_start(self):
        with patch.object(m.subprocess,'Popen') as popen:
            with self.assertRaises(m.IsolationError):self.controller.run('npm')
            popen.assert_not_called()

    def test_changed_approved_command_cannot_start(self):
        c=self.ready();c.plan['commands']['npm'].append('--force')
        with patch.object(m.subprocess,'Popen') as popen:
            with self.assertRaises(m.IsolationError):c.run('npm')
            popen.assert_not_called()

    def test_strict_cannot_be_first_gradle(self):
        c=self.ready()
        with patch.object(m.subprocess,'Popen') as popen:
            with self.assertRaises(m.IsolationError):c.run('gradle-strict')
            popen.assert_not_called()

    def test_third_gradle_rejected(self):
        c=self.ready();c.counts['gradle']=2
        with patch.object(m.subprocess,'Popen') as popen:
            with self.assertRaises(m.IsolationError):c.run('gradle-strict')
            popen.assert_not_called()

    def test_npm_not_charged_as_gradle(self):
        c=self.ready();fake=unittest.mock.Mock();fake.poll.return_value=0;fake.returncode=0
        with patch.object(c,'sample',return_value={}),patch.object(c,'stop',return_value={'stopped':True}),patch.object(m.subprocess,'Popen',return_value=fake):
            r=c.run('npm')
        self.assertEqual(r['gradleStartCount'],0);self.assertEqual(c.counts['npm'],1)

    def test_start_failure_charged_and_cleanup_recorded(self):
        c=self.ready()
        with patch.object(c,'sample',return_value={}),patch.object(c,'stop',return_value={'stopped':True}) as stop,patch.object(m.subprocess,'Popen',side_effect=OSError('synthetic-private-content')):
            r=c.run('gradle-observation')
        self.assertEqual(r['gradleStartCount'],1);self.assertEqual(r['failure'],'ISOLATION_CONTROL_FAILURE');stop.assert_called_once()
        self.assertNotIn('synthetic-private-content',json.dumps(r))

    def test_fast_exit_cannot_bypass_output_limit(self):
        c=self.ready();fake=unittest.mock.Mock();fake.poll.return_value=0;fake.returncode=0
        def start(*args,**kwargs):
            kwargs['stdout'].write(b'x'*(8*1024**2));kwargs['stdout'].flush();return fake
        with patch.object(c,'sample',return_value={}),patch.object(c,'stop',return_value={'stopped':True}),patch.object(m.subprocess,'Popen',side_effect=start):
            r=c.run('gradle-observation')
        self.assertEqual(r['failure'],'ISOLATION_LOG_LIMIT');self.assertEqual(r['gradleStartCount'],1)

    def test_final_exit_cannot_bypass_invocation_time_limit(self):
        c=self.ready();fake=unittest.mock.Mock();fake.poll.return_value=0;fake.returncode=0
        with patch.object(c,'sample',return_value={}),patch.object(c,'stop',return_value={'stopped':True}),patch.object(m.subprocess,'Popen',return_value=fake),patch.object(m.time,'monotonic',side_effect=[0,1201,1201]):
            r=c.run('gradle-observation')
        self.assertEqual(r['failure'],'ISOLATION_INVOCATION_TIMEOUT');self.assertEqual(r['gradleStartCount'],1)

    def test_monitor_failure_stops_and_preserves_receipt(self):
        c=self.ready();fake=unittest.mock.Mock();fake.poll.return_value=None
        with patch.object(c,'sample',side_effect=[{},m.IsolationError('ISOLATION_RX_LIMIT'),m.IsolationError('ISOLATION_RX_LIMIT')]),patch.object(c,'stop',return_value={'stopped':True}) as stop,patch.object(m.subprocess,'Popen',return_value=fake):
            r=c.run('gradle-observation')
        self.assertEqual(r['failure'],'ISOLATION_RX_LIMIT');self.assertIsNone(r['finalResources']);stop.assert_called_once()

    def test_stop_failure_not_success(self):
        c=self.ready();fake=unittest.mock.Mock();fake.poll.return_value=0;fake.returncode=0
        with patch.object(c,'sample',return_value={}),patch.object(c,'stop',side_effect=RuntimeError('private')),patch.object(m.subprocess,'Popen',return_value=fake):
            r=c.run('npm')
        self.assertEqual(r['failure'],'ISOLATION_STOP_UNCONFIRMED');self.assertFalse(r['stop']['stopped'])

    def test_exact_container_killed_no_host_kill(self):
        c=self.ready();states=[{'Id':c.cid,'State':{'Running':True}}, {'Id':c.cid,'State':{'Running':False,'Pid':0}}]
        with patch.object(m,'json_command',side_effect=[[x] for x in states]),patch.object(m,'command') as call:
            result=c.stop()
        self.assertTrue(result['stopped']);self.assertEqual(call.call_args_list[0].args[0],['docker','kill','--signal','KILL','b'*64])
        self.assertIsNone(c.cid)

    def test_descendant_cgroup_nonempty_blocks(self):
        c=self.ready();c.cgroup=Path(self.temp.name)/'cgroup.procs';c.cgroup.write_text('123\n')
        state={'Id':c.cid,'State':{'Running':False,'Pid':0}}
        with patch.object(m,'json_command',return_value=[state]),patch.object(m,'command'):
            with self.assertRaisesRegex(m.IsolationError,'DESCENDANTS_REMAIN'):c.stop()

    def test_control_directory_cannot_be_reused(self):
        with self.assertRaisesRegex(m.IsolationError,'CONTROL_ALREADY_EXISTS'):
            m.IsolatedDockerController(fixture(),str(self.controller.control))

    def test_network_private_rules_precede_https(self):
        c=self.controller
        with patch.object(m,'command') as call:
            c._network()
        commands=[x.args[0] for x in call.call_args_list]
        https=next(i for i,x in enumerate(commands) if '--dport' in x and x[x.index('--dport')+1]=='443')
        for subnet in m.PRIVATE_V4:
            row=next(i for i,x in enumerate(commands) if '-A' in x and subnet in x)
            self.assertLess(row,https)
        self.assertTrue(any('INPUT' in x and '-C' in x and 'DROP' in x for x in commands))
        self.assertFalse(any('OUTPUT' in x for x in commands))

    def sample_fakes(self,rx=500,stored=100,free=20*m.GIB,image_bytes=100):
        import contextlib
        stack=contextlib.ExitStack()
        stack.enter_context(patch.object(m,'physical_rx',return_value={'eth0':rx}))
        stack.enter_context(patch.object(m,'images',return_value={'sha256:'+'f'*64:image_bytes}))
        stack.enter_context(patch.object(m,'tree_bytes',return_value=stored))
        stack.enter_context(patch.object(m.os,'statvfs',create=True,return_value=type('V',(),{'f_bavail':free,'f_frsize':1})()))
        return stack

    def test_cumulative_rx_and_new_images_counted(self):
        c=self.controller
        with self.sample_fakes():r=c.sample(entry=True)
        self.assertEqual(r['receivedBytes'],600)
        self.assertEqual(r['taskAndNewImagesBytesIncludingTmpfsReserve'],300+64*1024**2)
        self.assertEqual(r['cumulativeStoredBytes'],300+64*1024**2)

    def test_prior_vm_storage_is_charged_and_cannot_reset(self):
        c=m.IsolatedDockerController(fixture(2*m.GIB),str(Path(self.temp.name)/'prior-storage-control'))
        with self.sample_fakes(stored=m.GIB):first=c.sample()
        with self.sample_fakes(stored=100):second=c.sample()
        self.assertEqual(first['priorStoredBytes'],2*m.GIB)
        self.assertEqual(first['cumulativeStoredBytes'],first['currentStorageHighWaterBytes']+2*m.GIB)
        self.assertEqual(second['cumulativeStoredBytes'],first['cumulativeStoredBytes'])
        self.assertLess(second['taskAndNewImagesBytesIncludingTmpfsReserve'],second['currentStorageHighWaterBytes'])
        c.plan['priorStoredBytes']=0
        with self.sample_fakes(),self.assertRaisesRegex(m.IsolationError,'STORAGE_PRIOR_CHANGED'):c.sample()

    def test_cumulative_storage_blocks_before_new_process(self):
        c=m.IsolatedDockerController(fixture(8*m.GIB),str(Path(self.temp.name)/'prior-cap-control'))
        c.cid='b'*64;c.preflight={'status':'ISOLATION_PREFLIGHT_PASSED'}
        with self.sample_fakes(stored=m.GIB),patch.object(m.subprocess,'Popen') as popen:
            with self.assertRaisesRegex(m.IsolationError,'STORAGE_LIMIT'):c.run('npm')
            popen.assert_not_called()
        self.assertEqual(c.counts['npm'],0)

    def test_storage_overrun_observation_remains_in_failure_receipt(self):
        c=self.ready();fake=unittest.mock.Mock();fake.poll.return_value=None
        with self.sample_fakes(),patch.object(m,'tree_bytes',side_effect=[100,100,6*m.GIB,6*m.GIB,6*m.GIB,6*m.GIB]),patch.object(c,'stop',return_value={'stopped':True}),patch.object(m.subprocess,'Popen',return_value=fake):
            receipt=c.run('gradle-observation')
        self.assertEqual(receipt['failure'],'ISOLATION_STORAGE_LIMIT')
        self.assertIsNone(receipt['finalResources'])
        self.assertGreater(receipt['storageCounters']['cumulativeStoredBytes'],10*m.GIB)
        self.assertEqual(receipt['localGradleStarts'],1)

    def test_failing_and_terminal_free_space_measurements_are_both_preserved(self):
        c=self.ready();fake=unittest.mock.Mock();fake.poll.return_value=None
        floor=m.LIMITS['runtimeFreeBytes']
        volumes=[type('V',(),{'f_bavail':free,'f_frsize':1})() for free in (20*m.GIB,floor-1,floor-2)]
        with self.sample_fakes(rx=321),patch.object(m.os,'statvfs',side_effect=volumes,create=True),patch.object(c,'stop',return_value={'stopped':True,'remainingContainerProcesses':0}),patch.object(m.subprocess,'Popen',return_value=fake):
            result=c.run('gradle-observation')
        self.assertEqual(result['failure'],'ISOLATION_FREE_SPACE');self.assertIsNone(result['finalResources'])
        self.assertEqual(result['resourceFailureObservation']['freeBytes'],floor-1)
        self.assertEqual(result['terminalResourceObservation']['freeBytes'],floor-2)
        self.assertEqual(result['resourceFailureObservation']['receivedBytes'],421)
        self.assertEqual(result['terminalResourceObservation']['status'],'OBSERVED_NOT_VALIDATED')

    def test_missing_prior_storage_contract_rejected_before_control_creation(self):
        plan=fixture();del plan['priorStoredBytes'];dest=Path(self.temp.name)/'missing-prior'
        with self.assertRaisesRegex(m.IsolationError,'STORAGE_PRIOR'):m.IsolatedDockerController(plan,str(dest))
        self.assertFalse(dest.exists())

    def test_incomplete_prior_storage_blocks_before_host_or_process(self):
        c=m.IsolatedDockerController(fixture(prior_storage_complete=False),str(Path(self.temp.name)/'incomplete-prior'))
        with patch.object(m,'assert_host') as host:
            with self.assertRaisesRegex(m.IsolationError,'STORAGE_PRIOR_INCOMPLETE'):c.prepare()
            host.assert_not_called()
        c.cid='b'*64;c.preflight={'status':'ISOLATION_PREFLIGHT_PASSED'}
        with patch.object(m.subprocess,'Popen') as popen:
            with self.assertRaisesRegex(m.IsolationError,'STORAGE_PRIOR_INCOMPLETE'):c.run('npm')
            popen.assert_not_called()

    def test_prior_vm_gradle_start_is_not_reset_or_resumed_implicitly(self):
        c=m.IsolatedDockerController(fixture(prior_gradle_starts=1),str(Path(self.temp.name)/'prior-gradle'))
        self.assertEqual(c.counts['gradle'],1)
        c.cid='b'*64;c.preflight={'status':'ISOLATION_PREFLIGHT_PASSED'}
        for kind in ('gradle-observation','gradle-strict'):
            with self.subTest(kind=kind),patch.object(m.subprocess,'Popen') as popen:
                with self.assertRaisesRegex(m.IsolationError,'INVOCATION_LIMIT'):c.run(kind)
                popen.assert_not_called()
        c.plan['priorGradleStarts']=0
        with self.assertRaisesRegex(m.IsolationError,'GRADLE_PRIOR_CHANGED'):c.sample()

    def test_receive_limit_rejects(self):
        with self.sample_fakes(rx=8*m.GIB),self.assertRaisesRegex(m.IsolationError,'RX_LIMIT'):
            self.controller.sample()

    def test_reserves_stop_before_absolute_limits(self):
        with self.sample_fakes(rx=8*m.GIB-32*1024**2),self.assertRaisesRegex(m.IsolationError,'RX_LIMIT'):
            self.controller.sample()
        self.controller.last_rx=None
        with self.sample_fakes(image_bytes=10*m.GIB-160*1024**2),self.assertRaisesRegex(m.IsolationError,'STORAGE_LIMIT'):
            self.controller.sample()
        self.controller.created_elapsed=7150
        with self.sample_fakes(),self.assertRaisesRegex(m.IsolationError,'TASK_TIME_LIMIT'):self.controller.sample()

    def test_counter_reset_rejects(self):
        self.controller.last_rx={'eth0':1000}
        with self.sample_fakes(rx=999),self.assertRaisesRegex(m.IsolationError,'RX_RESET'):
            self.controller.sample()

    def test_disk_and_free_limits_reject(self):
        with self.sample_fakes(stored=6*m.GIB),self.assertRaisesRegex(m.IsolationError,'STORAGE_LIMIT'):
            self.controller.sample()
        self.controller.storage_high_water=0  # The following cases model independent measurements.
        with self.sample_fakes(free=11*m.GIB),self.assertRaisesRegex(m.IsolationError,'FREE_SPACE'):
            self.controller.sample(entry=True)
        with self.sample_fakes(free=8*m.GIB),self.assertRaisesRegex(m.IsolationError,'FREE_SPACE'):
            self.controller.sample()

    def test_task_entry_and_later_invocation_free_space_are_distinct(self):
        c=self.ready();fake=unittest.mock.Mock();fake.poll.return_value=0;fake.returncode=0
        # The same free space is too low to begin a task, but sufficient after
        # that task's tools have been prepared. The 12GiB entry rule is retained.
        with self.sample_fakes(free=10*m.GIB):
            with self.assertRaisesRegex(m.IsolationError,'FREE_SPACE'):c.sample(entry=True)
            with patch.object(c,'stop',return_value={'stopped':True}),patch.object(m.subprocess,'Popen',return_value=fake):
                receipt=c.run('npm')
        self.assertIsNone(receipt['failure']);self.assertEqual(receipt['exitCode'],0)
        self.assertEqual(receipt['finalResources']['freeBytes'],10*m.GIB)

    def test_runtime_free_floor_still_blocks_before_invocation(self):
        c=self.ready()
        with self.sample_fakes(free=8*m.GIB+127*1024**2),patch.object(m.subprocess,'Popen') as call:
            with self.assertRaisesRegex(m.IsolationError,'FREE_SPACE'):c.run('npm')
            call.assert_not_called()
        self.assertEqual(c.counts['npm'],0)

    def test_original_task_clock_not_reset(self):
        self.controller.created_elapsed=7201
        with self.sample_fakes(),self.assertRaisesRegex(m.IsolationError,'TASK_TIME_LIMIT'):
            self.controller.sample()

    def test_host_file_visibility_rejects_before_network(self):
        c=self.ready();network={'IPAM':{'Config':[{'Gateway':'172.18.0.1'}]}}
        result=subprocess.CompletedProcess([],1,b'',b'')
        with patch.object(m,'command',return_value=result),patch.object(m.socket,'socket') as sock:
            with self.assertRaisesRegex(m.IsolationError,'HOST_PATH_VISIBLE'):c.canary_checks(1234,network)
            sock.assert_not_called()

    def probe_truststore(self,root):
        output=io.StringIO()
        with patch('sys.argv',['probe',str(root)]),patch('sys.stdout',output):
            exec(compile(m.TRUSTSTORE_PROBE,'<synthetic-public-ca-metadata>','exec'),{})
        return json.loads(output.getvalue())[0]

    def test_public_truststore_metadata_missing_and_present(self):
        root=Path(self.temp.name)/'jdk17';(root/'lib/security').mkdir(parents=True)
        self.assertFalse(self.probe_truststore(root)['readable'])
        (root/'lib/security/cacerts').write_bytes(b'SYNTHETIC_PUBLIC_CA_FIXTURE')
        with patch.object(Path,'open',side_effect=AssertionError('metadata probe must not open certificate bytes')):
            result=self.probe_truststore(root)
        self.assertEqual(result,{'tool':'jdk17','contained':True,'regular':True,'readable':True,'nonempty':True})

    def test_public_truststore_resolved_link_outside_mount_rejected(self):
        root=Path(self.temp.name)/'jdk17';outside=Path(self.temp.name)/'outside-synthetic'
        with patch.object(Path,'resolve',return_value=outside),patch.object(Path,'stat') as stat_call:
            result=self.probe_truststore(root)
        self.assertFalse(result['contained']);self.assertFalse(result['readable']);stat_call.assert_not_called()

    def test_missing_public_truststore_blocks_before_java(self):
        c=self.ready();rows=[{'tool':'jdk17','contained':False,'regular':False,'readable':False,'nonempty':False}]
        result=subprocess.CompletedProcess([],0,json.dumps(rows).encode(),b'')
        with patch.object(m,'command',return_value=result) as call:
            with self.assertRaisesRegex(m.IsolationError,'PUBLIC_JDK_TRUSTSTORE_UNAVAILABLE'):c.truststore_checks()
        self.assertEqual(call.call_args.args[0][:4],['docker','exec',c.cid,'python3'])

    def test_public_truststore_probe_accepts_only_complete_metadata(self):
        c=self.ready();rows=[{'tool':key,'contained':True,'regular':True,'readable':True,'nonempty':True} for key in ('jdk17','jdk21')]
        with patch.object(m,'command',return_value=subprocess.CompletedProcess([],0,json.dumps(rows).encode(),b'')):
            self.assertTrue(c.truststore_checks())

    def java_tls_row(self):
        return {'status':'PUBLIC_JAVA_TLS_PASS','caSha256':'a'*64,'certificateEntries':120,
                'keyEntries':0,'httpStatus':200,'markerBytes':715,'markerSha256':m.FOOJAY_MARKER_SHA256}

    def test_both_jdks_use_bound_public_ca_and_default_tls_before_gradle(self):
        c=m.IsolatedDockerController(public_ca_fixture(),str(Path(self.temp.name)/'tls-control'));c.cid='b'*64
        result=subprocess.CompletedProcess([],0,json.dumps(self.java_tls_row()).encode(),('Picked up JAVA_TOOL_OPTIONS: '+m.PUBLIC_CA_OPTION+'\n').encode())
        with patch.object(c,'sample',return_value={}),patch.object(m,'command',return_value=result) as call:
            proof=c.java_tls_checks()
        self.assertEqual([r['jdk'] for r in proof['checks']],['jdk17','jdk21'])
        self.assertEqual(c.counts['gradle'],0);self.assertEqual(c.counts['npm'],0)
        for key,invocation in zip(('jdk17','jdk21'),call.call_args_list):
            self.assertEqual(invocation.args[0],['docker','exec',c.cid,'/tools/'+key+'/bin/java',m.PUBLIC_CA_OPTION,
                '/tools/publicca/PublicTlsProbe.java','a'*64])
        self.assertNotIn('setSSLSocketFactory',m.PUBLIC_TLS_PROBE_SOURCE)
        self.assertNotIn('setHostnameVerifier',m.PUBLIC_TLS_PROBE_SOURCE)

    def test_public_java_tls_rejects_keys_wrong_body_or_redirect(self):
        c=m.IsolatedDockerController(public_ca_fixture(),str(Path(self.temp.name)/'tls-rejection'));c.cid='b'*64
        for key,value in (('keyEntries',1),('certificateEntries',0),('markerSha256','b'*64),('httpStatus',302),('markerBytes',716)):
            row={**self.java_tls_row(),key:value}
            with self.subTest(key=key),patch.object(c,'sample',return_value={}),patch.object(m,'command',return_value=subprocess.CompletedProcess([],0,json.dumps(row).encode(),b'')):
                with self.assertRaisesRegex(m.IsolationError,'PUBLIC_JAVA_TLS_FAILED'):c.java_tls_checks()

    def test_public_java_tls_rejects_unbounded_error_output(self):
        c=m.IsolatedDockerController(public_ca_fixture(),str(Path(self.temp.name)/'tls-error'));c.cid='b'*64
        result=subprocess.CompletedProcess([],3,b'{"status":"FAILED","category":"SSLHandshakeException"}',b'')
        with patch.object(c,'sample',return_value={}),patch.object(m,'command',return_value=result):
            with self.assertRaisesRegex(m.IsolationError,'PUBLIC_JAVA_TLS_FAILED'):c.java_tls_checks()

    def test_public_ca_metadata_probe_uses_flat_public_copy(self):
        root=Path(self.temp.name)/'publicca';root.mkdir();(root/'cacerts').write_bytes(b'SYNTHETIC_PUBLIC_CA_ONLY')
        with patch.object(Path,'open',side_effect=AssertionError('metadata only')):result=self.probe_truststore(root)
        self.assertTrue(result['contained']);self.assertTrue(result['readable']);self.assertEqual(result['tool'],'publicca')

    def add_audit(self):
        c=self.ready();c.plan['commands']['aab-certificates']=['/tools/jdk17/bin/java','/work/audit/UnsignedRead.java',
          '/work/source/android/app/build/outputs/bundle/release/app-release.aab']
        c.plan['commandsSha256']=m.digest(c.plan['commands']);return c

    def test_audit_requires_strict_success(self):
        c=self.add_audit()
        with patch.object(m.subprocess,'Popen') as call:
            with self.assertRaises(m.IsolationError):c.run('aab-certificates')
            call.assert_not_called()

    def test_audit_does_not_consume_third_gradle(self):
        c=self.add_audit();c.strict_success=True;c.counts['gradle']=2
        fake=unittest.mock.Mock();fake.poll.return_value=0;fake.returncode=0
        with patch.object(c,'sample',return_value={}),patch.object(c,'stop',return_value={'stopped':True}),patch.object(m.subprocess,'Popen',return_value=fake):
            r=c.run('aab-certificates')
        self.assertEqual(r['gradleStartCount'],2);self.assertEqual(c.counts['aab-certificates'],1)


if __name__=='__main__':unittest.main()
