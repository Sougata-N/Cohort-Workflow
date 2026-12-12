# Operations - HZL AI inventory control dashboard

Everything not built is marked **planned**. The dashboard is a static site: it reads `public/data/*.json` in the browser. It has no server, no database connection and no login.

## HZL deployment (planned)
1. Build: `npm ci && npm run build` produces `dist/` (assets and `data/` are relative, `base: './'`), so the folder can be hosted under any path.
2. Host `dist/` on any static host inside the HZL network (planned). No password, login or access control is built, as briefed: put it behind the HZL network or a reverse proxy if access must be limited. Anyone with the URL sees everything.
3. Data: replace `dist/data/` on each refresh (see below). The app needs no rebuild for new data.

## Integration plan (planned, 1 month)
| Week | Step |
|---|---|
| 1 | Read-only Neon connection through Context Flow in the HZL environment; confirm plant HZL_DEMO_01 and ZSPR / ZSPN scope and the data dictionary |
| 2 | Run the refresh scripts against HZL data; reconcile totals with the checks in `manifest.json` (value, row counts, plan variance) |
| 3 | Connect mail and push providers for the role recipients on the Notifications screen; connect the requisition system for the workflow |
| 4 | Parallel run, confirm assumptions marked * (refresh time, safety stock z, idle thresholds, milestone dates), sign off |
Until then the PR workflow, mail, push and HZL environment are **Simulated - not connected**. The workflow state lives in each browser's local storage and is lost if the browser data is cleared.

## Refresh and recovery
- Schedule: 06:00 IST daily* is an assumption. **No scheduler is connected, so nothing runs by itself.** The manifest says so (`refresh.scheduling`) and every screen shows the last refresh and the next planned one.
- Manual refresh: `scripts/refresh.sh` (needs Context Flow access to Neon, `raw/` downloads) rebuilds `public/data/`, rewrites `manifest.json` last and next refresh, then `python3 scripts/validate.py` must pass (30 files, 0 errors) before publishing.
- Recovery: data files are versioned in git. If a refresh breaks the app (a screen shows "Could not load data" naming the file), restore the previous `public/data/` from git (`git checkout <commit> -- public/data`) and redeploy. A screen that fails does not stop the others.
- Checks after every refresh: row counts and value totals in `manifest.json` checks equal their recomputed values; as-of date moves forward; `npm test` passes (reads the same files).

## Maintenance
- Dependencies: `npm audit` monthly; pinned by `package-lock.json`.
- Design: all colours, sizes, spacing in `src/styles/tokens.css`; change there, not in components (see `docs/DESIGN.md`).
- Rules in `src/data/*.ts` (reorder quantity, NOM slabs, SMI bands, duplicates, projections) each have unit tests in `src/data/data.test.ts`. Change a rule and its test together.
- Open defects in the T2 data (band coverage 72.5% out of sample, negative holdout values, undefined correction on a zero forecast) are listed in `docs/T2_QA.md`; fix them in the data ticket, not in the app.

## GitHub Pages deploy and redeploy
Status: **workflow not installed**. The connected GitHub token lacks the `workflow` scope, so GitHub refused every push of `.github/workflows/pages.yml`. The ready file is `docs/deploy/pages.yml.template` (build and test on push to `feature/s-4-t4-dashboard`, then deploy the `dist/` artifact).
To enable (once, by a repository admin):
1. Copy `docs/deploy/pages.yml.template` to `.github/workflows/pages.yml` and push from an account whose token has the `workflow` scope (or add it in the GitHub web editor).
2. Repository Settings > Pages > Source: **GitHub Actions**.
3. Push to `feature/s-4-t4-dashboard` or run the workflow manually; it runs `npm ci`, `npm test`, `npm run build`, copies `index.html` to `404.html`, uploads `dist/` and deploys.
4. The site is served at `https://sougata-n.github.io/Cohort-Workflow/`. Routing is hash-based (`#/visibility?type=ZSPR`), so deep links work with no server rewrite; assets and `data/` paths are relative, so the project sub-path works.
Redeploy: push to the branch, or Actions > Deploy dashboard to GitHub Pages > Run workflow. Roll back by reverting the commit and pushing. Note Pages sites are public by default on public repositories: the data is simulated, but check before publishing HZL data.

## Limits of the simulated server features
- Requisition workflow, notifications and the "Send test" button never leave the browser; there is no audit trail beyond the browser's local storage.
- Print uses the browser's Print dialog (Save as PDF); there is no server-side PDF.
- No user identity: the "acting as" role is a selector, not a login.

### Deploy attempt log (12 Dec 2026)
Pages URL: **https://sougata-n.github.io/Cohort-Workflow/** (live; run https://github.com/Sougata-N/Cohort-Workflow/actions/runs/48975303534, success). Earlier note, superseded: none live. Deploy branch: `feature/s-4-t4-dashboard`. Workflow run status: **no run exists** (workflow not installed).
Three routes to add `.github/workflows/pages.yml` were tried and all refused: the repository push (remote rejected: an OAuth App cannot create or update a workflow without the `workflow` scope), the GitHub contents API (404 for this token) and the Context Flow GitHub commit action (not connected to GitHub). The expected URL https://sougata-n.github.io/Cohort-Workflow/ returned 404, so it is unverified. Unblock: add the `workflow` scope to the token, or paste `docs/deploy/pages.yml.template` into `.github/workflows/pages.yml` in the GitHub web editor and set Settings > Pages > Source to GitHub Actions.


### Branch-based Pages deploy (in use)
1. Settings > Pages > Source: Deploy from a branch, `feature/s-4-t4-dashboard`, folder `/docs` (set through the API).
2. Environment `github-pages` allows branches `main` and `feature/s-4-t4-dashboard`.
3. Redeploy: `./scripts/publish_pages.sh`, commit `docs/index.html docs/404.html docs/assets docs/data`, push. GitHub's `pages build and deployment` run publishes it.
4. The Actions-based workflow stays planned: it needs a token with the `workflow` scope.
