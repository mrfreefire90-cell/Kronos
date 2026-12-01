#!/usr/bin/env bash
# Install dependencies, prepare env, run checks. Usage: ./scripts/install.sh [--with-video]
set -euo pipefail
cd "$(dirname "$0")/.."

node -e 'const [a]=process.versions.node.split(".").map(Number); if (a < 20) { console.error("Node >= 20.9 required"); process.exit(1) }'
npm ci
if [ ! -f .env.local ] && [ ! -f .env ]; then
  cp .env.example .env.local
  echo "Created .env.local from .env.example (APP_MODE=demo)."
fi
if [ "${1:-}" = "--with-video" ]; then
  (cd remotion && npm install)
fi
npm run typecheck
npm test
echo
echo "Done. Start the app with:  npm run dev   ->  http://localhost:3000"
