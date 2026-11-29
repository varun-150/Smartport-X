# SmartPortX — Review-3 Individual Viva Preparation

> **Reconciliation note (2026-11-29):** The original statements below were written from the local `main` working tree before the GitHub default branch `master` was fetched at `ca1ec5b`. `master` contains Render blueprints (`render.backend.yaml`, `render.frontend.yaml`), deployment Dockerfiles under `deploy/`, and dashboard Render assets. These are **cloud deployment preparation artifacts only**; they do not prove a deployed environment, URL, TLS, or successful cloud smoke test. Wording such as "no cloud manifests" is therefore scoped to the original local `main` working tree. No cloud deployment is claimed.

**Date:** 2026-11-29  
**Purpose:** Short, source-based answers for individual defense. No unverified personal credit, deployment claim, credential, or fabricated contribution is included.  
**Evidence keys:** `R3E-01`…`R3E-12` resolve in `REVIEW3-COMPLETE-AUDIT-REPORT.md` §2. Source files are named in each answer.  
**Rule:** If a question asks for something not evidenced, answer the boundary directly instead of guessing.

---

## A. Architecture and domain

**Q1. What is SmartPortX?**  
A service-based maritime container operations platform: seven domain services plus gateway and Eureka, PostgreSQL schema-per-service, RabbitMQ events, React dashboard, and local Docker Compose deployment. `README.md:3-6`, `ARCHITECTURE.md:10-35`.

**Q2. What are the seven domain services?**  
Identity, Yard, Gate, Container, Vessel, Integration, and Notification. Gateway and Eureka are infrastructure apps. `ARCHITECTURE.md:12-24`.

**Q3. Why is this service-based rather than a monolith?**  
Each service is an independently deployable Spring Boot app with its own schema and contracts; the architecture records this as decision D-015. `ARCHITECTURE.md:10`, `.smartport/ARCHITECTURE-OVERVIEW.md`.

**Q4. How do services communicate?**  
REST through the gateway for transactional paths, RabbitMQ CloudEvents-style events for asynchronous domain events, and WebSocket/STOMP for real-time dashboards. `ARCHITECTURE.md:27`.

**Q5. How is data isolated?**  
PostgreSQL uses schema-per-service, described as seven schemas and 31 application tables. `ARCHITECTURE.md:25`; 16 application-table counts were recorded by the Review-3 probe (`R3E-06`).

**Q6. What does the gateway do?**  
Routing, JWT validation, rate limiting, CORS, WebSocket proxying, and resilience behavior. `ARCHITECTURE.md:15`; gateway tests in `smartportx-gateway/src/test`.

**Q7. What does the integration service do?**  
EDIFACT adapters, IoT simulation, and customs adapters. `ARCHITECTURE.md:22`; MQTT protocol ingestion is not proven (`REVIEW3-NEW-FEATURES-REPORT.md §1`).

**Q8. What observability exists?**  
Micrometer/Prometheus, Grafana, OpenTelemetry/Jaeger, structured logs with correlation IDs. Local health checks for all three observability UIs returned 200 (`R3E-07`, `ARCHITECTURE.md:33`).

---

## B. Security and authorization

**Q9. What authentication algorithm is used?**  
JWT RS256 with JWKS from identity, 15-minute access tokens and rotating refresh tokens. `ARCHITECTURE.md:29`, `SMARTPORTX-JWT-IMPLEMENTATION-AUDIT.md`.

**Q10. Where is authorization enforced?**  
At the gateway and again in service methods using Spring Security annotations. Examples: vessel create `hasAnyRole('ADMIN','TERMINAL_OP')`, quota adjust `hasRole('ADMIN')`. `VesselController.java:55`, `QuotaController.java:44`.

**Q11. Why is service-side authorization important if the gateway validates JWT?**  
Gateway checks token validity and route policy; service annotations enforce domain-specific actions. This prevents a route-policy mistake from becoming an authorization bypass. `SMARTPORTX-API-GATEWAY-SECURITY-AUDIT.md`, `SMARTPORTX-AUTHORIZATION-RBAC-AUDIT.md`.

**Q12. What roles exist in the current implementation?**  
`ADMIN`, `TERMINAL_OP`, `YARD_MANAGER`, `GATE_OPERATOR`, and `READONLY`; unreachable legacy role names were removed in the Review-2 baseline. `ARCHITECTURE.md:29`, `REVIEW2-FIXES.md`.

**Q13. What authority namespace does identity issue?**  
Dotted plural authorities such as `vessels.read`; service checks use those values where appropriate. `RolePermissions.java`, `AccessTokenValidators.java`, `VesselController.java:63`.

