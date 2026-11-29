# SmartPortX Security Test Report

**Audit date:** 2026-11-28  
**Scope:** 20 security-test themes covering JWT validation, authentication lifecycle, RBAC, gateway edge controls, service-side ownership/attribution, WebSocket/RabbitMQ handling and client-side token hygiene.  
**Method:** Source inspection, isolated PostgreSQL-backed Maven tests, gateway contract tests, dashboard unit tests, static scans and non-destructive runtime probes. No live/demo database was used for tests; no token, password, private key or `.env` value is reproduced.

## 1. Classification key

- **FACT** — directly observed in a test result, source file, configuration or runtime response.
- **INFERENCE** — conclusion from verified facts; reasoning stated.
- **DESIGN PROPOSAL** — test/remediation introduced by this audit.

## 2. Environment and commands

- Backend: `docker run --rm --network smartportx-network -e TEST_DB_HOST=smartportx-audit-db-20261128 -v 'D:\D Storage\Smartport-X:/workspace' -w /workspace maven:3.9.16-eclipse-temurin-25 mvn -B -ntp verify`
- Dashboard: `docker run --rm -v 'D:\D Storage\Smartport-X\smartportx-dashboard:/app' -v smartportx-audit-node-modules:/app/node_modules -w /app node:22 sh -c 'npm ci && npm run lint && npm test && npm run build'`
- Compose validation: `docker compose --env-file .env.example -f docker-compose.yml config -q`
- The running Docker stack was **not** rebuilt or restarted. Runtime probes describe the pre-change containers; post-change behavior is proven by automated tests.

## 3. Baseline and final verification summary

| Check | Baseline (before remediation) | Final |
|---|---|---|
| Backend `mvn -B -ntp verify` | **FAILED** in `smartportx-identity`: `AuthFlowIntegrationTest.reuseOfRotatedRefreshTokenRevokesSuccessor` expected 401 but got 200; `AuthFlowIntegrationTest.concurrentRefreshCannotCreateTwoReusableSuccessors` expected `[200, 401]` but got `[200, 200]`. | **PASS** — `BUILD SUCCESS`, 11/11 modules, 393 tests, 0 failures/errors/skips; independently repeated with native container exit code 0 (09:02, 08:30 and 07:23 min; latest rerun 2026-11-29 against restarted isolated audit DB) |
| Dashboard `npm ci`, lint, test, build | Not treated as security evidence before this audit. | **PASS** — 0 vulnerabilities, lint 1 warning/0 errors, 9 test files/78 tests passed, production build succeeded |
| `docker compose config -q` | Passed. | Passed after the demo-seeding default change. |
| Runtime probes (pre-change stack) | JWKS 200 with one RSA `kid=identity-1`; missing/fake/tampered/HS256/unknown-kid/refresh-as-access tokens 401; spoofed `X-User-*` 401; viewer containers 200, users 403; direct downstream 401; five failed logins 429; CORS preflight 403 with no ACAO. | No redeploy performed; see limitation above. |

**Per-module backend counts (FACT — final `mvn -B -ntp verify` log):** `smartportx-common` 35, `smartportx-eureka` 5, `smartportx-gateway` 29, `smartportx-identity` 34, `smartportx-container` 51, `smartportx-yard` 38, `smartportx-gate` 65, `smartportx-vessel` 23, `smartportx-integration` 32, `smartportx-notification` 81. Total **393**, all 0 failures/errors/skips.

## 4. Twenty-test security coverage matrix

