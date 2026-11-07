"""Small offline candidate manifest. External reviewed digest is mandatory.

This is not a workflow/archive loader and never imports manifested code.
Future runner bootstrap must validate these bytes before importing any control.
"""
import hashlib
import json
from pathlib import Path
from scripts.hosted_graph05.bindings import APP_SHA
from .root_binding import read_checked
from .publisher import OUTPUT_PATH, OutputError, _unique

CONTROLS = tuple(sorted((
    'scripts/hosted_graph05/__init__.py', 'scripts/hosted_graph05/bindings.py',
    'scripts/hosted_graph05/first_failure.py', 'scripts/hosted_graph06/__init__.py',
    'scripts/hosted_graph06/root_binding.py', 'scripts/hosted_graph06/parser.py',
    'scripts/hosted_graph06/publisher.py', 'scripts/hosted_graph06/toolkit.py')))


def create_manifest(root):
    try:
        rows = []
        for name in CONTROLS:
            raw = read_checked(Path(root)/name, 128*1024)
            rows.append(dict(path=name, bytes=len(raw), sha256=hashlib.sha256(raw).hexdigest()))
        value = dict(schemaVersion=1, task='RELEASE-004-HOSTED-GRAPH-06',
                     appSha=APP_SHA, outputPath=OUTPUT_PATH, controls=rows)
        return (json.dumps(value, sort_keys=True, indent=2)+'\n').encode('ascii')
    except Exception:
        raise OutputError() from None


def verify_manifest(raw, expected_sha256, root):
    try:
        if type(raw) is not bytes or len(raw) > 16384 or hashlib.sha256(raw).hexdigest() != expected_sha256:
            raise OutputError()
        value = json.loads(raw, object_pairs_hook=_unique)
        # Recompute from the fixed control allowlist; unexpected paths, versions,
        # duplicate keys and file hash/size changes cannot widen the manifest.
        if create_manifest(root) != raw or value.get('schemaVersion') != 1:
            raise OutputError()
        return True
    except Exception:
        raise OutputError() from None
