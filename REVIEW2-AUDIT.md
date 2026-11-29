# SmartPortX — Review-2 Readiness Audit

**Date:** 2026-11-29  
**Scope:** Current working tree and live demo stack (`docker compose`), including gateway, seven domain services, Eureka, PostgreSQL, RabbitMQ, dashboard, Prometheus, Grafana and Jaeger.  
**Outcome:** **Demo-ready with disclosed residuals. Not compliance-certified.** No P0 blocker remained at close; all P1 defects found in this pass were fixed and re-verified. P2/P3 residuals are listed in `REVIEW2-FIXES.md` §4 and must be disclosed during evaluation.

---

## 1. Criterion basis and epistemic status

**ASSUMPTION:** No literal “Review-2” rubric exists in the repository. This audit therefore uses the user-approved inferred criteria set: `.smartport/REQUIREMENTS.md`, `.smartport/SECURITY-REQUIREMENTS.md`, `.smartport/NON-FUNCTIONAL-REQUIREMENTS.md`, and the claims previously extracted from the project PPTX. This is an explicit assumption, not a verified rubric.

**FACT:** Every finding below is classified as **FACT** (recorded command output/artifact), **SOURCE-DERIVED** (read from implementation source), **INFERENCE** (reasoned from recorded evidence), or **ASSUMPTION** (flagged unverified premise). Status values are:

| Status | Meaning |
|---|---|
| **VERIFIED** | Direct current-run evidence exists for the stated scope. |
| **PARTIAL** | Evidence exists for part of the requirement; named gaps remain. |
| **NOT VERIFIED** | No direct evidence was recorded in this pass. Absence of evidence is not a claim of absence of implementation. |

**FACT:** Evidence IDs (`R2E-01` … `R2E-12`) resolve to `REVIEW2-EVIDENCE.md`. CRUD detail resolves to `REVIEW2-CRUD-MATRIX.md`.

---

## 2. Verification baseline

| Check | Result | Evidence | Class |
|---|---|---|---|
| Full backend reactor `mvn -B -ntp verify` | 11/11 modules `SUCCESS`, `BUILD SUCCESS`, 08:37 min, finished 2026-11-28T19:57:18Z | R2E-03 | FACT |
| Frontend lint / unit / build | 0 warnings/0 errors on 62 files; 14 files / 91 tests passed; production build succeeded | R2E-05 | FACT |
| Browser E2E | Playwright 33/33 passed; ledger 37 PASS + 1 BLOCKED + 0 FAIL | R2E-06 | FACT |
| Live API/CRUD probe | 32 probes: 25×200, 5×403, 1×400, 1×401; 16 table counts | R2E-07 | FACT |
| Live health | 12/12 HTTP targets returned 200 | R2E-02 | FACT |
| Broker topology | 6 custom exchanges; 75 queues = 25 primary + 50 retry/DLQ | R2E-10 | FACT |
| Test database isolation | Maven used `smartportx-audit-db-20261128`; live/demo DB never used for tests | R2E-03, R2E-12 | FACT |

**INFERENCE:** Because no backend application source changed after the full reactor verification, R2E-03 is current for the final working tree. Frontend changes after earlier E2E attempts were followed by the final 33/33 browser run, so R2E-06 is also current.

---

## 3. Functional requirements (inferred Review-2 criteria)

| ID | Requirement scope | Status | Recorded evidence / gap | Class |
|---|---|---|---|---|
| FR-001 | Yard layout, blocks/bays/rows/tiers, placement, search, DG flags, utilization | **PARTIAL** | Live reads for layout, blocks, equipment and metrics all 200; DB rows present; optimization mutations covered by `YardIntegrationTest`. Full B/B/R/T container-position search and manual-override UX not live-verified. | FACT + SOURCE-DERIVED |
| FR-002 | Stacking optimization, reshuffling metric, weight-based and forecast-driven rebalancing | **PARTIAL** | `POST /yard/optimize` authorization verified (viewer 403); backend optimization tests passed. Reshuffling rate is source-derived; retrieval prediction, rebalance-on-deviation and weight-based stacking not measured. | FACT + INFERENCE |
| FR-003 | Appointments, quotas, gate-in/out, queue, notifications, dual transactions | **PARTIAL** | Appointments list/detail/queue/quotas/preview returned 200; backend lifecycle tests passed; quota adjust is `ADMIN` only and returns `200`. OCR/document verification, EIR issuance, dual-transaction flow and one E2E confirm-modal path are not verified (no `PENDING` fixture). Quota race remains P2. | FACT + SOURCE-DERIVED |
| FR-004 | Vessel ETA/manifest/stowage, discharge plan/progress, EDIFACT | **PARTIAL** | Vessel list/detail/schedules 200; `VesselRegistryIntegrationTest` and `DischargeIntegrationTest` passed. Parser source supports COPRAR/COPARN/COARRI/CODECO; only COPRAR/COPARN ingestion was exercised in tests. COARRI/CODECO outbound flows not live-verified. | FACT + SOURCE-DERIVED |
| FR-005 | Customs status, gate-out block, documentation audit trail | **PARTIAL** | Customs status and gate-out validation returned 200; `CustomsIntegrationTest` passed. CUSCAR/CUSDEC are not present in the parser source. Tamper-evident audit store not verified. | FACT + SOURCE-DERIVED |
| FR-006 | Role-based dashboard views and operational status | **VERIFIED** for route/view coverage; **PARTIAL** for metric completeness | E2E covered 15 authenticated routes, viewer redirect, dynamic detail pages, 404/forbidden states, responsive and accessibility basics. Historical analytics/dwell-time reporting not measured. | FACT |
| FR-007 | IoT location updates, discrepancy detection, real-time map, movement history | **PARTIAL** | 3,016 IoT readings persisted; `IotIntegrationTest`, `RabbitEventTransportTest` and STOMP integration test passed. MQTT protocol support not verified; dashboard does not render a container-movements table. | FACT + SOURCE-DERIVED |
| FR-008 | Equipment status, crane scheduling, downtime-triggered replanning, productivity | **PARTIAL** | `GET /yard/equipment` returned 200 with persisted rows. Crane scheduling, downtime-triggered replanning and moves-per-crane metrics not verified. | FACT + INFERENCE |

