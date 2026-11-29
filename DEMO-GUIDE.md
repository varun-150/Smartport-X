# SmartPortX — Evaluation Demo Guide

**Date:** 2026-11-29  
**Purpose:** Reproduce the verified Review-2 demo path without destructive operations and without exposing credentials in documentation.  
**Companion evidence:** `REVIEW2-EVIDENCE.md`, `REVIEW2-CRUD-MATRIX.md`, `REVIEW2-AUDIT.md`.

---

## 1. Safety and credential handling

**FACT:** Use the existing demo credentials from the repository’s CI environment configuration. The demo usernames are `admin` and `viewer`; their password values are deliberately **not** reproduced in this guide. Do not paste passwords, access tokens, refresh tokens, private keys, or `.env` contents into shared notes, screenshots, or terminal output.

**FACT:** `scripts/seed-demo-data.sql` is additive and idempotent (fixed UUIDs, `ON CONFLICT DO NOTHING`). It never deletes, truncates, or overwrites rows.

**FACT:** Automated backend verification must use an isolated PostgreSQL instance via `TEST_DB_HOST`. Do not point Maven tests at the live/demo database.

---

## 2. Prerequisites

| Requirement | Notes |
|---|---|
| Docker + Compose | All services, PostgreSQL, RabbitMQ, gateway, Eureka and observability stack. |
| Node.js ≥ 20 | Dashboard lint/unit/build and Playwright. |
| PowerShell | For the repeatable scripts in `scripts/`. |
| Playwright Chromium | Installed during this audit with `npx.cmd playwright install chromium`. |
| Java 25 / Maven 3.9.16 | Available through the project Maven container when host tooling is absent. |

---

## 3. Start the demo stack

```powershell
docker compose up -d
```

Wait for health, then confirm the published endpoints:

```powershell
$targets=[ordered]@{
  gateway='http://localhost:8080/actuator/health'
  dashboard='http://localhost:3100/'
  identity='http://localhost:8081/actuator/health'
  yard='http://localhost:8082/actuator/health'
  gate='http://localhost:8083/actuator/health'
  container='http://localhost:8084/actuator/health'
  vessel='http://localhost:8085/actuator/health'
  integration='http://localhost:8086/actuator/health'
  notification='http://localhost:8087/actuator/health'
  grafana='http://localhost:3001/'
  prometheus='http://localhost:9090/-/healthy'
  jaeger='http://localhost:16686/'
}
foreach($k in $targets.Keys){ try { $r=Invoke-WebRequest -UseBasicParsing -Uri $targets[$k] -TimeoutSec 10; Write-Output ($k+'='+[int]$r.StatusCode) } catch { Write-Output ($k+'=0') } }
```

**Recorded result (R2E-02):** all 12 targets returned `200`.

---

## 4. Apply demo data

```powershell
powershell -File scripts\seed-demo-data.ps1
```

**Expected:** idempotent success and non-empty counts for gate appointments, vessel discharge plans, integration customs status and notification preferences. The script reads PostgreSQL credentials from the container environment and never prints them.

---

## 5. Login and guided UI walkthrough

Open `http://localhost:3100` and sign in with the CI-provided `admin` credentials. The public `/login` route is reachable without a backend; a failed/empty submit shows client-side validation.

| Step | Route | What to show | Evidence anchor |
|---|---|---|---|
| 1 | `/dashboard` | Terminal overview; role-aware aggregation with unavailable metrics shown explicitly rather than invented. | R2E-06 route:dashboard |
| 2 | `/containers` | Container register, search/filter, empty state, cursor pagination, error/retry states. | R2E-06, R2E-07 |
| 3 | `/containers/{id}` | Real backend fields; note that a movements table is a P3 residual, not a demo blocker. | REVIEW2-CRUD-MATRIX.md CR-03 |
| 4 | `/yard`, `/yard/equipment` | Yard layout, utilization, equipment; no fabricated metrics. | R2E-06, R2E-07 |
| 5 | `/gate`, `/gate/book` | Appointments, queue/quotas, booking form validation. If no `PENDING` appointment exists, the confirm-modal path is disclosed as BLOCKED in the ledger. | R2E-06 |
| 6 | `/vessels`, `/vessels/{id}` | Vessel roster, schedules and discharge plan. | R2E-06, R2E-07 |
| 7 | `/notifications` | Real-time feed with normalized backend payloads. | R2E-05, R2E-06 |
| 8 | `/testimonials` | Public list; optionally create a clearly marked testimonial and delete it in the same session. | R2E-06, R2E-07 |
| 9 | `/admin/users`, `/admin/users/new` | Admin-only user management and validation; disable feedback is inline. | R2E-06 |
| 10 | `/system` | Masked token display and read-only API probes; no token reveal control. | R2E-05, R2E-06 |
| 11 | `/forbidden`, unknown URL | Role denial and 404 handling. | R2E-06 |
| 12 | Viewer session | Sign in as `viewer`; read routes work, admin area redirects, write/admin probes return 403. | R2E-06, R2E-07 |

