# SmartPortX Microservice Security Audit

**Audit date:** 2026-11-28  
**Scope:** `identity`, `container`, `yard`, `gate`, `vessel`, `integration`, `notification`, `eureka`, `gateway` and dashboard-facing APIs; service-side authentication/authorization, input handling, data access, messaging, WebSockets, actuator/config exposure and common web vulnerability classes.  
**Method:** Source/config inspection, static pattern searches, isolated PostgreSQL-backed tests and non-destructive runtime probes. No live database or production keystore was touched. No secret values are reproduced.

## 1. Classification key

- **FACT** — directly verified in code, configuration, tests, or runtime response.
- **INFERENCE** — conclusion from verified facts; reasoning stated.
- **ASSUMPTION** — explicitly flagged unverified belief.
- **DESIGN PROPOSAL** — remediation applied or recommended by this audit.

## 2. Common service security posture

| Control | Evidence | Classification |
|---|---|---|
| Resource-server authentication | All seven domain services plus identity disable CSRF, use stateless sessions, permit only health/info (and network-restricted Prometheus), and require authentication for `anyRequest()`. | **FACT** — `*/src/main/java/.../config/SecurityConfig.java` (for example `container/.../SecurityConfig.java:68-76`); direct downstream runtime probe returned 401 |
| JWT validation | Every resource server builds `NimbusJwtDecoder` with `AccessTokenValidators.forIssuer(issuer)`; this now enforces issuer, timestamps, `type=access`, `aud=smartportx-api`. | **FACT** — `AccessTokenValidators.java` and each service `SecurityConfig.java` |
| Method security | Services enable `@EnableMethodSecurity` and use `@PreAuthorize` on mutations/admin routes; converters map JWT roles to `ROLE_*` and permissions to plain authorities. | **FACT** — service `SecurityConfig.java` and controllers |
| Error handling | `JsonProblemHandler`/`GlobalExceptionHandler` return problem+json and avoid leaking raw tokens/password material. | **FACT** — common/service error handlers; `RabbitInboundEventSourceTest` |
| Actuator | `health`, `info` public; `prometheus` allowed only from configured monitoring networks; other management endpoints not exposed (`include: health,info,metrics,prometheus`). | **FACT** — each `application.yml` and `SecurityConfig.java`, `MonitoringNetworkAccessTest` |
| Configuration secrets | Database, RabbitMQ, JWT keystore and monitoring settings are supplied through environment-variable placeholders; no `.env` contents were read or printed. | **FACT** — `application*.yml`, `docker-compose.yml` |
| Input validation | Write endpoints use `@Valid @RequestBody`; DTOs are records; no unbounded reflective binder was found. | **FACT** — controller sources across services |
| Data access | JPQL queries use named parameters; Java `+` occurrences are static string fragments, not user-concatenated SQL (for example `DischargeContainerRepository.java:16-28`). | **FACT** — repository sources and repository-wide grep |

## 3. Findings

### SX-SVC-001 — MEDIUM — Resource-server token purpose validation was incomplete before remediation

- **Location:** All service `SecurityConfig.java` decoders plus `smartportx-common/.../AccessTokenValidators.java`.
- **Evidence (FACT):** Baseline validators checked issuer and default timestamp rules and rejected `type=refresh`, but did not require `type=access` or audience.
- **Attack scenario (INFERENCE):** A validly signed future non-access JWT from the same issuer with roles could be accepted as a service credential. No currently issued token exploited this.
- **Fix applied (DESIGN PROPOSAL):** Shared policy now requires explicit access type and platform audience; all services reuse it.
- **Status:** **Fixed and verified** by `AccessTokenValidatorsTest` and each service's security tests.
- **Proving tests:** `AccessTokenValidatorsTest` (8 cases), service security configuration tests, gateway edge tests. All service test fixtures and decoders were also switched to the shared policy so this control is exercised in every module, not only in `common`/gateway.

### SX-SVC-002 — MEDIUM — Service authorization clauses reference undefined roles/authorities