---

## 4. Non-functional and security requirements

| ID | Requirement scope | Status | Recorded evidence / gap | Class |
|---|---|---|---|---|
| NFR-001 / PRF-001 | Response-time targets | **NOT VERIFIED** | No load or latency measurement was run. E2E route timings are not P95 measurements and must not be presented as compliance evidence. | FACT |
| NFR-002 / SCL-001 | 10k containers, 1M history records, throughput | **NOT VERIFIED** | Live dataset is small (80 containers, 12 movements). No volume or throughput test was run. | FACT |
| NFR-003 / AVL-001-002 | Uptime, RTO/RPO, single-service failure degradation | **PARTIAL** | All services healthy and UI error/degraded states verified by E2E. Uptime, RTO/RPO and real failure injection were not measured. | FACT + INFERENCE |
| SR-001.1-001.3, NFR-004.1 | Authentication + RBAC | **VERIFIED** for representative endpoints | 401 unauthenticated, admin/viewer login 200, viewer reads allowed, viewer writes/admin reads 403 (5 probes), `RolePermissionsTest` passed, authority namespace aligned to dotted plural names. Complete all-endpoint enumeration was not performed. | FACT + SOURCE-DERIVED |
| SR-001.2 | 15-minute access / 7-day refresh | **SOURCE-DERIVED** | Identity config defaults `PT15M` / `P7D`; rotation guard added. Token lifetime was not clock-tested. | SOURCE-DERIVED |
| SR-001.4, NFR-004.4 | Service-to-service API keys + mTLS | **NOT VERIFIED** | No mTLS/API-key handshake test was run; JWT is verified for user requests. | FACT |
| SR-001.5-001.7 | Rate limit, lockout, password policy | **PARTIAL** | 5/window login limit observed during E2E harness tuning; password policy logic is source-derived. Lockout and complexity enforcement were not independently probed. | FACT + SOURCE-DERIVED |
| SR-002.1, NFR-004.2 | TLS 1.3 in transit | **NOT VERIFIED** | Local demo uses plain HTTP; no TLS handshake evidence. | FACT |
| SR-002.2 / SEC-002 | Sensitive fields encrypted at rest | **NOT VERIFIED** | No at-rest encryption verification was performed. | FACT |
| SR-002.3-002.5 | Role-filtered data, no sensitive URL/log data | **PARTIAL** | RBAC probes passed; token reveal removed from UI. A full data-leak log/URL audit was not performed. | FACT + SOURCE-DERIVED |
| SR-003.1 | Server-side validation on all inputs | **PARTIAL** | Invalid ISO 6346 container number returned 400 and created no row; frontend validation added. Bean-validation gaps remain on some gate/yard/preference DTOs (RS-01). | FACT + SOURCE-DERIVED |
| SR-003.2 | Parameterized queries only | **PARTIAL** | Persistence is JPA/repository-based by source inspection; no exhaustive SQL-string audit was run. | SOURCE-DERIVED |
| SR-003.3 | ISO 6346 container IDs | **VERIFIED** | Invalid check digit `MSKU0000000` rejected with 400 in live probe and E2E journey. | FACT |
| SR-003.4-003.5 | Upload scanning/size limit, 1 MB JSON limit | **NOT VERIFIED** | Not exercised. | FACT |
| SR-004.1-004.5 | Audit logging, correlation IDs, no secrets in logs | **PARTIAL** | Correlation IDs and state-change event logs observed in reactor output. Append-only/tamper-evident store, 12-month retention and exhaustive redaction proof were not verified. No credential/token/private key values were printed by this audit. | FACT + INFERENCE |
| SR-005.1-005.5 | Rate limit, CORS, security headers, versioning, signing | **PARTIAL** | Login rate limit observed; `/api/v1/` versioning is used. CORS/header policy and critical-operation signing were not verified. | FACT + SOURCE-DERIVED |
| SR-006 / MNT-002 | Secrets, CI/CD, Docker, network segmentation | **PARTIAL** | CI backend step pins test DB and supplies password from secret/fallback; CI and full local verification passed. Image scanning and network-segmentation proof were not produced. | FACT + SOURCE-DERIVED |
| SR-007 / FR-005.2 | DG flags, seal status, customs hold gate-out | **PARTIAL** | DG field and customs gate-out validation endpoint verified. Seal-status workflow and IoT tamper alerts were not live-tested. | FACT + SOURCE-DERIVED |
| NFR-005.1 / INT-001 | EDIFACT support | **PARTIAL** | Parser source supports COPRAR, COPARN, COARRI and CODECO; test evidence covers COPRAR/COPARN. CUSCAR/CUSDEC are not implemented in the parser. | SOURCE-DERIVED |
| NFR-005.2 / INT-002 | OpenAPI 3.0 specification | **NOT VERIFIED** | No generated OpenAPI artifact was validated in this pass. | FACT |
| NFR-005.3 / INT-002 | WebSocket real-time updates | **VERIFIED** | STOMP integration test passed; dashboard realtime client has focused tests; E2E route coverage completed. | FACT |
| NFR-005.4 / INT-003 | MQTT sensor ingestion | **NOT VERIFIED** | Simulated IoT via service endpoints and DB rows verified; MQTT was not exercised. | FACT |
| MNT-001 / NFR-006.2 | 80%+ business-logic coverage | **NOT VERIFIED** | Tests exist and pass, but no coverage report was generated. | FACT |
| MNT-001 / NFR-006.1 | Javadoc/OpenAPI for public APIs | **PARTIAL** | Some public APIs are documented in source and `ARCHITECTURE.md`; 100% coverage not verified. | SOURCE-DERIVED |
| MNT-002 / OPS-001 | Flyway, monitoring, tracing, health checks | **PARTIAL** | Flyway ran in isolated DB; Prometheus/Grafana/Jaeger returned 200; actuators expose health. Three migrations are not fully self-contained (RS-06); alert thresholds not verified. | FACT + SOURCE-DERIVED |
| OPS-002 | Operations/user documentation | **PARTIAL** | `ARCHITECTURE.md`, `README.md` and this pack exist; older root/history reports still contain superseded counts and findings (RS-11). | FACT + INFERENCE |

