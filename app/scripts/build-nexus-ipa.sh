#!/bin/bash
# Build an unsigned, installable IPA for Nexus (天枢) v0.4.0 with the DSH desktop console.
# Uses the verified Xcode 26.1.1 toolchain/SDK from artifacts/ios-prep and invokes its
# swiftc directly, then assembles the .app bundle and IPA. No Apple signing is done here;
# iLoader / Xcode re-signs with the user's personal Apple ID on install.
#
# Why swiftc instead of xcodebuild: in a sandboxed/CI shell xcodebuild insists on writing
# clang's global module cache under the per-user cache dir; this script keeps every cache
# inside the workspace and only needs the Xcode SDK/toolchain.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WS="$(cd "$ROOT/../.." && pwd)"
PREP="${IOS_PREP_DIR:-$WS/artifacts/ios-prep}"
XCODE_APP="${XCODE_APP:-$PREP/xcode/Xcode.app}"
PROJECT_DIR="$ROOT/Nexus-v0.4.0-dsh"
APP_SRC="$PROJECT_DIR/App"
CORE_SRC="$PROJECT_DIR/NexusCore/Sources/NexusCore"
BUILD_DIR="$ROOT/build-app"
CACHE="$ROOT/.caches"
OPT_FLAG="${OPT_FLAG:--O}"

DEVELOPER_DIR="$XCODE_APP/Contents/Developer"
export DEVELOPER_DIR
SDK="$DEVELOPER_DIR/Platforms/iPhoneOS.platform/Developer/SDKs/iPhoneOS26.1.sdk"
if [ ! -d "$SDK" ]; then
  SDK="$(ls -d "$DEVELOPER_DIR"/Platforms/iPhoneOS.platform/Developer/SDKs/iPhoneOS*.sdk 2>/dev/null | head -1)"
fi
SWIFTC="$DEVELOPER_DIR/Toolchains/XcodeDefault.xctoolchain/usr/bin/swiftc"
if [ ! -d "$XCODE_APP" ] || [ ! -x "$SWIFTC" ] || [ -z "$SDK" ] || [ ! -d "$SDK" ]; then
  echo "Xcode toolchain/SDK not found under $XCODE_APP" >&2
  exit 1
fi

mkdir -p "$CACHE/clang" "$CACHE/swift" "$ROOT/.tmp"
export CLANG_MODULE_CACHE_PATH="$CACHE/clang"
export SWIFT_MODULE_CACHE_PATH="$CACHE/swift"
export TMPDIR="$ROOT/.tmp/"

echo "== swiftc ($OPT_FLAG) =="
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/Nexus.app"
SOURCES=("$APP_SRC/NexusApp.swift")
while IFS= read -r f; do SOURCES+=("$f"); done < <(find "$CORE_SRC" -name '*.swift' | sort)

set +e
"$SWIFTC" \
  -sdk "$SDK" \
  -target arm64-apple-ios17.0 \
  -module-name Nexus \
  -parse-as-library \
  -swift-version 5 \
  "$OPT_FLAG" \
  -module-cache-path "$CACHE/swift" \
  -Xcc -fmodules-cache-path="$CACHE/clang" \
  -framework UIKit -framework SwiftUI -framework WebKit -framework PhotosUI \
  -framework AVFoundation -framework SafariServices -framework UniformTypeIdentifiers \
  -framework Security -framework LocalAuthentication -framework Combine \
  -framework Foundation -framework CoreGraphics -framework QuartzCore \
  -o "$BUILD_DIR/Nexus.app/Nexus" \
  "${SOURCES[@]}" > "$ROOT/build.log" 2>&1
STATUS=$?
set -e
if [ $STATUS -ne 0 ]; then
  echo "swiftc failed; last 120 lines of build.log:" >&2
  tail -120 "$ROOT/build.log" >&2
  exit $STATUS
fi
grep -E "warning:" "$ROOT/build.log" | tail -30 || true

echo "== bundle Info.plist =="
python3 "$ROOT/scripts/make-info-plist.py" "$APP_SRC/Info.plist" "$BUILD_DIR/Nexus.app/Info.plist"
printf 'APPL????' > "$BUILD_DIR/Nexus.app/PkgInfo"
cp "$APP_SRC"/AppIcon60x60@*.png "$BUILD_DIR/Nexus.app/"

echo "== zip IPA =="
IPA_DIR="$ROOT/dist"
rm -rf "$IPA_DIR/Payload"
mkdir -p "$IPA_DIR/Payload"
ditto "$BUILD_DIR/Nexus.app" "$IPA_DIR/Payload/Nexus.app"
cd "$IPA_DIR"
rm -f Nexus-v0.4.0-dsh-unsigned.ipa
zip -qry Nexus-v0.4.0-dsh-unsigned.ipa Payload
shasum -a 256 Nexus-v0.4.0-dsh-unsigned.ipa | tee Nexus-v0.4.0-dsh-unsigned.ipa.sha256
ls -lh Nexus-v0.4.0-dsh-unsigned.ipa
echo "== sanity =="
/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$BUILD_DIR/Nexus.app/Info.plist"
/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$BUILD_DIR/Nexus.app/Info.plist"
/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$BUILD_DIR/Nexus.app/Info.plist"
lipo -info "$BUILD_DIR/Nexus.app/Nexus" || true
ls -lh "$BUILD_DIR/Nexus.app/Nexus"