- **Location / evidence (FACT):** `quota`/`check-in`/`appointment` controllers reference `GATE_SUPERVISOR`; `VesselController` references `VESSEL_PLANNER` and `vessel:read`; integration controllers reference `integration:read` / `integration:write`. The authoritative role enum defines only five roles and the permission map uses dot-separated names.
- **Impact (INFERENCE):** Fail-closed but misleading policy; intended roles/authorities may be denied. No privilege escalation was demonstrated because the unknown terms evaluate false.
- **Status:** **Open — documented** (see `SMARTPORTX-AUTHORIZATION-RBAC-AUDIT.md`, SX-AUTHZ-001). Fixing changes authorization semantics and must be coordinated across identity, gateway and tests.

### SX-SVC-008 — HIGH — Refresh tokens survived account disablement and lockout

- **Location:** `smartportx-identity/src/main/java/com/smartportx/identity/service/RefreshTokenService.java:57-67`, `AccountSecurity.java:29-31`.
- **Evidence / attack scenario (FACT + INFERENCE):** see `SMARTPORTX-JWT-IMPLEMENTATION-AUDIT.md` SX-JWT-006. Progressive auto-disable bypassed the token-revoking admin path, allowing refresh to continue issuing access tokens.
- **Fix applied (DESIGN PROPOSAL):** refresh now re-checks enabled/locked state, revokes the family and fails closed with 401.
- **Status:** **Fixed and verified** by `AuthFlowIntegrationTest.refreshIsDeniedAfterProgressiveAutoDisable` and `refreshIsDeniedWhileAccountIsTemporarilyLocked`.

### SX-SVC-009 — HIGH — Compose default created predictable demo accounts

- **Location / evidence (FACT):** `docker-compose.yml:204-206` defaulted `SEED_DEMO_USERS` to `true` under the `docker` profile; seeder/production validators did not treat `docker` as production.
- **Fix applied (DESIGN PROPOSAL):** default changed to `false`; explicit opt-in still works for `.env.example` and CI.
- **Status:** **Fixed and verified** by `DemoDataSeederProductionGuardTest.dockerProfileWithoutExplicitOptInDoesNotSeed`.

### SX-SVC-010 — LOW — Quota adjustment accepted client-controlled audit attribution

- **Location / evidence (FACT):** `QuotaController.java:53` previously trusted `request.adjustedBy()`.
- **Fix applied (DESIGN PROPOSAL):** attribution is derived only from the authenticated JWT subject.
- **Status:** **Fixed and verified** by `GateQueueQuotaIntegrationTest.adjust_ignoresClientSuppliedAttribution`.

### SX-SVC-011 — MEDIUM — Notification preference DTO is not validated

- **Location:** `smartportx-notification/src/main/java/com/smartportx/notification/web/NotificationPreferenceController.java:33-39`, `web/dto/NotificationPreferencesDto.java:8-19`.
- **Evidence (FACT):** `PUT /api/v1/notifications/preferences` accepts the body without `@Valid`, and the DTO has no Bean Validation constraints on contact strings or category map size.
- **Impact (INFERENCE):** oversized or malformed preference data can be persisted; abuse potential if email/SMS/push channels are implemented later.
- **Status:** **Open — documented hardening item**. Adding limits requires a product decision on acceptable sizes and may reject previously accepted payloads.
- **Proving test for future work:** submit oversized `emailAddress`, `smsNumber` and `categories` values and assert 400 with a stable problem code.

### SX-SVC-012 — MEDIUM — Integration service read endpoints are broader than the gateway route matrix

- **Evidence / impact (FACT + INFERENCE):** see `SMARTPORTX-AUTHORIZATION-RBAC-AUDIT.md` SX-AUTHZ-008. Direct service-port access can bypass the gateway's ADMIN-only integration route for authenticated non-admin users.
- **Status:** **Open — documented**; loopback binding limits default exposure.

### SX-SVC-003 — LOW — Service ports are published directly to the host in Docker Compose

- **Evidence (FACT):** `docker-compose.yml` publishes ports for identity, yard, gate, container, vessel, integration and notification in addition to the gateway.
- **Attack scenario / impact (INFERENCE):** Direct-to-service requests bypass gateway rate limiting and role routing. However, each service independently validates JWTs and applies method security; the baseline runtime probe confirmed direct unauthenticated requests receive 401.
- **Status:** **Verified defence in depth / no change required for demo topology**. Production should restrict service ports to the internal network.

### SX-SVC-004 — INFORMATIONAL — RabbitMQ inbound events fail closed without payload leakage

