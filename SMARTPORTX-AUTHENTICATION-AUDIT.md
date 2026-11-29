# SmartPortX Authentication Audit

**Audit date:** 2026-11-28  
**Scope:** Identity-service authentication lifecycle (credential validation, progressive lockout, rate limiting, login/logout, refresh rotation, password change, JWKS/key handling) and authentication enforcement at the gateway and downstream services.  
**Method:** Source inspection, isolated PostgreSQL tests, non-destructive runtime probes against the already-running demo stack. No live/demo database was used for tests. No password, access/refresh token, private key or `.env` value is reproduced.

## 1. Classification key

- **FACT** — directly verified in code, tests, or runtime responses.
- **SOURCE-DERIVED** — from a cited external source.
- **INFERENCE** — conclusion from verified facts; reasoning stated.
- **ASSUMPTION** — explicitly flagged unverified belief.
- **DESIGN PROPOSAL** — remediation applied or recommended by this audit.

## 2. Authentication chain as implemented

| Step | Verified behaviour | Classification / source |
|---|---|---|
| Credential lookup | `AuthService.login` performs case-insensitive username lookup; absent/disabled users receive the same generic `credentials_invalid` response. | **FACT** — `smartportx-identity/.../service/AuthService.java:61-81` |
| Password verification | BCrypt via `PasswordEncoder`; default strength 12 from `smartportx.security.bcrypt-strength`. Policy requires 8–128 chars, uppercase, digit and special character. | **FACT** — `SecurityConfig.java:39-40`, `PasswordService.java:11-25`, `SecurityProperties.java:14-23`; `LoginSecurityIntegrationTest` |
| Progressive lockout | 5 failures -> 15-minute lockout; 10 -> 1-hour lockout; 15 -> account disabled. Successful login resets counters. Admin reactivation restores login. Refresh now re-checks `enabled`/lockout before issuing a successor. | **FACT** — `AccountSecurity.java:14-47`, `RefreshTokenService.java:57-67`, `LoginSecurityIntegrationTest.progressiveLockoutAfterFiveFailuresAndAdminUnlock`, `AuthFlowIntegrationTest.refreshIsDeniedAfterProgressiveAutoDisable` |
| Rate limiting | Resilience4j in-memory limiter keyed by username, default 5/minute, zero wait. Runtime probe: five failures then HTTP 429. | **FACT** — `LoginRateLimiter.java:17-29`, runtime probe, `LoginSecurityIntegrationTest` |
| Token issuance | RS256 access JWT and opaque-to-client refresh JWT family; refresh stored as SHA-256 hash. Access TTL 15 min, refresh TTL 7 days by default. | **FACT** — `JwtTokenService.java`, `RefreshTokenEntity.java`, `TokenHasher.java`, `SecurityProperties.java:26-39` |
| Refresh rotation | Atomic CAS claim plus family revocation on replay and on disabled/locked accounts; failure responses remain 401 while revocation commits. | **FACT** — `RefreshTokenRepository.java`, `RefreshTokenService.java`, `AuthService.java:98-105`, `AuthFlowIntegrationTest` |
| Logout / password change | Both revoke all refresh tokens for the user; password change also verifies actor ownership, current password, policy and last-five-password history. Access JWTs remain valid until expiry because no jti deny-list exists. | **FACT** — `AuthService.java:107-138` |
| JWKS | Public JWK set served at `/api/v1/auth/jwks`; runtime probe returned HTTP 200 with one RSA key and no private fields. | **FACT** — `AuthController.java`, `KeyRepository.java`, runtime probe |
| Production guards | `prod` fails closed without complete PKCS#12 keystore config; demo seeding is skipped even when the demo flag is enabled under `prod`. | **FACT** — `KeyRepositoryProductionGuardTest`, `DemoDataSeederProductionGuardTest` |

## 3. Findings

### SX-AUTH-001 — HIGH — Refresh replay revocation was rolled back; concurrent rotation could issue two usable successors

- **Location:** `AuthService.refresh`, `RefreshTokenService.rotate`, `RefreshTokenRepository`.
- **Evidence (FACT):** Baseline `mvn -B -ntp verify` failed two `AuthFlowIntegrationTest` cases: sequential replay expected 401 but returned 200, and concurrent refresh expected `[200, 401]` but returned `[200, 200]`. SQL tracing showed family revocation executing but the outer transaction rolling it back on `CredentialsException`.
- **Attack scenario (INFERENCE):** A stolen refresh token could be replayed against a legitimate client's rotation; family revocation did not persist, so the attacker's successor token remained usable.
- **Impact:** Session theft containment and rotation integrity were ineffective.
- **Fix applied (DESIGN PROPOSAL):** Atomic `claimIfUnused` compare-and-set, replay-specific `revokeFamilyOnReuse`, and `noRollbackFor = CredentialsException.class` on both service-layer transactions.
- **Status:** **Fixed and verified** by `AuthFlowIntegrationTest.reuseOfRotatedRefreshTokenRevokesSuccessor` and `concurrentRefreshCannotCreateTwoReusableSuccessors`.

