"""Guard the pinned wormhole receive CLI; metadata frame then code on stdin.

The parent owns private Windows directory leases, process deadline, bounded
suppressed output, and the final native ACL/nofollow/hash verification.
"""
import builtins
import hashlib
import importlib.metadata
import json
import os
from pathlib import Path
import re
import stat
import struct
import sys

MAX_BYTES = 64 * 1024 * 1024
RECEIVER_SHA = "d1cca0a174d0630c271d7966902da81550288708437f98b192dfb317f486ed75"


def reject():
    raise RuntimeError("CIPHERTEXT_RECEIVE_REJECTED")


def read_frame(stream):
    prefix = stream.read(4)
    if len(prefix) != 4:
        reject()
    size = struct.unpack("!I", prefix)[0]
    if not 1 <= size <= 2048:
        reject()
    raw = stream.read(size)
    if len(raw) != size:
        reject()
    value = json.loads(raw.decode("utf-8"))
    if (type(value) is not dict or set(value) != {"file", "bytes", "sha256"}
            or type(value["file"]) is not str or not os.path.isabs(value["file"])
            or os.path.abspath(value["file"]) != value["file"]
            or os.path.basename(value["file"]) not in ("account-backup.zip", "gateway-backup.zip")
            or type(value["bytes"]) is not int or not 1 <= value["bytes"] <= MAX_BYTES
            or type(value["sha256"]) is not str or not re.fullmatch("[a-f0-9]{64}", value["sha256"])):
        reject()
    return value


class BoundedFile:
    def __init__(self, raw, maximum):
        self.raw, self.maximum, self.written = raw, maximum, 0

    def write(self, data):
        if self.written + len(data) > self.maximum:
            reject()
        written = self.raw.write(data)
        if written != len(data):
            reject()
        self.written += written
        return written

    def __getattr__(self, name):
        return getattr(self.raw, name)


def install_guards(module, expected):
    destination, maximum, digest = expected["file"], expected["bytes"], expected["sha256"]
    temporary = destination + ".tmp"
    original_file = module.Receiver._handle_file

    def decide(self, mode, name):
        if mode != "file" or name != os.path.basename(destination) or os.path.lexists(destination) or os.path.lexists(temporary):
            reject()
        return destination

    def handle_file(self, offer):
        if (type(offer) is not dict or "file" not in offer or type(offer["file"]) is not dict
                or set(offer["file"]) != {"filename", "filesize"}
                or offer["file"]["filename"] != os.path.basename(destination)
                or type(offer["file"]["filesize"]) is not int or offer["file"]["filesize"] != maximum):
            reject()
        return original_file(self, offer)

    def exclusive_open(path, mode):
        if path != temporary or mode != "wb":
            reject()
        return BoundedFile(builtins.open(path, "x+b"), maximum)

    def finish(self, output):
        if self.abs_destname != destination or output.name != temporary or output.written != maximum:
            reject()
        output.flush()
        os.fsync(output.fileno())
        observed = os.fstat(output.fileno())
        if not stat.S_ISREG(observed.st_mode) or observed.st_nlink != 1 or observed.st_size != maximum:
            reject()
        output.seek(0)
        hashed = hashlib.sha256()
        total = 0
        while True:
            block = output.read(min(65536, maximum + 1 - total))
            if not block:
                break
            total += len(block)
            if total > maximum:
                reject()
            hashed.update(block)
        if total != maximum or hashed.hexdigest() != digest or os.path.lexists(destination):
            reject()
        output.close()
        # Windows os.rename refuses an existing destination, including a racer.
        # The parent holds every directory ancestor against replacement.
        os.rename(temporary, destination)

    def refuse(*_args, **_kwargs):
        reject()

    module.open = exclusive_open
    module.Receiver._decide_destname = decide
    module.Receiver._handle_file = handle_file
    module.Receiver._write_file = finish
    module.Receiver._remove_existing = refuse
    module.Receiver._handle_directory = refuse
    module.Receiver._handle_text = refuse


def main():
    if sys.platform != "win32" or importlib.metadata.version("magic-wormhole") != "0.24.0":
        reject()
    expected = read_frame(sys.stdin.buffer)
    module_path = Path(importlib.metadata.distribution("magic-wormhole").locate_file("wormhole/cli/cmd_receive.py")).absolute()
    pinned_path = Path(sys.executable).absolute().parents[1] / "Lib/site-packages/wormhole/cli/cmd_receive.py"
    observed = module_path.lstat()
    if (os.path.normcase(str(module_path)) != os.path.normcase(str(pinned_path))
            or module_path.resolve() != module_path or not stat.S_ISREG(observed.st_mode)
            or observed.st_nlink != 1 or observed.st_size > 65536
            or hashlib.sha256(module_path.read_bytes()).hexdigest() != RECEIVER_SHA):
        reject()
    from wormhole.cli import cli, cmd_receive
    if Path(cmd_receive.__file__).resolve() != module_path or hashlib.sha256(module_path.read_bytes()).hexdigest() != RECEIVER_SHA:
        reject()
    install_guards(cmd_receive, expected)
    # The code is deliberately absent from argv; input() consumes the next
    # stdin line after the metadata frame. All CLI output is suppressed upstream.
    cli.wormhole(args=["receive", "--accept-file", "--hide-progress", "--no-listen",
                       "--output-file", expected["file"]], standalone_mode=False)


if __name__ == "__main__":
    try:
        main()
    except BaseException as error:
        if isinstance(error, SystemExit) and error.code in (None, 0):
            raise
        raise SystemExit(1) from None
