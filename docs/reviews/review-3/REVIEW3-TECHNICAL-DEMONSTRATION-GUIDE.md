# SmartPortX — Review-3 Technical Demonstration Guide

> **Reconciliation note (2026-11-29):** The original statements below were written from the local `main` working tree before the GitHub default branch `master` was fetched at `ca1ec5b`. `master` contains Render blueprints (`render.backend.yaml`, `render.frontend.yaml`), deployment Dockerfiles under `deploy/`, and dashboard Render assets. These are **cloud deployment preparation artifacts only**; they do not prove a deployed environment, URL, TLS, or successful cloud smoke test. Wording such as "no cloud manifests" is therefore scoped to the original local `main` working tree. No cloud deployment is claimed.

**Date:** 2026-11-29  
**Purpose:** Reproduce the verified local demo, including the three new Review-3 features, without exposing credentials or claiming cloud deployment.  
**Evidence:** `REVIEW3-COMPLETE-AUDIT-REPORT.md`, `REVIEW3-NEW-FEATURES-REPORT.md`, `REVIEW3-TESTING-AND-VALIDATION.md`, and `%TEMP%\smartportx-review2-e2e\browser-results.json`.  
**Classification:** FACT = recorded evidence; INFERENCE = reasoned from evidence; DESIGN PROPOSAL = suggested addition.

---

## 1. Safety rules for the demonstration

**FACT:** Demo usernames are `admin` and `viewer`. Password values come from the repository CI environment configuration and are deliberately not reproduced here.

**FACT:** Do not paste passwords, access tokens, refresh tokens, private keys, or `.env` contents into screenshots, notes, terminals shared with the evaluator, or review documents.

**FACT:** `scripts/seed-demo-data.sql` is additive and idempotent (fixed UUIDs, `ON CONFLICT DO NOTHING`). It performs no delete, truncate, or overwrite.

**FACT:** The automated CRUD probe performs no valid persistent create or destructive mutation. The browser suite's testimonial journey creates and deletes only its own E2E row.

---

## 2. Prerequisites and startup

| Requirement | Note |
|---|---|
| Docker + Compose | Runs all services and infrastructure locally. |
| Java 25 / Maven | Used through `maven:3.9.16-eclipse-temurin-25` when host tooling is unavailable. |
| Node.js 20+ | Required for dashboard verification. |
| Isolated test DB | Maven tests use `smartportx-audit-db-20261128`, never the live/demo database. |

Start the stack from the repository root:

```powershell
docker compose up -d
```

Verify readiness:

```powershell
$targets = [ordered]@{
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
foreach ($k in $targets.Keys) {
  try { $r = Invoke-WebRequest -UseBasicParsing -Uri $targets[$k] -TimeoutSec 10; "$k=$([int]$r.StatusCode)" }
  catch { if ($_.Exception.Response) { "$k=$([int]$_.Exception.Response.StatusCode)" } else { "$k=0" } }
}
```

**FACT:** At Review-3 close, all 12 targets returned `200`.

---

## 3. Main demo path (10–12 minutes)

### Step 1 — Sign in and see role-based navigation

1. Open `http://localhost:3100`.
2. Sign in as `admin` using the CI-provided password.
3. Show the dashboard, sidebar, and admin-only entries including `Admin → Gate quotas`.

**Expected:** Admin sees protected admin routes. Viewer is redirected from `/admin/users` and `/vessels/new` to `/forbidden`.  
**Evidence:** Browser ledger rows `Login → role verification → protected page denied` = `PASS`.

### Step 2 — Container lifecycle and new movement history

1. Open `http://localhost:3100/containers`.
2. Open any container detail row.
3. Scroll to **Movement history**.
4. Point out time, movement type, origin → destination, operator, and reason.
5. Show that the table comes from `GET /api/v1/containers/{id}/movements`, backed by `smartportx_container.container_movements`.

**Expected:** Section renders persisted movement rows or an explicit empty state; no fabricated events.  
**Evidence:** E2E dynamic-detail route = `PASS`; CRUD probe movement read = `200`.

### Step 3 — New vessel registration

1. Open `http://localhost:3100/vessels`.
2. Click **Register vessel** (admin/terminal operator only).
3. On `/vessels/new`, show validation for IMO number, vessel name, type, and positive dimensions.
4. Do **not** submit a positive create during a shared demo unless persistent demo data is acceptable.
5. Show the viewer redirect from `/vessels/new` as the RBAC proof.

