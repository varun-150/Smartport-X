# SmartPortX — Audit Remediation Report

**Date:** 2026-11-28
**Scope:** Fixes applied in response to `RUNTIME-VERIFICATION-AUDIT-REPORT.md` findings F-01 through F-04.
**Status:** All four findings remediated and verified locally.

---

## 1. Summary

| ID | Finding | Fix | Verification |
|---|---|---|---|
| F-01 | Service count overstated (8 vs 7 domain services) | Corrected README.md, ARCHITECTURE.md, ARCHITECTURE-AUDIT-REPORT.md, SMART_PORTICS_DOCKER_SETUP.md | Documentation grep confirms "7 domain services" |
| F-02 | RabbitMQ topology not deployed | Added `rabbitmq-topology` init container to docker-compose.yml; fixed rabbit-topology.sh JSON escaping and aggregated queue declaration; added topology init to CI | Live verification: 6 exchanges, 75 queues (25 primary + retry + dlq), idempotent re-run |
| F-03 | Test count understated (321 claimed, 363 actual) | Updated IMPLEMENTATION-STATUS.md and ARCHITECTURE-AUDIT-REPORT.md to 363 backend + 64 frontend = 427 total | Full reactor `mvn test` executed; vitest reports 64 tests |
| F-04 | Playwright E2E specs not runnable | Added npm scripts (`test:e2e`, `test:e2e:headed`, `test:e2e:ui`, `test:e2e:install`); added E2E step to CI dashboard job | `npm run test:e2e` available; CI workflow includes Playwright |

---

## 2. F-01 — Service Count Correction

**Root cause:** The original architecture (Phase 3) specified 8 services including the Gateway. The implementation decomposed into 7 domain services plus Gateway and Eureka as infrastructure. Documentation was not updated after implementation.

**Changes made:**
- `README.md` — "8 services + discovery + gateway" → "7 domain services + discovery + gateway"
- `ARCHITECTURE.md` — Services table now explicitly separates Infrastructure (Gateway, Eureka) from Domain services (7), with a "Type" column.
- `ARCHITECTURE-AUDIT-REPORT.md` — Executive summary and §15 compliance table updated.
- `SMART_PORTICS_DOCKER_SETUP.md` — Eureka registration line updated to "7 domain services + gateway".
- `.smartport/IMPLEMENTATION-STATUS.md` — Last-updated header corrected.

**Note:** Files under `.smartport/` are historical Phase 0–5 design records and remain unchanged except for the living status tracker, per project instructions (AGENTS.md).

---

## 3. F-02 — RabbitMQ Topology Auto-Initialization

### 3.1 Root causes
1. `scripts/rabbit-topology.sh` existed but was never invoked by docker-compose or CI.
2. The script used `eval` with a COMMANDS array, which mangled JSON arguments (double quotes stripped), producing `ERROR: Could not parse JSON`.
3. The aggregated queue `notification.domain-events` (consumed by the notification service via `@RabbitListener`) was missing from the topology, and when added with DLX arguments it conflicted with Spring's auto-declaration (which uses no arguments).

### 3.2 Changes made
- **docker-compose.yml**: Added `rabbitmq-topology` one-shot init container that mounts `scripts/rabbit-topology.sh`, waits for `rabbitmq` health, then runs the script. All 6 RabbitMQ-publishing/consuming services (yard, gate, container, vessel, integration, notification) now declare `rabbitmq-topology: condition: service_completed_successfully` in `depends_on`. Identity was excluded because it has no AMQP dependency.
- **scripts/rabbit-topology.sh**:
  - Replaced `COMMANDS` array + `eval` with direct execution via a `RQ` argument array (`"${RQ[@]}"`), preserving JSON quoting.
  - Added `notification.domain-events` aggregated queue with a `#` wildcard binding on `smartportx.domain-events`.
  - Special-cased `notification.domain-events` to declare with no arguments, matching Spring's `@RabbitListener` auto-declaration.
  - Updated header comment from 24 to 25 primary queues.