| # | Theme / attack | Proving test(s) | Module | Before | After |
|---|---|---|---|---|---|
| 1 | Valid RS256 access token is accepted with required claims | `AccessTokenValidatorsTest.acceptsAccessJwtFromConfiguredIssuerWithRequiredClaims`; `GatewayEdgeContractTest.authenticatedRequestProxiesToContainerWithTrustedHeaders` | common, gateway | Issuer-only policy; no explicit type/audience assertions | **PASS** with shared policy |
| 2 | Missing Bearer token receives 401 problem+json | `GatewayEdgeContractTest.missingTokenYields401ProblemJson` | gateway | Existing | **PASS** |
| 3 | Malformed Bearer token receives 401 problem+json | `GatewayEdgeContractTest.malformedTokenYields401ProblemJson` | gateway | Existing | **PASS** |
| 4 | Tampered RS256 signature is rejected | `GatewayEdgeContractTest.tamperedSignatureIsRejected`; runtime probe | gateway, runtime | Runtime 401; no automated negative test before | **PASS** automated |
| 5 | HS256 algorithm confusion is rejected | `GatewayEdgeContractTest.hs256AlgorithmConfusionIsRejected`; runtime probe | gateway, runtime | Runtime 401; fixture initially used too-short HMAC secret and was corrected | **PASS** |
| 6 | Expired JWT is rejected | `AccessTokenValidatorsTest.rejectsExpiredJwt`; `GatewayEdgeContractTest.expiredJwtIsRejected` | common, gateway | Automated gateway case absent; fixture widened to avoid boundary flakiness | **PASS** |
| 7 | Unexpected issuer is rejected | `AccessTokenValidatorsTest.rejectsJwtFromUnexpectedIssuer`; `GatewayEdgeContractTest.jwtFromUnexpectedIssuerIsRejected` | common, gateway | Issuer pinning existed | **PASS** |
| 8 | Wrong audience is rejected | `AccessTokenValidatorsTest.rejectsJwtWithoutPlatformAudience`, `rejectsJwtForAnotherAudience`; `GatewayEdgeContractTest.jwtForAnotherAudienceIsRejected` | common, gateway | No audience requirement | **PASS** |
| 9 | Refresh token cannot authenticate as access token | `AccessTokenValidatorsTest.rejectsRefreshJwtAsAccessCredential`; `GatewayEdgeContractTest.validRefreshTokenIsRejectedOnProtectedRoute`; `AuthFlowIntegrationTest.refreshTokenCannotAuthenticateAsBearerAtIdentityService`; STOMP refresh-token test | common, gateway, identity, notification | Rejected only by `type=refresh` check | **PASS** with explicit type/audience policy |
| 10 | Missing/wrong access type is rejected | `AccessTokenValidatorsTest.rejectsJwtWithoutAccessTokenType`, `rejectsJwtWithUnexpectedTokenType`; `GatewayEdgeContractTest.jwtWithoutAccessTokenTypeIsRejected`, `jwtWithUnexpectedTokenTypeIsRejected` | common, gateway | No explicit `type=access` requirement | **PASS** |
| 11 | Role mismatch returns 403 problem+json | `GatewayEdgeContractTest.roleNotPermittedOnRouteYields403ProblemJson`, `readonlyRoleIsForbiddenOnContainerRoute` | gateway | Existing test profile policy | **PASS**; profile parity remains an open finding |
| 12 | Role-less JWT is denied on restricted routes | `GatewayEdgeContractTest.rolelessJwtIsDeniedOnRoleRestrictedRoute` | gateway | Existing | **PASS** |
| 13 | Spoofed `X-User-*` headers are stripped and replaced | `GatewayEdgeContractTest.spoofedClientHeadersAreStrippedAndReplacedWithTrustedValues`; runtime probe | gateway | Runtime 401 without valid token | **PASS** on authorized path; bypass-path stripping remains open |
| 14 | Unconfigured `/api/v1/**` path fails closed | `GatewayEdgeContractTest.unconfiguredApiPathFailsClosed` | gateway | Valid token could reach unmatched API paths at the edge | **PASS** 403 |
| 15 | Actuator metrics/prometheus restricted to monitoring networks | `GatewayEdgeContractTest.actuatorMetricsIsDeniedFromUntrustedNetwork`, `actuatorPrometheusIsDeniedFromUntrustedNetwork`, `actuatorHealthIsPublic` | gateway | No gateway filter covered Spring Boot actuator handler paths | **PASS** 403 for metrics/prometheus, 200 for health |
| 16 | CORS preflight is not permissive | Runtime probe only: `OPTIONS` with hostile `Origin` returned 403 and no ACAO | gateway, runtime | Documented as global CORS but config had none | **Verified restrictive**; documentation discrepancy remains open |
| 17 | Sequential refresh replay revokes the family | `AuthFlowIntegrationTest.reuseOfRotatedRefreshTokenRevokesSuccessor` | identity | **FAILED**: 200 instead of 401; revocation rolled back | **PASS** 401 with committed revocation |
| 18 | Concurrent refresh cannot create two reusable successors | `AuthFlowIntegrationTest.concurrentRefreshCannotCreateTwoReusableSuccessors` | identity | **FAILED**: `[200, 200]` instead of `[200, 401]` | **PASS** `[200, 401]` |
| 19 | Refresh is denied for disabled/locked accounts | `AuthFlowIntegrationTest.refreshIsDeniedAfterProgressiveAutoDisable`, `refreshIsDeniedWhileAccountIsTemporarilyLocked` | identity | No test; baseline code issued fresh tokens | **PASS** 401 with family revocation |
| 20 | Login brute-force throttling and lockout | `LoginSecurityIntegrationTest.progressiveLockoutAfterFiveFailuresAndAdminUnlock`; `RateLimitIntegrationTest`; runtime five-failure probe | identity, gateway, runtime | Existing single-instance coverage | **PASS**; distributed limitation remains open |

