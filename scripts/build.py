#!/usr/bin/env python3
"""Pack the Chromium and Firefox builds from the same source tree.

Chromium's zip drops the Firefox-only manifest keys. Firefox's zip drops
minimum_chrome_version and loads the shared library as a background script,
because Firefox runs that script outside a service worker.
"""

import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
FILES = [
    "src/lib.js",
    "src/background.js",
    "src/content.js",
    "src/content.css",
    "src/popup.html",
    "src/popup.js",
    "src/popup.css",
    "icons/icon16.png",
    "icons/icon32.png",
    "icons/icon48.png",
    "icons/icon128.png",
]


def manifest():
    with (ROOT / "manifest.json").open(encoding="utf-8") as handle:
        return json.load(handle)


def chromium_manifest(source):
    packed = json.loads(json.dumps(source))
    packed.pop("browser_specific_settings", None)
    return packed


def firefox_manifest(source):
    packed = json.loads(json.dumps(source))
    packed.pop("minimum_chrome_version", None)
    packed["background"] = {"scripts": ["src/lib.js", "src/background.js"]}
    gecko = packed.setdefault("browser_specific_settings", {}).setdefault("gecko", {})
    gecko["data_collection_permissions"] = {"required": ["none"]}
    return packed


def firefox_background():
    text = (ROOT / "src/background.js").read_text(encoding="utf-8")
    first, _, rest = text.partition("\n")
    if first.strip() != 'importScripts("lib.js");':
        raise SystemExit("src/background.js no longer starts with importScripts")
    return rest.lstrip("\n")


def pack(filename, packed_manifest, background=None):
    DIST.mkdir(exist_ok=True)
    path = DIST / filename
    if path.exists():
        path.unlink()
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr(
            "manifest.json",
            json.dumps(packed_manifest, indent=2) + "\n",
        )
        for rel in FILES:
            if background is not None and rel == "src/background.js":
                archive.writestr(rel, background)
            else:
                archive.write(ROOT / rel, rel)
    return path


def main():
    source = manifest()
    version = source["version"]
    chromium = pack(
        f"hackertube-feed-{version}-chromium.zip",
        chromium_manifest(source),
    )
    firefox = pack(
        f"hackertube-feed-{version}-firefox.zip",
        firefox_manifest(source),
        firefox_background(),
    )
    print(chromium)
    print(firefox)


if __name__ == "__main__":
    main()