**Q14. How does quota adjustment attribute the actor?**  
The browser omits `adjustedBy`; the gate service derives `adjusted_by` from the authenticated JWT. `quotaApi.ts`, `quotaApi.test.ts`, `QuotaService.java`.

**Q15. How are demo credentials handled?**  
Usernames `admin` and `viewer` are documented; password values are read from CI/locale environment into process memory and never printed in Review-3 documents. `DEMO-GUIDE.md:11`, `REVIEW3-GITHUB-AUDIT.md §4`.

**Q16. What happens in prod if the keystore is missing?**  
`KeyRepository` fails closed with `IllegalStateException` when the `prod` profile is active and keystore configuration is missing or incomplete. `KeyRepository.java:36-84`.

**Q17. Can demo users be seeded in prod?**  
No. `DemoDataSeeder` refuses demo-user creation under the `prod` profile even if the seed flag is enabled. `DemoDataSeeder.java:38-42`.

**Q18. Did the credential scan find private keys?**  
No private-key block was found; keyword hits were in demo/CI/placeholder/doc contexts, and no values were printed. `REVIEW3-GITHUB-AUDIT.md §4`.

---

## C. Review-3 new features

**Q19. What three features were selected for Review-3?**  
Vessel registration UI, container movement history UI, and admin gate-quota adjustment UI. `REVIEW3-NEW-FEATURES-REPORT.md §1`.

**Q20. Why were these features selected?**  
Each exposes an existing authoritative backend capability, crosses browser/gateway/service/DB boundaries, and closes a Review-2 residual without inventing business rules. `REVIEW2-FIXES.md RS-08`, `REVIEW3-NEW-FEATURES-REPORT.md §1`.

**Q21. What backend endpoint does vessel registration call?**  
`POST /api/v1/vessels`, restricted to `ADMIN`/`TERMINAL_OP`; an invalid IMO was rejected with HTTP 400 in the probe. `VesselController.java:55`, `R3E-06`.

**Q22. What frontend bug was fixed for vessel registration?**  
The TypeScript `VesselType` union used UI-only values; it was corrected to backend values `CONTAINER`, `BULK`, `TANKER`, `GENERAL`, `ROLL_ON_ROLL_OFF`. `types/vessel.ts`, `REVIEW3-IMPLEMENTATION-REPORT.md B-01`.

**Q23. Where is movement history shown?**  
On the container detail page at `/containers/{id}`, using `containerApi.movements(id)` and the existing normalizer. `features/containers/index.tsx`, `REVIEW3-NEW-FEATURES-REPORT.md §3`.

**Q24. What table backs movement history?**  
`smartportx_container.container_movements`; the probe recorded persisted rows in the 16-table snapshot and a live `GET .../movements` returned 200. `R3E-06`, `REVIEW3-NEW-FEATURES-REPORT.md §3`.

**Q25. Why does the quota page always send a date?**  
The backend default date is hard-coded and stale; an explicit UTC date prevents an accidentally empty quota page. `QuotasPage.tsx`, `quotaApi.ts`, `R3E-06`.

**Q26. What does the quota adjustment payload contain?**  
Only `newMaxAppointments` and an optional trimmed `reason`; it never contains `adjustedBy`. `quotaApi.ts`, `quotaApi.test.ts`.

**Q27. What validation was demonstrated for quota adjustment?**  
List with explicit date returned 200; negative cap returned 422; viewer adjustment returned 403. No live cap mutation was performed. `R3E-06`.

**Q28. Did the new features use fake data?**  
No. The UI reads/writes through existing gateway APIs and persisted service data. Positive live mutations for vessel create and quota adjust were intentionally avoided. `REVIEW3-NEW-FEATURES-REPORT.md §2-4`.

**Q29. Are these features “integrated” rather than isolated pages?**  
Yes: each crosses frontend route guard, gateway authentication, service-side authorization, validation, and persistence. `REVIEW3-IMPLEMENTATION-REPORT.md §4`.

---

## D. Testing and validation

**Q30. What frontend checks passed?**  
`npm.cmd ci` (0 vulnerabilities), `npm.cmd run lint` (0 warnings/0 errors on 65 files), `npm.cmd test` (15 files / 93 tests), `npm.cmd run build` (succeeded). `R3E-03`.

**Q31. What browser E2E result is recorded?**  
Final run: Playwright `35 passed`; ledger 40 `PASS`, 0 `FAIL`, 0 `BLOCKED`. `R3E-04`.

**Q32. What did the CRUD probe verify?**  
36 probes through the gateway: 26×200, 1×401, 6×403, 2×400, 1×422, plus 16 table counts. `R3E-06`.

