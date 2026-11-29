# SmartPortX — Review-3 Testing and Validation

**Date:** 2026-11-29  
**Purpose:** Dated verification record for the Review-3 change set.  
**Safety:** Maven tests used isolated `smartportx-audit-db-20261128`; no live/demo database test mutation was performed. No credential, token, private key, or raw untrusted payload is printed.  
**Classification:** FACT = recorded command output/artifact; INFERENCE = reasoned from evidence; ASSUMPTION = explicitly flagged premise.

---

## 1. Verification summary

| Layer | Command / method | Result | Evidence |
|---|---|---|---|
| Backend full reactor | `docker run --rm --network smartportx-network -e TEST_DB_HOST=smartportx-audit-db-20261128 -v 'D:\D Storage\Smartport-X:/workspace' -w /workspace maven:3.9.16-eclipse-temurin-25 mvn -B -ntp verify` | See §3 | R3E-08 |
| Frontend install | `npm.cmd ci` | Succeeded; 0 vulnerabilities; non-blocking esbuild install-script warning | R3E-03 |
| Frontend lint | `npm.cmd run lint` | 0 warnings / 0 errors on 65 files | R3E-03 |
| Frontend unit/component tests | `npm.cmd test` | 15 test files / 93 tests passed | R3E-03, R3E-05 |
| Frontend production build | `npm.cmd run build` | Succeeded; 141 modules transformed | R3E-03 |
| Browser E2E | `powershell -File scripts\run-review2-e2e.ps1` | `35 passed`; ledger 40 `PASS`, 0 `FAIL`, 0 `BLOCKED` | R3E-04 |
| CRUD/API/DB probe | `powershell -File scripts\review2-crud-probe.ps1` | 36 probes; 26×200, 1×401, 6×403, 2×400, 1×422; 16 table counts | R3E-06 |
| Live health | HTTP probes to 12 local targets | 12/12 returned 200 | R3E-07 |
| Messaging topology | `rabbitmqctl` via running container | 6 custom exchanges; 75 queues (25 primary + 50 retry/DLQ) | R3E-07 |

---

## 2. Frontend verification detail

**FACT (R3E-03):** The frontend verification was run after the three Review-3 features and their tests were added.

- `npm.cmd ci`: dependencies installed; npm reported 0 vulnerabilities and a non-blocking esbuild install-script warning.
- `npm.cmd run lint`: 0 warnings and 0 errors across 65 files.
- `npm.cmd test`: 15 test files and 93 tests passed.
- `npm.cmd run build`: TypeScript build and Vite production build succeeded with 141 modules transformed.

**FACT (R3E-05):** Feature-specific unit coverage includes backend-compatible vessel enum fixtures and quota payload builder tests that assert a trimmed reason and no client-supplied `adjustedBy`.

---

## 3. Backend full verification

**FACT:** Final full backend verification completed successfully after the Review-3 change set. Log: `%TEMP%\opencode\review3-backend-verify-final2.log`.

| Module | Result | Time |
|---|---|---:|
| `smartportx` (parent) | SUCCESS | 0.001 s |
| `smartportx-common` | SUCCESS | 40.866 s |
| `smartportx-eureka` | SUCCESS | 36.163 s |
| `smartportx-gateway` | SUCCESS | 32.559 s |
| `smartportx-identity` | SUCCESS | 43.009 s |
| `smartportx-container` | SUCCESS | 31.453 s |
| `smartportx-yard` | SUCCESS | 33.987 s |
| `smartportx-gate` | SUCCESS | 36.510 s |
| `smartportx-vessel` | SUCCESS | 29.280 s |
| `smartportx-integration` | SUCCESS | 27.475 s |
| `smartportx-notification` | SUCCESS | 35.831 s |

**FACT:** Reactor result: **11/11 SUCCESS**, **BUILD SUCCESS**, **Total time 05:51 min**, **Finished at 2026-11-28T22:22:37Z**. Module test totals were 35 + 5 + 29 + 36 + 51 + 38 + 66 + 23 + 32 + 81 = **396 tests**, all with 0 failures, 0 errors, and 0 skips.

**FACT:** An earlier attempt was stopped by the shell timeout at 900 seconds while `smartportx-integration` tests were starting; it produced no build conclusion and was not used as final evidence. The rerun above completed with exit code 0.

---

## 4. Browser E2E detail

**FACT (R3E-04):** Final run completed with `35 passed (42.2s)` and exit code 0.

The ledger at `%TEMP%\smartportx-review2-e2e\browser-results.json` recorded:

