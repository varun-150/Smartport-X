# SmartPortX API Gateway Security Audit

**Audit date:** 2026-11-28  
**Scope:** Spring Cloud Gateway routing, JWT edge filter, role gates, trusted-header injection, default-deny behaviour, rate limiting, CORS/CSRF, WebSocket pass-through, actuator exposure, error responses and correlation handling.  
**Method:** Source/configuration inspection, isolated gateway contract tests, and non-destructive runtime probes against the pre-change deployed stack. No credentials or tokens are reproduced.

## 1. Classification key

- **FACT** — directly verified in code, configuration, tests, or runtime response.
- **INFERENCE** — conclusion from verified facts; reasoning stated.
- **ASSUMPTION** — explicitly flagged unverified belief.
- **DESIGN PROPOSAL** — remediation applied or recommended by this audit.

## 2. Verified gateway controls

| Control | Evidence | Classification |
|---|---|---|
| Edge authentication | `JwtEdgeFilter` requires a Bearer token on all non-public/non-exempt paths and decodes it with a JWKS-backed `ReactiveJwtDecoder`. | **FACT** — `JwtEdgeFilter.java:55-80`, `GatewayConfig.java` |
| Algorithm/issuer/claims | Gateway decoder now uses shared `AccessTokenValidators`: RS256 key selection by JWKS `kid`, issuer pinning, timestamp validation, `type=access`, `aud=smartportx-api`. | **FACT** — `GatewayConfig.java`, `AccessTokenValidators.java`, runtime probes |
| Public routes | Only login, refresh, JWKS, health and info bypass authentication; explicit path equality. | **FACT** — `application.yml:106-111`, `JwtEdgeFilter.isPublicRoute` |
| Role gates | Longest-prefix matching against `smartportx.gateway.authorization.role-routes`; 403 problem+json on role mismatch. | **FACT** — `JwtEdgeFilter.java:82-94,144-163`, `application.yml:112-140` |
| Header trust boundary | Client `X-User-Id` and `X-User-Role` are removed and replaced with values from the verified JWT; original `Authorization` header is forwarded for service-side validation. | **FACT** — `JwtEdgeFilter.java:96-113`, `GatewayEdgeContractTest.spoofedClientHeadersAreStrippedAndReplacedWithTrustedValues` |
| Error shape | 401/403/429 responses use problem+json with stable codes and include correlation ID. | **FACT** — `GatewayProblems.java`, `GatewayEdgeContractTest.missingTokenYields401ProblemJson`, `correlationIdIsEchoedOnResponseHeaderAndInProblemBody` |
| Rate limiting | Token bucket keyed by route id + authenticated user (or IP for public traffic); 429 with `Retry-After`. | **FACT** — `RateLimitGlobalFilter.java:21-119`, `GatewayRateLimitTest` |
| Actuator | `/actuator/health` and `/actuator/info` public. `metrics`/`prometheus` were outside the route chain; a new `ActuatorAccessWebFilter` now enforces the configured monitoring-network allow-list for those Spring Boot handler paths. | **FACT** — `ActuatorAccessWebFilter.java`, `JwtEdgeFilter.java:125-138`, `application.yml:152-169`, `MonitoringNetworkAccessTest` |
| WebSocket | `/ws` and `/ws/**` bypass the HTTP JWT filter and are handled by the notification STOMP interceptor. | **FACT** — `JwtEdgeFilter.java:60-65,116-118`, `JwtStompChannelInterceptor.java` |

## 3. Findings

### SX-GW-001 — MEDIUM — Unmatched `/api/v1/**` paths were authenticated but not role-gated

- **Location:** `smartportx-gateway/src/main/java/com/smartportx/gateway/filter/JwtEdgeFilter.java:140-163`.
- **Evidence (FACT):** Before remediation, `requiredRoles(path)` returned `null` when no configured route matched, and `authorize` skipped the role check when `required == null`. Any new or mistyped API path could therefore be reached with any valid token, subject only to downstream service rules.
- **Attack scenario (INFERENCE):** A newly deployed endpoint omitted from the gateway matrix would not be blocked at the edge. If its own service method security were also missing or misconfigured, an authenticated low-privilege user could invoke it.
- **Impact:** Fail-open default for unconfigured API paths.
- **Fix applied (DESIGN PROPOSAL):** `requiredRoles` now returns `List.of()` for unmatched `/api/v1/**` paths, so no role can satisfy the check and the gateway returns 403. Explicit role entries were added for authenticated `/api/v1/auth/logout` and `/api/v1/auth/password` so those legitimate paths remain reachable.
- **Status:** **Fixed and verified**.
- **Proving test:** `GatewayEdgeContractTest.unconfiguredApiPathFailsClosed` asserts 403 and `code=forbidden` for `/api/v1/auth/undeclared`.

### SX-GW-008 — HIGH — Actuator metrics and fallback paths bypassed all gateway filters

