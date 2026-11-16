"""Fixed Gateway backup coordinator. Run only from a hash-verified public kit.

No credential file input here. The reviewed Node module receives the PC snapshot key on
stdin; only the snapshot key is consumed by Node. No application keys are read.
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

TARGET = "srv-dapr62s9v7es739l8ejg"
SHA = "2c7e5c970cdf95a587178ed988dee1d6b2ada609"
GENERATION = "pc-20261116t020530-451a828b"
FILES = {"wormholeMemoryBridge.py", "gateway-backup.cjs", "runGatewayBackupReceiver.py"}
# Exact public codes from the pinned builder/modules. A prefix regex alone
# would allow an arbitrary exception or child response to smuggle text out.
NODE_STOP_CODES = frozenset(prefix + suffix for prefix, suffixes in {
    "GATEWAY_TRANSPORT_": "SERVICE_BINDING RUNTIME_BINDING MODULE_SET MODULE_HASH OPERATION_FAILED TIME_LIMIT INPUT INPUT_LIMIT KEY_FORMAT WORK_PATH WORK_PRIVATE_EMPTY SQLITE_VERSION MODULE_SCOPE IMPORT_SCOPE RECEIPT RECEIPT_SIZE",
    "GATEWAY_PACKAGE_": "BINDING CAPTURE_CHANGED COPY_INTEGRITY FILE_SET INPUT_CHANGED INPUT IO_OR_VERIFICATION KEY_INPUT PATH PRIVATE_PATH SCHEMA SIZE STAGING_CHANGED SYNTHETIC_SCOPE TABLE_COUNT TABLE_NAME WORK_NOT_EMPTY WORK_OVERLAP",
    "QUIET_CAPTURE_": "PATH_INVALID PATH_BOUNDARY PRIVATE_BOUNDARY FILE_LIMIT SIZE_LIMIT INPUT_CHANGED SCHEMA_LIMIT PRESERVED_ENTRY_CHANGED INPUT_INVALID PRESERVED_SET_INVALID DATABASE_SET_INVALID LIMITS_INVALID PATH_OVERLAP_OR_INVALID PLATFORM_BINDING SYNTHETIC_PRODUCTION_PATH ABORTED TIME_LIMIT PLATFORM_BINDING_CHANGED OUTPUT_EXISTS FILE_SET_MISMATCH SQLITE_HEADER_INVALID WAL_SIDECARS_REQUIRED READ_TRANSACTION_OPEN DATA_VERSION_INVALID OUTPUT_CHANGED COPY_INTEGRITY SCHEMA_CHANGED SOURCE_COMMIT_OBSERVED SOURCE_SET_CHANGED PROTECTED_CONTAINER_CHANGED SHM_IDENTITY_CHANGED IO_OR_DATABASE_FAILED",
    "SNAPSHOT_": "IO_OR_AUTHENTICATION_FAILED METADATA_INVALID KEY_INVALID UNSAFE_PATH FILE_SET_MISMATCH FILE_CHANGED MANIFEST_INVALID CIPHERTEXT_MISMATCH PLAINTEXT_MISMATCH OVERLAPPING_PATHS TRUSTED_RECEIPT_REQUIRED RECEIPT_INVALID RECEIPT_MISMATCH MANIFEST_MISMATCH RESTORE_BASELINE_INVALID",
    "RECOVERY_KEYS_": "METADATA_INVALID BINDING_INVALID KEY_SET_INVALID KEY_INVALID MODE_INVALID WINDOWS_ACL_ADAPTER_REQUIRED PATH_INVALID PATH_BOUNDARY PRIVATE_BOUNDARY IO_OR_AUTHENTICATION_FAILED ENVELOPE_SIZE FILE_CHANGED TRUSTED_RECEIPT_REQUIRED CIPHERTEXT_MISMATCH ENVELOPE_CONTENT",
}.items() for suffix in suffixes.split())
CHILD_FAILURE_CODES = frozenset("GATEWAY_RECEIVER_" + suffix for suffix in
    "CHILD_START CHILD_TIMEOUT CHILD_IO CHILD_OUTPUT_LIMIT CHILD_CLEANUP CAPTURE_CHILD CAPTURE_JSON CAPTURE_RECEIPT CAPTURE_DIGEST CAPTURE_COUNTS CAPTURE_FAILURE".split())
PUBLIC_FAILURE_CODES = CHILD_FAILURE_CODES | frozenset("GATEWAY_RECEIVER_" + suffix for suffix in
    "ARGS BINDING KIT_DIRECTORY KIT_HASH KIT_FILE KIT_FILE_CHANGED KIT_FIELDS KIT_MODE KIT_FILE_HASH WORK_DIRECTORY WORK_MODE WORK_CHANGED FIXTURE METADATA_CHANGED CIPHERTEXT_BOUNDARY ARCHIVE_SIZE FAILURE".split()) | frozenset("RECOVERY_BRIDGE_" + suffix for suffix in
    "FIELDS BINDING DUPLICATE_FIELD MESSAGE_SIZE JSON KEY KEY_DISTINCT CODE FRAME_TRUNCATED FRAME_IO TIMEOUT_BOUND TIMEOUT PROTOCOL_BINDING TRANSPORT_OR_CONSUMER CLOSE_FAILED CALLBACK CONSUMER_REJECTED".split())


def stop(code):
    raise RuntimeError("GATEWAY_RECEIVER_" + code)


def public_failure_code(error, allowed=PUBLIC_FAILURE_CODES, fallback="GATEWAY_RECEIVER_FAILURE"):
    try:
        code = str(error)
        return code if code in allowed else fallback
    except Exception:
        return fallback


def public_child_exit(value):
    return value if type(value) is int and -255 <= value <= 255 else None


def public_node_stop(stdout, exit_code):
    """Project one exact, bounded Node STOP receipt; never return raw output."""
    if type(exit_code) is not int or exit_code != 1 or type(stdout) is not bytes or not 1 <= len(stdout) <= 4096:
        return None
    def unique(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError()
            result[key] = value
        return result
    try:
        value = json.loads(stdout.decode("utf-8"), object_pairs_hook=unique)
        if (type(value) is not dict or set(value) != {"status", "stage", "code", "partialPreserved", "applicationStarted"}
                or value["status"] != "STOP" or value["stage"] not in ("BINDING", "INPUT", "MODULES", "PACKAGE")
                or type(value["code"]) is not str or value["code"] not in NODE_STOP_CODES
                or value["partialPreserved"] is not True or value["applicationStarted"] is not False):
            return None
        return {"stage": value["stage"], "code": value["code"]}
    except Exception:
        return None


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
    work = Path(tempfile.mkdtemp(prefix="myopic-gateway-capture-"))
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


def bounded_child(command, payload, env, observation=None):
    try:
        child = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                 cwd="/opt/render/project/src", env=env)
    except Exception:
        stop("CHILD_START")
    if observation is not None:
        observation["started"] = True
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
    try:
        for thread in threads:
            thread.start()
        child.stdin.write(payload)
        child.stdin.close()
        child.wait(timeout=120)
        for thread in threads:
            thread.join(timeout=3)
        if exceeded.is_set() or any(thread.is_alive() for thread in threads):
            stop("CHILD_OUTPUT_LIMIT")
        return child.returncode, bytes(buffers["stdout"]), bytes(buffers["stderr"])
    except subprocess.TimeoutExpired:
        stop("CHILD_TIMEOUT")
    except OSError:
        stop("CHILD_IO")
    finally:
        failing = sys.exc_info()[0] is not None
        try:
            if child.poll() is None:
                child.kill()
            child.wait(timeout=5)
        except Exception:
            if not failing:
                stop("CHILD_CLEANUP")
        finally:
            if observation is not None:
                observation["exit"] = public_child_exit(child.returncode)
            child.stdout.close()
            child.stderr.close()
            if not child.stdin.closed:
                child.stdin.close()


def main_entry():
    if len(sys.argv) != 3 or sys.argv[1] not in ("synthetic", "gateway"):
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
    binding = {"generation": generation, "role": "gateway", "serviceId": TARGET, "sourceSha": SHA}
    work, work_descriptor = (new_capture_work() if mode == "gateway" else (None, None))
    receipt, child_failure = None, None
    phase = {"keysReceived": False, "captureChildAttempted": False, "captureChildStarted": False, "protectedReads": False}

    def consume(_binding, keys):
        nonlocal work, receipt, child_failure
        if mode == "synthetic":
            if bytes(keys.snapshot) != bytes([17]) * 32 or bytes(keys.wrapping) != bytes([34]) * 32:
                stop("FIXTURE")
            return True
        phase["keysReceived"] = True
        assert_capture_work(work, work_descriptor)
        payload = json.dumps({"generation": generation, "workingDirectory": str(work),
                              "snapshotKeyBase64": base64.b64encode(keys.snapshot).decode("ascii")}).encode()
        phase["captureChildAttempted"] = True
        observation = {"started": False, "exit": None}
        node_stop = None
        try:
            try:
                exit_code, stdout, stderr = bounded_child(["node", "--max-old-space-size=256", str(root / "gateway-backup.cjs")], payload, public_env, observation)
            finally:
                payload = None
                phase["captureChildStarted"] = observation["started"]
                phase["protectedReads"] = "UNKNOWN_UNTIL_SUCCESS" if observation["started"] else False
            node_stop = public_node_stop(stdout, exit_code)
            if exit_code != 0 or stderr:
                stop("CAPTURE_CHILD")
            try:
                candidate = json.loads(stdout)
            except Exception:
                stop("CAPTURE_JSON")
            if type(candidate) is not dict or candidate.get("status") != "GATEWAY_PACKAGE_ENCRYPTED" or candidate.get("generation") != generation or candidate.get("sourceSha") != SHA or type(candidate.get("databaseCount")) is not int or candidate["databaseCount"] != 1 or type(candidate.get("dataKeyCount")) is not int or candidate["dataKeyCount"] != 0 or type(candidate.get("supplementalFileCount")) is not int or candidate["supplementalFileCount"] != 4 or type(candidate.get("supplementalBytes")) is not int or candidate["supplementalBytes"] != 65880:
                stop("CAPTURE_RECEIPT")
            for name in ("metadataSha256", "captureReceiptSha256", "baselineSha256", "snapshotReceiptSha256", "supplementalReceiptSha256"):
                if type(candidate.get(name)) is not str or not re.fullmatch("[a-f0-9]{64}", candidate[name]):
                    stop("CAPTURE_DIGEST")
            if type(candidate.get("bytes")) is not int or not 0 <= candidate["bytes"] <= 64 * 1024 * 1024 or type(candidate.get("rows")) is not int or not 0 <= candidate["rows"] <= 100000000:
                stop("CAPTURE_COUNTS")
        except Exception as error:
            # The bridge intentionally masks consumer exceptions. Retain only
            # this locally constructed public projection beside that boundary.
            child_failure = {"code": public_failure_code(error, CHILD_FAILURE_CODES, "GATEWAY_RECEIVER_CAPTURE_FAILURE"),
                             "exit": observation["exit"]}
            if node_stop is not None:
                child_failure["nodeStop"] = node_stop
            raise
        phase["protectedReads"] = True
        receipt = {name: candidate[name] for name in ("status", "generation", "sourceSha", "metadataSha256", "captureReceiptSha256", "baselineSha256", "snapshotReceiptSha256", "supplementalReceiptSha256", "databaseCount", "dataKeyCount", "bytes", "rows", "supplementalFileCount", "supplementalBytes")}
        return True

    @inlineCallbacks
    def run(reactor):
        try:
            result = yield bridge.receive_keys(bridge.create_wormhole(reactor), reactor, binding,
                lambda code: print("PAIR_CODE=" + code, flush=True), consume, timeout_seconds=180)
            print(json.dumps({"status": "SYNTHETIC_MEMORY_BRIDGE_PASS" if mode == "synthetic" else "GATEWAY_KEYS_CONSUMED",
                              "transport": result["transport"], "actualKeys": mode != "synthetic"}), flush=True)
            if mode == "synthetic":
                return
            role = work / "gateway"
            metadata = (role / "metadata.json").read_bytes()
            if hashlib.sha256(metadata).hexdigest() != receipt["metadataSha256"]:
                stop("METADATA_CHANGED")
            members = ["gateway/metadata.json", "gateway/snapshot/complete.json", "gateway/snapshot/manifest.enc", "gateway/snapshot/0000.enc", "gateway/supplemental/complete.json", "gateway/supplemental/manifest.enc"]
            members += ["gateway/supplemental/%04d.enc" % index for index in range(4)]
            archive = work / "gateway-backup.zip"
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
            print(json.dumps({"status": "GATEWAY_CIPHERTEXT_SENT" if sent.returncode == 0 else "GATEWAY_CIPHERTEXT_SEND_STOP", "exit": sent.returncode}), flush=True)
        except Exception as error:
            result = {"status": "STOP", "code": public_failure_code(error), "partialPreserved": True, "phase": phase}
            if child_failure is not None:
                result["childFailure"] = child_failure
            print(json.dumps(result), flush=True)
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
        print('{"status":"STOP","code":"GATEWAY_RECEIVER_PREFLIGHT"}', flush=True)
        raise SystemExit(1)
