"""Stdin-only key sender. Parent owns ACL checks and 180-second process bound."""
import argparse
import importlib.util
import json
import pathlib
import sys


def main():
    keys = None
    try:
        parser = argparse.ArgumentParser(add_help=False)
        parser.add_argument("--role", choices=("account", "gateway"), required=True)
        parser.add_argument("--generation", required=True)
        args = parser.parse_args()
        spec = importlib.util.spec_from_file_location("recovery_bridge", pathlib.Path(__file__).with_name("wormholeMemoryBridge.py"))
        bridge = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(bridge)
        from twisted.internet import task
        service, source = bridge.TARGETS[args.role]
        expected = bridge.binding_copy({"generation": args.generation, "role": args.role,
                                        "serviceId": service, "sourceSha": source})
        binding, code, keys = bridge.read_key_frame(sys.stdin.buffer, expected)
        def run(reactor):
            d = bridge.send_keys(bridge.create_wormhole(reactor), reactor, binding, code, keys, timeout_seconds=150)
            def success(result):
                sys.stdout.write(json.dumps(result, separators=(",", ":")) + "\n")
            def failure(_error):
                sys.stdout.write('{"status":"STOP","code":"MEMORY_KEY_TRANSFER_FAILED"}\n')
            d.addCallbacks(success, failure)
            return d
        task.react(run)
    except SystemExit:
        raise
    except Exception:
        sys.stdout.write('{"status":"STOP","code":"MEMORY_KEY_TRANSFER_FAILED"}\n')
        return 1
    finally:
        if keys is not None:
            keys.clear()
    return 0


if __name__ == "__main__":
    sys.exit(main())