- **Location:** `smartportx-gateway/src/main/java/com/smartportx/gateway/filter/ActuatorAccessWebFilter.java`, `JwtEdgeFilter.java:60-65,125-138`, `controller/FallbackController.java:19-31`.
- **Evidence (FACT):** Spring Boot actuator and controller handler mappings are not gateway routes, so `JwtEdgeFilter` and `RateLimitGlobalFilter` never ran for `/actuator/metrics`, `/actuator/prometheus` or `/fallback/**`. The monitoring-network check inside `JwtEdgeFilter` was therefore ineffective for those paths. Compose binds the gateway to loopback, limiting default exposure.
- **Attack scenario (INFERENCE):** if the gateway port were published to an untrusted network, anonymous callers could read metrics/prometheus endpoint names and service-availability fallback data.
- **Fix applied (DESIGN PROPOSAL):** added a highest-precedence `WebFilter` that applies the same `MonitoringNetworkAccess.isAllowed` rule to exact `/actuator/metrics` and `/actuator/prometheus` paths, returning problem+json 403 when denied.
- **Status:** **Fixed and verified** for actuator metrics/prometheus. `/fallback/**` remains an intentionally unauthenticated status endpoint in the demo topology.
- **Proving tests:** `GatewayEdgeContractTest.actuatorMetricsIsDeniedFromUntrustedNetwork`, `GatewayEdgeContractTest.actuatorPrometheusIsDeniedFromUntrustedNetwork`, `GatewayEdgeContractTest.actuatorHealthIsPublic`.

### SX-GW-009 — MEDIUM — 401/403 responses bypass gateway rate limiting

- **Location:** `JwtEdgeFilter.java:68-94` (order `-100`) and `RateLimitGlobalFilter.java:45-74` (order `0`).
- **Evidence (FACT):** missing, malformed, wrong-type and role-denied requests return from the JWT filter without calling the chain, so no token bucket is consumed. Existing rate-limit coverage only exercises an authenticated 200 -> 429 sequence.
- **Attack scenario / impact (INFERENCE):** floods of invalid tokens or forbidden-role requests can consume JWT-decoding CPU without hitting the documented 429 ceiling.
- **Status:** **Open — documented**. Moving rate limiting ahead of authentication would require redefining bucket keys before identity is known; it was not silently changed.
- **Proving test for future work:** with capacity 1, send two tokenless requests to a protected route and assert the second is 429; repeat with invalid JWT and role-denied requests.

### SX-GW-010 — LOW — Public-route exemption is method-agnostic and liveness matching is prefix-based

- **Location:** `JwtEdgeFilter.java:120-127`.
- **Evidence (FACT):** `isPublicRoute` matches exact paths but ignores HTTP method; `isActuatorLiveness` uses `startsWith`. Identity service itself enforces methods, so current downstream behavior is safe.
- **Attack scenario / impact (INFERENCE):** `DELETE /api/v1/auth/login` passes the edge and relies on downstream method rules; a future `/actuator/health/internal` endpoint would be public at the edge.
- **Status:** **Open — documented hardening opportunity**.
- **Proving test for future work:** assert tokenless `DELETE /api/v1/auth/login` receives 401 at the edge and that `/actuator/health/internal` is not classified as liveness.

### SX-GW-011 — LOW — Trusted-header stripping occurs only on authorized paths

- **Location:** `JwtEdgeFilter.java:60-66,82-114`.
- **Evidence (FACT):** `X-User-Id`/`X-User-Role` are removed only inside `authorize()`; public, health, WebSocket and actuator bypass paths forward client headers unchanged. No downstream service was found to read those headers, and STOMP uses native token headers.
- **Attack scenario / impact (INFERENCE):** no present privilege escalation, but the stated "all forwarded requests" contract is violated and future services could trust a spoofed header.
- **Status:** **Open — documented hardening opportunity**.
- **Proving test for future work:** send spoofed identity headers to a bypass path and assert they are absent upstream.

### SX-GW-012 — LOW — `X-Correlation-Id` is accepted without bounds or format validation

- **Location:** `CorrelationWebFilter.java:25-35`, `GatewayProblems.java:69-71`.
- **Evidence (FACT):** any non-blank client value is reused, echoed and forwarded; JSON escaping is applied in problem bodies, but no length/charset limit exists.
- **Impact (INFERENCE):** log/header pollution surface; Netty is expected to reject raw CRLF in headers.
- **Status:** **Open — documented hardening opportunity**.
- **Proving test for future work:** send an oversized/control-character correlation ID and assert bounded, sanitized rejection.

### SX-GW-002 — MEDIUM — Access-token purpose validation was too weak at the edge

- **Location:** `GatewayConfig.java`, `AccessTokenValidators.java`, `JwtEdgeFilter.java`.
- **Evidence (FACT):** Baseline validation rejected `type=refresh` but did not require `type=access` or a platform audience. Runtime probes with tampered signatures, HS256 substitution and unknown `kid` were rejected, but no tests existed for wrong audience/missing type.
- **Attack scenario (INFERENCE):** A validly signed future non-access JWT from the same issuer could be used at the edge if it carried roles.
- **Fix applied (DESIGN PROPOSAL):** Shared validator requires `type=access`, `aud=smartportx-api`, configured issuer and valid timestamps; gateway test fixtures were updated accordingly.
- **Status:** **Fixed and verified** by `GatewayEdgeContractTest` wrong-audience, wrong-type, missing-type, wrong-issuer, expired, tampered and HS256 cases.

