# SmartPortX Security Remediation Report

**Audit date:** 2026-11-28  
**Scope:** Confirmed CRITICAL/HIGH defects and safe MEDIUM issues found during the SmartPortX JWT/authentication/RBAC/gateway/microservice security audit. All work is uncommitted and was performed directly in the existing `smartportx-*` modules.  
**Constraints honoured:** no commit, push, merge, force-push, deploy, volume deletion, production database change, secret/private-key/token disclosure, auth/authz disabling, failing-test bypass, hashing/validation weakening or SmartPortX renaming.

## 1. Classification key

- **FACT** — verified in code, tests, configuration or command output.
- **INFERENCE** — conclusion from verified facts; reasoning stated.
- **DESIGN PROPOSAL** — remediation applied or recommended by this audit.

## 2. Applied remediations

| Finding ID | Severity | Location | Change (DESIGN PROPOSAL) | Status | Proving test |
|---|---|---|---|---|---|
| SX-JWT-001 / SX-AUTH-001 | HIGH | `smartportx-identity/.../repository/RefreshTokenRepository.java`, `service/RefreshTokenService.java`, `service/AuthService.java` | Added atomic `claimIfUnused(id, usedAt)` CAS; isolated replay revocation into `revokeFamilyOnReuse`; added `noRollbackFor = CredentialsException.class` on both refresh transactions so 401 responses commit family revocation and audit state. | **Fixed** | `AuthFlowIntegrationTest.reuseOfRotatedRefreshTokenRevokesSuccessor`, `concurrentRefreshCannotCreateTwoReusableSuccessors` |
| SX-JWT-006 / SX-AUTH-007 / SX-SVC-008 | HIGH | `smartportx-identity/.../service/RefreshTokenService.java`, `AccountSecurity.java` | Refresh rotation now rejects disabled or temporarily locked accounts, revokes the family, logs `REFRESH_ACCOUNT_INACTIVE` and throws `CredentialsException` while committing revocation. | **Fixed** | `AuthFlowIntegrationTest.refreshIsDeniedAfterProgressiveAutoDisable`, `refreshIsDeniedWhileAccountIsTemporarilyLocked` |
| SX-AUTH-008 / SX-SVC-009 | HIGH | `docker-compose.yml`, `smartportx-identity/.../web/DemoDataSeeder.java` | Changed Compose default from `SEED_DEMO_USERS:-true` to `false` under the `docker` profile and documented explicit opt-in. `.env.example` and CI still opt in for demo/test environments. | **Fixed** | `DemoDataSeederProductionGuardTest.dockerProfileWithoutExplicitOptInDoesNotSeed` |
| SX-JWT-002 / SX-AUTH-003 / SX-GW-002 / SX-SVC-001 | MEDIUM | `smartportx-common/.../AccessTokenValidators.java`, `smartportx-identity/.../security/JwtTokenService.java`, `smartportx-gateway/.../config/GatewayConfig.java`, all resource-server decoders | Access tokens now carry `aud=[smartportx-api]`, `type=access`, `nbf`; refresh tokens carry `type=refresh`, `nbf` and no access audience. Shared validator enforces issuer, timestamps, explicit type and audience at gateway and every service. | **Fixed** | `AccessTokenValidatorsTest` (8 cases), `GatewayEdgeContractTest` claim-negative cases, `AuthFlowIntegrationTest.issuedAccessTokensCarryExplicitTypeAudienceAndNotBefore` |
| SX-GW-001 | MEDIUM | `smartportx-gateway/.../filter/JwtEdgeFilter.java`, `src/main/resources/application.yml` | Unmatched `/api/v1/**` paths now return an empty role set and fail closed with 403; explicit role routes were added for authenticated `/api/v1/auth/logout` and `/api/v1/auth/password`. | **Fixed** | `GatewayEdgeContractTest.unconfiguredApiPathFailsClosed` |
| SX-GW-008 | HIGH | `smartportx-gateway/.../filter/ActuatorAccessWebFilter.java` (new) | Added highest-precedence `WebFilter` applying `MonitoringNetworkAccess.isAllowed` to exact `/actuator/metrics` and `/actuator/prometheus` handler paths, because gateway `GlobalFilter`s do not cover actuator mappings. | **Fixed** | `GatewayEdgeContractTest.actuatorMetricsIsDeniedFromUntrustedNetwork`, `actuatorPrometheusIsDeniedFromUntrustedNetwork`, `actuatorHealthIsPublic` |
| SX-AUTHZ-006 / SX-SVC-010 | LOW | `smartportx-gate/.../web/QuotaController.java:53` | Quota-adjustment attribution is always derived from the authenticated JWT subject; client-supplied `adjustedBy` is ignored. | **Fixed** | `GateQueueQuotaIntegrationTest.adjust_ignoresClientSuppliedAttribution` |
| SX-AUTHZ-007 / SX-SVC-001 | MEDIUM | Service test security configs and test-token factories | All service test decoders now use `AccessTokenValidators.forIssuer(...)`; all synthetic access tokens include production type/audience claims, so service suites exercise the same policy as production. | **Fixed** | Full reactor suite, `AccessTokenValidatorsTest` |

