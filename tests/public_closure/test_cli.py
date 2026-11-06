import hashlib
import contextlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from scripts.aab88_public import cli


class CliTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory(prefix="aab88-cli-test-", dir=Path(__file__).parent)
        self.root = Path(self.directory.name).resolve()
        self.addCleanup(self.directory.cleanup)

    def invoke(self, command, raw, *args, path="input.json", digest=None):
        (self.root / path).write_bytes(raw)
        completed = subprocess.run([sys.executable, "-B", "-m", "scripts.aab88_public.cli", command,
                                    "--root", str(self.root), "--path", path, "--sha256", digest or hashlib.sha256(raw).hexdigest(), *args],
                                   capture_output=True, text=True, timeout=10)
        self.assertEqual(completed.stderr, "")
        self.assertNotIn(str(self.root), completed.stdout)
        return completed.returncode, json.loads(completed.stdout)

    def test_real_cli_pom_distinguishes_management_without_gradle(self):
        pom = b'<project><modelVersion>4.0.0</modelVersion><groupId>example</groupId><artifactId>bom</artifactId><version>1</version><packaging>pom</packaging><dependencyManagement><dependencies><dependency><groupId>example</groupId><artifactId>unused</artifactId><version>2</version></dependency></dependencies></dependencyManagement></project>'
        status, result = self.invoke("pom", pom, path="bom.pom")
        self.assertEqual(status, 0)
        self.assertEqual(result["runtimeDependencies"], [])
        self.assertEqual(len(result["dependencyConstraints"]), 1)
        self.assertFalse(result["AAB_READY"])

    def test_no_variant_selection_has_nonzero_exit(self):
        module = {"formatVersion": "1.1", "component": {"group": "example", "module": "test", "version": "1"},
                  "variants": [{"name": "release", "attributes": {}}]}
        status, result = self.invoke("module", json.dumps(module).encode())
        self.assertEqual(status, 2)
        self.assertEqual(result["status"], "NEEDS_GRADLE_SELECTION")

    def test_missing_graph_is_rejected(self):
        status, result = self.invoke("graph", b'{}')
        self.assertEqual(status, 2)
        self.assertEqual(result["status"], "REJECTED")

    def test_digest_error_and_private_filename_are_sanitized(self):
        for path, digest in [("input.json", "0" * 64), ("google-services.json", None)]:
            with self.subTest(path=path):
                status, result = self.invoke("graph", b'{"private":"synthetic-secret"}', path=path, digest=digest)
                self.assertEqual(status, 2)
                self.assertNotIn("synthetic-secret", json.dumps(result))
                self.assertFalse(result["AAB_READY"])

    def test_document_inventory_limit_precedes_parent_file_reads(self):
        inventory = {f"example:parent{n}:1": {"path": f"parent{n}.pom", "sha256": "0" * 64} for n in range(65)}
        with patch.object(cli, "_pinned", side_effect=[b"<project/>", json.dumps(inventory).encode()]) as reader:
            with contextlib.redirect_stdout(io.StringIO()):
                status = cli.main(["pom", "--root", str(self.root), "--path", "input.pom", "--sha256", "0" * 64,
                                   "--documents", "inventory.json", "--documents-sha256", "0" * 64])
        self.assertEqual(status, 2)
        self.assertEqual(reader.call_count, 2)


if __name__ == "__main__":
    unittest.main()
