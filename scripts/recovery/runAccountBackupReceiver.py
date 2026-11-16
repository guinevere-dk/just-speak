"""Fixed Account backup coordinator. Run only from a hash-verified public kit.

No credential file input here. The reviewed Node module receives two PC keys on
stdin, reads three bound Account data keys and produces authenticated ciphertext.
Public console output is bounded receipts and a short-lived PAKE pairing code.
Caller must apply an outer process deadline. No source mutation or retries.
"""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tempfile
import threading
import importlib.util
import zipfile

TARGET = "srv-db9j7ndg1s2s738ts8mg"
SHA = "4e1b54c6ebf53bd7ef6f347be3e65441c829563e"
GENERATION = "pc-20261116t020530-451a828b"
FILES = {"wormholeMemoryBridge.py", "account-backup.cjs", "runAccountBackupReceiver.py"}


def stop(code):
    raise RuntimeError("ACCOUNT_RECEIVER_" + code)


def public_kit(expected):
    root = Path(__file__).absolute().parent
    for directory in (root, *root.parents):
        if not stat.S_ISDIR(directory.lstat().st_mode):
            stop("KIT_DIRECTORY")
    if not re.fullmatch("[a-f0-9]{64}", expected):
        stop("KIT_HASH")
    def read(file, limit):
        before = file.lstat()
        if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1 or before.st_uid != os.getuid() or stat.S_IMODE(before.st_mode) != 0o600 or before.st_size > limit:
            stop("KIT_FILE")
        with os.fdopen(os.open(file, os.O_RDONLY | os.O_NOFOLLOW), "rb") as source:
            opened = os.fstat(source.fileno())
            if (before.st_dev, before.st_ino) != (opened.st_dev, opened.st_ino):
                stop("KIT_FILE_CHANGED")
            data = source.read(limit + 1)
            after = os.fstat(source.fileno())
        if len(data) != before.st_size or (before.st_size, before.st_mtime_ns, before.st_ctime_ns) != (after.st_size, after.st_mtime_ns, after.st_ctime_ns):
            stop("KIT_FILE_CHANGED")
        return data
    raw = read(root / "toolkit-manifest.json", 8192)
    if len(raw) > 8192 or hashlib.sha256(raw).hexdigest() != expected:
        stop("KIT_HASH")
    document = json.loads(raw)
    if set(document) != {"version", "files"} or document["version"] != 1 or set(document["files"]) != FILES:
        stop("KIT_FIELDS")
    if root.stat().st_uid != os.getuid() or stat.S_IMODE(root.stat().st_mode) != 0o700:
        stop("KIT_MODE")
    for name, digest in document["files"].items():
        file = root / name
        if hashlib.sha256(read(file, 512000)).hexdigest() != digest:
            stop("KIT_FILE_HASH")
    return root


def new_capture_work():
    """Normalize only this call's new empty directory, never an input path.

    A setgid temporary parent can add setgid despite mkdtemp's 0700 request.
    Keep the no-follow descriptor through the capture and change only its mode.
    Failed/partial directories remain in place for review.
    """
    work = Path(tempfile.mkdtemp(prefix="myopic-account-capture-"))
    descriptor = None
    try:
        for directory in (work, *work.parents):
            if not stat.S_ISDIR(directory.lstat().st_mode):
                stop("WORK_DIRECTORY")
        before = work.lstat()
        if before.st_uid != os.getuid() or stat.S_IMODE(before.st_mode) not in (0o700, 0o2700):
            stop("WORK_MODE")
        descriptor = os.open(work, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC)
        opened = os.fstat(descriptor)
        if (not stat.S_ISDIR(opened.st_mode) or opened.st_uid != os.getuid()
                or stat.S_IMODE(opened.st_mode) not in (0o700, 0o2700)
                or (before.st_dev, before.st_ino) != (opened.st_dev, opened.st_ino)
                or os.listdir(descriptor)):
            stop("WORK_CHANGED")
        os.fchmod(descriptor, 0o700)
        assert_capture_work(work, descriptor)
        return work, descriptor
    except BaseException:
        if descriptor is not None:
            os.close(descriptor)
        raise


