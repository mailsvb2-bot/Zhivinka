#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/offline.mjs ios/Game/index.html
icons=ios/Game/Assets.xcassets/AppIcon.appiconset
mkdir -p "$icons"
sips -z 1024 1024 dist/icon512.png --out "$icons/AppIcon.png" >/dev/null
echo '{"info":{"author":"xcode","version":1}}' > ios/Game/Assets.xcassets/Contents.json
cat > "$icons/Contents.json" <<'JSON'
{"images":[{"filename":"AppIcon.png","idiom":"universal","platform":"ios","size":"1024x1024"}],"info":{"author":"xcode","version":1}}
JSON
xcodegen generate --spec ios/project.yml
