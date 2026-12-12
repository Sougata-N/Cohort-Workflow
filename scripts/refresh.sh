#!/usr/bin/env bash
# Rebuild public/data from raw/ (Context Flow downloads). Keeps the last 3 good versions in data_archive/ and
# restores the last good one if the build or validation fails. Raw downloads are fetched via Context Flow (see docs/DATA_SQL.md).
set -uo pipefail
cd "$(dirname "$0")/.."
mkdir -p data_archive
if python3 scripts/build_all.py && python3 scripts/validate.py; then
  ts=$(date -u +%Y%m%dT%H%M%SZ); mkdir -p "data_archive/$ts"; cp -r public/data/. "data_archive/$ts/"
  ls -1d data_archive/*/ 2>/dev/null | head -n -3 | xargs -r rm -rf
  echo "refresh ok: $ts"
else
  last=$(ls -1d data_archive/*/ 2>/dev/null | tail -1)
  if [ -n "$last" ]; then cp -r "$last". public/data/; echo "build failed - restored last good version $last"; else echo "build failed - no good version"; fi
  exit 1
fi