- **Evidence (FACT):** `RabbitInboundEventSource.java:40-49` deserializes into `DomainEvent<JsonNode>` and wraps parse failures as `AmqpRejectAndDontRequeueException("Malformed domain event")`. `RabbitInboundEventSourceTest.malformedPayloadIsRejectedWithoutLeakingItThroughLogsOrException` asserts that the untrusted marker is absent from logs and the exception has no cause.
- **Status:** **Verified**.

### SX-SVC-005 — INFORMATIONAL — WebSocket/STOMP authorization is service-side

- **Evidence (FACT):** `JwtStompChannelInterceptor.java:53-88` authenticates CONNECT/STOMP frames with a Bearer token (native `Authorization` or `token` header), attaches the principal, and authorizes SUBSCRIBE destinations through `TopicAuthorizationService`. `WebSocketConfig.java:19-39` restricts browser origins via `smartportx.websocket.allowed-origins`.
- **Status:** **Verified** by `TopicAuthorizationServiceTest` covering all five roles, unmatched destinations and null/empty inputs.

### SX-SVC-006 — INFORMATIONAL — No evidence of SQL injection, unsafe deserialization, SSRF, path traversal or dangerous XSS sinks

- **Evidence (FACT):**
  - Repository-wide grep found no native dynamic SQL construction from user input; JPQL uses `@Param`.
  - No `ObjectInputStream`, `XMLDecoder`, `DocumentBuilder`, `ScriptEngine`, `eval`, `innerHTML`, `document.write` or `dangerouslySetInnerHTML` usage was found in audited Java/Dashboard sources.
  - Outbound `RestClient` base URLs are configuration-driven (`smartportx.clients.*.base-url`), not request parameters.
  - No file/path endpoints accepting user-controlled filesystem paths were found.
- **Status:** **Verified by static inspection**; no finding raised.

### SX-SVC-007 — INFORMATIONAL — Production-only guards prevent accidental demo data and weak keys

- **Evidence (FACT):** `KeyRepositoryProductionGuardTest` and `DemoDataSeederProductionGuardTest` verify that `prod` requires a complete keystore and never seeds demo users even when the demo flag is set.
- **Status:** **Verified**.

## 4. Per-service quick matrix

| Service | JWT validator after fix | Method security | Notable service-specific control / note |
|---|---|---|---|
| identity | Shared policy | Yes | BCrypt(12), lockout, password history, refresh hashing, production keystore guard |
| container | Shared policy | Yes on register/update/delete/movements/status | Read endpoints authenticated; gateway test matrix differs from production (see SX-GW-005) |
| yard | Shared policy | Yes on optimization/equipment/mutations | Prometheus network-restricted |
| gate | Shared policy | Yes on check-in/out/appointments/quota management | Undefined `GATE_SUPERVISOR` clauses (SX-SVC-002) |
| vessel | Shared policy | Yes on create/update/delete/planning | Undefined `VESSEL_PLANNER` and `vessel:read` clauses (SX-SVC-002) |
| integration | Shared policy | Yes on customs/EDIFACT/IoT writes | Undefined `integration:*` clauses; gateway restricts route to ADMIN |
| notification | Shared policy | Yes on testimonials/admin operations | STOMP CONNECT/SUBSCRIBE JWT + topic authorization; origin allow-list |
| eureka | N/A registry | Basic/security tests | `EurekaSecurityTest` covers health/info and registry access posture |
| gateway | Shared reactive policy | Path-level RBAC | Edge filter, header injection/stripping, rate limiting, fail-closed default routes |

## 5. Verification evidence

**Final verification (FACT):** full reactor `mvn -B -ntp verify` passed all 11 modules (393 tests, 0 failures/errors/skips), covering every domain service against the shared token policy, STOMP/RabbitMQ controls, production guards and the new quota-attribution test.

## 6. Microservice assessment

**INFERENCE:** Every domain service independently verifies access JWTs and enforces method-level authorization, so gateway compromise or misconfiguration alone does not grant downstream access. Confirmed defects in this layer—incomplete token-purpose validation, disabled-account refresh, demo seeding defaults and client-controlled quota attribution—are fixed and tested. Remaining issues are authorization-expression drift (SX-SVC-002), preference DTO validation (SX-SVC-011), direct-service integration exposure (SX-SVC-012), demo port exposure (SX-SVC-003) and operational limitations documented in the gateway/authentication reports. No SQLi, XSS, SSRF, unsafe deserialization, path traversal or raw-secret logging evidence was found.
