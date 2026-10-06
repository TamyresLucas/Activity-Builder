#!/usr/bin/env bash
# Undo ds-local-install.sh: put package.json/lockfile back to the committed (published) version.
set -euo pipefail
git checkout -- package.json pnpm-lock.yaml
pnpm install >/dev/null
rm -rf node_modules/.vite
if grep -q '"file:' package.json; then echo "ERROR: package.json still has a file: dependency"; exit 1; fi
echo "RESTORED: @discuss-ds/ui $(node -p "require('@discuss-ds/ui/package.json').version") (registry). Restart the dev server."
