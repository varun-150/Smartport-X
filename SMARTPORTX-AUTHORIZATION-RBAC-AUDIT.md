# SmartPortX Authorization / RBAC Audit

**Audit date:** 2026-11-28  
**Scope:** Five defined roles (`ADMIN`, `TERMINAL_OP`, `YARD_MANAGER`, `GATE_OPERATOR`, `READONLY`), gateway path-level role gates, service-side method security, resource ownership/IDOR, STOMP topic authorization, and cross-service consistency.  
**Method:** Source and configuration inspection plus isolated tests and non-destructive runtime probes. No live/demo data was modified.

## 1. Classification key

- **FACT** — directly verified in code, configuration, tests, or runtime response.
- **INFERENCE** — conclusion from verified facts; reasoning stated.
- **ASSUMPTION** — explicitly flagged unverified belief.
- **DESIGN PROPOSAL** — remediation applied or recommended by this audit.

## 2. Verified role model

The identity service is authoritative for roles and permissions. `RoleName.java:3-9` defines exactly five roles. `RolePermissions.java:9-45` maps each role to dot-separated permissions such as `vessels.read`, `yards.write`, `gates.read`. Resource-server converters turn JWT `roles` into `ROLE_*` authorities and JWT `permissions` into matching plain authorities (for example `smartportx-vessel/.../SecurityConfig.java:44-63`). The gateway independently gates routes using role names from the JWT (`JwtEdgeFilter.java`).

| Role | Production gateway access (FACT — `smartportx-gateway/src/main/resources/application.yml:112-140`) | Service-side enforcement examples |
|---|---|---|
| `ADMIN` | All configured routes, including `/api/v1/users` and `/api/v1/integration` | `UserAdminController` class-level `hasRole('ADMIN')`; integration and vessel mutation rules |
| `TERMINAL_OP` | Yard, gate, appointments, quotas, containers, vessels, schedules, discharge plans, notifications, testimonials; integration is gateway-restricted to `ADMIN` | Container and vessel mutations `hasAnyRole('ADMIN','TERMINAL_OP')`; yard/gate mutation rules |
| `YARD_MANAGER` | Yard, containers, notifications, testimonials | Yard optimization `hasAnyRole('ADMIN','YARD_MANAGER')`; yard mutations `ADMIN`/`YARD_MANAGER`/`TERMINAL_OP` |
| `GATE_OPERATOR` | Gate, appointments, quotas, containers, notifications, testimonials | Gate check-in/out `GATE_OPERATOR`/`ADMIN`; quota management `GATE_SUPERVISOR`/`ADMIN` (see SX-AUTHZ-001) |
| `READONLY` | Yard, gate, appointments, quotas, containers, vessels, schedules, discharge plans, notifications, testimonials; not `/api/v1/users` or `/api/v1/integration` | Read endpoints generally `isAuthenticated()`; mutations gated to operational roles |

## 3. Positive controls verified

| Control | Evidence | Classification |
|---|---|---|
| Gateway role gates | `JwtEdgeFilter.requiredRoles` matches longest configured prefix and denies 403 when required roles do not intersect JWT roles. After remediation, unconfigured `/api/v1/**` paths receive an empty role list and fail closed. | **FACT** — `JwtEdgeFilter.java`, `GatewayEdgeContractTest.roleNotPermittedOnRouteYields403ProblemJson`, `unconfiguredApiPathFailsClosed` |
| Header spoofing resistance | Gateway strips client-supplied `X-User-Id`, `X-User-Role`, `X-User-Roles` and replaces them from verified JWT claims. | **FACT** — `JwtEdgeFilter.java`, `GatewayEdgeContractTest.spoofedClientHeadersAreStrippedAndReplacedWithTrustedValues` |
| Service-side authorization | Each resource server enables method security and applies `@PreAuthorize` to mutations; gateway path rules are not the only control. | **FACT** — service `SecurityConfig.java` files and controllers |
| Direct downstream access | Runtime probe without a JWT returned 401 even when gateway was bypassed. | **FACT** — baseline runtime probe |
| User administration | `/api/v1/users` is `ADMIN`-only at gateway and class-level `@PreAuthorize` on `UserAdminController`; runtime viewer request returned 403. | **FACT** — config, controller, runtime probe |
| Password ownership | `AuthService.changePassword` rejects an actor whose username differs from the target user's username. | **FACT** — `AuthService.java:114-138` |
| STOMP destinations | `TopicAuthorizationService` denies unmatched destinations, blank/null destinations, and null/empty authorities; role-specific topic tests cover all five roles. | **FACT** — `TopicAuthorizationServiceTest.java:22-160` |
| Role-less JWT | A validly signed JWT with no roles is denied on role-gated routes. | **FACT** — `GatewayEdgeContractTest.rolelessJwtIsDeniedOnRoleRestrictedRoute` |

