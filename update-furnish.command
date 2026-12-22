#!/bin/bash
set -e
cd -- "$(dirname -- "$0")"
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v npm >/dev/null 2>&1; then
  echo '请安装 Node.js 24.9+，或在已配置 Node 的终端运行 npm run desktop:update。'
  exit 1
fi
exec npm run desktop:update
