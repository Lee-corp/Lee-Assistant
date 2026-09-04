#!/usr/bin/env bash
set -e

# Change directory to the directory containing this script (lee-extension)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "=================================================="
echo "📦 Lee Extension - Production CRX & Zip Generator"
echo "=================================================="

# Function to get file modification epoch timestamp (cross-platform macOS/Linux)
get_mtime() {
  local file="$1"
  if [ ! -e "$file" ]; then
    echo "0"
    return
  fi
  if stat -f "%m" "$file" >/dev/null 2>&1; then
    # BSD / macOS
    stat -f "%m" "$file"
  else
    # GNU / Linux
    stat -c "%Y" "$file"
  fi
}

# Function to get file size in bytes (cross-platform macOS/Linux)
get_size() {
  local file="$1"
  if [ ! -e "$file" ]; then
    echo "0"
    return
  fi
  if stat -f "%z" "$file" >/dev/null 2>&1; then
    # BSD / macOS
    stat -f "%z" "$file"
  else
    # GNU / Linux
    stat -c "%s" "$file"
  fi
}

# 1. Pre-flight Checks
PEM_FILE="./build/chrome-mv3-prod.pem"
ENV_FILE=".env.prod"
PROD_DIR="./build/chrome-mv3-prod"
CRX_FILE="./build/chrome-mv3-prod.crx"
LEE_CRX_FILE="./build/lee-extension.crx"
LEE_ZIP_FILE="./build/lee-extension.zip"

if [ ! -f "$ENV_FILE" ]; then
  echo "❌ Failure: Production environment file '$ENV_FILE' not found in $SCRIPT_DIR."
  exit 1
fi

if [ ! -f "$PEM_FILE" ]; then
  echo "❌ Failure: Private key file '$PEM_FILE' not found."
  echo "   CRX packaging requires the private key file to sign the production extension."
  exit 1
fi

# Record start time with 1 second buffer for timestamp comparison
START_TIME=$(($(date +%s) - 1))
echo "🕒 Execution started at timestamp: $START_TIME"

# 2. Run Production Build and Package Zip
echo ""
echo "🚀 [1/3] Building production extension (plasmo build --env=.env.prod)..."
if ! npm run build:prod; then
  echo "❌ Failure: Production build failed during 'npm run build:prod'."
  exit 1
fi

echo "📦 Packaging production zip (plasmo package --env=.env.prod)..."
if ! npm run package; then
  echo "❌ Failure: Production zip packaging failed during 'npm run package'."
  exit 1
fi

# Verify build output directory exists and was modified
if [ ! -d "$PROD_DIR" ]; then
  echo "❌ Failure: Expected build output directory '$PROD_DIR' was not found after build."
  exit 1
fi

PROD_MANIFEST="$PROD_DIR/manifest.json"
if [ ! -f "$PROD_MANIFEST" ]; then
  echo "❌ Failure: '$PROD_MANIFEST' missing in build directory after build."
  exit 1
fi

MANIFEST_MTIME=$(get_mtime "$PROD_MANIFEST")
if [ "$MANIFEST_MTIME" -lt "$START_TIME" ]; then
  echo "❌ Failure: '$PROD_MANIFEST' was not updated during the build process."
  echo "   File timestamp:    $MANIFEST_MTIME"
  echo "   Script start time: $START_TIME"
  exit 1
fi

echo "✅ Production build directory '$PROD_DIR' successfully verified."

# 3. Generate CRX using crx3
echo ""
echo "🔐 [2/3] Packaging CRX using private key '$PEM_FILE'..."
if ! npm run package:crx; then
  echo "❌ Failure: CRX packaging failed during 'npm run package:crx'."
  exit 1
fi

# Copy outputs to standard release filenames (lee-extension.crx & lee-extension.zip)
cp "$CRX_FILE" "$LEE_CRX_FILE"
if [ -f "./build/chrome-mv3-prod.zip" ]; then
  cp "./build/chrome-mv3-prod.zip" "$LEE_ZIP_FILE"
fi

# 4. Verify generated CRX and Zip files
echo ""
echo "🔍 [3/3] Verifying generated CRX and Zip files..."

for file in "$CRX_FILE" "$LEE_CRX_FILE" "$LEE_ZIP_FILE"; do
  if [ ! -f "$file" ]; then
    echo "❌ Failure: Expected output file '$file' does not exist."
    exit 1
  fi

  SIZE=$(get_size "$file")
  if [ "$SIZE" -eq 0 ]; then
    echo "❌ Failure: Generated file '$file' is empty (0 bytes)."
    exit 1
  fi

  MTIME=$(get_mtime "$file")
  if [ "$MTIME" -lt "$START_TIME" ]; then
    echo "❌ Failure: Generated file '$file' was not updated by this script run."
    echo "   File timestamp:    $MTIME"
    echo "   Script start time: $START_TIME"
    exit 1
  fi
done

# Format human-readable size for release files
CRX_SIZE=$(get_size "$LEE_CRX_FILE")
ZIP_SIZE=$(get_size "$LEE_ZIP_FILE")
HUMAN_CRX_SIZE=$(awk "BEGIN {printf \"%.2f MB\", $CRX_SIZE / 1048576}")
HUMAN_ZIP_SIZE=$(awk "BEGIN {printf \"%.2f MB\", $ZIP_SIZE / 1048576}")
CRX_MTIME=$(get_mtime "$LEE_CRX_FILE")
MOD_TIME_STR=$(date -r "$CRX_MTIME" "+%Y-%m-%d %H:%M:%S" 2>/dev/null || date -d "@$CRX_MTIME" "+%Y-%m-%d %H:%M:%S" 2>/dev/null || echo "$CRX_MTIME")

echo ""
echo "=================================================="
echo "🎉 SUCCESS: Production CRX & Zip generated!"
echo "=================================================="
echo "📁 CRX file: $LEE_CRX_FILE ($HUMAN_CRX_SIZE)"
echo "📁 Zip file: $LEE_ZIP_FILE ($HUMAN_ZIP_SIZE)"
echo "🕒 Updated at: $MOD_TIME_STR"
echo "=================================================="

exit 0