## 4. Findings

### SX-AUTHZ-001 — MEDIUM — Authorization expressions reference roles and authorities that do not exist

- **Location / evidence (FACT):**
  - `smartportx-gate/.../web/QuotaController.java:45` and `CheckInOutController.java:28,38`, `AppointmentController.java:81,101,111,122` reference `GATE_SUPERVISOR`.
  - `smartportx-vessel/.../web/VesselController.java:98,136` reference `VESSEL_PLANNER`.
  - `VesselController.java:63,71,107,125,153,162` reference authority `vessel:read`.
  - `smartportx-integration/.../web/IotController.java:32`, `EdifactController.java:35`, `CustomsController.java:36,51,59` reference `integration:write` / `integration:read`.
  - `RoleName.java:3-9` defines only `ADMIN`, `TERMINAL_OP`, `YARD_MANAGER`, `GATE_OPERATOR`, `READONLY`; `RolePermissions.java:9-29` uses dot-separated authorities (`vessels.read`, `gates.write`, etc.), never the colon forms above.
- **Attack scenario:** No privilege escalation was demonstrated: undefined role/authority checks simply evaluate false. **INFERENCE:** the risk is authorization drift—intended users (for example a future gate supervisor) could be denied, or a reviewer could mistakenly believe a restrictive OR term grants access that it does not.
- **Impact:** Unenforceable policy clauses, inconsistent role model, and misleading security documentation.
- **Fix status:** **Open — documented design inconsistency**. A safe remediation is to replace undefined terms with the five defined roles/dot authorities or add the new roles to the identity role enum, permission map, JWT issuance, gateway route matrix and tests in one coordinated change. This was not silently altered because it changes authorization semantics.
- **Proving test:** add a parameterized test that extracts every role/authority literal from `@PreAuthorize` expressions and asserts it belongs to the union of `RoleName` values and `RolePermissions` outputs.

### SX-AUTHZ-006 — LOW — Client-supplied quota attribution could forge the audit actor

- **Location:** `smartportx-gate/src/main/java/com/smartportx/gate/web/QuotaController.java:53`.
- **Evidence (FACT):** baseline code used `request.adjustedBy() != null ? request.adjustedBy() : operatorId(authentication)`, allowing a privileged caller to attribute a capacity change to an arbitrary UUID.
- **Attack scenario / impact (INFERENCE):** corrupted audit trail and misleading investigations; no data-level privilege escalation because only ADMIN could reach the branch in practice.
- **Fix applied (DESIGN PROPOSAL):** attribution now always comes from the authenticated JWT subject; the client field is ignored.
- **Status:** **Fixed and verified**.
- **Proving test:** `GateQueueQuotaIntegrationTest.adjust_ignoresClientSuppliedAttribution` asserts the stored/returned `adjustedBy` equals the token subject even when a different UUID is supplied.

### SX-AUTHZ-007 — MEDIUM — Service test suites did not exercise the production token policy

- **Location:** `*TestSecurityConfig.java` and `*TestTokens.java` in container, yard, gate, vessel, integration and notification.
- **Evidence (FACT):** test decoders used issuer-only `JwtValidators.createDefaultWithIssuer`, and synthetic tokens omitted `type`/`aud`, while production decoders now require `type=access` and `aud=smartportx-api`.
- **Impact (INFERENCE):** service-level regressions in token-purpose enforcement would not have been caught by service integration suites.
- **Fix applied (DESIGN PROPOSAL):** all service test decoders now use `AccessTokenValidators.forIssuer(...)` and all synthetic access-token factories include the production claims; refresh-token fixtures remain purpose-specific.
- **Status:** **Fixed and verified** by the full reactor suite.
- **Proving tests:** each service's integration suite now runs against the shared production-equivalent validator, plus `AccessTokenValidatorsTest`.

### SX-AUTHZ-008 — MEDIUM — Direct service ports expose integration reads that the gateway restricts to ADMIN

