#!/bin/bash
set -euo pipefail

if [[ $# -ne 2 || "$(uname -s)" != Darwin ]]; then
  echo "用法（macOS）：bash scripts/package-macos-dmg.sh <便携包目录> <输出.dmg>" >&2
  exit 1
fi

source_dir="$(cd "$1" && pwd -P)"
output="$2"
if [[ "$output" != *.dmg || -e "$output" || -L "$output" ]]; then
  echo "请指定尚不存在的 .dmg 输出文件" >&2
  exit 1
fi
for entry in furnish-desktop.json projects .local node_modules; do
  if [[ -e "$source_dir/$entry" || -L "$source_dir/$entry" ]]; then
    echo "便携包含本机配置或项目数据：$entry" >&2
    exit 1
  fi
done
test -f "$source_dir/index.html"
test -f "$source_dir/scripts/serve.cjs"
/usr/bin/codesign --verify --deep --strict "$source_dir/Furnish.app"
/usr/bin/lipo -verify_arch arm64 "$source_dir/Furnish.app/Contents/MacOS/Electron"

mkdir -p "$(dirname "$output")"
output_dir="$(cd "$(dirname "$output")" && pwd -P)"
if [[ "$output_dir/" == "$source_dir/"* ]]; then
  echo "请将 DMG 输出到便携包目录之外" >&2
  exit 1
fi
staging="$(mktemp -d "$output_dir/.furnish-dmg.XXXXXX")"
trap 'rm -rf -- "$staging"' EXIT
/usr/bin/ditto "$source_dir" "$staging/contents.noindex/Furnish-macos-arm64"
hdiutil create -quiet -volname Furnish -srcfolder "$staging/contents.noindex" \
  -fs HFS+ -format UDZO -ov "$staging/Furnish.dmg"
hdiutil verify "$staging/Furnish.dmg"
# Publish the verified image atomically without overwriting a concurrent build.
ln "$staging/Furnish.dmg" "$output"
echo "DMG ready: $output"
