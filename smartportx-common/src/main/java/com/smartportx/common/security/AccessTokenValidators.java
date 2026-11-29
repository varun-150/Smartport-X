package com.smartportx.common.security;

import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtValidators;

/**
 * Shared JWT validation policy for the gateway and all resource servers.
 *
 * <p>Every API access credential must carry the platform audience and an explicit
 * {@code type=access} claim. Refresh JWTs are signed by the same key but are never
 * accepted as access credentials.</p>
 */
public final class AccessTokenValidators {

    public static final String ACCESS_TOKEN_AUDIENCE = "smartportx-api";
    public static final String ACCESS_TOKEN_TYPE = "access";

    private static final OAuth2Error REFRESH_TOKEN_ERROR = new OAuth2Error(
            "invalid_token", "Refresh tokens are not valid access tokens", null);
    private static final OAuth2Error MISSING_TYPE_ERROR = new OAuth2Error(
            "invalid_token", "Access tokens must declare type=access", null);
    private static final OAuth2Error WRONG_AUDIENCE_ERROR = new OAuth2Error(
            "invalid_token", "Token is not intended for the SmartPortX API", null);

    private AccessTokenValidators() {
    }

    public static OAuth2TokenValidator<Jwt> forIssuer(String issuer) {
        OAuth2TokenValidator<Jwt> accessTokenPolicy = jwt -> {
            if (!ACCESS_TOKEN_TYPE.equals(jwt.getClaimAsString("type"))) {
                return "refresh".equals(jwt.getClaimAsString("type"))
                        ? OAuth2TokenValidatorResult.failure(REFRESH_TOKEN_ERROR)
                        : OAuth2TokenValidatorResult.failure(MISSING_TYPE_ERROR);
            }
            if (jwt.getAudience() == null || !jwt.getAudience().contains(ACCESS_TOKEN_AUDIENCE)) {
                return OAuth2TokenValidatorResult.failure(WRONG_AUDIENCE_ERROR);
            }
            return OAuth2TokenValidatorResult.success();
        };

        return new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(issuer),
                accessTokenPolicy);
    }
}
