# SmartPortX JWT Implementation Audit

**Audit date:** 2026-11-28  
**Scope:** `smartportx-identity` token issuance, `smartportx-common` shared validation, gateway edge validation, downstream resource-server validation, key material/JWKS, refresh-token rotation and replay handling.  
**Method:** Read-only source inspection plus isolated PostgreSQL test execution and non-destructive runtime probes against the already-running demo stack. No live/demo database was used for tests. No private key, password, `.env` value, access token or refresh token is reproduced in this report.

## 1. Classification key

- **FACT** — directly verified in repository code, tests, or runtime response.
- **SOURCE-DERIVED** — taken from a cited secondary source.
- **INFERENCE** — conclusion from verified facts; reasoning is stated.
- **ASSUMPTION** — explicitly flagged unverified belief.
- **DESIGN PROPOSAL** — remediation proposed/applied by this audit.

## 2. Architecture evidence

| Area | Finding | Classification / source |
|---|---|---|
| Signing algorithm | Access and refresh JWTs are signed with RS256 by `JwtTokenService` through `KeyRepository`'s `NimbusJwtEncoder`. | **FACT** — `smartportx-identity/src/main/java/com/smartportx/identity/security/JwtTokenService.java`, `KeyRepository.java` |
| Key material | Non-prod generates an ephemeral RSA keypair; `prod` fails startup unless PKCS#12 location/password/alias are all configured. Partial configuration fails closed. | **FACT** — `KeyRepository.java`; proved by `KeyRepositoryProductionGuardTest` |
| JWKS | `/api/v1/auth/jwks` publishes a public JWK set with `kty`, `e`, `kid`, `n`; no private RSA fields were observed. Runtime probe returned HTTP 200 with one RSA key. | **FACT** — `AuthController.java`, `KeyRepository.java`, runtime probe |
| `kid` | Key ID is hard-coded to `identity-1`; only one signing key is held at a time. | **FACT** — `KeyRepository.java` |
| Access claims | `iss`, `sub`, `iat`, `nbf`, `exp`, `jti`, `type=access`, `aud=[smartportx-api]`, `roles`, `permissions`, `username`, `email`. | **FACT** — `JwtTokenService.java` after remediation |
| Refresh claims | `iss`, `sub`, `iat`, `nbf`, `exp`, `jti`, `type=refresh`, `fam`, `username`; no access audience. | **FACT** — `JwtTokenService.java` after remediation |
| Validation | Shared `AccessTokenValidators.forIssuer` enforces issuer, standard timestamps, explicit access type and platform audience. Used by identity, container, yard, gate, vessel, integration and notification resource servers and by the gateway decoder. | **FACT** — `smartportx-common/.../AccessTokenValidators.java`; service `SecurityConfig` files; `GatewayConfig.java` |
| Refresh rejection | A signed refresh JWT is rejected as an API credential at the gateway, identity service, downstream services and STOMP CONNECT. | **FACT** — `JwtEdgeFilter.java`, `AccessTokenValidators.java`, `JwtStompChannelInterceptor.java`, tests |
| Rotation | Refresh tokens are stored as SHA-256 hashes; rotation claims the old row atomically, issues a successor in the same family, and replay revokes the family. | **FACT** — `RefreshTokenService.java`, `RefreshTokenRepository.java`, `TokenHasher.java` |

## 3. Findings

### SX-JWT-001 — HIGH — Replay revocation did not persist; refresh rotation race allowed two usable successors

- **Location:** `smartportx-identity/src/main/java/com/smartportx/identity/service/RefreshTokenService.java`, `AuthService.java`, `repository/RefreshTokenRepository.java`.
- **Evidence (FACT):** Baseline `mvn -B -ntp verify` on 2026-11-28 failed with:
  - `AuthFlowIntegrationTest.reuseOfRotatedRefreshTokenRevokesSuccessor` expected 401 but got 200.
  - `AuthFlowIntegrationTest.concurrentRefreshCannotCreateTwoReusableSuccessors` expected statuses `[200, 401]` but got `[200, 200]`.
  - SQL trace showed `revokeByFamily` executing, but the outer `AuthService.refresh` transaction used default rollback rules and rolled the family revocation back when `CredentialsException` propagated.
- **Attack scenario (INFERENCE):** An attacker who observes one refresh token can replay it concurrently with the legitimate client. Before the fix, both requests could succeed and issue two usable successors; even after sequential replay detection, the revoked successor remained usable because revocation was rolled back.
- **Impact:** Session-family replay detection was ineffective; stolen refresh tokens could maintain access beyond rotation.
- **Fix applied (DESIGN PROPOSAL):**
  1. Added atomic compare-and-set `claimIfUnused(id, usedAt)` in `RefreshTokenRepository` so exactly one concurrent transaction can claim a token.
  2. `RefreshTokenService.rotate` now treats a failed claim as replay and revokes the family.
  3. Replay handling is extracted to `revokeFamilyOnReuse`, and both service-layer transactions use `@Transactional(noRollbackFor = CredentialsException.class)` so revocation and audit state commit while the HTTP response remains 401.
- **Status:** **Fixed and verified**.
- **Proving tests:** `AuthFlowIntegrationTest.reuseOfRotatedRefreshTokenRevokesSuccessor`, `AuthFlowIntegrationTest.concurrentRefreshCannotCreateTwoReusableSuccessors`; both pass after the fix.

### SX-JWT-006 — HIGH — Refresh tokens bypassed account disablement and lockout