## 3. New/expanded proving tests

- **JWT claim negatives:** wrong audience, missing audience, wrong type, missing type, wrong issuer, expired, tampered signature, HS256 confusion, refresh-as-access.
- **Refresh lifecycle:** sequential replay revokes successor, concurrent refresh yields only one reusable successor, disabled-account refresh denied, temporary-lockout refresh denied, logout/password-change revokes refresh families.
- **Gateway:** unconfigured API path 403, actuator metrics/prometheus network deny, health public, spoofed header rejection, role denial, roleless JWT denial, correlation propagation.
- **Identity/config:** production keystore guard, production demo-seed guard, `docker`-profile no-opt-in seed guard.
- **Gate:** client-supplied quota attribution ignored.
- **Dashboard:** token handling, logout wiring, HTTP bearer headers, realtime JWT wiring, existing JWT/token/API tests.

## 4. Open findings (not changed)

| Finding ID | Severity | Reason left open |
|---|---|---|
| SX-JWT-003 | MEDIUM | Single hard-coded `kid=identity-1`; multi-key JWKS rotation with overlap requires coordinated identity/consumer design, not a narrow fix. |
| SX-AUTH-002 / SX-GW-003 | MEDIUM | In-memory login/gateway rate limiting is per-process; cluster-wide enforcement requires a shared store. |
| SX-AUTH-009 / SX-AUTHZ-009 | LOW | No `jti` deny-list; access JWTs stay valid up to 15 minutes after logout/password change. Adding distributed revocation is an infrastructure change. |
| SX-AUTHZ-001 / SX-SVC-002 | MEDIUM-HIGH | Undefined roles/authorities (`GATE_SUPERVISOR`, `VESSEL_PLANNER`, `vessel:read`, `integration:*`) are fail-closed but misleading; correction changes authorization semantics and must be coordinated. |
| SX-AUTHZ-002 / SX-GW-005 | MEDIUM | Gateway test profile role routes differ from production (`READONLY` containers, new auth routes); parity change would alter documented test expectations. |
| SX-AUTHZ-008 / SX-SVC-012 | MEDIUM | Integration read endpoints allow any authenticated token directly; gateway restricts them to ADMIN. Loopback binding limits default exposure; correction requires policy decision. |
| SX-SVC-011 | MEDIUM | Notification preference DTO lacks validation limits; acceptable sizes are a product decision. |
| SX-GW-009 | MEDIUM | 401/403 paths bypass rate limiting; moving rate limiting before authentication changes bucket-key semantics. |
| SX-GW-010 / SX-GW-011 / SX-GW-012 | LOW | Method-agnostic public routes, conditional header stripping and unbounded correlation IDs remain hardening opportunities. |
| Runtime redeploy gap | MEDIUM | The running Docker stack still contains pre-change images; runtime evidence for fixes is automated-test/build evidence only. |

## 5. Verification evidence

| Command / check | Result |
|---|---|
| Baseline full Maven verification | **FAILED** — two refresh-replay tests in `smartportx-identity` (expected 401 and `[200, 401]`; received 200 and `[200, 200]`). |
| Final full Maven verification (`mvn -B -ntp verify`, Java 25, isolated `TEST_DB_HOST`) | **PASS** — `BUILD SUCCESS`, 11/11 modules, 393 tests, 0 failures/errors/skips; independently repeated with native container exit code 0 (09:02, 08:30 and 07:23 min; latest rerun 2026-11-29 against restarted isolated audit DB) |
| Dashboard `npm ci && npm run lint && npm test && npm run build` | **PASS** — 0 vulnerabilities, lint 1 warning/0 errors, 9 test files/78 tests passed, production build succeeded |
| Docker Compose config validation | **PASS** after the demo-seeding default change. |
| Static secret/log/dangerous-sink scans | **PASS**; no credentials, tokens, private keys or raw untrusted payloads were printed. |
| Runtime probes | **Baseline only**; no rebuild/restart was performed. |

## 6. Production-readiness assessment

**FACT:** all confirmed CRITICAL/HIGH defects found in this audit are fixed and covered by automated tests. The API response shapes and role/permission contracts were preserved; authorization was not disabled or weakened.  
**INFERENCE:** the audited chain `User → Login → Identity Service → JWT Generation → API Gateway → JWT Validation → Authorization → Microservice → Database` is now internally coherent and demonstrably secure under the tested threat matrix. It is **not yet an unqualified production-readiness claim**: key rotation, distributed throttling, RBAC literal cleanup, route-matrix parity, direct-service integration read policy, access-token revocation and a post-change runtime deployment pass remain before multi-instance production operation.  
**DESIGN PROPOSAL:** schedule the open items above with explicit owners, then rebuild/redeploy to a staging environment and repeat the non-destructive runtime probes against the changed images before production sign-off.
