"""One-shot, in-memory recovery-key transport; no key file or CLI access.

Caller owns the private key-file ACL/no-follow check, process environment,
trusted consumer and external process timeout. Importing this module does not
connect. The fixed relay uses WS: PAKE/message encryption, NOT TLS, protects
content; the relay can observe connection metadata. An oversize message is
rejected on delivery; this is not a pre-allocation OS/network byte limit.
"""
from __future__ import annotations

import base64
import hmac
import json
import os
import re
import struct
from types import MappingProxyType

from twisted.internet import defer

APPID = "myopic.example/recovery-key-bridge/v1"
RELAY = "ws://relay.magic-wormhole.io:4000/v1"
PURPOSE = "MYOPIC_BACKUP_KEYS_V1"
MAX_MESSAGE = 4096
TARGETS = {
    "account": ("srv-db9j7ndg1s2s738ts8mg", "4e1b54c6ebf53bd7ef6f347be3e65441c829563e"),
    "gateway": ("srv-dapr62s9v7es739l8ejg", "2c7e5c970cdf95a587178ed988dee1d6b2ada609"),
}


class BridgeError(Exception):
    """Only fixed codes leave this module; never raw library/consumer errors."""


def fail(code):
    raise BridgeError("RECOVERY_BRIDGE_" + code)


def exact(value, names):
    if type(value) is not dict or set(value) != set(names):
        fail("FIELDS")


def binding_copy(value):
    exact(value, ("generation", "role", "serviceId", "sourceSha"))
    if (not isinstance(value["generation"], str)
            or not re.fullmatch(r"pc-[a-z0-9-]{1,60}", value["generation"])
            or type(value["role"]) is not str or value["role"] not in TARGETS
            or (value["serviceId"], value["sourceSha"]) != TARGETS[value["role"]]):
        fail("BINDING")
    return dict(value)


