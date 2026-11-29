# SmartPortX — Review-3 New Features Report

> **Reconciliation note (2026-11-29):** The original statements below were written from the local `main` working tree before the GitHub default branch `master` was fetched at `ca1ec5b`. `master` contains Render blueprints (`render.backend.yaml`, `render.frontend.yaml`), deployment Dockerfiles under `deploy/`, and dashboard Render assets. These are **cloud deployment preparation artifacts only**; they do not prove a deployed environment, URL, TLS, or successful cloud smoke test. Wording such as "no cloud manifests" is therefore scoped to the original local `main` working tree. No cloud deployment is claimed.

**Date:** 2026-11-29  
**Scope:** Three new dashboard workflows integrated with existing gate, container and vessel services.  
**Safety:** No commit, push, merge, cloud deployment, data deletion, volume deletion, or secret exposure was performed.  
**Classification:** FACT = command output / written source / recorded artifact; SOURCE-DERIVED = read from implementation source; INFERENCE = reasoned from evidence; DESIGN PROPOSAL = proposed follow-up. Evidence IDs resolve in `REVIEW3-COMPLETE-AUDIT-REPORT.md` §2.

---

## 1. Candidate identification and selection

The candidate set was restricted to gaps that are relevant to the submitted system, already have authoritative backend behavior, and can be integrated without inventing new business rules.

| ID | Candidate | Purpose | Complexity | Relevance | Selected | Class |
|---|---|---|---|---|---|---|
| NF-C1 | Vessel registration form | Expose the already-implemented `POST /api/v1/vessels` workflow to `ADMIN` / `TERMINAL_OP` users instead of leaving it API-only. | Low–medium: one form, route guard, enum correction, link. | Closes Review-2 residual RS-08 and demonstrates a real create workflow with service-side RBAC. | **Yes** | FACT + SOURCE-DERIVED |
| NF-C2 | Container movement history table | Render persisted `GET /api/v1/containers/{id}/movements` data on the container detail page. | Low: existing API client and normalizer; one new UI section. | Closes Review-2 residual CR-03/RS-08 and makes IoT/gate/yard movement events visible in the UI. | **Yes** | FACT + SOURCE-DERIVED |
| NF-C3 | Admin gate-quota adjustment UI | List quota windows for an explicit date and let `ADMIN` adjust the cap with a reason. | Medium: new typed API client, page, modal, route/nav, negative tests. | Closes an unexposed authoritative endpoint; demonstrates admin-only mutation and audit attribution from JWT. | **Yes** | FACT + SOURCE-DERIVED |
| NF-C4 | MQTT sensor ingestion | Add a real MQTT protocol adapter. | High: new broker protocol, adapter, security and tests. | Relevant to the specification but not backed by existing verified transport code; would be a larger project. | No — recorded as follow-up | INFERENCE |
| NF-C5 | TLS/mTLS service mesh | Add production transport security end-to-end. | High: certificates, ingress, trust store, rotation, deployment changes. | Infrastructure requirement, not a product feature; cannot be truthfully completed without a cloud target and authorization. | No — deployment blocker | FACT |

**INFERENCE:** The three selected features are genuine-value additions because each connects a previously inaccessible backend capability to a user-visible workflow and each is backed by existing persistence, validation and authorization code. They are not cosmetic additions and do not fabricate data.

---

## 2. Implemented feature 1 — Vessel registration

### 2.1 Source-level integration