### SX-AUTH-007 — HIGH — Refresh tokens survived progressive auto-disable and temporary lockout

- **Location:** `smartportx-identity/src/main/java/com/smartportx/identity/service/RefreshTokenService.java:57-67`, `AccountSecurity.java:29-31`.
- **Evidence (FACT):** `AccountSecurity` disables the user at 15 failures without calling `UserService.disable()` (which would revoke refresh families). Baseline `RefreshTokenService.rotate` checked only reuse, expiry and atomic claim, then minted tokens from `stored.getUser()` without checking `enabled` or `lockoutUntil`.
- **Attack scenario (INFERENCE):** a holder of a valid refresh token could trigger or benefit from account disablement and still obtain fresh 15-minute access tokens for the remaining refresh lifetime.
- **Impact:** account disablement / lockout was bypassable through the refresh endpoint; session containment failed for disabled accounts.
- **Fix applied (DESIGN PROPOSAL):** rotate now rejects disabled or locked accounts, revokes the whole refresh family, writes an `REFRESH_ACCOUNT_INACTIVE` audit event and throws `CredentialsException`; the transaction is configured to commit the revocation on that exception.
- **Status:** **Fixed and verified**.
- **Proving tests:** `AuthFlowIntegrationTest.refreshIsDeniedAfterProgressiveAutoDisable`, `AuthFlowIntegrationTest.refreshIsDeniedWhileAccountIsTemporarilyLocked`.

### SX-AUTH-008 — HIGH — Supplied Compose configuration seeded predictable demo users by default

- **Location:** `docker-compose.yml:204-206`, `smartportx-identity/src/main/java/com/smartportx/identity/web/DemoDataSeeder.java:38-53`, `scripts/validate-production-env.ps1:68-77`.
- **Evidence (FACT):** the seeded default was `${SEED_DEMO_USERS:-true}` with profile `docker`; the seeder guard only fired for profile `prod`, and the production-env validator only checked the flag in `prod`. The identity application default (`false`) was therefore overridden by Compose.
- **Attack scenario (INFERENCE):** deploying the supplied stack without overriding `SEED_DEMO_USERS` created five predictable demo accounts, while neither runtime nor deployment validation fired.
- **Impact:** predictable credentials on a non-demo deployment.
- **Fix applied (DESIGN PROPOSAL):** Compose now defaults `SEED_DEMO_USERS` to `false`, with comments stating that it is an explicit opt-in. A unit test covers the `docker`-profile/no-opt-in case.
- **Status:** **Fixed and verified**; `.env.example` and CI continue to set the flag explicitly to `true` for demo/test environments.
- **Proving test:** `DemoDataSeederProductionGuardTest.dockerProfileWithoutExplicitOptInDoesNotSeed`.

### SX-AUTH-009 — LOW — Logout/password change do not invalidate already-issued access JWTs

- **Location:** `AuthService.java:107-138`.
- **Evidence (FACT):** only refresh-token families are revoked; there is no `jti` deny-list. Access TTL is 15 minutes.
- **Attack scenario / impact (INFERENCE):** an exfiltrated access token remains usable for up to 15 minutes after logout or password change.
- **Status:** **Open — documented limitation**. Adding a distributed `jti` deny-list would change infrastructure and token-validation semantics; it was not introduced in this maintenance pass.
- **Proving test for future work:** capture an access token, log out, then assert the same Bearer token receives 401 on a protected route before its `exp`.

### SX-AUTH-010 — INFORMATIONAL — Password-ownership check lacks a cross-user negative test

- **Evidence (FACT):** `AuthService.changePassword` compares the authenticated username to the target username and throws `AccessDeniedException`; only happy-path/policy tests currently exercise it.
- **Status:** **Verified in code / test gap documented**.
- **Proving test for future work:** issue a token for user A and attempt to change user B's password; assert 403.

### SX-AUTH-002 — MEDIUM — Login throttling is per-process and keyed only by username

