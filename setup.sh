#!/usr/bin/env bash
set -eo pipefail
cd -- "$(dirname -- "$0")"
source ./env.sh >/dev/null
exec python3 -IB scripts/cli/local_dev.py setup "$@"