| Layer | Change | Evidence | Class |
|---|---|---|---|
| Type contract | `src/types/vessel.ts` now uses backend `VesselType` values `CONTAINER`, `BULK`, `TANKER`, `GENERAL`, `ROLL_ON_ROLL_OFF`. The previous UI-only values would have produced HTTP 400 on registration. | `smartportx-dashboard/src/types/vessel.ts`; controller/DTO inspection | FACT + SOURCE-DERIVED |
| API | Reused `buildRegisterVesselPayload()` and `vesselApi.register()`; no new client code. | `smartportx-dashboard/src/api/vesselApi.ts` | FACT |
| UI | Added `RegisterVesselPage`, a “Register vessel” link on `/vessels`, native IMO/positive-dimension validation, busy/error states, and navigation to the created detail route. | `smartportx-dashboard/src/features/vessels/index.tsx` | FACT |
| Routing / RBAC | Added `/vessels/new` behind `RequireRoles(['ADMIN','TERMINAL_OP'])` before the dynamic detail route. Service-side `@PreAuthorize("hasAnyRole('ADMIN','TERMINAL_OP')")` remains authoritative. | `smartportx-dashboard/src/app/index.tsx`; `smartportx-vessel/.../VesselController.java` | FACT + SOURCE-DERIVED |
| Tests | Updated `vesselApi.test.ts` fixtures to backend enum values; E2E route test and viewer-role denial for `/vessels/new`. | R3E-05, R3E-06 | FACT |

### 2.2 Verified workflow

**FACT:** `GET /vessels/new` renders “Register vessel” with zero console errors, failed requests or HTTP errors in the browser ledger. A viewer session is redirected from `/vessels/new` to `/forbidden`. Invalid IMO input is rejected by the live gateway/backend with HTTP 400 and no record created in the CRUD probe.

**Boundary (FACT):** A positive live registration was intentionally not repeated by the probes because it would create persistent demo data. The positive create path is covered by backend `VesselRegistryIntegrationTest` and by the form’s typed payload/unit tests. This is disclosed rather than presented as a live mutation claim.

---

## 3. Implemented feature 2 — Container movement history

| Layer | Change | Evidence | Class |
|---|---|---|---|
| API | Reused existing `containerApi.movements(id)` and `normalizeMovementsPage()`; no invented fields. | `smartportx-dashboard/src/api/containerApi.ts` | FACT |
| UI | Added `MovementHistory` section under `ContainerDetailCard` with time, type, from→to, operator and reason columns; loading and retry states are isolated from the detail fetch. | `smartportx-dashboard/src/features/containers/index.tsx` | FACT |
| Backend / DB | `GET /api/v1/containers/{id}/movements` reads `smartportx_container.container_movements`; writer records movements and updates `current_location`. | `ContainerController.java`, `ContainerQueryService.java`, `ContainerService.java`; R3E-07 | SOURCE-DERIVED + FACT |
| Tests | E2E dynamic-detail test now asserts the “Movement history” heading and captures the section screenshot; CRUD probe adds `GET .../movements` for a live container ID. | R3E-06, R3E-07 | FACT |

**FACT:** The live probe returned `200` for movement history on an existing container ID. The E2E dynamic-detail route passed with zero failed requests, confirming the browser actually calls the endpoint. `smartportx_container.container_movements` has persisted rows in the 16-table snapshot.

**Limitation (SOURCE-DERIVED):** The backend `totalCount` for filtered movement pages is computed from the unfiltered container specification. The simple “latest 50” UI does not expose filtered page counts, so this residual does not affect the rendered feature but remains a backend accuracy gap.

---

## 4. Implemented feature 3 — Admin gate-quota adjustment

| Layer | Change | Evidence | Class |
|---|---|---|---|
| Types | Added `QuotaResponse`, `QuotaListResponse`, `AdjustQuotaRequest`, `AdjustQuotaResponse` to `src/types/gate.ts` and re-exported them. | `smartportx-dashboard/src/types/gate.ts`, `src/types/index.ts` | FACT |
| API | New `src/api/quotaApi.ts` with `list(date)` and `adjust(quotaId, req)`. `buildAdjustQuotaPayload()` sends only `newMaxAppointments` and trimmed optional reason; it never sends `adjustedBy`. | `smartportx-dashboard/src/api/quotaApi.ts`; `quotaApi.test.ts` | FACT |
| UI | New `QuotasPage.tsx`: date filter, quota table, adjust modal, integer ≥ 0 validation, busy/error handling and reload on success. | `smartportx-dashboard/src/features/admin/QuotasPage.tsx` | FACT |
| Routing / RBAC | Added `/admin/quotas` inside the existing `ADMIN` route block and an admin-only nav entry; service enforces `hasRole('ADMIN')` on adjust. | `src/app/index.tsx`, `src/app/layout.tsx`, `QuotaController.java` | FACT + SOURCE-DERIVED |
| Backend / DB | List reads `smartportx_gate.appointment_quotas`; adjust persists cap, `dynamic_adjustment`, reason and JWT-derived `adjusted_by`. | `QuotaService.java`, `AppointmentQuota.java`, `V1__init.sql` | SOURCE-DERIVED |
| Tests | Payload builder tests assert trimmed reason and absence of client attribution; E2E route test; CRUD probe checks explicit-date list, invalid cap `422`, viewer adjust `403`. | R3E-05, R3E-06, R3E-07 | FACT |