def assert_capture_work(work, descriptor):
    opened, named = os.fstat(descriptor), work.lstat()
    for observed in (opened, named):
        if (not stat.S_ISDIR(observed.st_mode) or observed.st_uid != os.getuid()
                or stat.S_IMODE(observed.st_mode) != 0o700):
            stop("WORK_MODE")
    if ((opened.st_dev, opened.st_ino) != (named.st_dev, named.st_ino)
            or os.listdir(descriptor)):
        stop("WORK_CHANGED")


def bounded_child(command, payload, env):
    child = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                             cwd="/opt/render/project/src", env=env)
    buffers = {"stdout": bytearray(), "stderr": bytearray()}
    exceeded = threading.Event()
    def drain(name, stream, maximum):
        try:
            while True:
                data = stream.read(512)
                if not data:
                    break
                if len(buffers[name]) + len(data) > maximum:
                    exceeded.set()
                    child.kill()
                    break
                buffers[name].extend(data)
        except Exception:
            exceeded.set()
            if child.poll() is None:
                child.kill()
    threads = [threading.Thread(target=drain, args=("stdout", child.stdout, 4096), daemon=True),
               threading.Thread(target=drain, args=("stderr", child.stderr, 1024), daemon=True)]
    for thread in threads:
        thread.start()
    try:
        child.stdin.write(payload)
        child.stdin.close()
        child.wait(timeout=120)
        for thread in threads:
            thread.join(timeout=3)
        if exceeded.is_set() or any(thread.is_alive() for thread in threads):
            stop("CHILD_OUTPUT_LIMIT")
        return child.returncode, bytes(buffers["stdout"]), bytes(buffers["stderr"])
    finally:
        if child.poll() is None:
            child.kill()
        child.wait(timeout=5)
        child.stdout.close()
        child.stderr.close()
        if not child.stdin.closed:
            child.stdin.close()


