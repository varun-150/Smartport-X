package com.smartportx.common.security;

import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class AccessTokenValidatorsTest {

    private static final String ISSUER = "smartportx-identity";
    private static final String AUDIENCE = AccessTokenValidators.ACCESS_TOKEN_AUDIENCE;

    @Test
    void acceptsAccessJwtFromConfiguredIssuerWithRequiredClaims() {
        var result = AccessTokenValidators.forIssuer(ISSUER).validate(jwt(ISSUER, AUDIENCE, "access"));

        assertThat(result.hasErrors()).isFalse();
    }

    @Test
    void rejectsRefreshJwtAsAccessCredential() {
        var result = AccessTokenValidators.forIssuer(ISSUER).validate(jwt(ISSUER, AUDIENCE, "refresh"));

        assertThat(result.hasErrors()).isTrue();
        assertThat(result.getErrors()).anySatisfy(error ->
                assertThat(error.getDescription()).contains("Refresh tokens"));
    }

    @Test
    void rejectsJwtWithoutAccessTokenType() {
        var result = AccessTokenValidators.forIssuer(ISSUER).validate(jwt(ISSUER, AUDIENCE, null));

        assertThat(result.hasErrors()).isTrue();
        assertThat(result.getErrors()).anySatisfy(error ->
                assertThat(error.getDescription()).contains("type=access"));
    }

    @Test
    void rejectsJwtWithUnexpectedTokenType() {
        var result = AccessTokenValidators.forIssuer(ISSUER).validate(jwt(ISSUER, AUDIENCE, "id-token"));

        assertThat(result.hasErrors()).isTrue();
    }

    @Test
    void rejectsJwtWithoutPlatformAudience() {
        var result = AccessTokenValidators.forIssuer(ISSUER).validate(jwt(ISSUER, null, "access"));

        assertThat(result.hasErrors()).isTrue();
        assertThat(result.getErrors()).anySatisfy(error ->
                assertThat(error.getDescription()).contains("not intended"));
    }

    @Test
    void rejectsJwtForAnotherAudience() {
        var result = AccessTokenValidators.forIssuer(ISSUER).validate(jwt(ISSUER, "other-api", "access"));

        assertThat(result.hasErrors()).isTrue();
    }

    @Test
    void rejectsJwtFromUnexpectedIssuer() {
        var result = AccessTokenValidators.forIssuer(ISSUER).validate(jwt("untrusted-issuer", AUDIENCE, "access"));

        assertThat(result.hasErrors()).isTrue();
    }

    @Test
    void rejectsExpiredJwt() {
        Instant past = Instant.now().minusSeconds(120);
        var result = AccessTokenValidators.forIssuer(ISSUER).validate(
                jwt(ISSUER, AUDIENCE, "access", past.minusSeconds(60), past));

        assertThat(result.hasErrors()).isTrue();
    }

    private static Jwt jwt(String issuer, String audience, String type) {
        Instant now = Instant.now();
        return jwt(issuer, audience, type, now.minusSeconds(1), now.plusSeconds(60));
    }

    private static Jwt jwt(String issuer, String audience, String type, Instant issuedAt, Instant expiresAt) {
        var builder = Jwt.withTokenValue("test-token")
                .header("alg", "RS256")
                .issuer(issuer)
                .subject("test-subject")
                .issuedAt(issuedAt)
                .expiresAt(expiresAt)
                .claim("roles", List.of("ADMIN"));
        if (audience != null) {
            builder.audience(List.of(audience));
        }
        if (type != null) {
            builder.claim("type", type);
        }
        return builder.build();
    }
}
