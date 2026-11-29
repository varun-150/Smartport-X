# SmartPortX — Review-2 Evidence Ledger

**Date:** 2026-11-29  
**Purpose:** Dated, repeatable evidence for `REVIEW2-AUDIT.md`, `REVIEW2-FIXES.md`, and `REVIEW2-CRUD-MATRIX.md`.  
**Credential handling:** Demo credentials were read from CI configuration/environment into process memory only. No password, access token, refresh token, private key, or `.env` content is printed in this ledger or in the repository evidence files.  
**Classification:** FACT = recorded command output/artifact; INFERENCE = reasoned from recorded artifacts; ASSUMPTION = explicitly flagged unverified premise.

---

## 1. Evidence index

| ID | Evidence | Result | Classification |
|---|---|---|---|
| R2E-01 | Preserved worktree scope | Dirty worktree with pre-existing tracked/untracked work preserved; no commit, push, merge, volume deletion, or data deletion. | FACT |
| R2E-02 | Live stack health | 12/12 probed HTTP targets returned 200; 15 SmartPortX Compose containers + isolated audit DB were running. | FACT |
| R2E-03 | Full backend verification | `Full reactor `mvn -B -ntp verify`: 11/11 modules `SUCCESS`, `BUILD SUCCESS`, total time `08:37 min`, finished `2026-11-28T19:57:18Z`.` | FACT |
| R2E-04 | Targeted backend regression | Identity/gate/vessel/integration reactor tests passed after RBAC/status repairs; a second targeted pass passed after GateQueueQuota status assertions were corrected. | FACT |
| R2E-05 | Frontend lint/unit/build | `npm.cmd ci` 197 packages / 0 vulnerabilities; lint 0 warnings/0 errors on 62 files; 14 test files / 91 tests passed; build succeeded with 139 modules. | FACT |
| R2E-06 | Browser E2E | Playwright 33/33 passed; custom ledger 37 PASS + 1 BLOCKED; screenshots and JSON stored outside the repo. | FACT |
| R2E-07 | CRUD/API probe | 32 gateway probes returned all expected statuses; 16 DB table counts recorded. | FACT |
| R2E-08 | Additive demo seed | `scripts/seed-demo-data.sql` applied through `scripts/seed-demo-data.ps1`; fixed UUIDs and `ON CONFLICT DO NOTHING`; no destructive SQL. | FACT |
| R2E-09 | CI configuration | Backend CI test step pins `TEST_DB_HOST: localhost` and supplies `TEST_DB_PASSWORD` from secret/fallback; dashboard CI runs lint, unit, build, and Playwright. | FACT |
| R2E-10 | RabbitMQ topology | 6 custom exchanges; 75 queues = 25 primary + 50 retry/DLQ. | FACT |
| R2E-11 | Documentation corrections | Service count corrected to 7 domain services; table count corrected to 31; seeder branding corrected to SmartPortX. | FACT |
| R2E-12 | Runtime limitations | Performance/load, TLS/mTLS, at-rest encryption, tamper-evident audit store, coverage percentage, OpenAPI artifact, and several CRUD mutations were not verified in this local pass. | FACT / INFERENCE |

---

## 2. R2E-02 — Live stack health

**Command (PowerShell, 2026-11-29):**

```powershell
$targets=[ordered]@{gateway='http://localhost:8080/actuator/health';dashboard='http://localhost:3100/';identity='http://localhost:8081/actuator/health';yard='http://localhost:8082/actuator/health';gate='http://localhost:8083/actuator/health';container='http://localhost:8084/actuator/health';vessel='http://localhost:8085/actuator/health';integration='http://localhost:8086/actuator/health';notification='http://localhost:8087/actuator/health';grafana='http://localhost:3001/';prometheus='http://localhost:9090/-/healthy';jaeger='http://localhost:16686/'}
foreach($k in $targets.Keys){ try { $r=Invoke-WebRequest -UseBasicParsing -Uri $targets[$k] -TimeoutSec 10; Write-Output ($k+'='+[int]$r.StatusCode) } catch { if($_.Exception.Response){ Write-Output ($k+'='+[int]$_.Exception.Response.StatusCode) } else { Write-Output ($k+'=0') } } }
```

