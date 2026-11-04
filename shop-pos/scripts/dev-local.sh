#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if ! command -v node >/dev/null 2>&1; then
  shop_node_dir="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin"
  if [[ ! -x "$shop_node_dir/node" ]]; then
    echo 'Install Node.js 22+ and run npm ci before starting this app.' >&2
    exit 1
  fi
  export PATH="$shop_node_dir:$PATH"
fi
if [[ ! -d node_modules/next ]]; then
  echo 'Dependencies are missing. Run npm ci with Node.js 22+ first.' >&2
  exit 1
fi
exec node scripts/dev-emulators.mjs
