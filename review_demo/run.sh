#!/usr/bin/env bash
set -euo pipefail
demo_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
mode="${1:-offline}"
port="${2:-8765}"
case "$mode" in offline|online|custom) ;; *) echo "Usage: bash review_demo/run.sh [offline|online|custom] [port]" >&2; exit 2;; esac
venv="$demo_dir/.local/venv"
if [[ ! -x "$venv/bin/python" ]]; then
  python3 -m venv "$venv"
fi
if [[ ! -f "$venv/m29-requirements-installed" ]]; then
  "$venv/bin/python" -m pip install -r "$demo_dir/requirements.txt"
  touch "$venv/m29-requirements-installed"
fi
if [[ "$mode" != offline ]]; then
  if [[ "$mode" == online ]]; then M29_CVAT_URL=https://app.cvat.ai
  else read -r -p 'CVAT base URL: ' M29_CVAT_URL
  fi
  read -r -p 'CVAT Organization slug: ' M29_CVAT_ORG
  read -r -p 'Three CVAT usernames separated by commas: ' M29_CVAT_USERS
  read -r -s -p 'CVAT Personal Access Token: ' M29_CVAT_TOKEN
  printf '\n'
  export M29_CVAT_URL M29_CVAT_ORG M29_CVAT_USERS M29_CVAT_TOKEN
fi
cd -- "$demo_dir/.."
echo "Open in your browser: http://127.0.0.1:$port/"
exec "$venv/bin/python" -B -m review_demo.app --port "$port"