**FACT:** The UI always sends an explicit `date` because the backend default date is hard-coded. This prevents a silently empty page from stale defaults.

**FACT:** The live probe returned `200` for `GET /api/v1/quotas?date=<UTC today>`, `422` for a negative cap, and `403` for a viewer adjustment attempt. No quota row was mutated by those negative probes.

**Boundary (FACT):** A positive live cap change was not issued because it would alter demo quota state. The positive admin adjustment path is covered by backend `GateQueueQuotaIntegrationTest` (cap 40, dynamic flag, list reflection) and the frontend payload tests.

---

## 5. New-feature verification matrix

| Feature | Backend endpoint | DB evidence | Frontend route | Automated evidence | Live probe | Status |
|---|---|---|---|---|---|---|
| Vessel registration | `POST /api/v1/vessels` → 201 | `smartportx_vessel.vessels` | `/vessels/new` | Unit test + E2E route + viewer denial | Invalid IMO → 400 | **PASS** for implemented scope |
| Movement history | `GET /api/v1/containers/{id}/movements` → 200 | `smartportx_container.container_movements` (persisted rows) | `/containers/{id}` | Unit test + E2E dynamic detail | Live read → 200 | **PASS** |
| Quota adjustment | `GET /api/v1/quotas?date=…`, `POST /api/v1/quotas/{id}/adjust` → 200 | `smartportx_gate.appointment_quotas` | `/admin/quotas` | Payload tests + E2E route | List 200 / invalid cap 422 / viewer 403 | **PASS** for implemented scope |

**Status rule (FACT):** `PASS` here means the three selected workflows have recorded build, unit, browser and live API evidence. It does **not** mean positive live mutations were performed for vessel creation or quota adjustment; those are explicitly covered by backend integration tests instead.

---

## 6. Regression hygiene

**FACT:** After these changes:

- `npm.cmd run lint`: 0 warnings / 0 errors on 65 files.
- `npm.cmd test`: 15 test files / 93 tests passed.
- `npm.cmd run build`: production build succeeded.
- Playwright: 35 tests passed; evidence ledger 40 `PASS`, 0 `FAIL`, 0 `BLOCKED` in the final green run.
- Full backend reactor verification is recorded in `REVIEW3-TESTING-AND-VALIDATION.md`.

**FACT:** One exploratory repeat of the browser harness hit the gateway rate limiter in one journey (`429`) and was not used as final evidence. A subsequent final rerun after the rate-limit window succeeded with `35 passed`, and the current ledger contains 40 `PASS` / 0 `FAIL` / 0 `BLOCKED`. The repeatability limitation is recorded, not hidden.

---

## 7. Non-claims and follow-ups

**FACT — do not claim:** these three features prove 80% coverage, MQTT support, TLS 1.3, a cloud deployment, or full CRUD for every entity.

**DESIGN PROPOSAL:** Follow-up work should (1) add a controlled positive vessel-registration E2E with a unique IMO and cleanup only if explicitly authorized, (2) fix the backend filtered-movement `totalCount`, (3) add a production CORS/ingress profile, and (4) add a rate-limit-aware browser harness mode for rapid consecutive runs.

---

*End of Review-3 new-features report.*
