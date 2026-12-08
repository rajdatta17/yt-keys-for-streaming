#!/usr/bin/env bash
# Build the Chrome Web Store package from the same source as the Firefox
# build. The only differences live in the generated manifest:
#   - browser_specific_settings (Firefox-only) is removed
#   - the description names Chrome instead of Firefox
#   - the 128px icon is registered (Chrome Web Store requirement)
# Everything else - sources, matches, web_accessible_resources - is shared.
set -euo pipefail
cd "$(dirname "$0")"

VERSION=$(python3 -c "import json; print(json.load(open('manifest.json'))['version'])")
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT

mkdir -p "$STAGE/src" "$STAGE/icons" dist
cp src/*.js "$STAGE/src/"
cp icons/*.png "$STAGE/icons/"
cp LICENSE "$STAGE/" 2>/dev/null || true

python3 - "$STAGE/manifest.json" <<'EOF'
import json, sys
m = json.load(open("manifest.json"))
m.pop("browser_specific_settings", None)
m["description"] = ("YouTube-style keyboard shortcuts (j, k, l, f, m, c, 0-9 and more) "
                    "for Netflix and Prime Video in Chrome.")
m.setdefault("icons", {})["128"] = "icons/icon-128.png"
act = m.setdefault("action", {})
act.setdefault("default_icon", {})["128"] = "icons/icon-128.png"
json.dump(m, open(sys.argv[1], "w"), indent=2)
open(sys.argv[1], "a").write("\n")
# Sanity: nothing Firefox-only may survive into the Chrome package.
raw = open(sys.argv[1]).read()
assert "browser_specific_settings" not in raw and "gecko" not in raw
assert "in Chrome" in m["description"]
print("chrome manifest ok, version", m["version"])
EOF

OUT="dist/yt-keys-for-streaming-v${VERSION}-chrome.zip"
rm -f "$OUT"
(cd "$STAGE" && zip -qr "$OLDPWD/$OUT" .)
unzip -l "$OUT"
echo "built $OUT"
