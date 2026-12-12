# HZL AI inventory control - data layer (T1)

Simulated demo data for plant HZL_DEMO_01, material types ZSPR/ZSPN. Source: Neon neondb.public via Context Flow (read-only).

## Layout
- `public/data/` - published JSON files, `SCHEMA.md` (v5), `manifest.json`
- `scripts/` - `queries.py` (read-only SQL), `build_all.py`, `validate.py`, `refresh.sh`
- `docs/DATA_SQL.md` - exact SQL and sync ids; `docs/REPORT.md` - results
- `scoring/` - simulated test-case labels, scoring only, not served; `raw/` - downloads, git-ignored

## Commands
```
pip install -r requirements.txt
python3 scripts/build_all.py      # builds public/data from raw/
python3 scripts/validate.py       # parses files, checks row counts, totals, forbidden content
bash scripts/refresh.sh           # build + validate + keep last 3 good versions, restore on failure
docker compose run --rm data-build
```
Refresh plan: 06:00 IST daily* (not scheduled in this workspace; see manifest.json). Push, mail and HZL environment features are "Simulated - not connected".

## CI
The validation workflow is kept at `docs/ci/ci.workflow.yml.txt` because the connected GitHub token has no `workflow` scope and cannot push `.github/workflows/`. To enable it, copy it to `.github/workflows/ci.yml` with a token that has that scope.

## Tests (T1 QA)
```
pip install -r requirements-dev.txt
python3 -m pytest -q tests     # plant/type filter, reconciliation, netting + zero fill, idle bands, overstock, hygiene
```
