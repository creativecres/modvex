#!/usr/bin/env python3
"""Generate a CycloneDX 1.5 SBOM for MODVEX from Cargo.lock and package-lock.json.

Usage: python scripts/generate-sbom.py [output.json]
Default output: dist/sbom.cdx.json

Deterministic: components are sorted by purl. The metadata timestamp honours
SOURCE_DATE_EPOCH for reproducible builds; otherwise the current time is used.
"""

import json
import os
import sys
import tomllib
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def cargo_components():
    lock = tomllib.loads((ROOT / "Cargo.lock").read_text(encoding="utf-8"))
    components = []
    for pkg in lock["package"]:
        name = pkg["name"]
        version = pkg["version"]
        component = {
            "type": "library",
            "name": name,
            "version": version,
            "purl": f"pkg:cargo/{name}@{version}",
        }
        if "source" in pkg and pkg["source"].startswith("registry+"):
            checksum = pkg.get("checksum")
            if checksum:
                component["hashes"] = [{"alg": "SHA-256", "content": checksum}]
        else:
            component["scope"] = "required"
        components.append(component)
    return components


def npm_components():
    lock_path = ROOT / "package-lock.json"
    if not lock_path.exists():
        return []
    lock = json.loads(lock_path.read_text(encoding="utf-8"))
    components = []
    for path, meta in sorted(lock.get("packages", {}).items()):
        if not path.startswith("node_modules/") or "version" not in meta:
            continue
        name = path.rsplit("node_modules/", 1)[-1]
        component = {
            "type": "library",
            "name": name,
            "version": meta["version"],
            "purl": f"pkg:npm/{name}@{meta['version']}",
        }
        if meta.get("license"):
            component["licenses"] = [{"license": {"name": meta["license"]}}]
        components.append(component)
    return components


def main():
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "dist" / "sbom.cdx.json"
    epoch = os.environ.get("SOURCE_DATE_EPOCH")
    timestamp = (
        datetime.fromtimestamp(int(epoch), tz=timezone.utc).isoformat().replace("+00:00", "Z")
        if epoch
        else datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    )
    components = cargo_components() + npm_components()
    components.sort(key=lambda c: c["purl"])
    sbom = {
        "bomFormat": "CycloneDX",
        "specVersion": "1.5",
        "serialNumber": "urn:uuid:00000000-0000-0000-0000-000000000001",
        "version": 1,
        "metadata": {
            "timestamp": timestamp,
            "component": {
                "type": "application",
                "name": "modvex",
                "version": "0.1.0",
                "purl": "pkg:generic/modvex@0.1.0",
            },
        },
        "components": components,
    }
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(sbom, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {out} ({len(components)} components)")


if __name__ == "__main__":
    main()