**Result (FACT):** `gateway=200`, `dashboard=200`, `identity=200`, `yard=200`, `gate=200`, `container=200`, `vessel=200`, `integration=200`, `notification=200`, `grafana=200`, `prometheus=200`, `jaeger=200`.

**Docker state (FACT):** `docker ps --format '{{.Names}}|{{.Status}}'` showed all 15 SmartPortX Compose containers running plus `smartportx-audit-db-20261128`, the isolated verification database. Grafana, Prometheus, and Jaeger had no Compose healthcheck at capture time but answered HTTP 200.

---

## 3. R2E-03 — Full backend verification

**Command:**

```powershell
docker run --rm --network smartportx-network `
  -e TEST_DB_HOST=smartportx-audit-db-20261128 `
  -v 'D:\D Storage\Smartport-X:/workspace' -w /workspace `
  maven:3.9.16-eclipse-temurin-25 mvn -B -ntp verify
```

**Result:** `Full reactor `mvn -B -ntp verify`: 11/11 modules `SUCCESS`, `BUILD SUCCESS`, total time `08:37 min`, finished `2026-11-28T19:57:18Z`.`

**Limitation (FACT):** Host Java/Maven are unavailable; the build ran in the project’s Maven 3.9.16 / Java 25 container against the isolated audit database. The live/demo database was not used by Maven tests.

---

## 4. R2E-04 — Targeted backend regression

**Commands:**

```powershell
docker run --rm --network smartportx-network -e TEST_DB_HOST=smartportx-audit-db-20261128 -v 'D:\D Storage\Smartport-X:/workspace' -w /workspace maven:3.9.16-eclipse-temurin-25 mvn -B -ntp -pl smartportx-identity,smartportx-gate,smartportx-vessel,smartportx-integration -am test
```

**Result (FACT):** Reactor test pass completed successfully after the RBAC authority/status repairs. A follow-up targeted pass was run after correcting three `isCreated()` assertions in `GateQueueQuotaIntegrationTest.java` to `isOk()`; it completed successfully. The full reactor verification in R2E-03 supersedes these targeted runs.

---

## 5. R2E-05 — Frontend lint / unit / build

**Commands (in `smartportx-dashboard`):**

```powershell
npm.cmd ci
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

**Results (FACT):**

| Step | Result |
|---|---|
| `npm.cmd ci` | Added 197 packages, audited 198, found 0 vulnerabilities. One non-blocking npm `install-scripts` notice for `esbuild`. |
| `npm.cmd run lint` | `Finished in 14ms on 62 files with 97 rules using 12 threads. Found 0 warnings and 0 errors.` |
| `npm.cmd test` | `Test Files 14 passed (14)`, `Tests 91 passed (91)`, `Start at 01:25:54`, duration `4.60s`. |
| `npm.cmd run build` | `vite v6.4.6`, `✓ 139 modules transformed`, build succeeded; `dist/index.html` 0.88 kB, JS 404.68 kB / gzip 125.68 kB. |

**Limitation (FACT):** Vitest emitted a non-failing performance hint about creating the jsdom environment 14 times. It does not affect pass/fail status.

---

## 6. R2E-06 — Browser E2E

**Command:** `powershell -File scripts\run-review2-e2e.ps1` reads CI demo credentials into environment variables, starts Playwright from `smartportx-dashboard`, and writes evidence to `%TEMP%\smartportx-review2-e2e`. The `smartportx-dashboard` Compose container is stopped before the run so Playwright’s Vite webServer can bind port 3100, and restarted immediately afterward in a `finally` block. Credential values are never printed.

**Result (FACT):** `Running 33 tests using 1 worker` → `33 passed (26.8s)`.

**Evidence artifacts (FACT):**

- `C:\Users\akuri\AppData\Local\Temp\smartportx-review2-e2e\browser-results.json` — fresh ledger for this run: **37 PASS, 1 BLOCKED, 0 FAIL**.
- The single BLOCKED row is `Gate modal interactions — No PENDING appointment available to open confirm modal`. The Playwright test itself passed using the available cancel-modal path.
- Screenshots include route coverage, loading/error states, empty/filter states, pagination, modal, form validation, responsive/accessibility checks, and user journeys.