- **Location:** `smartportx-identity/src/main/java/com/smartportx/identity/service/RefreshTokenService.java:57-67`, `AccountSecurity.java:29-31`.
- **Evidence (FACT):** progressive auto-disable sets `users.enabled=false` without invoking the token-revoking `UserService.disable()` path. Baseline rotation checked only token reuse/expiry and account existence, so it continued issuing access JWTs for disabled or temporarily locked accounts.
- **Attack scenario (INFERENCE):** an attacker holding a refresh token could retain API access after lockout/disablement until the 7-day refresh token expired.
- **Fix applied (DESIGN PROPOSAL):** rotation now checks `isEnabled()` and `isLocked(Instant.now())`, revokes the family, emits an audit event and fails with 401 while committing the revocation.
- **Status:** **Fixed and verified**.
- **Proving tests:** `AuthFlowIntegrationTest.refreshIsDeniedAfterProgressiveAutoDisable`, `AuthFlowIntegrationTest.refreshIsDeniedWhileAccountIsTemporarilyLocked`.

### SX-JWT-002 — MEDIUM — Access JWTs lacked explicit type, audience and not-before claims

- **Location:** `JwtTokenService.java`, `AccessTokenValidators.java`, `GatewayConfig.java`, `JwtEdgeFilter.java`.
- **Evidence (FACT):** Baseline runtime decode showed access tokens with `sub`, `roles`, `permissions`, `iss`, `exp`, `iat`, `jti`, `email`, `username`; `aud`, `nbf` and `type=access` were absent. Validation only rejected `type=refresh` and checked the issuer.
- **Attack scenario (INFERENCE):** A validly signed token minted for another SmartPortX purpose, or a future non-access token from the same issuer, would be accepted as an API credential if it carried the expected roles. No concrete exploit using currently issued tokens was demonstrated.
- **Impact:** weakened token-purpose separation and cross-audience defense in depth.
- **Fix applied (DESIGN PROPOSAL):** access tokens now carry `aud=[smartportx-api]`, `type=access`, `nbf=iat`; the shared validator requires all three. Gateway decoder uses the same validator instead of issuer-only validation. Additive claims preserve the existing API response shape.
- **Status:** **Fixed and verified**.
- **Proving tests:** `AccessTokenValidatorsTest` (8 cases), `GatewayEdgeContractTest` wrong-audience/wrong-type/missing-type/wrong-issuer/expired/tampered/HS256 cases, `AuthFlowIntegrationTest.issuedAccessTokensCarryExplicitTypeAudienceAndNotBefore`.

### SX-JWT-003 — MEDIUM — Single hard-coded signing key; no rotation or old-key acceptance

- **Location:** `KeyRepository.java`.
- **Evidence (FACT):** The RSA JWK always uses `kid=identity-1`; the repository holds one keypair and publishes one public JWK.
- **Attack scenario / impact (INFERENCE):** Key compromise or planned rotation requires coordinated restart of identity and every JWKS consumer; tokens signed by a previous key cannot be verified after rotation. This is an operational resilience weakness, not an observed authentication bypass.
- **Fix status:** **Open — accepted for this maintenance change**. Implementing multi-key JWKS, `kid`-selected signing, and overlap windows is a broader change than the confirmed defects and was not silently introduced.
- **Recommended proving test for future work:** sign tokens with two JWKs, publish both, verify both during overlap, then verify old `kid` is rejected after retirement.

### SX-JWT-004 — INFORMATIONAL — Dev ephemeral keys are intentional; production is fail-closed

- **Evidence (FACT):** `KeyRepository` generates ephemeral RSA keys only outside `prod`; production without complete keystore configuration throws. `DemoDataSeederProductionGuardTest` and `KeyRepositoryProductionGuardTest` cover related production guards.
- **Impact:** development convenience does not weaken production behavior when the `prod` profile is correctly applied.
- **Status:** **Verified / no change required**.

### SX-JWT-005 — INFORMATIONAL — Algorithm and key confusion probes

- **Evidence (FACT):** Runtime probes rejected a tampered signature (401), an `HS256` header substitution (401), and an unknown `kid` (401). Automated gateway tests now cover tampered signatures, HS256 confusion, expired tokens, wrong issuer, wrong audience and missing/wrong token type.
- **Status:** **Verified**.

## 4. JWT claims before and after remediation

| Claim | Before | After | Reason |
|---|---|---|---|
| `iss` | Present | Present | Issuer pinning |
| `sub` | Present | Present | User identity |
| `iat`, `exp` | Present | Present | Lifetime |
| `nbf` | Absent | Present (`=iat`) | Explicit validity window |
| `jti` | Present | Present | Token identity |
| `type` | Access absent; refresh `refresh` | Access `access`; refresh `refresh` | Token-purpose separation |
| `aud` | Absent | `smartportx-api` on access only | Audience separation |
| `roles`, `permissions` | Present | Present | Existing authorization contract preserved |
| `fam` | Refresh only | Refresh only | Rotation family tracking |

## 5. Production-readiness assessment

**DESIGN PROPOSAL / INFERENCE:** JWT issuance and validation are now defense-in-depth complete for the single-audience platform: RS256, pinned issuer, timestamp validation, explicit type/audience, JWKS-based verification at the edge and in services, refresh-token hashing, atomic rotation, family replay revocation and account-state checks on refresh. The remaining JWT limitation is operational key rotation (SX-JWT-003), which should be scheduled before multi-instance or long-lived production operation.

**Final verification (FACT):** `mvn -B -ntp verify` completed with `BUILD SUCCESS` across all 11 modules: 393 tests, 0 failures, 0 errors, 0 skips (09:02 min) on Java 25 against isolated `smartportx-audit-db-20261128`.

**Runtime limitation (FACT):** the Docker demo stack was not rebuilt or restarted during this audit. Runtime probes were performed against the pre-change deployed containers; post-change behavior is established by the isolated automated suites and full build, not by a redeployed stack.