### SX-GW-003 — MEDIUM — Gateway rate limiting is single-instance only

- **Location:** `smartportx-gateway/src/main/java/com/smartportx/gateway/filter/RateLimitGlobalFilter.java:21-38`.
- **Evidence (FACT):** Buckets live in a `ConcurrentHashMap` inside each gateway JVM. The class Javadoc explicitly documents this as a per-instance demo limitation. Production config uses `capacity: 100`, `refill-per-minute: 60`.
- **Attack scenario (INFERENCE):** With multiple gateway replicas, an attacker's effective limit is multiplied by replica count.
- **Impact:** Inconsistent abuse throttling; not an authentication bypass because JWT validation still applies.
- **Fix status:** **Open — documented operational limitation**. A shared-store limiter is required for clustered deployments.
- **Proving test for future work:** run two gateway replicas with capacity 1, send one request to each with the same user token, and assert the second receives 429.

### SX-GW-004 — LOW — CORS is restrictive; documentation claiming global CORS is not reflected in gateway config

- **Evidence (FACT):** `smartportx-gateway/src/main/resources/application.yml` contains no `spring.cloud.gateway.globalcors` or `spring.mvc.cors` configuration. Runtime preflight probe returned HTTP 403 with no `Access-Control-Allow-Origin` header. The dashboard uses same-origin proxying and does not require permissive gateway CORS.
- **Impact (INFERENCE):** Browser clients on other origins will fail; cross-origin attacks are not facilitated. Documentation that implies global CORS is inaccurate.
- **Status:** **Verified restrictive / documentation discrepancy noted**. No permissive CORS was introduced.

### SX-GW-005 — LOW — Gateway test role matrix does not mirror production

- **Evidence (FACT):** Production `application.yml:125-126` allows `READONLY` on `/api/v1/containers`; `application-test.yml:31-32` allows only `ADMIN`/`TERMINAL_OP`. The baseline runtime probe matched production (viewer HTTP 200).
- **Impact (INFERENCE):** `GatewayEdgeContractTest.readonlyRoleIsForbiddenOnContainerRoute` proves a stricter test configuration, not the deployed policy.
- **Status:** **Open — documented**. Align test YAML with production and add method-level negative tests instead of relying on a broader test-only denial.

### SX-GW-006 — INFORMATIONAL — CSRF surface

- **Evidence (FACT):** Services and gateway use stateless Bearer JWT with no browser session cookie; resource-server filters disable CSRF. The dashboard stores tokens in `sessionStorage`, not cookies.
- **Status:** **Verified / no cookie-based CSRF surface in the current API design**. XSS token-exfiltration risk is flagged in the dashboard code comments but no `dangerouslySetInnerHTML`, `innerHTML`, `document.write` or `eval` usage was found in dashboard sources.

### SX-GW-007 — INFORMATIONAL — WebSocket edge bypass is intentional and covered downstream

- **Evidence (FACT):** `/ws/**` bypasses `JwtEdgeFilter`; `JwtStompChannelInterceptor` authenticates CONNECT/STOMP frames with a Bearer token and authorizes SUBSCRIBE destinations via `TopicAuthorizationService`, which fails closed for unmatched destinations.
- **Status:** **Verified** by `TopicAuthorizationServiceTest` and notification security tests.

## 4. Runtime probe summary (baseline stack, no redeploy)

- JWKS: HTTP 200, one RSA key with `kid=identity-1`.
- Missing, fake, tampered, HS256-header and unknown-`kid` tokens: HTTP 401.
- Spoofed `X-User-Id`, `X-User-Role`, `X-User-Roles` without a valid token: HTTP 401.
- Valid viewer token: `/api/v1/containers` HTTP 200; `/api/v1/users` HTTP 403.
- Direct downstream request without a token: HTTP 401.
- Refresh token used as a Bearer token: HTTP 401.
- Five failed logins: HTTP 429.
- CORS preflight: HTTP 403, no ACAO header.

**Final verification (FACT):** full reactor `mvn -B -ntp verify` passed all 11 modules (393 tests, 0 failures/errors/skips), including gateway edge/rate-limit/actuator tests. Dashboard verification also passed with 78/78 tests and a successful production build.

**Runtime limitation (FACT):** the deployed containers were not rebuilt or restarted. Post-change gateway behaviour is proven by automated suites; runtime results describe the pre-change stack.

## 5. Gateway assessment

**INFERENCE:** The gateway provides real edge authentication, role gating, header sanitization, problem+json errors, correlation propagation and basic throttling. The confirmed fail-open default for unconfigured API paths and the actuator filter bypass were fixed. Remaining limitations are operational scale-out (SX-GW-003), unthrottled 401/403 paths (SX-GW-009), documentation/test-fidelity discrepancies (SX-GW-004, SX-GW-005), hardening gaps (SX-GW-010 to SX-GW-012) and the intentional WebSocket hand-off to STOMP-level authorization.
