#!/bin/sh
# Build the Chrome Web Store upload: only the files the extension needs.
set -e
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./manifest.json').version")
mkdir -p dist
OUT="dist/bulk-delete-for-chatgpt-$VERSION.zip"
rm -f "$OUT"
zip -qr "$OUT" manifest.json background.js cleaner.js icons -x '.*'
echo "$OUT"
unzip -l "$OUT"
