#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
project=(-project ios/Zhivinka.xcodeproj -scheme Zhivinka -derivedDataPath ios/DerivedData)
build_release() {
  bash ios/prepare.sh
  xcodebuild "${project[@]}" -destination 'generic/platform=iOS' -configuration Release CODE_SIGNING_ALLOWED=NO build
  cmp ios/Game/index.html ios/DerivedData/Build/Products/Release-iphoneos/Zhivinka.app/index.html
}
test_family() {
  local family=$1 udid
  udid=$(xcrun simctl list devices available -j | python3 -c '
import json,sys
family=sys.argv[1]
runtimes=json.load(sys.stdin)["devices"]
candidates=[(key,d) for key,devices in runtimes.items() if ".iOS-" in key for d in devices if d["name"].startswith(family)]
if not candidates:
    sys.exit("Missing available simulator for "+family)
runtime,device=next((x for x in candidates if x[1]["state"]=="Booted"),candidates[0])
print(device["name"],runtime,device["udid"],file=sys.stderr)
print(device["udid"])' "$family")
  xcodebuild "${project[@]}" -destination "id=$udid" -parallel-testing-enabled NO -configuration Debug test
  cmp ios/Game/index.html ios/DerivedData/Build/Products/Debug-iphonesimulator/Zhivinka.app/index.html
}
case "${1:-all}" in
  build) build_release ;;
  iPhone|iPad) test_family "$1" ;;
  all) build_release; test_family iPhone; test_family iPad ;;
  *) echo "Use build, iPhone, iPad or all" >&2; exit 2 ;;
esac
