"""Offline receiver boundary tests: fake child, fake PAKE peer, fake Linux FS.

No network connection, subprocess, protected file read, or production write.
"""
import contextlib
import copy
import hashlib
import importlib.util
import io
import json
from pathlib import Path, PurePosixPath
import stat
import subprocess
import types
import unittest
from unittest import mock

from twisted.internet import defer, task

spec = importlib.util.spec_from_file_location("receiver", Path(__file__).with_name("runAccountBackupReceiver.py"))
receiver = importlib.util.module_from_spec(spec)
spec.loader.exec_module(receiver)


class FakeChild:
    def __init__(self, stdout=b"{}", stderr=b"", timeout=False, write_failure=False):
        self.stdout, self.stderr = io.BytesIO(stdout), io.BytesIO(stderr)
        self.stdin = io.BytesIO()
        if write_failure:
            self.stdin.write = lambda _: (_ for _ in ()).throw(BrokenPipeError("SYNTHETIC_SECRET"))
        self.returncode = None
        self.kills = 0
        self.waits = 0
        self.timeout = timeout

    def poll(self):
        return self.returncode

    def kill(self):
        self.kills += 1
        self.returncode = -9

    def wait(self, timeout):
        self.waits += 1
        if self.timeout and self.waits == 1:
            raise subprocess.TimeoutExpired("synthetic-child", timeout)
        if self.returncode is None:
            self.returncode = 0
        return self.returncode


class ChildTests(unittest.TestCase):
    def call(self, child):
        with mock.patch.object(receiver.subprocess, "Popen", return_value=child) as popen:
            result = receiver.bounded_child(["node", "public.cjs"], b"SYNTHETIC_FRAME", {"PATH": "/public"})
        self.assertEqual(popen.call_count, 1)
        return result

    def test_exact_boundaries_succeed_and_streams_close(self):
        child = FakeChild(b"A"*4096, b"B"*1024)
        code, out, err = self.call(child)
        self.assertEqual((code, len(out), len(err)), (0, 4096, 1024))
        self.assertTrue(child.stdout.closed and child.stderr.closed and child.stdin.closed)
        self.assertEqual(child.kills, 0)

    def test_stdout_overflow_kills_and_does_not_return_bytes(self):
        child = FakeChild(b"A"*4097)
        with self.assertRaisesRegex(RuntimeError, "^ACCOUNT_RECEIVER_CHILD_OUTPUT_LIMIT$"):
            self.call(child)
        self.assertGreaterEqual(child.kills, 1)
        self.assertTrue(child.stdout.closed)

    def test_stderr_overflow_kills(self):
        child = FakeChild(stderr=b"B"*1025)
        with self.assertRaisesRegex(RuntimeError, "^ACCOUNT_RECEIVER_CHILD_OUTPUT_LIMIT$"):
            self.call(child)
        self.assertGreaterEqual(child.kills, 1)

    def test_timeout_kills_and_preserves_timeout_failure(self):
        child = FakeChild(timeout=True)
        with self.assertRaises(subprocess.TimeoutExpired): self.call(child)
        self.assertEqual(child.kills, 1)
        self.assertTrue(child.stdin.closed and child.stdout.closed and child.stderr.closed)

    def test_broken_stdin_still_kills_and_closes(self):
        child = FakeChild(write_failure=True)
        with self.assertRaises(BrokenPipeError): self.call(child)
        self.assertEqual(child.kills, 1)
        self.assertTrue(child.stdin.closed and child.stdout.closed and child.stderr.closed)

    def test_reader_fault_is_output_failure_not_success(self):
        child = FakeChild()
        child.stdout.read = lambda _: (_ for _ in ()).throw(OSError("SYNTHETIC_SECRET"))
        with self.assertRaisesRegex(RuntimeError, "^ACCOUNT_RECEIVER_CHILD_OUTPUT_LIMIT$"):
            self.call(child)
        self.assertGreaterEqual(child.kills, 1)