## 5. Additional security tests and verification beyond the 20 themes

| Area | Test / check | Result |
|---|---|---|
| Production keystore fail-closed | `KeyRepositoryProductionGuardTest` | **PASS** |
| Demo seeding guard | `DemoDataSeederProductionGuardTest.neverSeedsDemoUsersWhenProdProfileIsActive`, `dockerProfileWithoutExplicitOptInDoesNotSeed`, `skipsSeedingWhenFlagDisabled` | **PASS** |
| Quota audit attribution | `GateQueueQuotaIntegrationTest.adjust_ignoresClientSuppliedAttribution` | **PASS** |
| Service token-policy parity | All service test decoders/fixtures now use `AccessTokenValidators.forIssuer(...)` and production claims | **PASS** |
| STOMP authentication and topic RBAC | `StompWebSocketIntegrationTest`, `TopicAuthorizationServiceTest` | **PASS** |
| RabbitMQ malformed payload | `RabbitInboundEventSourceTest.malformedPayloadIsRejectedWithoutLeakingItThroughLogsOrException` | **PASS** |
| Dashboard token/logout/http/realtime handling | `src/lib/auth.test.tsx`, `src/lib/http.test.ts`, `src/lib/realtime.test.tsx`, `src/lib/token.test.ts`, `src/lib/jwt.test.ts` | **PASS** |
| Static dangerous-sink scan | No `dangerouslySetInnerHTML`, `innerHTML`, `document.write`, `eval`, `ObjectInputStream`, `XMLDecoder`, `ScriptEngine` or unbounded native SQL construction found | **PASS** |
| Secret/log hygiene scan | No log statement matching token/password/secret/Authorization logging patterns; no raw token values in reports or logs produced by this audit | **PASS** |

## 6. Result interpretation

**FACT:** the two baseline backend failures were genuine security defects, not flaky tests; both were reproducible through transaction/replay analysis and fixed with atomic claim/commit-on-replay semantics.  
**INFERENCE:** the expanded test matrix now covers the complete request chain from token issuance through gateway validation, role enforcement, service-side validation and session lifecycle. The remaining gaps are operational (distributed rate limiting, key rotation, no jti deny-list), policy drift (undefined roles/authorities, test-vs-production route matrix) and hardening items (bypass-path header stripping, method-specific public routes, bounded correlation IDs, preference DTO validation).  
**DESIGN PROPOSAL:** treat the final automated green run as necessary but not sufficient for production readiness; a rebuild/redeploy runtime pass is still required before deployment.
