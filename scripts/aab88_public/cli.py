"""CLI for explicitly approved public inputs; does not run Gradle or a build."""
import argparse
import hashlib
import json
import re
import sys

from .graph import GraphInspectionError, inspect_module, validate_graph_receipt
from .inputs import InputValidationError, attest_npm_archive, plan_public_inputs, read_public_file
from .maven import MAX_DOCUMENTS, MAX_TOTAL_BYTES, MAX_XML_BYTES, MavenInspectionError, inspect_pom

LOCK_SHA256 = "5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997"


class PublicParser(argparse.ArgumentParser):
    def error(self, message):
        raise ValueError("CLI_ARGUMENTS")


def _pairs(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("DUPLICATE_JSON_KEY")
        result[key] = value
    return result


def _json(raw):
    return json.loads(raw, object_pairs_hook=_pairs)


def _pinned(root, path, digest, *, maximum=64 * 1024 * 1024):
    if not re.fullmatch(r"[0-9a-f]{64}", digest):
        raise ValueError("INPUT_DIGEST_FORMAT")
    raw = read_public_file(root, path, max_bytes=maximum)
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError("INPUT_DIGEST_MISMATCH")
    return raw


def main(argv=None):
    try:
        parser = PublicParser(description=__doc__)
        commands = parser.add_subparsers(dest="command", required=True, parser_class=PublicParser)
        for name in ("pom", "module", "graph", "npm", "plan"):
            cmd = commands.add_parser(name)
            cmd.add_argument("--root", required=True, help="Explicit approved public root; never a private/cache sweep")
            cmd.add_argument("--path", required=True, help="One relative input path")
            cmd.add_argument("--sha256", required=True, help="Previously reviewed input digest")
            if name == "module":
                cmd.add_argument("--selected-variant", help="Inspection hint, NOT proof Gradle selected it")
            if name == "pom":
                cmd.add_argument("--documents", help="Relative JSON inventory of public parent/BOM XML files")
                cmd.add_argument("--documents-sha256")
            if name == "npm":
                cmd.add_argument("--lock-root", required=True)
                cmd.add_argument("--lock-path", default="package-lock.json")
                cmd.add_argument("--location", required=True, help="Exact packages key in frozen lock")
            if name == "plan":
                cmd.add_argument("--source-root", action="append", default=[], help="Approved alias=absolute-path; no copy performed")
        args = parser.parse_args(argv)
        limits = {"pom": MAX_XML_BYTES, "module": 16 * 1024 * 1024, "graph": 16 * 1024 * 1024,
                  "plan": 4 * 1024 * 1024, "npm": 64 * 1024 * 1024}
        raw = _pinned(args.root, args.path, args.sha256, maximum=limits[args.command])
        if args.command == "pom":
            documents = {}
            if bool(args.documents) != bool(args.documents_sha256):
                raise ValueError("DOCUMENT_INVENTORY_BINDING")
            if args.documents:
                inventory = _json(_pinned(args.root, args.documents, args.documents_sha256, maximum=1024 * 1024))
                if not isinstance(inventory, dict) or len(inventory) > MAX_DOCUMENTS:
                    raise ValueError("DOCUMENT_INVENTORY_LIMIT")
                total_document_bytes = 0
                for coordinate, entry in inventory.items():
                    if not re.fullmatch(r"[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+", coordinate):
                        raise ValueError("DOCUMENT_INVENTORY_COORDINATE")
                    if not isinstance(entry, dict) or set(entry) != {"path", "sha256"}:
                        raise ValueError("DOCUMENT_INVENTORY_SCHEMA")
                    if total_document_bytes >= MAX_TOTAL_BYTES:
                        raise ValueError("DOCUMENT_BYTE_LIMIT")
                    document = _pinned(args.root, entry["path"], entry["sha256"],
                                       maximum=min(MAX_XML_BYTES, MAX_TOTAL_BYTES - total_document_bytes))
                    total_document_bytes += len(document)
                    documents[coordinate] = document.decode("utf-8")
            result = inspect_pom(raw.decode("utf-8"), public_documents=documents)
            result = {"status": "STATIC_POM_METADATA_ONLY", **result}
        elif args.command == "module":
            result = inspect_module(_json(raw), selected_variant=args.selected_variant)
        elif args.command == "graph":
            result = validate_graph_receipt(raw, expected_sha256=args.sha256)
        elif args.command == "npm":
            lock = _json(_pinned(args.lock_root, args.lock_path, LOCK_SHA256, maximum=8 * 1024 * 1024))
            if not isinstance(args.location, str) or not re.fullmatch(r"(?:node_modules/(?:@[a-z0-9._-]+/)?[a-z0-9._-]+)(?:/node_modules/(?:@[a-z0-9._-]+/)?[a-z0-9._-]+)*", args.location):
                raise ValueError("LOCK_LOCATION")
            entry = lock["packages"][args.location]
            install_name = args.location.rsplit("node_modules/", 1)[1]
            name = entry.get("name", install_name)
            # The frozen lock's resolved target identity supplies an exact alias,
            # not a newly resolved package.json range.
            result = attest_npm_archive(raw, resolved_url=entry["resolved"], integrity=entry["integrity"],
                                        package_name=name, version=entry["version"], install_name=install_name,
                                        alias=None if name == install_name else f"npm:{name}@{entry['version']}")
            result["lockSha256"] = LOCK_SHA256
            result["lockLocation"] = args.location
        else:
            roots = {}
            for value in args.source_root:
                key, sep, path = value.partition("=")
                if not sep or key in roots:
                    raise ValueError("ROOT_BINDING")
                roots[key] = path
            result = plan_public_inputs(roots, _json(raw))
        result["AAB_READY"] = False
        result["publicClosurePass"] = False
        print(json.dumps(result, ensure_ascii=True, sort_keys=True))
        return 2 if result.get("status") == "NEEDS_GRADLE_SELECTION" else 0
    except (GraphInspectionError, InputValidationError, MavenInspectionError) as error:
        code = str(error)
        print(json.dumps({"status": "REJECTED", "code": code if re.fullmatch(r"[A-Z_]+", code) else "INPUT_REJECTED", "AAB_READY": False}))
        return 2
    except (ValueError, TypeError, KeyError, AttributeError, OSError, RecursionError):
        print(json.dumps({"status": "REJECTED", "code": "PUBLIC_INPUT_INVALID", "AAB_READY": False}))
        return 2


if __name__ == "__main__":
    sys.exit(main())
