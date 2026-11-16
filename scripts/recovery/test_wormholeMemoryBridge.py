"""No sockets/files/secrets; fake Deferred peers and synthetic 32-byte keys."""
import base64
import copy
import importlib.util
import io
import json
import pathlib
import struct
import unittest

from twisted.internet import defer, task
from twisted.python.failure import Failure

spec = importlib.util.spec_from_file_location("bridge", pathlib.Path(__file__).with_name("wormholeMemoryBridge.py"))
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)

BINDING = {"generation": "pc-synthetic-20261116", "role": "account",
           "serviceId": bridge.TARGETS["account"][0], "sourceSha": bridge.TARGETS["account"][1]}
CODE = "71-accept-billion-captive-direct-elder-factory"
K1 = base64.b64encode(bytes([42]) * 32).decode("ascii")
K2 = base64.b64encode(bytes([84]) * 32).decode("ascii")


class Peer:
    def __init__(self):
        self.other = None
        self.queue = []
        self.waiters = []
        self.sent = []
        self.allocated = []
        self.codes = []
        self.closed = 0
        self.transform = lambda value: value
        self.verifier_error = None
        self.close_hangs = False

    def allocate_code(self, code_length):
        self.allocated.append(code_length)

    def get_code(self):
        return defer.succeed(CODE)

    def set_code(self, value):
        self.codes.append(value)

    def get_verifier(self):
        return defer.fail(self.verifier_error) if self.verifier_error else defer.succeed(bytes(32))

    def send_message(self, data):
        self.sent.append(data)
        data = self.transform(data)
        if data is None:
            return
        if self.other.waiters:
            self.other.waiters.pop(0).callback(data)
        else:
            self.other.queue.append(data)

    def get_message(self):
        if self.queue:
            return defer.succeed(self.queue.pop(0))
        waiter = defer.Deferred(lambda d: self.waiters.remove(d) if d in self.waiters else None)
        self.waiters.append(waiter)
        return waiter

    def close(self):
        self.closed += 1
        return defer.Deferred() if self.close_hangs else defer.succeed(None)


def result_of(d):
    box = []
    d.addBoth(lambda value: box.append(value))
    return box


