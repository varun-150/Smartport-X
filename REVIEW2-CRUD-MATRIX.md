# SmartPortX — Review-2 CRUD / API Verification Matrix

**Date:** 2026-11-29  
**Scope:** Gateway API reads, representative validation/write-denial probes, and application-table row counts for the live demo stack.  
**Classification:** Every row is tagged FACT (recorded probe), SOURCE-DERIVED (controller/repository source), INFERENCE (reasoned from probe + source), or NOT VERIFIED.  
**Evidence:** `REVIEW2-EVIDENCE.md` IDs R2E-06 and R2E-07. Machine-readable probe output: `C:\Users\akuri\AppData\Local\Temp\opencode\review2-crud\crud-probe.json`.

---

## 1. Method and safety

**FACT:** `scripts/review2-crud-probe.ps1` logs in as the CI-provided admin and viewer users, holds tokens only in memory, issues 32 probes through `http://localhost:8080`, and records only HTTP status codes and table counts.

**FACT:** The script performs no DELETE, TRUNCATE, overwrite, or valid create operation. Its only POST bodies are a deliberately invalid ISO 6346 container number, an appointment preview, and viewer write-denial probes that all return 403 before persistence. Testimonial create/delete was exercised separately by the Playwright journey and cleaned up in the same test.

**INFERENCE:** This matrix verifies read coverage, authorization boundaries, and validation rejection on the live stack. Positive mutations for several entities remain covered by backend integration tests rather than by destructive live probes.

---

## 2. API / CRUD coverage

Legend: **R** = read, **C** = create, **U** = update, **D** = delete. `✓` live-probed, `T` backend integration-tested, `–` not applicable/not exposed, `!` negative probe only, `NV` not verified in this pass.

| Entity / capability | Endpoint evidence (live) | Result | C | R | U | D | Classification |
|---|---|---:|:-:|:-:|:-:|:-:|---|
| Authentication | `GET /api/v1/containers?limit=1` no token | 401 | – | ✓ | – | – | FACT |
| Authentication | `GET /api/v1/auth/jwks` | 200 | – | ✓ | – | – | FACT |
| Authentication | `POST /api/v1/auth/login` admin / viewer | 200 / 200 | ✓ | – | – | – | FACT; tokens held in memory only |
| Users | `GET /api/v1/users?limit=1`, `GET /api/v1/users/{id}` | 200 / 200 | – | ✓ | – | – | FACT |
| Users | Disable/update action | UI action exists; E2E route rendered | – | – | T | – | SOURCE-DERIVED / INFERENCE; not live-mutated |
| Users | `POST /api/v1/users` as viewer | 403 | ! | – | – | – | FACT; no record created |
| Containers | `GET /api/v1/containers?limit=1`, `GET /api/v1/containers/{id}` | 200 / 200 | – | ✓ | – | – | FACT |
| Containers | `POST /api/v1/containers` invalid ISO 6346 (`MSKU0000000`) | 400 | ✓ | – | – | – | FACT; validation rejected, no record created |
| Containers | `POST /api/v1/containers` as viewer | 403 | ! | – | – | – | FACT; no record created |
| Containers | Valid create / state-change lifecycle | `ContainerIntegrationTest` | T | T | T | T | SOURCE-DERIVED; covered by backend tests, not re-mutated live |
| Yard | `GET /api/v1/yard/layout`, `/blocks`, `/equipment`, `/metrics?period=24h` | 200 ×4 | – | ✓ | – | – | FACT |
| Yard | `POST /api/v1/yard/optimize` as viewer | 403 | ! | – | – | – | FACT; no mutation |
| Yard | Optimization / block updates as admin | `YardIntegrationTest` | – | – | T | – | SOURCE-DERIVED |
| Gate appointments | `GET /api/v1/appointments?limit=1`, `GET /api/v1/appointments/{id}` | 200 / 200 | – | ✓ | – | – | FACT |
| Gate | `GET /api/v1/gate/queue`, `GET /api/v1/quotas` | 200 / 200 | – | ✓ | – | – | FACT |
| Gate | `POST /api/v1/appointments/preview` | 200 | ✓ | – | – | – | FACT; preview is non-persisting |
| Gate | Booking / check-in / check-out / cancel | Backend integration tests; status contract corrected to 200 | T | T | T | T | SOURCE-DERIVED; not live-mutated in final probe |
| Vessels | `GET /api/v1/vessels`, `/{id}`, `/{id}/schedules` | 200 ×3 | – | ✓ | – | – | FACT |
| Vessels | Registry / schedule / discharge-plan mutations | `VesselRegistryIntegrationTest`, `DischargeIntegrationTest` | T | T | T | T | SOURCE-DERIVED |
| Integration | `GET /api/v1/integration/customs/status/TSTU2565133` | 200 | – | ✓ | – | – | FACT |
| Integration | `GET /api/v1/integration/customs/gate-out/TSTU2565133/validate` | 200 | – | ✓ | – | – | FACT |
| Integration | `POST /api/v1/integration/edifact/parse` as viewer | 403 | ! | – | – | – | FACT; no record created |
| Notifications | `GET /api/v1/notifications/preferences` | 200 | – | ✓ | – | – | FACT |
| Testimonials | `GET /api/v1/testimonials`, `GET /{id}` | 200 / 200 | – | ✓ | – | – | FACT |
| Testimonials | Create → DB/UI persistence → delete | Playwright journey | ✓ | ✓ | NV | ✓ | FACT; E2E created and removed its own marker row |
| Testimonials | `POST /api/v1/testimonials` as viewer | 403 | ! | – | – | – | FACT; no record created |