**Expected:** Form renders with heading `Register vessel`; viewer cannot access.  
**Evidence:** Route row = `PASS`; invalid IMO probe = `400`; backend integration test covers positive create.

### Step 4 — New admin gate-quota adjustment

1. Open `http://localhost:3100/admin/quotas`.
2. Confirm an explicit date is sent to `GET /api/v1/quotas?date=YYYY-MM-DD`.
3. Change the date filter and reload.
4. Open the adjustment modal for a quota row.
5. Show integer/zero-or-greater validation and explain that `adjusted_by` comes from the authenticated JWT, not the browser.
6. Do **not** submit a positive quota change during a shared demo.

**Expected:** Quota table renders; negative cap is rejected by the backend with `422`; viewer adjustment is rejected with `403`.  
**Evidence:** Route row = `PASS`; CRUD probe rows recorded.

### Step 5 — Gate appointment workflow

1. Open `/gate`.
2. Show appointment list and booking form.
3. Demonstrate the existing modal action that closes the gate dialog correctly.

**Evidence:** Gate modal row = `PASS` after the harness fixed the nonexistent `Confirm` action.

### Step 6 — Observability and messaging

1. Grafana: `http://localhost:3001`.
2. Prometheus health: `http://localhost:9090/-/healthy`.
3. Jaeger: `http://localhost:16686`.
4. State the verified RabbitMQ topology: 6 custom exchanges, 75 queues (25 primary + 50 retry/DLQ).

**FACT:** All three HTTP health targets returned 200; topology was read from the running RabbitMQ container.

---

## 4. Repeatable verification commands

```powershell
# Frontend static verification
cd smartportx-dashboard
npm.cmd ci
npm.cmd run lint
npm.cmd test
npm.cmd run build
cd ..

# Browser E2E (temporarily manages the dashboard dev server)
powershell -File scripts\run-review2-e2e.ps1

# Non-destructive API/DB probe
powershell -File scripts\review2-crud-probe.ps1
```

**FACT:** Final browser run: `35 passed`; ledger: 40 `PASS`, 0 `FAIL`, 0 `BLOCKED`. Non-fatal Vite websocket proxy `ECONNABORTED`/`ECONNRESET` warnings appeared but did not fail the run.

**FACT:** A rapid exploratory repeat once hit the gateway rate limiter (`429`) in the invalid-container journey. The final green run is the recorded evidence; the repeatability limitation is disclosed.

---

## 5. Suggested 90-second viva walkthrough

**SCRIPT:**

1. “The system is a service-based architecture with seven domain services, gateway, Eureka, PostgreSQL schemas, RabbitMQ, and a React dashboard.”
2. “All local health checks passed: gateway, dashboard, seven services, Grafana, Prometheus, and Jaeger.”
3. “Authentication is RS256/JWKS from identity; gateway validates tokens; services enforce authorization again.”
4. “I will show the new vessel registration form and explain that the backend still owns ADMIN/TERMINAL_OP authorization.”
5. “I will show persisted container movement history from the container detail page.”
6. “I will show the admin quota page and explain that the browser sends an explicit date and never sends `adjusted_by`.”
7. “Finally, I will state the deployment boundary: local Compose is verified; cloud deployment is not claimed.”

---

## 6. Demo boundaries — say these explicitly

**FACT:**

- No cloud URL exists; do not present `localhost:3100` as a cloud deployment.
- Positive vessel creation and positive quota adjustment were not live-mutated in Review-3 probes; backend integration tests cover those paths.
- MQTT protocol ingestion is not proven; IoT simulation and RabbitMQ events are demonstrated.
- The E2E suite is rate-limit-sensitive when rerun back-to-back.
- The GitHub baseline is not clean or pushed.

---

## 7. Evidence artifact locations

| Artifact | Location |
|---|---|
| Browser ledger | `%TEMP%\smartportx-review2-e2e\browser-results.json` |
| Browser screenshots | `%TEMP%\smartportx-review2-e2e\` |
| CRUD probe JSON | `%TEMP%\opencode\review2-crud\crud-probe.json` |
| Backend verify log (historical final) | `%TEMP%\opencode\review3-backend-verify-final2.log` |
| Backend verify log (close-out revalidation) | `%TEMP%\opencode\review3-integration\backend-clean-verify.log` |
| Final E2E log | `%TEMP%\opencode\review3-e2e-green-final.log` |

---

*End of Review-3 technical demonstration guide.*