class KitTests(unittest.TestCase):
    def setUp(self):
        self.files = {"/tmp/kit/"+name: name.encode() for name in receiver.FILES}
        manifest = {"version": 1, "files": {name: hashlib.sha256(self.files["/tmp/kit/"+name]).hexdigest()
                                           for name in receiver.FILES}}
        self.files["/tmp/kit/toolkit-manifest.json"] = json.dumps(manifest).encode()
        self.expected = hashlib.sha256(self.files["/tmp/kit/toolkit-manifest.json"]).hexdigest()
        self.stats = {}
        for index, (name, data) in enumerate(self.files.items()):
            self.stats[name] = types.SimpleNamespace(st_mode=stat.S_IFREG|0o600, st_uid=1000, st_nlink=1,
                st_size=len(data), st_dev=1, st_ino=index+1, st_mtime_ns=1, st_ctime_ns=1)
        for name in ("/", "/tmp", "/tmp/kit"):
            self.stats[name] = types.SimpleNamespace(st_mode=stat.S_IFDIR|0o700, st_uid=1000)
        self.opened = []
        self.fstat_override = None
        owner = self
        class FakePath:
            def __init__(self, path): self.name = str(PurePosixPath(str(path)))
            def __str__(self): return self.name
            def __truediv__(self, name): return FakePath(PurePosixPath(self.name)/name)
            def absolute(self): return self
            @property
            def parent(self): return FakePath(PurePosixPath(self.name).parent)
            @property
            def parents(self): return tuple(FakePath(v) for v in PurePosixPath(self.name).parents)
            def lstat(self): return owner.stats[self.name]
            def stat(self): return self.lstat()
        self.FakePath = FakePath

    def check(self):
        def opening(path, flags):
            self.opened.append((str(path), flags))
            return str(path)
        def fdopen(fd, _mode):
            stream = io.BytesIO(self.files[fd])
            stream.fileno = lambda: fd
            return stream
        def fstat(fd):
            return self.fstat_override(fd) if self.fstat_override else self.stats[fd]
        with mock.patch.object(receiver, "__file__", "/tmp/kit/runAccountBackupReceiver.py"), \
             mock.patch.object(receiver, "Path", self.FakePath), \
             mock.patch.object(receiver.os, "getuid", return_value=1000, create=True), \
             mock.patch.object(receiver.os, "O_NOFOLLOW", 131072, create=True), \
             mock.patch.object(receiver.os, "open", side_effect=opening), \
             mock.patch.object(receiver.os, "fdopen", side_effect=fdopen), \
             mock.patch.object(receiver.os, "fstat", side_effect=fstat):
            return receiver.public_kit(self.expected)

    def test_pinned_exact_kit_passes_using_nofollow(self):
        self.assertEqual(str(self.check()), "/tmp/kit")
        self.assertEqual(len(self.opened), 4)
        self.assertTrue(all(flags & 131072 for _, flags in self.opened))

    def test_oversize_manifest_stops_before_open(self):
        self.stats["/tmp/kit/toolkit-manifest.json"].st_size = 8193
        with self.assertRaisesRegex(RuntimeError, "KIT_FILE$"): self.check()
        self.assertEqual(self.opened, [])

    def test_symlink_parent_refused_before_open(self):
        self.stats["/tmp"].st_mode = stat.S_IFLNK|0o777
        with self.assertRaisesRegex(RuntimeError, "KIT_DIRECTORY$"): self.check()
        self.assertEqual(self.opened, [])

    def test_manifest_hardlink_or_broad_mode_refused(self):
        for field, value in (("st_nlink", 2), ("st_mode", stat.S_IFREG|0o644), ("st_uid", 2000)):
            saved = copy.copy(self.stats["/tmp/kit/toolkit-manifest.json"])
            setattr(self.stats["/tmp/kit/toolkit-manifest.json"], field, value)
            with self.assertRaisesRegex(RuntimeError, "KIT_FILE$"): self.check()
            self.stats["/tmp/kit/toolkit-manifest.json"] = saved

    def test_opened_identity_change_refused(self):
        def changed(fd):
            value = copy.copy(self.stats[fd]); value.st_ino += 10; return value
        self.fstat_override = changed
        with self.assertRaisesRegex(RuntimeError, "KIT_FILE_CHANGED$"): self.check()

    def test_mutated_public_file_hash_refused(self):
        name = "/tmp/kit/account-backup.cjs"
        self.files[name] = b"X" * len(self.files[name])
        with self.assertRaisesRegex(RuntimeError, "KIT_FILE_HASH$"): self.check()


    def test_setgid_existing_kit_is_rejected_without_normalization(self):
        self.stats["/tmp/kit"].st_mode = stat.S_IFDIR|0o2700
        with mock.patch.object(receiver.os, "fchmod", create=True) as chmod:
            with self.assertRaisesRegex(RuntimeError, "KIT_MODE$"): self.check()
        chmod.assert_not_called()