- **Location:** `docker-compose.yml` published service ports; `smartportx-integration/src/main/java/.../EdifactController.java:44`, `CustomsController.java:45,65`; `smartportx-integration/.../SecurityConfig.java:35-41`.
- **Evidence (FACT):** gateway restricts `/api/v1/integration/**` to ADMIN, but integration read endpoints use `isAuthenticated()` or `isAuthenticated() or hasAuthority('integration:read')`. The authority name is not issued by identity (see SX-AUTHZ-001), so any valid access token can read those endpoints when the service port is reachable directly.
- **Attack scenario / impact (INFERENCE):** a non-admin user with a valid token can bypass the gateway's ADMIN-only route by calling the published service port. Loopback binding limits default exposure.
- **Status:** **Open — documented**. Fixing requires aligning service-side authority checks with issued permissions; changing them here would alter authorization semantics.
- **Proving test for future work:** send a READONLY access token directly to integration EDIFACT/customs read endpoints and assert 403.

### SX-AUTHZ-009 — LOW — Access-token lifetime is not shortened by logout or password change

- **Evidence (FACT):** refresh families are revoked, but no `jti` deny-list exists; access TTL remains 15 minutes.
- **Impact (INFERENCE):** a stolen access token remains usable briefly after session termination. No privilege-escalation defect observed.
- **Status:** **Open — documented limitation** (see SX-AUTH-009 in the authentication audit).

### SX-AUTHZ-002 — MEDIUM — Gateway test profile role matrix diverges from production

- **Evidence (FACT):** `smartportx-gateway/src/main/resources/application.yml:125-126` permits `READONLY` on `/api/v1/containers`, while `src/test/resources/application-test.yml:31-32` permits only `ADMIN` and `TERMINAL_OP`. `GatewayEdgeContractTest.readonlyRoleIsForbiddenOnContainerRoute` therefore proves the test matrix, not the production matrix. The baseline runtime probe against the deployed stack returned HTTP 200 for a viewer on `/api/v1/containers`, matching production config.
- **Attack scenario / impact (INFERENCE):** False confidence in tests: a production role route can be broader than the automated suite implies. This is a test-fidelity issue, not an active bypass; service-side `@PreAuthorize` still blocks READONLY mutations.
- **Fix status:** **Open — documented**. Align `application-test.yml` with production role routes and add negative tests for mutations rather than relying on a stricter test-only path matrix.
- **Proving test:** a config-parity test loading both YAML files and asserting identical `role-routes` entries.

### SX-AUTHZ-003 — LOW — Gateway path rules are coarse; method security is required for write protection

- **Evidence (FACT):** A gateway role route permits all HTTP methods on a path prefix, while controllers apply `@PreAuthorize` to individual write methods (for example `ContainerController.java:57-58,96-105,110-111,143-144`).
- **Impact (INFERENCE):** If method security were disabled in a service, a gateway-authorized role could perform unintended writes. Current services enable method security, so no bypass was observed.
- **Status:** **Verified defence in depth / no change required**; retain service-side method security.

### SX-AUTHZ-004 — INFORMATIONAL — IDOR exposure is limited in the current domain model

- **Evidence (FACT):** User records are ADMIN-only; password change compares the authenticated username to the target user; container/vessel/yard/gate records are not user-owned in the current model. No request observed accepts an arbitrary `userId` for non-admin self-service operations.
- **Status:** **Verified for current scope**. Future per-user resources require explicit ownership checks, not only role checks.

### SX-AUTHZ-005 — INFORMATIONAL — STOMP authorization fails closed

- **Evidence (FACT):** `TopicAuthorizationServiceTest` covers ADMIN, all four non-admin roles, any-authenticated topics, unmatched destinations, wrong segment depth, null/blank destinations, null/empty authorities, and wildcard single-segment matching.
- **Status:** **Verified**.

## 5. Verification evidence

**Final verification (FACT):** full reactor `mvn -B -ntp verify` passed all 11 modules (393 tests, 0 failures/errors/skips). The gate quota-attribution fix, all service token-policy fixtures and gateway role/header/default-deny tests were included in that run.

## 6. Authorization assessment

**INFERENCE:** Authorization is genuinely enforced in two places: gateway path-level RBAC and service-side method security. No privilege escalation or IDOR was demonstrated, and spoofed identity headers are replaced from verified JWT claims. Client-controlled quota attribution was fixed and service test suites now exercise the production token policy. Remaining consistency issues are undefined role/authority literals (SX-AUTHZ-001), test-vs-production route drift (SX-AUTHZ-002) and broader direct-service integration reads (SX-AUTHZ-008); they should be corrected before treating the RBAC matrix as authoritative for production.
