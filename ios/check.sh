#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
bash ios/prepare.sh
project=(-project ios/Zhivinka.xcodeproj -scheme Zhivinka -derivedDataPath ios/DerivedData)
xcodebuild "${project[@]}" -destination 'generic/platform=iOS' -configuration Release CODE_SIGNING_ALLOWED=NO build
app=ios/DerivedData/Build/Products/Release-iphoneos/Zhivinka.app
cmp ios/Game/index.html "$app/index.html"
for family in iPhone iPad; do
  udid=$(xcrun simctl list devices available -j | python3 -c '
import json,sys
family=sys.argv[1]
runtimes=json.load(sys.stdin)["devices"]
candidates=[d for key,devices in runtimes.items() if ".iOS-" in key for d in devices if d["name"].startswith(family)]
print(next((d for d in candidates if d["state"]=="Booted"),candidates[0])["udid"])' "$family")
  xcodebuild "${project[@]}" -destination "id=$udid" -parallel-testing-enabled NO -configuration Debug test
done
