#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
trap 'node tests/camera-preview.mjs --clean' EXIT
cargo fmt --manifest-path engine/Cargo.toml -- --check
cargo test --manifest-path engine/Cargo.toml --locked
npm run build
git diff --exit-code -- dist
if [[ -n "$(git ls-files --others --exclude-standard dist)" ]]; then
    echo "Untracked web build outputs" >&2
    exit 1
fi
npm test
npm run test:server
bash android/build.sh
npm run test:browser
