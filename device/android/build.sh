#!/bin/bash
# Builds the Siqa Home tablet app (the native shell). Used by .github/workflows/device-apk.yml.
# Needs: aapt, dalvik-exchange, zipalign, apksigner and android-sdk-platform-23 (apt packages),
# plus the screens copied to assets/index.html (node device/web/build.mjs device/android/assets).
#   KEYSTORE=... KEYSTORE_PASS=... VERSION_CODE=8 VERSION_NAME=1.8 ./build.sh
set -eo pipefail
cd "$(dirname "$0")"
SDK=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
: "${KEYSTORE:?set KEYSTORE}" "${KEYSTORE_PASS:?set KEYSTORE_PASS}" "${VERSION_CODE:?set VERSION_CODE}"
VERSION_NAME=${VERSION_NAME:-1.$VERSION_CODE}
[ -f assets/index.html ] || { echo "assets/index.html missing (run device/web/build.mjs)"; exit 1; }
rm -rf build && mkdir -p build/gen build/obj
sed -e "s/android:versionCode=\"[0-9]*\"/android:versionCode=\"$VERSION_CODE\"/" -e "s/android:versionName=\"[^\"]*\"/android:versionName=\"$VERSION_NAME\"/" AndroidManifest.xml > build/AndroidManifest.xml
aapt package -f -m -J build/gen -M build/AndroidManifest.xml -S res -A assets -I "$SDK" -F build/app.unaligned.apk
javac -nowarn --release 8 -classpath "$SDK" -d build/obj $(find src build/gen -name '*.java') 2>&1 | grep -v -E "JAVA_TOOL_OPTIONS|_JAVA_OPTIONS|warning: \[options\]|^[0-9]+ warnings?$" || true
dalvik-exchange --dex --output=build/classes.dex build/obj
(cd build && aapt add app.unaligned.apk classes.dex >/dev/null)
zipalign -f -p 4 build/app.unaligned.apk build/app.aligned.apk
apksigner sign --ks "$KEYSTORE" --ks-pass "pass:$KEYSTORE_PASS" --key-pass "pass:$KEYSTORE_PASS" --out build/SiqaHome.apk build/app.aligned.apk
apksigner verify build/SiqaHome.apk
aapt dump badging build/SiqaHome.apk | grep -E "^package"
ls -la build/SiqaHome.apk
