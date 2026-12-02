#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

export PORT="${PORT:-18080}"
export HOST="${HOST:-127.0.0.1}"

mkdir -p "$APP_DIR/logs"
cd "$APP_DIR"

echo "Starting Public Transport Companion on ${HOST}:${PORT}..."
exec node src/server.js
