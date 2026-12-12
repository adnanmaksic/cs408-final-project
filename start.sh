#!/usr/bin/env bash
# Installs everything and starts the app
# Usage: ./start.sh (or PORT=8080 ./start.sh)
set -euo pipefail

cd "$(dirname "$0")"

REQUIRED_NODE_MAJOR=20
PORT="${PORT:-3000}"

fail() { echo "ERROR: $*" >&2; exit 1; }

# Check for node and npm
echo "==> Checking required tools"
command -v node >/dev/null 2>&1 || fail "Node.js is not installed. Install Node.js ${REQUIRED_NODE_MAJOR}+ from https://nodejs.org/ and run ./start.sh again."
command -v npm  >/dev/null 2>&1 || fail "npm is not installed. It ships with Node.js: https://nodejs.org/"

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$NODE_MAJOR" -lt "$REQUIRED_NODE_MAJOR" ]; then
    fail "Node.js ${REQUIRED_NODE_MAJOR}+ is required, but found $(node -v). Please upgrade: https://nodejs.org/"
fi
echo "    node $(node -v), npm $(npm -v)"

# Install packages
echo "==> Installing dependencies"
if [ -f package-lock.json ]; then
    npm ci --no-fund --no-audit
else
    npm install --no-fund --no-audit
fi

# Make the database and the demo account (skipped if already done)
echo "==> Preparing database"
[ -f views/layout.pug ] || fail "views/layout.pug is missing - is this a complete clone of the repository?"
mkdir -p data
npm run --silent db:migrate
npm run --silent db:seed

# Start the app
echo "==> Starting app"
echo
echo "    Open http://localhost:${PORT}/ in your browser (Ctrl+C to stop)"
echo "    Demo login: demo@gradetracker.test / demo-password"
echo
export PORT
exec node server.js