def main_entry():
    if len(sys.argv) != 3 or sys.argv[1] not in ("synthetic", "account"):
        stop("ARGS")
    mode = sys.argv[1]
    if sys.platform != "linux" or os.environ.get("RENDER_SERVICE_ID") != TARGET or os.environ.get("RENDER_GIT_COMMIT") != SHA:
        stop("BINDING")
    root = public_kit(sys.argv[2])
    os.umask(0o077)
    public_env = {name: os.environ[name] for name in ("PATH", "RENDER", "RENDER_SERVICE_ID", "RENDER_GIT_COMMIT", "RENDER_INSTANCE_ID", "BETA_STORE_PATH", "BETA_PERSISTENT_ROOT") if name in os.environ}
    public_env.update(HOME=str(root), LANG="C.UTF-8", PYTHONNOUSERSITE="1")
    os.environ.clear()
    os.environ.update(public_env)
    from twisted.internet import task
    from twisted.internet.defer import inlineCallbacks
    spec = importlib.util.spec_from_file_location("wormholeMemoryBridge", root / "wormholeMemoryBridge.py")
    bridge = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(bridge)
    generation = "pc-bridge-test-20261116" if mode == "synthetic" else GENERATION
    binding = {"generation": generation, "role": "account", "serviceId": TARGET, "sourceSha": SHA}
    work, work_descriptor = (new_capture_work() if mode == "account" else (None, None))
    receipt = None
    phase = {"keysReceived": False, "captureChildStarted": False, "protectedReads": False}

    def consume(_binding, keys):
        nonlocal work, receipt
        if mode == "synthetic":
            if bytes(keys.snapshot) != bytes([17]) * 32 or bytes(keys.wrapping) != bytes([34]) * 32:
                stop("FIXTURE")
            return True
        phase["keysReceived"] = True
        assert_capture_work(work, work_descriptor)
        payload = json.dumps({"generation": generation, "workingDirectory": str(work),
                              "snapshotKeyBase64": base64.b64encode(keys.snapshot).decode("ascii"),
                              "wrappingKeyBase64": base64.b64encode(keys.wrapping).decode("ascii")}).encode()
        phase["captureChildStarted"] = True
        phase["protectedReads"] = "UNKNOWN_UNTIL_SUCCESS"
        exit_code, stdout, stderr = bounded_child(["node", "--max-old-space-size=256", str(root / "account-backup.cjs")], payload, public_env)
        payload = None
        if exit_code != 0 or stderr:
            stop("CAPTURE_CHILD")
        candidate = json.loads(stdout)
        if candidate.get("status") != "ACCOUNT_PACKAGE_ENCRYPTED" or candidate.get("generation") != generation or candidate.get("sourceSha") != SHA or candidate.get("databaseCount") != 11 or candidate.get("dataKeyCount") != 3:
            stop("CAPTURE_RECEIPT")
        for name in ("metadataSha256", "captureReceiptSha256", "baselineSha256", "snapshotReceiptSha256", "keyEnvelopeSha256"):
            if not re.fullmatch("[a-f0-9]{64}", candidate.get(name, "")):
                stop("CAPTURE_DIGEST")
        if type(candidate.get("bytes")) is not int or not 0 <= candidate["bytes"] <= 64 * 1024 * 1024 or type(candidate.get("rows")) is not int or not 0 <= candidate["rows"] <= 100000000:
            stop("CAPTURE_COUNTS")
        phase["protectedReads"] = True
        receipt = {name: candidate[name] for name in ("status", "generation", "sourceSha", "metadataSha256", "captureReceiptSha256", "baselineSha256", "snapshotReceiptSha256", "keyEnvelopeSha256", "databaseCount", "dataKeyCount", "bytes", "rows")}
        return True

    @inlineCallbacks
    def run(reactor):
        try:
            result = yield bridge.receive_keys(bridge.create_wormhole(reactor), reactor, binding,
                lambda code: print("PAIR_CODE=" + code, flush=True), consume, timeout_seconds=180)
            print(json.dumps({"status": "SYNTHETIC_MEMORY_BRIDGE_PASS" if mode == "synthetic" else "ACCOUNT_KEYS_CONSUMED",
                              "transport": result["transport"], "actualKeys": mode != "synthetic"}), flush=True)
            if mode == "synthetic":
                return
            role = work / "account"
            metadata = (role / "metadata.json").read_bytes()
            if hashlib.sha256(metadata).hexdigest() != receipt["metadataSha256"]:
                stop("METADATA_CHANGED")
            members = ["account/keys.enc", "account/metadata.json", "account/snapshot/complete.json", "account/snapshot/manifest.enc"]
            members += ["account/snapshot/%04d.enc" % index for index in range(11)]
            archive = work / "account-backup.zip"
            with zipfile.ZipFile(archive, "x", compression=zipfile.ZIP_STORED) as bundle:
                for name in members:
                    file = work / name
                    s = file.lstat()
                    if not stat.S_ISREG(s.st_mode) or s.st_nlink != 1 or s.st_size > 17 * 1024 * 1024:
                        stop("CIPHERTEXT_BOUNDARY")
                    bundle.write(file, name)
            s = archive.stat()
            if s.st_size > 64 * 1024 * 1024:
                stop("ARCHIVE_SIZE")
            receipt.update(archiveBytes=s.st_size, archiveSha256=hashlib.sha256(archive.read_bytes()).hexdigest())
            print("ENCRYPTED_BACKUP_RECEIPT=" + json.dumps(receipt, separators=(",", ":")), flush=True)
            sent = subprocess.run(["wormhole", "send", "--code-length", "6", "--no-listen", "--hide-progress", str(archive)],
                                  env=public_env, cwd=work, timeout=300)
            print(json.dumps({"status": "ACCOUNT_CIPHERTEXT_SENT" if sent.returncode == 0 else "ACCOUNT_CIPHERTEXT_SEND_STOP", "exit": sent.returncode}), flush=True)
        except Exception as error:
            code = str(error)
            if not re.fullmatch("(?:ACCOUNT_RECEIVER|RECOVERY_BRIDGE)_[A-Z_]+", code):
                code = "ACCOUNT_RECEIVER_FAILURE"
            print(json.dumps({"status": "STOP", "code": code, "partialPreserved": True, "phase": phase}), flush=True)
            raise SystemExit(1)
    try:
        task.react(run)
    finally:
        if work_descriptor is not None:
            os.close(work_descriptor)


if __name__ == "__main__":
    try:
        main_entry()
    except Exception:
        print('{"status":"STOP","code":"ACCOUNT_RECEIVER_PREFLIGHT"}', flush=True)
        raise SystemExit(1)