---

## 3. Authorization boundary probes

**FACT:** The following viewer-token probes all returned the expected `403`; no persistence was observed by the probe design.

| Probe | Status | Classification |
|---|---:|---|
| `GET /api/v1/users?limit=1` | 403 | FACT |
| `POST /api/v1/containers` | 403 | FACT |
| `POST /api/v1/testimonials` | 403 | FACT |
| `POST /api/v1/yard/optimize` | 403 | FACT |
| `POST /api/v1/integration/edifact/parse` | 403 | FACT |
| `GET /api/v1/containers?limit=1` | 200 | FACT (viewer may read) |

---

## 4. Database row-count snapshot

**FACT:** Counts were read from `smartportx-postgres` by `scripts/review2-crud-probe.ps1` at `2026-11-28T19:59:21Z`.

| Schema.table | Rows | Interpretation |
|---|---:|---|
| `smartportx_identity.users` | 137 | Demo/test users accumulated in the live dev database |
| `smartportx_container.containers` | 80 | Registry population used by container pages |
| `smartportx_container.container_movements` | 12 | Movement history present |
| `smartportx_yard.yard_blocks` | 1 | Persisted yard layout |
| `smartportx_yard.yard_equipment` | 1 | Persisted equipment registry |
| `smartportx_gate.appointments` | 3 | Seeded appointments present |
| `smartportx_gate.gate_transactions` | 1 | Seeded gate transaction present |
| `smartportx_gate.appointment_quotas` | 4 | Seeded quota windows present |
| `smartportx_vessel.vessels` | 2 | Vessel roster present |
| `smartportx_vessel.vessel_schedules` | 1 | Schedule present |
| `smartportx_vessel.discharge_plans` | 1 | Discharge plan present |
| `smartportx_integration.iot_readings` | 3016 | Simulated IoT history present; counter grows while simulator runs |
| `smartportx_integration.edifact_messages` | 1 | Seeded EDIFACT sample present |
| `smartportx_integration.customs_status` | 3 | Seeded customs decisions present |
| `smartportx_notification.testimonials` | 12 | Public testimonial list populated |
| `smartportx_notification.notification_preferences` | 1 | Preference row present |

**INFERENCE:** The snapshot confirms that the read endpoints are backed by persisted rows rather than fabricated frontend data. It does **not** prove full CRUD for every entity; gaps are recorded in `REVIEW2-AUDIT.md` under P2/P3.

---

## 5. CRUD gaps and limitations

| ID | Gap | Severity | Classification |
|---|---|---|---|
| CR-01 | Positive live mutations were intentionally avoided for gate, yard, vessel, quota, and integration entities; those paths are verified by backend integration tests only. | P2 | INFERENCE / limitation |
| CR-02 | No exposed update/delete endpoints were probed for schedules, discharge plans, quotas, gate transactions, or yard equipment. | P2 | SOURCE-DERIVED |
| CR-03 | Container movements API is normalized correctly, but the dashboard detail page does not yet render a movements table. | P3 | SOURCE-DERIVED (frontend workstream result) |
| CR-04 | No dedicated vessel registration form was found in the dashboard; the typed API/helper is aligned but not wired to a form. | P3 | SOURCE-DERIVED |
| CR-05 | E2E evidence ledger has one `BLOCKED` record: no `PENDING` appointment was available for the gate confirm-modal path. | P3 | FACT |

---

*End of CRUD matrix.*
