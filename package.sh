#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p dist
rm -f dist/yt-keys-FIREFOX-LOAD-THIS.zip
zip -r dist/yt-keys-FIREFOX-LOAD-THIS.zip manifest.json src icons README.md LICENSE -x "*.DS_Store*"
echo "Built dist/yt-keys-FIREFOX-LOAD-THIS.zip"
unzip -l dist/yt-keys-FIREFOX-LOAD-THIS.zip
