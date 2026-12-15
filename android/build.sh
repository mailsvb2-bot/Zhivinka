#!/usr/bin/env bash
# Build the isolated Android preview. No Gradle, external web runtime, or bundled credentials.
set -euo pipefail
cd "$(dirname "$0")/.."
SDK=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}
TOOLS=${ANDROID_BUILD_TOOLS:-$SDK/build-tools/35.0.0}
PLATFORM=${ANDROID_JAR:-$SDK/platforms/android-35/android.jar}
if ! test -f "$PLATFORM" || ! test -x "$TOOLS/aapt2"; then
  echo 'Set ANDROID_HOME with build-tools 35.0.0 and platforms/android-35' >&2
  exit 1
fi
OUT="$PWD/android/build"
mkdir -p "$OUT"
work=$(mktemp -d "$OUT/tmp.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
mkdir -p "$work"/{assets,classes,dex,res/drawable-nodpi}
node scripts/offline.mjs "$work/assets/index.html"
node --check android/bridge.js
node --input-type=module - "$work/assets/index.html" <<'JS'
import {readFileSync,writeFileSync} from 'node:fs';
const path=process.argv[2],html=readFileSync(path,'utf8');
writeFileSync(path,html.replace('</body>',()=>'<script>'+readFileSync('android/bridge.js','utf8')+'</script></body>'));
JS
cp dist/icon512.png "$work/res/drawable-nodpi/icon.png"
"$TOOLS/aapt2" compile --dir "$work/res" -o "$work/res.zip"
manifest=android/AndroidManifest.xml
package=app.zhivinka.offline.preview
if [[ -z "${ZHIVINKA_KEYSTORE:-}" ]]; then
  # The first preview has a different ephemeral signing key. Keep it and its
  # private album installed when a family tries this offline preview.
  package=app.zhivinka.offline.preview.tales91
  sed 's/android:label="Живинка"/android:label="Живинка · Сундучок"/' "$manifest" > "$work/AndroidManifest.xml"
  manifest="$work/AndroidManifest.xml"
fi
"$TOOLS/aapt2" link -I "$PLATFORM" --manifest "$manifest" --rename-manifest-package "$package" \
  -A "$work/assets" -o "$work/base.apk" "$work/res.zip"
if [[ -n "${ECJ_JAR:-}" ]]; then
  java -jar "$ECJ_JAR" -1.8 -proc:none -encoding UTF-8 -bootclasspath "$PLATFORM:$TOOLS/core-lambda-stubs.jar" -d "$work/classes" android/src/*.java
else
  javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$PLATFORM:$TOOLS/core-lambda-stubs.jar" -d "$work/classes" android/src/*.java
fi
"$TOOLS/d8" --release --min-api 26 --lib "$PLATFORM" --output "$work/dex" "$work"/classes/app/zhivinka/offline/preview/*.class
zip -qj "$work/base.apk" "$work/dex/classes.dex"
"$TOOLS/zipalign" -f 4 "$work/base.apk" "$work/aligned.apk"
if [[ -z "${ZHIVINKA_KEYSTORE:-}" ]]; then
  # Temporary test signature, never an update key for a production release.
  ZHIVINKA_KEYSTORE="$work/test.jks"
  export ZHIVINKA_KEYPASS
  ZHIVINKA_KEYPASS=$(openssl rand -hex 24)
  keytool -genkeypair -keystore "$ZHIVINKA_KEYSTORE" -alias preview -storepass:env ZHIVINKA_KEYPASS \
    -keypass:env ZHIVINKA_KEYPASS -dname "CN=Zhivinka Offline Preview" -keyalg RSA -keysize 3072 -validity 3650
fi
apk="$OUT/Zhivinka-9.1-Android.apk"
"$TOOLS/apksigner" sign --ks "$ZHIVINKA_KEYSTORE" --ks-pass env:ZHIVINKA_KEYPASS --out "$apk" "$work/aligned.apk"
"$TOOLS/apksigner" verify --verbose "$apk"
"$TOOLS/zipalign" -c 4 "$apk"
badging=$("$TOOLS/aapt2" dump badging "$apk")
grep -Fq "package: name='$package'" <<< "$badging"
grep -Fq "launchable-activity: name='app.zhivinka.offline.preview.GameActivity'" <<< "$badging"
permissions=$("$TOOLS/aapt2" dump permissions "$apk")
echo "$permissions"
if grep -q 'android.permission.INTERNET' <<< "$permissions"; then exit 1; fi
sha256sum "$apk"
