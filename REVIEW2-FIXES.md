# SmartPortX — Review-2 Fix Register

**Date:** 2026-11-29  
**Status:** Fixes below are applied in the working tree. No commit, push, merge, volume deletion, or data deletion was performed.  
**Classification:** FACT = applied/verified change; INFERENCE = effect reasoned from source/evidence; DESIGN PROPOSAL = recommended follow-up.

---

## 1. Priority scale used

| Priority | Meaning |
|---|---|
| **P0** | Demo/data-loss/security blocker; must be fixed before any claim of readiness. |
| **P1** | Wrong authorization, wrong contract status, broken build, broken CI verification, or material functional mismatch. |
| **P2** | Material requirement/robustness gap that should be disclosed and scheduled. |
| **P3** | UX, data-setup, or documentation polish; does not block the demo path. |
| **P4/P5** | Cosmetic or long-term hygiene; record only. |

---

## 2. Applied fixes

| ID | Pri | Area | Before → After | Verification | Class |
|---|---|---|---|---|---|
| F-R2-01 | P1 | CI test DB | Backend test step could fall back to an unintended local database. CI now sets `TEST_DB_HOST: localhost` and `TEST_DB_PASSWORD` from a repository secret with a CI fallback. | File inspection of `.github/workflows/ci.yml`; full backend verify used isolated container `smartportx-audit-db-20261128`, never the live DB. | FACT |
| F-R2-02 | P2 | Architecture docs | `ARCHITECTURE.md` claimed 33 application tables. Corrected to **31 application tables** across 7 schemas. | `ARCHITECTURE.md` re-read; live `information_schema` enumeration lists 31 application tables + 7 Flyway history tables. | FACT |
| F-R2-03 | P3 | Seed branding | `TestimonialDataSeeder.java` contained `HarborFlow` text. Corrected to `SmartPortX`. | Source diff inspected; SmartPortX and HarborFlow remain separate projects. | FACT |
| F-R2-04 | P2 | Demo data | No repeatable additive seed existed; several demo rows needed for customs/discharge/testimonials/preferences. | Added `scripts/seed-demo-data.sql` and `scripts/seed-demo-data.ps1`; fixed schema qualification for gate/vessel/integration; script applied successfully with fixed UUIDs and `ON CONFLICT DO NOTHING`; no DELETE/TRUNCATE/OVERWRITE. | FACT |
| F-R2-05 | P1 | RabbitMQ topology | Documented 6 exchanges / 25 primary queues + retry/DLQ were not auto-declared. | Added one-shot topology init in Compose and CI; fresh `rabbitmqctl` check: **6 custom exchanges, 75 queues (25 primary + 50 retry/DLQ)**. See R2E-10. | FACT |
| F-R2-06 | P1 | Service count docs | Some docs said “8 domain services”. Corrected to **7 domain services + gateway + Eureka**. | README/ARCHITECTURE/audit reports reconciled; live Eureka registers 8 logical apps. | FACT |
| F-R2-07 | P1 | Test/E2E wiring | Test counts were stale (321) and Playwright specs had no npm/CI entrypoint. | Counts corrected; `test:e2e` scripts wired; final E2E **33/33 passed**. See R2E-05/R2E-06. | FACT |
| F-R2-08 | P1 | Backend RBAC | Controllers referenced unreachable roles `GATE_SUPERVISOR` / `VESSEL_PLANNER`, and authority names used legacy colon aliases. | Removed unreachable roles; authority checks now use identity-issued dotted plural names (`vessels.read`, `integration.read`, `integration.write`); added `RolePermissionsTest`; targeted identity/gate/vessel/integration reactor tests green. See R2E-04. | FACT |
| F-R2-09 | P1 | API status contract | Check-in, check-out, and quota adjust returned `201 Created` while the contract specifies `200 OK`. | Controllers and affected integration tests updated to `200`; full backend verify recorded in R2E-03. | FACT |
| F-R2-10 | P1 | Frontend API contracts | Dashboard clients/forms used invented fields, page-based pagination, fabricated metrics, and stale payload shapes for gate, container, yard, vessel, dashboard, admin, and notifications. | Typed contracts and clients aligned to backend cursor pagination and real DTO fields; `Promise.allSettled` prevents one failed metric from hiding the dashboard; admin create-user validation aligned with backend rules; added focused API/normalizer/validation tests. See R2E-05. | FACT |
| F-R2-11 | P2 | Session security UX | Token reveal control existed; logout only cleared local storage; refresh retry could restore a replaced session. | Token reveal removed/masked-only; logout captures and revokes via `authApi.logout`; refresh guard rejects a rotated/replaced refresh token. See R2E-05. | FACT |
| F-R2-12 | P2 | Destructive-action feedback | Disable-user and delete-testimonial failures were swallowed by silent reloads. | Inline `role="alert"` error text and busy state added; reload only on success. See R2E-05. | FACT |
| F-R2-13 | P2 | Modal accessibility | E2E modal selector was ambiguous; focus/close behavior needed explicit verification. | Close button scoped with `.first()`, Escape/backdrop/close covered by E2E; modal already has `role="dialog"` and `aria-modal`. Focus trap/focus restoration remain a documented residual. See R2E-06. | FACT |
| F-R2-14 | P2 | E2E determinism | Parallel login attempts hit the 5/window gateway rate limit; evidence ledger appended stale rows across runs. | `workers: 1`, `fullyParallel: false`, one API-acquired session per role, and fresh `browser-results.json` per run. See R2E-06. | FACT |
| F-R2-15 | P1 | Frontend regression hygiene | Repair work introduced a duplicate React state declaration, UTF-8 BOMs, unused imports, and missing type re-exports. | Final `npm.cmd run lint`: 0 warnings/0 errors; `npm.cmd test`: 14 files / 91 tests pass; `npm.cmd run build`: success, 139 modules. See R2E-05. | FACT |
| F-R2-16 | P2 | Repeatable evidence | Earlier API checks were ad-hoc and did not record a stable matrix. | Added `scripts/review2-crud-probe.ps1`; 32 status probes + 16 table counts recorded to `crud-probe.json`. See R2E-07. | FACT |
| F-R2-17 | P2 | Repeatable browser harness | E2E evidence depended on a temporary script outside the repository. | Added `scripts/run-review2-e2e.ps1`; it injects CI demo credentials without printing them, isolates evidence under `%TEMP%\smartportx-review2-e2e`, and restarts the dashboard container after the run. Final run: 33/33 passed. See R2E-06. | FACT |