- **Location:** `smartportx-identity/src/main/java/com/smartportx/identity/security/LoginRateLimiter.java:17-29`.
- **Evidence (FACT):** `RateLimiterRegistry.ofDefaults()` is an in-memory registry; `tryAcquire(username)` creates one limiter per username inside the current JVM. Durable per-user lockout state exists separately in the database.
- **Attack scenario (INFERENCE):** With multiple identity replicas, an attacker can rotate requests across instances to exceed the intended per-instance limit. The durable lockout still activates after the configured failure count, so this is a distributed-rate-limit gap rather than an unlimited guessing primitive.
- **Impact:** Inconsistent throttling and possible extra load under multi-replica deployment.
- **Fix status:** **Open — documented operational limitation**. A shared store (Redis/PostgreSQL-backed limiter) is required for cluster-wide enforcement. No API contract change was made.
- **Proving test for future work:** start two identity instances sharing one database, send 5 failures to each, and assert the second instance also returns 429 before the lockout threshold is reached.

### SX-AUTH-003 — MEDIUM — Access JWT purpose separation relied on issuer-only validation before remediation

- **Location:** `JwtTokenService.java`, `AccessTokenValidators.java`, `GatewayConfig.java`, all service `SecurityConfig` decoders.
- **Evidence (FACT):** Baseline access tokens lacked `aud`, `nbf` and `type=access`; validators checked issuer and timestamps and explicitly rejected `type=refresh`, but did not require an access type or audience.
- **Attack scenario (INFERENCE):** Any future validly signed non-access JWT from the same issuer carrying roles could be accepted at APIs. No currently issued token was demonstrated to exploit this.
- **Impact:** Weak token-purpose isolation and cross-audience defense in depth.
- **Fix applied (DESIGN PROPOSAL):** Access tokens now carry `aud=[smartportx-api]`, `type=access`, `nbf`; shared validator requires all three; gateway and all downstream decoders reuse the policy.
- **Status:** **Fixed and verified** by `AccessTokenValidatorsTest`, gateway edge tests, and `AuthFlowIntegrationTest.issuedAccessTokensCarryExplicitTypeAudienceAndNotBefore`.

### SX-AUTH-004 — LOW — Audit trail is present but not a complete SIEM-grade record

- **Location:** `AuditLog.java`, `AuthService.java`, `AccountSecurity.java`.
- **Evidence (FACT):** Login, logout, refresh, password change, lockout and rate-limit events are recorded with action/principal/source IP/outcome/detail. No token, password, or raw secret is logged by these paths.
- **Inference:** Records are useful for local investigation but lack explicit correlation IDs and centralized tamper-evident storage.
- **Status:** **Informational / no change required for this maintenance scope**.

### SX-AUTH-005 — INFORMATIONAL — Production fail-closed behaviour verified

- **Evidence (FACT):** `KeyRepositoryProductionGuardTest.productionWithoutKeystoreFailsClosed`, `productionWithIncompleteKeystoreConfigurationFailsClosed`, and `DemoDataSeederProductionGuardTest.neverSeedsDemoUsersWhenProdProfileIsActive` pass. Non-prod ephemeral keys are generated only outside `prod`.
- **Status:** **Verified**.

### SX-AUTH-006 — INFORMATIONAL — Log hygiene

- **Evidence (FACT):** Static grep across Java sources found no log statement containing token/password/secret/authorization terms, and tests such as `RabbitInboundEventSourceTest.malformedPayloadIsRejectedWithoutLeakingItThroughLogsOrException` assert that malformed untrusted payloads are not logged. Runtime log inspection during baseline probes showed no credentials or tokens.
- **Status:** **Verified**.

## 4. Verification evidence

- Baseline full Maven verification failed only in `smartportx-identity` with the two refresh tests named in SX-AUTH-001.
- Targeted post-fix suites for `smartportx-common`, `smartportx-gateway` and `smartportx-identity` passed.
- Final full reactor verification: `BUILD SUCCESS`, 11/11 modules, 393 tests, 0 failures/errors/skips, 09:02 min on Java 25 against isolated `smartportx-audit-db-20261128`.
- Runtime probes against the pre-change running stack confirmed 401 for missing/fake/tampered JWTs, 401 for refresh-as-access, 401 for spoofed `X-User-*` headers at the gateway, 429 after five failed logins, and successful viewer/admin role separation.
- **Runtime limitation (FACT):** the running Docker containers were not rebuilt/restarted during this audit. Post-change authentication behaviour is established by automated tests and builds, not by a redeployed stack.

## 5. Authentication assessment

**INFERENCE:** The authentication chain is coherent and no longer contains the confirmed replay or disabled-account refresh defects. Password handling, progressive lockout, generic failure responses, refresh hashing, rotation, logout/password-change refresh revocation, JWKS verification and production fail-closed guards are implemented. The supplied Compose default no longer creates predictable demo accounts. Before multi-instance production operation, replace the in-memory login rate limiter (SX-AUTH-002), consider a `jti` deny-list (SX-AUTH-009), and schedule key rotation (SX-JWT-003).
