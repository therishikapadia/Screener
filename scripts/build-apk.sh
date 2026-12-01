#!/usr/bin/env bash
# Build a debug APK into ./Screener.apk with the UI bundled inside (talks to the API at $API_ORIGIN)
# Capacitor 8 needs JDK 21 to run Gradle; some plugins also request a JDK 17 toolchain.
# Override JDK21_HOME / JDK17_HOME if your JDKs aren't the Homebrew ones.
set -euo pipefail
cd "$(dirname "$0")/.."

JDK21_HOME="${JDK21_HOME:-/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home}"
JDK17_HOME="${JDK17_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}"

if [ ! -x "$JDK21_HOME/bin/java" ]; then
  echo "JDK 21 not found at $JDK21_HOME (brew install openjdk@21, or set JDK21_HOME)" >&2
  exit 1
fi

TOOLCHAINS="$JDK21_HOME"
[ -x "$JDK17_HOME/bin/java" ] && TOOLCHAINS="$JDK17_HOME,$JDK21_HOME"

# 1. Bundle the UI: static export of the app into ./out (API routes excluded)
API_ORIGIN="${API_ORIGIN:-https://screener-tracker.vercel.app}"
rm -rf out
BUILD_TARGET=capacitor NEXT_PUBLIC_API_ORIGIN="$API_ORIGIN" npx next build
[ -f out/index.html ] || { echo "Static export failed: out/index.html missing" >&2; exit 1; }

# 2. Copy it into the Android project and build
npx cap sync android
(
  cd android
  JAVA_HOME="$JDK21_HOME" ./gradlew assembleDebug --console=plain \
    -Porg.gradle.java.installations.paths="$TOOLCHAINS"
)
cp android/app/build/outputs/apk/debug/app-debug.apk Screener.apk
echo "✔ Built Screener.apk"
