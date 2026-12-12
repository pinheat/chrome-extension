#!/usr/bin/env bash
# Builds extension/dist (load it unpacked to test) and pinheat-extension-<version>.zip (upload to the Chrome Web Store).
set -euo pipefail
cd "$(dirname "$0")"
v=$(python3 -c "import json;print(json.load(open('manifest.json'))['version'])")
rm -rf dist && mkdir -p dist/icons
cp manifest.json background.js popup.html popup.css dist/ && cp icons/*.png dist/icons/
logo=$(base64 -i icons/32.png | tr -d '\n')
python3 - "$logo" <<'PY'
import sys
s = open("content.js").read()
assert "__LOGO__" in s
open("dist/content.js", "w").write(s.replace("__LOGO__", sys.argv[1]))
PY
rm -f pinheat-extension-*.zip && (cd dist && zip -qr "../pinheat-extension-$v.zip" .)
echo "dist/ + pinheat-extension-$v.zip"