**Non-fatal logs (FACT):** Vite emitted `ECONNABORTED` / `ECONNRESET` WebSocket proxy messages while the STOMP channel was idle. One viewer-journey record reported `consoleErrors=1`; no failing request or HTTP error was recorded for that route. These are recorded as limitations, not silently dismissed.

**Repairs reflected in this run (FACT):** Fresh evidence ledger per run, single worker, cursor-pagination selector based on first-row change, and unambiguous modal Close locator.

---

## 7. R2E-07 — Repeatable CRUD/API probe

**Command:** `& 'D:\D Storage\Smartport-X\scripts\review2-crud-probe.ps1'`

**Artifact (FACT):** `C:\Users\akuri\AppData\Local\Temp\opencode\review2-crud\crud-probe.json`, generated `2026-11-28T19:59:21.4330045Z`, 32 probes.

**Representative results (FACT):**

| Probe | Status |
|---|---:|
| Unauthenticated `GET /api/v1/containers?limit=1` | 401 |
| `GET /api/v1/auth/jwks` | 200 |
| Admin login / viewer login | 200 / 200 |
| Viewer `GET /api/v1/containers?limit=1` | 200 |
| Viewer `POST /api/v1/containers`, `/testimonials`, `/yard/optimize`, `/integration/edifact/parse` | 403 ×4 |
| Viewer `GET /api/v1/users?limit=1` | 403 |
| Users list / detail | 200 / 200 |
| Containers list / detail | 200 / 200 |
| Invalid container create (`MSKU0000000`) | 400 |
| Yard layout / blocks / equipment / metrics | 200 ×4 |
| Appointments list / detail / queue / quotas / preview | 200 ×5 |
| Vessels list / detail / schedules | 200 ×3 |
| Customs status / gate-out validation | 200 / 200 |
| Notification preferences / testimonials list / detail | 200 ×3 |

**DB counts (FACT):** See `REVIEW2-CRUD-MATRIX.md` §4. The probe recorded 16 table counts from `smartportx-postgres`.

**Safety (FACT):** No DELETE, TRUNCATE, overwrite, or valid business create was issued by this script.

---

## 8. R2E-08 / R2E-10 — Seed and broker topology

**Seed (FACT):** `scripts/seed-demo-data.sql` is additive and idempotent: fixed UUIDs and `ON CONFLICT DO NOTHING`. `scripts/seed-demo-data.ps1` applies it through `smartportx-postgres`. No data-deleting statement is present. It was applied successfully during this audit.

**Broker command (FACT):**

```powershell
$ex = docker exec smartportx-rabbitmq rabbitmqctl list_exchanges name type 2>$null | Where-Object { $_ -match '^smartportx\.' }
$q = docker exec smartportx-rabbitmq rabbitmqctl list_queues name 2>$null | Where-Object { $_ -match '^(notification|gate|container|yard|vessel|integration)\.' }
Write-Output ('CUSTOM_EXCHANGES=' + @($ex).Count)
Write-Output ('SERVICE_QUEUES=' + @($q).Count)
```

**Result (FACT):** `CUSTOM_EXCHANGES=6`, `SERVICE_QUEUES=75`; queue classification: 25 primary, 50 retry/DLQ.

---

## 9. R2E-12 — Runtime limitations and non-claims

**FACT — not measured in this pass:**

- No load/concurrency test was run; PRF/SCL latency and throughput targets are **NOT VERIFIED**.
- No TLS handshake, mTLS, or service-API-key test was run; those security requirements are **NOT VERIFIED** in the local demo.
- No at-rest encryption or tamper-evident/append-only audit-store verification was performed.
- No OpenAPI 3.0 document was generated or validated in this pass.
- Code-coverage percentage was not measured; the repository has tests, but the 80% target is **NOT VERIFIED**.
- Positive live mutations for several entities were deliberately skipped; backend integration tests are the evidence for those paths.
- Three Flyway migrations are not fully self-contained and a quota-window race remains recorded as residual risk.
- The isolated audit database `smartportx-audit-db-20261128` was used for Maven verification; the live/demo database was never used for tests.

**ASSUMPTION:** The user-approved inferred Review-2 criteria are a reasonable proxy because no literal Review-2 rubric exists in the repository. This is explicitly an assumption, not a fact.

---

*End of evidence ledger.*