---

## 3. Full verification summary

**FACT:** `Full reactor `mvn -B -ntp verify`: 11/11 modules `SUCCESS`, `BUILD SUCCESS`, total time `08:37 min`, finished `2026-11-28T19:57:18Z`.`

**FACT:** Frontend: `npm.cmd ci` installed 197 packages with 0 vulnerabilities; `npm.cmd run lint` reported 0 warnings/0 errors on 62 files; `npm.cmd test` passed 14 files / 91 tests; `npm.cmd run build` transformed 139 modules successfully.

**FACT:** Browser: Playwright E2E passed 33/33 tests against the live gateway and a freshly started Vite dev server. The custom evidence ledger contains 37 `PASS` rows and 1 `BLOCKED` row (no `PENDING` appointment available for the gate confirm-modal path).

---

## 4. Residual items not fixed in this pass

| ID | Pri | Residual | Disposition | Class |
|---|---|---|---|---|
| RS-01 | P2 | Server-side bean validation is incomplete on some gate/yard/notification-preference request bodies. | Disclose; add DTO annotations + targeted negative tests before claiming SR-003.1. | SOURCE-DERIVED |
| RS-02 | P2 | Some 4xx error responses reflect upstream detail text. | Disclose; prefer stable problem titles and internal logging. | SOURCE-DERIVED |
| RS-03 | P2 | Non-aggregate Rabbit bindings still differ from the documented 25-queue topology in places. | Aggregate notification path verified; full binding parity not re-verified. | INFERENCE |
| RS-04 | P2 | Contract documentation paths/fields for check-in/out, quota adjust, and cancel differ from implemented code. | Status codes fixed; doc reconciliation still pending. | SOURCE-DERIVED |
| RS-05 | P2 | Quota-window selection/adjustment has a race window under concurrent writes. | Recorded; needs transactional locking or DB constraint. | INFERENCE |
| RS-06 | P2 | Three Flyway migrations are not fully self-contained. | Recorded; demo startup works, but fresh-install provenance needs tightening. | SOURCE-DERIVED |
| RS-07 | P2 | Performance, concurrency, uptime, 80% coverage, TLS 1.3, mTLS/API-key service auth, at-rest encryption, and tamper-evident audit storage were not measured in the local demo. | Marked NOT VERIFIED in `REVIEW2-AUDIT.md`; no compliance claim made. | FACT / limitation |
| RS-08 | P3 | Dashboard has no dedicated vessel registration form and does not render container movements. | Typed API/helpers are aligned; UI wiring remains. | SOURCE-DERIVED |
| RS-09 | P3 | Modal lacks focus trap and focus restoration. | Close/Escape/backdrop behavior verified; enhancement remains. | SOURCE-DERIVED |
| RS-10 | P3 | One E2E evidence row is BLOCKED because demo data lacks a `PENDING` appointment. | Seed a controlled PENDING appointment or adjust the fixture for the next run. | FACT |
| RS-11 | P4 | Historical `.smartport/` records and older root audit reports still contain superseded counts/findings. | Treated as historical; current Review-2 pack supersedes them. | INFERENCE |

---

*End of fix register.*