- 40 rows, all `PASS`; 0 `FAIL`; 0 `BLOCKED`.
- `Route /vessels/new → render + data + console/network`: `PASS`, heading `Register vessel`, 0 console errors, 0 failed requests, 0 HTTP errors.
- `Route /admin/quotas → render + data + console/network`: `PASS`, heading `Gate quotas`, 0 console errors, 0 failed requests, 0 HTTP errors.
- Dynamic container detail route: `PASS`, including movement-history assertion.
- Viewer role denial: `PASS`, redirected from `/admin/users` and `/vessels/new` to `/forbidden`.
- Gate modal journey: `PASS` after fixing the nonexistent `Confirm` action.
- Invalid ISO 6346 container: `PASS`, HTTP 400, total before 74 / after 74.
- Concurrent duplicate create: `PASS`, statuses `[400,400]`.

**FACT:** Non-fatal Vite websocket proxy `ECONNABORTED`/`ECONNRESET` messages appeared in the output but did not fail any test.

**FACT:** One exploratory rapid repeat hit the gateway rate limiter (`429`) in the invalid-container journey and was not used as final evidence. A later final rerun succeeded; the repeatability limitation is disclosed in `REVIEW3-NEW-FEATURES-REPORT.md §6`.

---

## 5. CRUD / API / DB detail

**FACT (R3E-06):** `scripts/review2-crud-probe.ps1` generated `%TEMP%\opencode\review2-crud\crud-probe.json` at `2026-11-28T20:52:44.0653732Z` with 36 probes.

| Status | Count | Meaning in this probe |
|---|---:|---|
| 200 | 26 | Expected reads and validations. |
| 401 | 1 | Missing/invalid authentication denied. |
| 403 | 6 | Viewer/low-privilege writes denied. |
| 400 | 2 | Invalid IMO and invalid ISO 6346 container rejected. |
| 422 | 1 | Negative quota cap rejected. |

**FACT:** Review-3-specific rows:

| Domain | Operation | Status | Note |
|---|---|---:|---|
| containers | read movement history | 200 | Detail-page history endpoint. |
| gate | read quotas | 200 | Explicit UTC date; avoids stale backend default. |
| gate | invalid quota cap rejected | 422 | Negative `newMaxAppointments`; no mutation. |
| authorization | viewer cannot adjust quotas | 403 | Service-side ADMIN check. |
| vessels | invalid IMO rejected | 400 | No record created. |

**FACT:** The probe recorded row counts for 16 application tables. It issued no DELETE, TRUNCATE, overwrite, or valid persistent create.

---

## 6. Live stack and messaging detail

**FACT (R3E-07):** All 12 local HTTP targets returned 200: gateway, dashboard, identity, yard, gate, container, vessel, integration, notification, Grafana, Prometheus, and Jaeger.

**FACT:** `docker ps` showed 15 running `smartportx-*` containers plus the isolated `smartportx-audit-db-20261128` database. Two unrelated transient containers were also present during one observation and are not treated as SmartPortX evidence.

**FACT:** RabbitMQ reported 6 custom `smartportx.*` exchanges and 75 service queues: 25 primary and 50 retry/DLQ queues.

---

## 7. Coverage and validation limits

**FACT:** No JaCoCo or equivalent coverage report was generated; no 80%-plus coverage claim is made.

**FACT:** Positive live vessel creation and positive live quota adjustment were not performed to avoid persistent demo-data changes; those paths are covered by backend integration tests and frontend payload/unit tests.

**SOURCE-DERIVED:** The backend filtered movement `totalCount` is computed from an unfiltered specification. The Review-3 UI requests the latest 50 without exposing filtered page counts, so this residual does not affect the rendered feature.

**ASSUMPTION:** The user-supplied five criteria are the authoritative review rubric; no additional hidden rubric was available.

**DESIGN PROPOSAL:** Add a rate-limit-aware E2E mode, a coverage report, and an explicitly authorized positive-create/positive-adjust E2E with cleanup before claiming stronger validation.

---

## 8. Verification conclusion

**INFERENCE:** The Review-3 change set is verified for local demo use: backend build/tests, frontend static checks, 93 unit/component tests, 35 browser tests, 36 non-destructive API probes, 12 health checks, and RabbitMQ topology all have recorded evidence. It is not verified for cloud deployment, 80% coverage, MQTT protocol ingestion, or a clean pushed GitHub baseline.

---

*End of Review-3 testing and validation record.*