class BridgeTests(unittest.TestCase):
    def setUp(self):
        self.clock = task.Clock()
        self.pc, self.server = Peer(), Peer()
        self.pc.other, self.server.other = self.server, self.pc
        self.keys = bridge.KeyMaterial(K1, K2)
        self.consumed = []

    def consume(self, binding, keys):
        self.consumed.append((dict(binding), bytes(keys.snapshot), bytes(keys.wrapping), keys))
        return True

    def pair(self, consume=None):
        received = result_of(bridge.receive_keys(self.server, self.clock, BINDING, lambda _: None,
                                                 consume or self.consume, timeout_seconds=5))
        sent = result_of(bridge.send_keys(self.pc, self.clock, BINDING, CODE, self.keys, timeout_seconds=5))
        return sent, received

    def assert_error(self, box, code):
        self.assertEqual(len(box), 1)
        self.assertIsInstance(box[0], Failure)
        self.assertEqual(str(box[0].value), "RECOVERY_BRIDGE_" + code)
        self.assertNotIn(K1, str(box[0].value))

    def test_exact_handshake_consumes_once_clears_and_closes(self):
        sent, received = self.pair()
        self.assertEqual(sent[0]["status"], "KEYS_CONSUMED_ACKNOWLEDGED")
        self.assertEqual(received[0]["status"], "KEYS_CONSUMED_DONE_CONFIRMED")
        self.assertEqual(self.server.allocated, [6])
        self.assertEqual(self.pc.codes, [CODE])
        self.assertEqual(len(self.consumed), 1)
        self.assertEqual(self.consumed[0][1:3], (bytes([42])*32, bytes([84])*32))
        self.assertEqual(self.keys.snapshot, bytes(32))
        self.assertEqual(self.consumed[0][3].wrapping, bytes(32))
        self.assertEqual((self.pc.closed, self.server.closed), (1, 1))
        self.assertEqual([json.loads(x)["kind"] for x in self.pc.sent], ["keys", "done"])
        self.assertEqual([json.loads(x)["kind"] for x in self.server.sent], ["hello", "consumed"])
        self.assertNotIn(K1, json.dumps([sent[0], received[0]]))
        self.assertFalse(sent[0]["tls"])

    def test_binding_is_checked_before_keys_leave_pc(self):
        def mismatch(data):
            value = json.loads(data)
            value["binding"]["generation"] = "pc-wrong-generation"
            return bridge.encode_message(value)
        self.server.transform = mismatch
        sent, received = self.pair()
        self.assert_error(sent, "PROTOCOL_BINDING")
        self.assertEqual(self.pc.sent, [])
        self.assertEqual(self.consumed, [])
        self.clock.advance(5)
        self.assert_error(received, "TIMEOUT")

    def test_unauthenticated_channel_never_sends_secret(self):
        self.pc.verifier_error = ValueError("SECRET:" + K1)
        box = result_of(bridge.send_keys(self.pc, self.clock, BINDING, CODE, self.keys))
        self.assert_error(box, "TRANSPORT_OR_CONSUMER")
        self.assertEqual(self.pc.sent, [])
        self.assertEqual(self.keys.snapshot, bytes(32))

    def test_nonce_replay_rejected_before_consumer(self):
        def replay(data):
            value = json.loads(data)
            if value["kind"] == "keys": value["nonce"] = "0" * 64
            return bridge.encode_message(value)
        self.pc.transform = replay
        sent, received = self.pair()
        self.assert_error(received, "PROTOCOL_BINDING")
        self.assertEqual(self.consumed, [])
        self.clock.advance(5)
        self.assert_error(sent, "TIMEOUT")

    def test_consumer_failure_never_acknowledged_or_leaks_error(self):
        def bad(_binding, _keys): raise ValueError("SECRET:" + K1)
        sent, received = self.pair(bad)
        self.assert_error(received, "TRANSPORT_OR_CONSUMER")
        self.assertEqual([json.loads(x)["kind"] for x in self.server.sent], ["hello"])
        self.clock.advance(5)
        self.assert_error(sent, "TIMEOUT")

    def test_consumer_requires_exact_true(self):
        sent, received = self.pair(lambda *_: {"success": True})
        self.assert_error(received, "CONSUMER_REJECTED")
        self.clock.advance(5)
        self.assert_error(sent, "TIMEOUT")

    def test_timeout_without_peer_closes_once_and_clears(self):
        box = result_of(bridge.send_keys(self.pc, self.clock, BINDING, CODE, self.keys, timeout_seconds=2))
        self.assertFalse(box)
        self.clock.advance(2)
        self.assert_error(box, "TIMEOUT")
        self.assertEqual(self.pc.closed, 1)
        self.assertEqual(self.keys.wrapping, bytes(32))

    def test_close_timeout_never_reports_success(self):
        self.pc.close_hangs = True
        sent, received = self.pair()
        self.assertFalse(sent)
        self.assertEqual(received[0]["status"], "KEYS_CONSUMED_DONE_CONFIRMED")
        self.clock.advance(3)
        self.assert_error(sent, "CLOSE_FAILED")

    def test_missing_final_done_is_not_receiver_success(self):
        self.pc.transform = lambda data: None if json.loads(data)["kind"] == "done" else data
        sent, received = self.pair()
        self.assertEqual(sent[0]["status"], "KEYS_CONSUMED_ACKNOWLEDGED")
        self.assertFalse(received)
        self.clock.advance(5)
        self.assert_error(received, "TIMEOUT")

    def test_oversize_rejected_without_consumer(self):
        self.pc.transform = lambda _: b"X" * (bridge.MAX_MESSAGE + 1)
        sent, received = self.pair()
        self.assert_error(received, "MESSAGE_SIZE")
        self.assertEqual(self.consumed, [])
        self.clock.advance(5)
        self.assert_error(sent, "TIMEOUT")

    def test_already_cleared_keys_rejected(self):
        self.keys.clear()
        box = result_of(bridge.send_keys(self.pc, self.clock, BINDING, CODE, self.keys))
        self.assert_error(box, "KEY")
        self.assertEqual(self.pc.codes, [])

    def test_binding_cannot_change_inside_consumer(self):
        def mutate(binding, _keys): binding["generation"] = "pc-other"
        sent, received = self.pair(mutate)
        self.assert_error(received, "TRANSPORT_OR_CONSUMER")
        self.clock.advance(5)
        self.assert_error(sent, "TIMEOUT")

    def test_dropped_ack_stops_sender(self):
        self.server.transform = lambda data: None if json.loads(data)["kind"] == "consumed" else data
        sent, received = self.pair()
        self.clock.advance(5)
        self.assert_error(sent, "TIMEOUT")
        self.assert_error(received, "TIMEOUT")

    def test_factory_uses_fixed_appid_and_relay(self):
        calls = []
        result = bridge.create_wormhole(self.clock, lambda *args: calls.append(args) or "HANDLE")
        self.assertEqual(result, "HANDLE")
        self.assertEqual(calls, [(bridge.APPID, bridge.RELAY, self.clock)])

    def test_invalid_time_bound_does_not_connect(self):
        for timeout in (0, 301, True, float("nan"), float("inf")):
            box = result_of(bridge.send_keys(self.pc, self.clock, BINDING, CODE, bridge.KeyMaterial(K1, K2), timeout))
            self.assert_error(box, "TIMEOUT_BOUND")
        self.assertEqual(self.pc.codes, [])