**Q33. Did the probe mutate live data?**  
No valid persistent create, delete, truncate, or overwrite was issued; negative probes were rejected before persistence. `scripts/review2-crud-probe.ps1`, `REVIEW3-IMPLEMENTATION-REPORT.md §6`.

**Q34. What backend verification was run?**  
Full reactor `mvn -B clean verify` in the Java 25 Maven container with `TEST_DB_HOST=smartportx-audit-db-20261128`. Exact historical final result is in `REVIEW3-TESTING-AND-VALIDATION.md §3`; the close-out revalidation is in `REVIEW3-VERIFICATION-MATRIX.md`.

**Q35. Why use an isolated test database?**  
Backend tests may mutate data; the workspace instructions require an isolated PostgreSQL instance and forbid using the live/demo database. `AGENTS.md`, `REVIEW3-CLOUD-DEPLOYMENT-GUIDE.md §5.1`.

**Q36. Are there known test limitations?**  
Yes. A rapid E2E repeat once hit the gateway rate limiter (`429`); Vite websocket proxy warnings are non-fatal; no 80% coverage claim was measured. `R3E-04`, `REVIEW3-TESTING-AND-VALIDATION.md`.

**Q37. What bug in the E2E harness was fixed?**  
The gate modal journey clicked a nonexistent `Confirm` action; it now uses the available `Cancel` action. `full-system-validation.spec.ts`, `REVIEW3-IMPLEMENTATION-REPORT.md G-07`.

---

## E. Deployment, GitHub, and honesty

**Q38. Is SmartPortX cloud-deployed?**  
No. Local Docker Compose is verified; no cloud target, deployed URL, ingress/TLS config, secret manager, or deploy workflow was found. `R3E-09`, `REVIEW3-CLOUD-DEPLOYMENT-GUIDE.md §1`.

**Q39. What deployment status is truthful?**  
Local deployment `PASS`; cloud deployment `UNVERIFIED`; overall criterion 4 `PARTIAL`. `REVIEW3-COMPLETE-AUDIT-REPORT.md §6-7`.

**Q40. What startup command should an evaluator use?**  
`docker compose up -d` from the repository root, then use the health URLs in `REVIEW3-TECHNICAL-DEMONSTRATION-GUIDE.md §2`. `docker-compose.yml`.

**Q41. What is the GitHub state?**  
Local `main` at `234e189`, origin configured, dirty tree, several unmerged remote-tracking branches, no commit/push/merge performed. `R3E-01`, `R3E-10`.

**Q42. Why is criterion 5 not `PASS`?**  
Demo and viva evidence are ready, but the GitHub baseline is not clean/pushed and remote branches are unreconciled. `REVIEW3-GITHUB-AUDIT.md §5`.

**Q43. Did you deploy or push anything?**  
No. Deployment/push/merge/commit were outside the authorized scope and are explicitly recorded as not performed. `REVIEW3-IMPLEMENTATION-REPORT.md §6`, `REVIEW3-GITHUB-AUDIT.md`.

**Q44. What would make cloud deployment `PASS`?**  
A named target, prod config with real keystore/secrets, ingress/TLS, deploy pipeline, and dated post-deploy smoke evidence. `REVIEW3-CLOUD-DEPLOYMENT-GUIDE.md §4`.

**Q45. What should you not claim in viva?**  
Do not claim a deployed URL, TLS runtime proof, Kubernetes/Helm/Terraform, MQTT protocol proof, clean pushed GitHub baseline, 80% coverage, or exhaustive CRUD. `REVIEW3-COMPLETE-AUDIT-REPORT.md §8`.

---

## F. Short personal-contribution script

**FACT — use only these recorded statements:**

1. “I kept SmartPortX separate from HarborFlow; there was no rename, merge, or artifact copying.” `AGENTS.md`, `REVIEW3-IMPLEMENTATION-REPORT.md §6`.
2. “I wired three previously unexposed backend capabilities into the dashboard: vessel registration, container movement history, and admin quota adjustment.” `REVIEW3-NEW-FEATURES-REPORT.md`.
3. “I corrected the vessel-type contract and kept quota attribution service-side.” `REVIEW3-IMPLEMENTATION-REPORT.md B-01, B-04`.
4. “I added/updated unit and browser coverage for those features and a non-destructive API/DB probe.” `R3E-03`…`R3E-07`.
5. “I recorded exact verification results and limitations in dated Review-3 documents.” `REVIEW3-*.md`.
6. “I did not commit, push, merge, deploy, delete data, or disclose credentials.” `R3E-01`, `R3E-10`, `R3E-11`.

**INFERENCE:** This script is defensible because every statement maps to a recorded file or evidence ID rather than an unverifiable personal assertion.

---

*End of Review-3 individual viva preparation.*
