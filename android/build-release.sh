#!/usr/bin/env bash
set -euo pipefail

ROOT="/home/antigravity/mizan-pro-apk"
ANDROID_DIR="$ROOT/android"
WEB_DIR="$ROOT/web"
BUILD_DIR="$ANDROID_DIR/build"
SDK="/opt/android-sdk"
BT="$SDK/build-tools/35.0.0"
PLATFORM="$SDK/platforms/android-36/android.jar"
OUT_APK="/home/antigravity/MizanPro-v1.0.0.apk"
KEYSTORE="$ANDROID_DIR/mizan-release.jks"
KEY_ALIAS="mizan"
STORE_PASS="${MIZAN_STORE_PASS:?Set MIZAN_STORE_PASS env var}"

echo "=== 1. Generating signing keystore (if missing) ==="
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass "$STORE_PASS" \
    -keypass "$STORE_PASS" \
    -dname "CN=Mizan Pro, OU=Accounting, O=Mizan Pro, L=Sanaa, C=YE"
fi

echo "=== 2. Preparing clean build directories ==="
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/compiled_res" "$BUILD_DIR/gen" "$BUILD_DIR/classes" "$BUILD_DIR/dex" \
         "$BUILD_DIR/apk_stage/assets/www"

echo "=== 3. Compiling Android resources with aapt2 ==="
"$BT/aapt2" compile --dir "$ANDROID_DIR/res" -o "$BUILD_DIR/compiled_res/res.zip"

echo "=== 4. Linking binary APK resources (API 36) ==="
"$BT/aapt2" link \
  -o "$BUILD_DIR/unsigned.apk" \
  -I "$PLATFORM" \
  --manifest "$ANDROID_DIR/AndroidManifest.xml" \
  --java "$BUILD_DIR/gen" \
  --auto-add-overlay \
  "$BUILD_DIR/compiled_res/res.zip"

echo "=== 5. Compiling Java 8 sources against Android 16 (API 36) ==="
javac -source 8 -target 8 -encoding UTF-8 \
  -bootclasspath "$PLATFORM" \
  -classpath "$PLATFORM" \
  -d "$BUILD_DIR/classes" \
  "$BUILD_DIR/gen/com/mizan/accounting/R.java" \
  "$ANDROID_DIR/src/com/mizan/accounting/MainActivity.java"

echo "=== 6. Converting bytecode to DEX with d8 ==="
"$BT/d8" --lib "$PLATFORM" --min-api 24 --output "$BUILD_DIR/dex" \
  $(find "$BUILD_DIR/classes" -name "*.class")

echo "=== 7. Packaging WebView assets ==="
cp -r "$WEB_DIR"/* "$BUILD_DIR/apk_stage/assets/www/"
cp "$BUILD_DIR/unsigned.apk" "$BUILD_DIR/working.apk"
(cd "$BUILD_DIR/dex" && zip -q -u "$BUILD_DIR/working.apk" classes.dex)
(cd "$BUILD_DIR/apk_stage" && zip -q -r -u "$BUILD_DIR/working.apk" assets)

echo "=== 8. Aligning & Signing APK (v1+v2+v3) ==="
"$BT/zipalign" -f -p 4 "$BUILD_DIR/working.apk" "$BUILD_DIR/aligned.apk"
"$BT/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$STORE_PASS" \
  --key-pass "pass:$STORE_PASS" \
  --min-sdk-version 24 \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --out "$OUT_APK" \
  "$BUILD_DIR/aligned.apk"

echo "=== 9. Verifying APK ==="
"$BT/apksigner" verify --verbose "$OUT_APK" | sed -n '1,14p'
"$BT/zipalign" -c 4 "$OUT_APK" && echo "zipalign OK"
"$BT/aapt2" dump badging "$OUT_APK" | sed -n '1,16p'
ls -lh "$OUT_APK"
sha256sum "$OUT_APK"
