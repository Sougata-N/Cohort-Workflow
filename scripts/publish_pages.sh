#!/usr/bin/env bash
# Build the dashboard and copy it into docs/ so GitHub Pages (source: branch feature/s-4-t4-dashboard, /docs) serves it.
set -euo pipefail
npm run build
rm -rf docs/assets docs/data docs/index.html docs/404.html
cp -r dist/assets dist/data dist/index.html docs/
cp dist/index.html docs/404.html
touch docs/.nojekyll