def _unique_pairs(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            fail("DUPLICATE_FIELD")
        result[key] = value
    return result


def decode_message(data):
    if not isinstance(data, bytes) or not 1 <= len(data) <= MAX_MESSAGE:
        fail("MESSAGE_SIZE")
    try:
        value = json.loads(data.decode("utf-8"), object_pairs_hook=_unique_pairs,
                           parse_constant=lambda _: fail("JSON"))
    except BridgeError:
        raise
    except Exception:
        fail("JSON")
    if type(value) is not dict:
        fail("JSON")
    return value


def encode_message(value):
    try:
        data = json.dumps(value, sort_keys=True, separators=(",", ":"),
                          ensure_ascii=True, allow_nan=False).encode("ascii")
    except Exception:
        fail("JSON")
    if not 1 <= len(data) <= MAX_MESSAGE:
        fail("MESSAGE_SIZE")
    return data


def _key(text):
    try:
        if type(text) is not str or len(text) != 44:
            fail("KEY")
        raw = base64.b64decode(text, validate=True)
        if len(raw) != 32 or base64.b64encode(raw).decode("ascii") != text:
            fail("KEY")
        return bytearray(raw)
    except BridgeError:
        raise
    except Exception:
        fail("KEY")


class KeyMaterial:
    def __init__(self, snapshot, wrapping):
        self.snapshot = _key(snapshot)
        try:
            self.wrapping = _key(wrapping)
            if hmac.compare_digest(self.snapshot, self.wrapping):
                self.clear()
                fail("KEY_DISTINCT")
        except Exception:
            self.snapshot[:] = b"\x00" * len(self.snapshot)
            raise

    def clear(self):
        for name in ("snapshot", "wrapping"):
            value = getattr(self, name, None)
            if value is not None:
                value[:] = b"\x00" * len(value)

    def validate(self):
        if (type(self.snapshot) is not bytearray or type(self.wrapping) is not bytearray
                or len(self.snapshot) != 32 or len(self.wrapping) != 32
                or hmac.compare_digest(self.snapshot, self.wrapping)):
            fail("KEY")

    def __repr__(self):
        return "<KeyMaterial redacted>"


def _code(value):
    if type(value) is not str or not re.fullmatch(r"[0-9]{1,10}(?:-[a-z]{2,24}){6}", value):
        fail("CODE")
    return value


def _read_key_frame(stream, expected_binding):
    """Read one 4-byte network-length + JSON frame from caller-owned stdin.

    This blocking reader has no clock: caller must bound/close stdin and impose
    a process timeout. It reads at most MAX_MESSAGE+4 bytes, not key files.
    Return (binding, code, KeyMaterial); caller must clear returned material.
    """
    def read_exact(length):
        pieces = bytearray()
        while len(pieces) < length:
            block = stream.read(length - len(pieces))
            if not isinstance(block, bytes) or not block or len(block) > length - len(pieces):
                fail("FRAME_TRUNCATED")
            pieces.extend(block)
        return bytes(pieces)
    length = struct.unpack("!I", read_exact(4))[0]
    if not 1 <= length <= MAX_MESSAGE:
        fail("MESSAGE_SIZE")
    value = decode_message(read_exact(length))
    exact(value, ("binding", "code", "snapshotKeyBase64", "wrappingKeyBase64"))
    expected = binding_copy(expected_binding)
    binding = binding_copy(value["binding"])
    if binding != expected:
        fail("BINDING")
    code = _code(value["code"])
    keys = KeyMaterial(value["snapshotKeyBase64"], value["wrappingKeyBase64"])
    value.clear()
    return binding, code, keys


def read_key_frame(stream, expected_binding):
    """Sanitized entry point for the one-frame reader described above."""
    try:
        return _read_key_frame(stream, expected_binding)
    except BridgeError:
        raise
    except Exception:
        fail("FRAME_IO")


def create_wormhole(reactor, factory=None):
    """Only this explicit call connects; production factory is official library."""
    if factory is None:
        from wormhole import create
        factory = create
    return factory(APPID, RELAY, reactor)


def _deadline(reactor, seconds):
    if type(seconds) not in (int, float) or not 1 <= seconds <= 300:
        fail("TIMEOUT_BOUND")
    return reactor.seconds() + seconds


def _wait(call, reactor, deadline):
    remaining = deadline - reactor.seconds()
    if remaining <= 0:
        fail("TIMEOUT")
    result = defer.maybeDeferred(call)
    result.addTimeout(remaining, reactor)
    return result


@defer.inlineCallbacks
def _close(wormhole, reactor):
    try:
        yield defer.maybeDeferred(wormhole.close).addTimeout(3, reactor)
        return True
    except Exception:
        return False


def _message(kind, binding, nonce, **extra):
    return dict(version=1, purpose=PURPOSE, kind=kind, binding=binding, nonce=nonce, **extra)


def _check(value, kind, binding, nonce=None, extra=()):
    exact(value, ("version", "purpose", "kind", "binding", "nonce") + tuple(extra))
    if (type(value["version"]) is not int or value["version"] != 1
            or value["purpose"] != PURPOSE or value["kind"] != kind
            or binding_copy(value["binding"]) != binding
            or type(value["nonce"]) is not str or not re.fullmatch(r"[a-f0-9]{64}", value["nonce"])
            or nonce is not None and not hmac.compare_digest(value["nonce"], nonce)):
        fail("PROTOCOL_BINDING")
    return value["nonce"]


def _safe_error(error):
    if isinstance(error, BridgeError):
        return error
    if isinstance(error, (defer.TimeoutError, defer.CancelledError)):
        return BridgeError("RECOVERY_BRIDGE_TIMEOUT")
    return BridgeError("RECOVERY_BRIDGE_TRANSPORT_OR_CONSUMER")


@defer.inlineCallbacks
def send_keys(wormhole, reactor, binding, code, keys, timeout_seconds=120):
    """Keys sent only after authenticated peer hello matches pinned binding.

    Consumes/clears mutable keys on success or failure. Python/third-party
    immutable strings/bytes cannot be proven erased from process memory.
    """
    try:
        expected = binding_copy(binding)
        deadline = _deadline(reactor, timeout_seconds)
        if not isinstance(keys, KeyMaterial):
            fail("KEY")
        keys.validate()
        wormhole.set_code(_code(code))
        yield _wait(wormhole.get_verifier, reactor, deadline)
        hello = decode_message((yield _wait(wormhole.get_message, reactor, deadline)))
        nonce = _check(hello, "hello", expected)
        payload = _message("keys", expected, nonce,
                           snapshotKeyBase64=base64.b64encode(keys.snapshot).decode("ascii"),
                           wrappingKeyBase64=base64.b64encode(keys.wrapping).decode("ascii"))
        yield _wait(lambda: wormhole.send_message(encode_message(payload)), reactor, deadline)
        payload.clear()
        ack = decode_message((yield _wait(wormhole.get_message, reactor, deadline)))
        _check(ack, "consumed", expected, nonce)
        yield _wait(lambda: wormhole.send_message(encode_message(_message("done", expected, nonce))), reactor, deadline)
        return {"status": "KEYS_CONSUMED_ACKNOWLEDGED", "binding": expected,
                "secretPrinted": False, "tls": False, "transport": "PAKE_ENCRYPTED_MESSAGES"}
    except Exception as error:
        raise _safe_error(error) from None
    finally:
        if isinstance(keys, KeyMaterial):
            keys.clear()
        if not (yield _close(wormhole, reactor)):
            fail("CLOSE_FAILED")


@defer.inlineCallbacks
def receive_keys(wormhole, reactor, binding, code_ready, consume, timeout_seconds=120):
    """Allocate once, authenticate once, consume once, acknowledge once.

    code_ready receives the ephemeral code for the intended PC operator only;
    it must not publish/persist it. consume(binding proxy, KeyMaterial) may
    return a Deferred and must return exactly True after successful handling.
    This module never launches a process, opens a file, or prints key material.
    """
    keys = None
    try:
        expected = binding_copy(binding)
        deadline = _deadline(reactor, timeout_seconds)
        if not callable(code_ready) or not callable(consume):
            fail("CALLBACK")
        wormhole.allocate_code(code_length=6)
        code = _code((yield _wait(wormhole.get_code, reactor, deadline)))
        yield _wait(lambda: code_ready(code), reactor, deadline)
        yield _wait(wormhole.get_verifier, reactor, deadline)
        nonce = os.urandom(32).hex()
        yield _wait(lambda: wormhole.send_message(encode_message(_message("hello", expected, nonce))), reactor, deadline)
        payload = decode_message((yield _wait(wormhole.get_message, reactor, deadline)))
        _check(payload, "keys", expected, nonce, ("snapshotKeyBase64", "wrappingKeyBase64"))
        keys = KeyMaterial(payload["snapshotKeyBase64"], payload["wrappingKeyBase64"])
        payload.clear()
        result = yield _wait(lambda: consume(MappingProxyType(expected), keys), reactor, deadline)
        if result is not True:
            fail("CONSUMER_REJECTED")
        keys.clear()
        yield _wait(lambda: wormhole.send_message(encode_message(_message("consumed", expected, nonce))), reactor, deadline)
        done = decode_message((yield _wait(wormhole.get_message, reactor, deadline)))
        _check(done, "done", expected, nonce)
        return {"status": "KEYS_CONSUMED_DONE_CONFIRMED", "binding": expected,
                "secretPrinted": False, "tls": False, "transport": "PAKE_ENCRYPTED_MESSAGES"}
    except Exception as error:
        raise _safe_error(error) from None
    finally:
        if keys is not None:
            keys.clear()
        if not (yield _close(wormhole, reactor)):
            fail("CLOSE_FAILED")
