# Bus Beacon — Test Results

Execution date: 13 December 2026. Tests were run against the supplied archive after the frontend integration changes.

## Passed

| Command / check | Result | Notes |
|---|---|---|
| `python scripts/validate_route_catalog.py` | PASS | 107 WBTC entries, 55 stops, canonical ordering, endpoint overlaps, slash flags and Route 33 conflict verified |
| `python scripts/audit_catalog_data.py` | PASS | Recalculated counts and wrote `data/validation_report.json` |
| `python -m compileall -q backend` | PASS | Backend Python files compile |
| `python -m unittest discover -s tests -v` (from `backend/`) | PASS | 5 API regression tests passed |
| `tsc -p tsconfig.app.json --noEmit` | PASS | Available global TypeScript 5.8.3; all frontend app files type-check |
| `tsc -p tsconfig.node.json --noEmit` | PASS | Available global TypeScript 5.8.3; Vite config type-check |

## API endpoint checks

FastAPI TestClient returned HTTP 200 for:

- `GET /api/health`
- `GET /api/stops`
- `GET /api/routes`
- `GET /api/catalog/wbtc`
- `GET /api/catalog/private`
- `GET /api/catalog/stop-review`
- `GET /api/catalog/route-stop-sequences`

Regression tests confirmed 55 stops, 12 existing active routes, 107 WBTC entries, an empty private catalog, 679 stop labels, 1,680 occurrences, 1,466 canonical sequence entries and the Route 33 direction conflict.

## Blocked / not passed

| Command / check | Result | Actual reason |
|---|---|---|
| `npm run build` | BLOCKED | Included TypeScript 7 platform launcher references a missing `@typescript/typescript-linux-x64` executable in this Linux runtime |
| `node node_modules/vite/bin/vite.js build` | BLOCKED | Included Rolldown package lacks its Linux native binding |
| `npm run lint` | BLOCKED | Included Oxlint package lacks its Linux native binding |
| Browser interaction / visual QA | NOT RUN | No browser automation session available |
| Full production deployment check | NOT RUN | No deployment credentials or remote environment access supplied |

The archive contains a platform-specific `node_modules` tree that is not executable in this Linux runtime. An `npm ci` attempt did not complete within the execution window. The production build is therefore **not claimed as successful**. On the Windows development machine, run `npm ci`, `npm run build`, and `npm run lint`.

## Reproduction commands

From the repository root:

```powershell
py scripts/validate_route_catalog.py
py scripts/audit_catalog_data.py
py -m compileall -q backend
```

Backend API regression tests:

```powershell
cd backend
py -m unittest discover -s tests -v
cd ..
```

Frontend:

```powershell
npm ci
npm run build
npm run lint
```