**Do not** demonstrate TLS/mTLS, API-key service auth, at-rest encryption, 10k-container performance, 50-user concurrency, or 80% coverage from this stack; those are **NOT VERIFIED** in `REVIEW2-AUDIT.md`.

---

## 6. Repeatable verification commands

### Backend (isolated test DB)

Start a separate audit database if one is not already running, then:

```powershell
docker run --rm --network smartportx-network `
  -e TEST_DB_HOST=smartportx-audit-db-20261128 `
  -v 'D:\D Storage\Smartport-X:/workspace' -w /workspace `
  maven:3.9.16-eclipse-temurin-25 mvn -B -ntp verify
```

**Recorded result (R2E-03):** 11/11 modules `SUCCESS`, `BUILD SUCCESS`, 08:37 min, finished 2026-11-28T19:57:18Z.

### Frontend

```powershell
cd smartportx-dashboard
npm.cmd ci
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

**Recorded result (R2E-05):** 0 lint warnings/errors on 62 files; 14 test files / 91 tests passed; production build succeeded.

### Browser E2E

```powershell
powershell -File scripts\run-review2-e2e.ps1
```

**Recorded result (R2E-06):** Playwright 33/33 passed; ledger 37 PASS + 1 BLOCKED + 0 FAIL under `%TEMP%\smartportx-review2-e2e`. The script temporarily stops and then restarts the dashboard container so Vite can bind port 3100.

### API/CRUD probe

```powershell
powershell -File scripts\review2-crud-probe.ps1
```

**Recorded result (R2E-07):** 32 status probes (25×200, 5×403, 1×400, 1×401) and 16 table counts written to `crud-probe.json`. No destructive write is issued.

---

## 7. Broker and observability checks

```powershell
docker exec smartportx-rabbitmq rabbitmqctl list_exchanges name type
docker exec smartportx-rabbitmq rabbitmqctl list_queues name
```

**Recorded result (R2E-10):** 6 custom `smartportx.*` exchanges and 75 service queues: 25 primary plus 50 retry/DLQ queues.

Observability UIs: Prometheus `:9090`, Grafana `:3001`, Jaeger `:16686`.

---

## 8. Evaluation talking points

**FACT — demonstrate:** service decomposition, gateway routing, JWT login/refresh flow, service-side RBAC, cursor pagination, RFC 9457 problem handling, retry/empty/loading states, STOMP notifications, Flyway schemas, RabbitMQ topology, and Docker-based deployment.

**FACT — disclose:** one E2E ledger row is BLOCKED because no `PENDING` appointment was available; modal focus trap/focus restoration is not implemented; no vessel registration form or container-movements table is wired in the dashboard; NFR/security targets listed as NOT VERIFIED in `REVIEW2-AUDIT.md` were not measured in this local pass.

**INFERENCE:** Lead with the recorded evidence rather than compliance adjectives. Say “verified in the local Docker demo” and point to the evidence ID; do not say “fully compliant”.

---

## 9. Clean-up

No repository commit, push, merge, volume deletion or data deletion was performed for this audit. Leave the demo stack running for evaluation unless the evaluator explicitly asks to stop it. If the E2E harness was used, confirm `smartportx-dashboard` is healthy again:

```powershell
docker ps --filter name=smartportx-dashboard --format '{{.Names}} {{.Status}}'
```

---

*End of demo guide.*