class FrameTests(unittest.TestCase):
    def payload(self):
        return {"binding": copy.deepcopy(BINDING), "code": CODE,
                "snapshotKeyBase64": K1, "wrappingKeyBase64": K2}

    def read(self, value):
        data = bridge.encode_message(value)
        return bridge.read_key_frame(io.BytesIO(struct.pack("!I", len(data)) + data), BINDING)

    def test_valid_frame_and_redacted_repr(self):
        binding, code, keys = self.read(self.payload())
        self.assertEqual(binding, BINDING)
        self.assertEqual(code, CODE)
        self.assertEqual(repr(keys), "<KeyMaterial redacted>")
        keys.clear()

    def test_partial_pipe_reads(self):
        data = bridge.encode_message(self.payload())
        class Short(io.BytesIO):
            def read(self, count): return super().read(min(count, 3))
        _, _, keys = bridge.read_key_frame(Short(struct.pack("!I", len(data)) + data), BINDING)
        self.assertEqual(keys.snapshot, bytes([42])*32)
        keys.clear()

    def test_oversize_frame_refused_before_payload_read(self):
        value = io.BytesIO(struct.pack("!I", bridge.MAX_MESSAGE + 1) + b"SECRET")
        with self.assertRaisesRegex(bridge.BridgeError, "MESSAGE_SIZE"):
            bridge.read_key_frame(value, BINDING)
        self.assertEqual(value.tell(), 4)

    def test_truncated_frames(self):
        for value in (b"", b"\x00", struct.pack("!I", 9) + b"{}"):
            with self.assertRaisesRegex(bridge.BridgeError, "FRAME_TRUNCATED"):
                bridge.read_key_frame(io.BytesIO(value), BINDING)

    def test_stream_exception_is_sanitized(self):
        class Bad:
            def read(self, _count): raise OSError("SECRET:" + K1)
        with self.assertRaisesRegex(bridge.BridgeError, "^RECOVERY_BRIDGE_FRAME_IO$"):
            bridge.read_key_frame(Bad(), BINDING)

    def test_duplicate_fields_refused(self):
        with self.assertRaisesRegex(bridge.BridgeError, "DUPLICATE_FIELD"):
            bridge.decode_message(b'{"key":1,"key":2}')

    def test_nonfinite_and_invalid_encoding_refused(self):
        for data in (b'{"x":NaN}', b'\xff', b'[]', b'null'):
            with self.assertRaises(bridge.BridgeError): bridge.decode_message(data)

    def test_unknown_fields_refused(self):
        value = self.payload(); value["authKey"] = K1
        with self.assertRaisesRegex(bridge.BridgeError, "FIELDS"): self.read(value)

    def test_wrong_binding_refused(self):
        for field, value in (("generation", "pc-other"), ("role", "other"), ("serviceId", "evil"), ("sourceSha", "0"*40)):
            request = self.payload(); request["binding"][field] = value
            with self.assertRaisesRegex(bridge.BridgeError, "BINDING"): self.read(request)

    def test_key_shape_and_equal_keys_refused(self):
        for key in ("not-base64", base64.b64encode(bytes(31)).decode(), K1 + "=", K2):
            value = self.payload(); value["snapshotKeyBase64"] = key
            with self.assertRaises(bridge.BridgeError): self.read(value)

    def test_short_or_injected_code_refused(self):
        for code in ("71-accept-billion", CODE + "\nBAD", "http://evil", CODE.upper()):
            value = self.payload(); value["code"] = code
            with self.assertRaisesRegex(bridge.BridgeError, "CODE"): self.read(value)


if __name__ == "__main__":
    unittest.main()