class WorkTests(unittest.TestCase):
    def setUp(self):
        self.name = "/tmp/myopic-account-capture-fixture"
        self.stats = {name: types.SimpleNamespace(st_mode=stat.S_IFDIR|0o2700, st_uid=1000,
                      st_dev=1, st_ino=index+1) for index, name in enumerate(("/", "/tmp", self.name))}
        self.opened = copy.copy(self.stats[self.name])
        self.entries = []
        self.after_chmod = None
        owner = self
        class FakePath:
            def __init__(self, path): self.name = str(PurePosixPath(str(path)))
            def __str__(self): return self.name
            @property
            def parents(self): return tuple(FakePath(v) for v in PurePosixPath(self.name).parents)
            def lstat(self): return owner.stats[self.name]
        self.FakePath = FakePath

    def call(self):
        def chmod(descriptor, mode):
            self.assertEqual((descriptor, mode), (17, 0o700))
            self.opened.st_mode = stat.S_IFDIR|mode
            self.stats[self.name].st_mode = stat.S_IFDIR|mode
            if self.after_chmod: self.after_chmod()
        with mock.patch.object(receiver, "Path", self.FakePath), \
             mock.patch.object(receiver.tempfile, "mkdtemp", return_value=self.name) as created, \
             mock.patch.object(receiver.os, "getuid", return_value=1000, create=True), \
             mock.patch.object(receiver.os, "O_NOFOLLOW", 131072, create=True), \
             mock.patch.object(receiver.os, "O_DIRECTORY", 65536, create=True), \
             mock.patch.object(receiver.os, "O_CLOEXEC", 524288, create=True), \
             mock.patch.object(receiver.os, "open", return_value=17) as opened, \
             mock.patch.object(receiver.os, "fstat", side_effect=lambda _: self.opened), \
             mock.patch.object(receiver.os, "listdir", side_effect=lambda _: self.entries), \
             mock.patch.object(receiver.os, "fchmod", side_effect=chmod, create=True) as changed, \
             mock.patch.object(receiver.os, "close") as closed:
            self.created, self.open_call, self.chmod_call, self.close_call = created, opened, changed, closed
            return receiver.new_capture_work()

    def test_new_setgid_directory_normalized_and_descriptor_retained(self):
        work, descriptor = self.call()
        self.assertEqual((str(work), descriptor), (self.name, 17))
        self.created.assert_called_once_with(prefix="myopic-account-capture-")
        self.assertEqual(self.open_call.call_args.args[1], receiver.os.O_RDONLY|131072|65536|524288)
        self.chmod_call.assert_called_once_with(17, 0o700)
        self.assertEqual(stat.S_IMODE(self.opened.st_mode), 0o700)
        self.close_call.assert_not_called()

    def test_broad_mode_wrong_owner_and_symlinks_never_chmod(self):
        for path, field, value in ((self.name,"st_mode",stat.S_IFDIR|0o750),
                                   (self.name,"st_uid",2000),
                                   (self.name,"st_mode",stat.S_IFLNK|0o700),
                                   ("/tmp","st_mode",stat.S_IFLNK|0o777)):
            with self.subTest(path=path, field=field, value=value):
                self.setUp(); setattr(self.stats[path],field,value)
                with self.assertRaisesRegex(RuntimeError,"WORK_(MODE|DIRECTORY)$"): self.call()
                self.chmod_call.assert_not_called()
                self.open_call.assert_not_called()

    def test_opened_identity_or_owner_change_never_chmod(self):
        for field, value in (("st_ino",99),("st_uid",2000),("st_mode",stat.S_IFDIR|0o750)):
            with self.subTest(field=field):
                self.setUp(); setattr(self.opened,field,value)
                with self.assertRaisesRegex(RuntimeError,"WORK_CHANGED$"): self.call()
                self.chmod_call.assert_not_called()
                self.close_call.assert_called_once_with(17)

    def test_nonempty_new_directory_never_chmod(self):
        self.entries = ["unexpected"]
        with self.assertRaisesRegex(RuntimeError,"WORK_CHANGED$"): self.call()
        self.chmod_call.assert_not_called()
        self.close_call.assert_called_once_with(17)

    def test_failed_mode_or_identity_recheck_closes_and_preserves(self):
        for target, field, value in (("opened","st_mode",stat.S_IFDIR|0o2700),
                                     ("named","st_mode",stat.S_IFDIR|0o2700),
                                     ("named","st_ino",99)):
            with self.subTest(target=target, field=field):
                self.setUp()
                self.after_chmod = lambda: setattr(self.opened if target=="opened" else self.stats[self.name],field,value)
                with self.assertRaisesRegex(RuntimeError,"WORK_(MODE|CHANGED)$"): self.call()
                self.chmod_call.assert_called_once_with(17,0o700)
                self.close_call.assert_called_once_with(17)
                self.assertIn(self.name,self.stats)