---

## 5. Defect prioritization close-out

**FACT:** The priority scale and full fix register are in `REVIEW2-FIXES.md` §1-2.

| Priority | Close-out status |
|---|---|
| **P0** | None open. |
| **P1** | All identified P1 defects fixed and re-verified: CI test DB pinning, service-count/table-count docs, Rabbit topology bootstrap, test/E2E wiring, backend RBAC authority cleanup, `200 OK` status contracts, frontend contract alignment, and frontend regression hygiene. |
| **P2** | Disclosed residuals remain: validation gaps, reflected error details, partial binding parity, doc path/field drift, quota race, migration self-containment, and unverified NFR/security measurements. |
| **P3** | UX/data polish remains: no vessel registration form, no container-movements table, no modal focus trap, one E2E BLOCKED row caused by missing `PENDING` appointment fixture. |
| **P4/P5** | Historical reports contain superseded findings; retained as history and superseded by this pack. |

---

## 6. Evaluation-safe claims

**FACT — safe to claim:** the live demo starts and is healthy; all backend and frontend automated checks pass; representative CRUD/read/authorization behavior is backed by persisted rows; RBAC is enforced at the service side with identity-issued dotted authorities; key operational routes and failure states are browser-verified.

**INFERENCE — safe with qualification:** the corrected contracts and additive seed make the demo path reproducible. Qualify with “in the local Docker demo” and cite R2E-05/R2E-06/R2E-07/R2E-08.

**FACT — do not claim:** Review-2 rubric compliance, TLS 1.3, mTLS/API-key service auth, at-rest encryption, tamper-evident audit storage, 99.5% uptime, 50+ concurrent users, 80% coverage, full OpenAPI 3.0 conformance, or complete CRUD for every entity. These are **NOT VERIFIED** in this pass.

---

## 7. Related documents

- `REVIEW2-FIXES.md` — applied fixes, priority scale, residuals.
- `REVIEW2-CRUD-MATRIX.md` — endpoint/persistence/CRUD coverage and DB snapshot.
- `REVIEW2-EVIDENCE.md` — dated commands, outputs and artifact locations.
- `DEMO-GUIDE.md` — reproducible evaluation walkthrough.

---

*End of Review-2 audit.*