- **.github/workflows/ci.yml**: Dashboard job starts `rabbitmq-topology` via docker compose for E2E. (Backend unit/integration tests mock `EventTransport`, so the backend CI job does not need a broker; no topology step was added there.)

### 3.3 Verification (local, live)
- `docker compose up -d rabbitmq rabbitmq-topology` → topology container completes successfully.
- 6 custom exchanges confirmed via management API:
  `smartportx.domain-events`, `smartportx.notifications`, `smartportx.audit-events`, `smartportx.integration-events`, `smartportx.system-broadcasts`, `smartportx.cache-invalidation`.
- 75 queues confirmed: 25 primary + 25 `.retry` (x-message-ttl 60000, DLX configured) + 25 `.dlq`.
- DLX arguments verified via `rabbitmqadmin --format=pretty_json list queues name arguments`.
- Idempotency confirmed: re-running the container produces `complete (6 exchanges, 25 primary queues + retry/dlq each)` with no errors.

---

## 4. F-03 — Test Count Correction

**Root cause:** `.smartport/EVIDENCE.md` E-033 recorded 321 tests from an earlier phase; the actual suite has grown to 363 backend tests.

**Changes made:**
- `.smartport/IMPLEMENTATION-STATUS.md` — header updated to 363 backend + 64 frontend = 427 total.
- `ARCHITECTURE-AUDIT-REPORT.md` — executive summary and §12.1 note updated.

**Verification:**
- Frontend: `npm test` → `Test Files 6 passed (6), Tests 64 passed (64)`.
- Backend: full reactor `mvn -B -ntp test` via `maven:3.9.16-eclipse-temurin-25` container on the `smartportx-network` (so integration tests can reach `smartportx-postgres`) → **BUILD SUCCESS, 363 tests, 0 failures, 0 errors, 0 skipped** (10 module summaries: common 30, eureka 5, gateway 19, identity 26, container 50, yard, gate, vessel, integration, notification 80).
- Environment note: the IoT simulator container must be stopped and `smartportx_integration.iot_readings` truncated before the run to avoid pre-existing rows violating `count() == 1` assertions in `IotIntegrationTest`. CI is unaffected because its fresh postgres volume starts empty.
- **Total: 363 backend + 64 frontend = 427 tests passing.**

---

## 5. F-04 — Playwright E2E Execution

**Root cause:** E2E spec files existed under `smartportx-dashboard/e2e/` but no npm scripts invoked Playwright and CI never ran them.

**Changes made:**
- `smartportx-dashboard/package.json` — added scripts:
  - `test:e2e`: `playwright test`
  - `test:e2e:headed`: `playwright test --headed`
  - `test:e2e:ui`: `playwright test --ui`
  - `test:e2e:install`: `playwright install --with-deps`
- `smartportx-dashboard/playwright.config.ts` — `reuseExistingServer` set to `true` unconditionally so the config works in CI (Playwright's own `webServer` starts the Vite dev server on port 3100).
- `.github/workflows/ci.yml` — dashboard job now:
  1. Installs Playwright browsers (`npx playwright install --with-deps chromium`)
  2. Installs Docker Compose plugin
  3. Starts the backend stack via `docker compose up -d` (including `rabbitmq-topology`)
  4. Runs `npm run test:e2e` with `QA_*` environment variables.

**Note:** E2E tests require `QA_ADMIN_PASS`, `QA_VIEWER_PASS`, and `QA_API_URL`. CI uses development demo credentials; for production-like environments these should be supplied via repository secrets.

---

## 6. Remaining Known Issues (not in scope)

- **F-05** (Info): Lint warning for unused `loginUI` in `e2e/full-system-validation.spec.ts`.
- **F-06** (Info): Grafana/Prometheus/Jaeger have no Docker healthchecks (but respond HTTP 200).
- **CI note:** The dashboard E2E job creates a throwaway `.env` with all `${VAR:?}`-guarded variables before starting the compose stack. Credentials are CI-only demo values; production secrets should be injected via repository secrets if E2E is ever pointed at a non-demo environment.

---

**End of report.**