class MainTests(unittest.TestCase):
    def candidate(self):
        return {"status":"ACCOUNT_PACKAGE_ENCRYPTED", "generation":receiver.GENERATION,
                "sourceSha":receiver.SHA, "databaseCount":11, "dataKeyCount":3,
                "metadataSha256":"a"*64, "captureReceiptSha256":"b"*64, "baselineSha256":"c"*64,
                "snapshotReceiptSha256":"d"*64, "keyEnvelopeSha256":"e"*64, "bytes":128, "rows":12}

    def run_main(self, mode="account", candidate=None, child_error=None, fixture_bad=False, child_stderr=b"", preparation_error=None, work_changed=False):
        output, environment_seen = io.StringIO(), []
        self.events, self.closed = [], []
        keys = types.SimpleNamespace(snapshot=bytes([18 if fixture_bad else 17])*32, wrapping=bytes([34])*32)
        fake_bridge = types.SimpleNamespace(create_wormhole=lambda _: object())
        def receive(_wormhole, _reactor, binding, code_ready, consume, **_kwargs):
            self.events.append("receive")
            d = defer.maybeDeferred(consume, binding, keys)
            if mode == "synthetic":
                d.addCallback(lambda _: {"transport":"PAKE_ENCRYPTED_MESSAGES"})
            else:
                # End after validating the child receipt, before any archive I/O.
                d.addCallback(lambda _: (_ for _ in ()).throw(RuntimeError("SYNTHETIC_AFTER_CONSUME")))
            return d
        fake_bridge.receive_keys = receive
        fake_spec = types.SimpleNamespace(loader=types.SimpleNamespace(exec_module=lambda _: None))
        def child(_command, payload, env):
            self.events.append("child")
            environment_seen.append(dict(env))
            self.assertIn(b"snapshotKeyBase64", payload)
            if child_error: raise child_error
            return 0, json.dumps(candidate if candidate is not None else self.candidate()).encode(), child_stderr
        def react(run):
            run(task.Clock()).addErrback(lambda _: None)
        def prepare():
            self.events.append("prepare")
            if preparation_error: raise preparation_error
            return Path("/synthetic-private-work"),77
        def recheck(work, descriptor):
            self.events.append("recheck")
            self.assertEqual(descriptor,77)
            if work_changed: raise RuntimeError("ACCOUNT_RECEIVER_WORK_CHANGED")
        env = {"RENDER_SERVICE_ID":receiver.TARGET, "RENDER_GIT_COMMIT":receiver.SHA,
               "PATH":"/public", "OPENAI_API_KEY":"SYNTHETIC_SECRET", "UNRELATED_CREDENTIAL":"SYNTHETIC_SECRET"}
        with mock.patch.object(receiver.sys,"argv",["receiver",mode,"a"*64]), \
             mock.patch.object(receiver.sys,"platform","linux"), \
             mock.patch.dict(receiver.os.environ, env, clear=True), \
             mock.patch.object(receiver.os,"umask",return_value=0), \
             mock.patch.object(receiver,"public_kit",return_value=Path("/synthetic-public-kit")), \
             mock.patch.object(receiver,"new_capture_work",side_effect=prepare), \
             mock.patch.object(receiver,"assert_capture_work",side_effect=recheck), \
             mock.patch.object(receiver.os,"close",side_effect=self.closed.append), \
             mock.patch.object(receiver.importlib.util,"spec_from_file_location",return_value=fake_spec), \
             mock.patch.object(receiver.importlib.util,"module_from_spec",return_value=fake_bridge), \
             mock.patch.object(receiver,"bounded_child",side_effect=child), \
             mock.patch.object(task,"react",side_effect=react), \
             contextlib.redirect_stdout(output):
            receiver.main_entry()
        value = output.getvalue()
        self.assertNotIn("SYNTHETIC_SECRET", value)
        return [json.loads(line) for line in value.splitlines()], environment_seen

    def test_synthetic_success_has_no_actual_key_claim(self):
        records, seen = self.run_main(mode="synthetic")
        self.assertEqual(records[0]["status"],"SYNTHETIC_MEMORY_BRIDGE_PASS")
        self.assertFalse(records[0]["actualKeys"])
        self.assertEqual(seen, [])
        self.assertEqual(self.events,["receive"])
        self.assertEqual(self.closed,[])

    def test_work_is_prepared_before_handshake_and_retained_until_finish(self):
        self.run_main()
        self.assertEqual(self.events,["prepare","receive","recheck","child"])
        self.assertEqual(self.closed,[77])

    def test_preparation_failure_never_receives_keys_or_starts_child(self):
        with self.assertRaisesRegex(RuntimeError,"WORK_MODE$"):
            self.run_main(preparation_error=RuntimeError("ACCOUNT_RECEIVER_WORK_MODE"))
        self.assertEqual(self.events,["prepare"])
        self.assertEqual(self.closed,[])

    def test_changed_work_never_starts_child_and_closes_descriptor(self):
        records,seen=self.run_main(work_changed=True)
        self.assertEqual(self.events,["prepare","receive","recheck"])
        self.assertEqual(self.closed,[77])
        self.assertEqual(seen,[])
        self.assertEqual(records[0]["code"],"ACCOUNT_RECEIVER_WORK_CHANGED")
        self.assertEqual(records[0]["phase"],{"keysReceived":True,"captureChildStarted":False,"protectedReads":False})

    def test_bad_synthetic_fixture_never_starts_capture(self):
        records, seen = self.run_main(mode="synthetic",fixture_bad=True)
        self.assertEqual(records[0]["code"],"ACCOUNT_RECEIVER_FIXTURE")
        self.assertEqual(records[0]["phase"],{"keysReceived":False,"captureChildStarted":False,"protectedReads":False})
        self.assertEqual(seen, [])

    def test_child_failure_tracks_possible_reads_and_sanitizes(self):
        records, seen = self.run_main(child_error=OSError("SYNTHETIC_SECRET"))
        self.assertEqual(records[0]["code"],"ACCOUNT_RECEIVER_FAILURE")
        self.assertEqual(records[0]["phase"],{"keysReceived":True,"captureChildStarted":True,"protectedReads":"UNKNOWN_UNTIL_SUCCESS"})
        self.assertNotIn("OPENAI_API_KEY",seen[0])
        self.assertNotIn("UNRELATED_CREDENTIAL",seen[0])

    def test_counts_reject_object_string_bool_negative_and_unbounded(self):
        for field, value in (("rows",{"secret":"SYNTHETIC_SECRET"}), ("bytes","128"), ("rows",True), ("rows",-1), ("bytes",64*1024*1024+1)):
            candidate = self.candidate();candidate[field]=value
            records, _ = self.run_main(candidate=candidate)
            self.assertEqual(records[0]["code"],"ACCOUNT_RECEIVER_CAPTURE_COUNTS")
            self.assertEqual(records[0]["phase"]["protectedReads"],"UNKNOWN_UNTIL_SUCCESS")

    def test_bad_digest_and_source_rejected(self):
        for field,value,code in (("sourceSha","0"*40,"CAPTURE_RECEIPT"), ("metadataSha256","broken","CAPTURE_DIGEST")):
            candidate=self.candidate();candidate[field]=value
            records,_=self.run_main(candidate=candidate)
            self.assertEqual(records[0]["code"],"ACCOUNT_RECEIVER_"+code)

    def test_stderr_rejects_success_receipt_without_exposing_it(self):
        records,_=self.run_main(child_stderr=b"SYNTHETIC_SECRET")
        self.assertEqual(records[0]["code"],"ACCOUNT_RECEIVER_CAPTURE_CHILD")

    def test_valid_child_receipt_changes_phase_only_after_validation(self):
        records,_=self.run_main()
        self.assertEqual(records[0]["phase"]["protectedReads"],True)
        self.assertEqual(records[0]["code"],"ACCOUNT_RECEIVER_FAILURE")
        self.assertNotIn("archiveSha256",records[0])


if __name__=="__main__":
    unittest.main()
