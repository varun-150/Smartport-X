package com.smartportx.gateway;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.JWSSigner;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.smartportx.common.security.AccessTokenValidators;

import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPublicKey;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * RS256 tokens for gateway edge tests. A fixed {@link #FIXED_SUBJECT} is used by the rate
 * limit test so multiple requests share one token-bucket key. Negative helpers cover the
 * signature, algorithm, issuer, audience, token-type and lifetime rejection cases.
 */
public final class GatewayTestTokens {

    public static final String ISSUER = "smartportx-identity";
    public static final String FIXED_SUBJECT = "11111111-1111-1111-1111-111111111111";

    private static final RSAKey RSA_KEY = generateKey();

    private GatewayTestTokens() {
    }

    public static RSAPublicKey publicKey() {
        try {
            return RSA_KEY.toRSAPublicKey();
        } catch (Exception e) {
            throw new IllegalStateException("public key unavailable", e);
        }
    }

    public static String admin() {
        return token(Set.of("ADMIN"), "admin-user", FIXED_SUBJECT);
    }

    public static String terminalOp() {
        return token(Set.of("TERMINAL_OP"), "op-user", UUID.randomUUID().toString());
    }

    public static String reader() {
        return token(Set.of("READONLY"), "viewer-user", UUID.randomUUID().toString());
    }

    public static String supervisor() {
        return token(Set.of("SUPERVISOR"), "supervisor-user", UUID.randomUUID().toString());
    }

    public static String token(Set<String> roles, String username, String subject) {
        return token(roles, username, subject, AccessTokenValidators.ACCESS_TOKEN_AUDIENCE,
                AccessTokenValidators.ACCESS_TOKEN_TYPE, ISSUER, Instant.now().plus(Duration.ofMinutes(15)));
    }

    /** A valid signed JWT with no roles claim, used to verify fail-closed authorization. */
    public static String roleless() {
        Instant now = Instant.now();
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .issuer(ISSUER)
                .audience(AccessTokenValidators.ACCESS_TOKEN_AUDIENCE)
                .subject(FIXED_SUBJECT)
                .issueTime(Date.from(now))
                .expirationTime(Date.from(now.plus(Duration.ofMinutes(15))))
                .claim("type", AccessTokenValidators.ACCESS_TOKEN_TYPE)
                .claim("username", "roleless-user")
                .build();
        return sign(claims);
    }

    /** A valid, unexpired refresh token must not be accepted as an API access token. */
    public static String refreshToken() {
        Instant now = Instant.now();
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .issuer(ISSUER)
                .subject(FIXED_SUBJECT)
                .issueTime(Date.from(now))
                .expirationTime(Date.from(now.plus(Duration.ofDays(7))))
                .claim("type", "refresh")
                .claim("username", "refresh-user")
                .build();
        return sign(claims);
    }

    public static String wrongAudience() {
        return token(Set.of("ADMIN"), "wrong-audience-user", FIXED_SUBJECT,
                "other-api", AccessTokenValidators.ACCESS_TOKEN_TYPE, ISSUER,
                Instant.now().plus(Duration.ofMinutes(15)));
    }

    public static String wrongType() {
        return token(Set.of("ADMIN"), "wrong-type-user", FIXED_SUBJECT,
                AccessTokenValidators.ACCESS_TOKEN_AUDIENCE, "id-token", ISSUER,
                Instant.now().plus(Duration.ofMinutes(15)));
    }

    public static String missingType() {
        return token(Set.of("ADMIN"), "missing-type-user", FIXED_SUBJECT,
                AccessTokenValidators.ACCESS_TOKEN_AUDIENCE, null, ISSUER,
                Instant.now().plus(Duration.ofMinutes(15)));
    }

    public static String wrongIssuer() {
        return token(Set.of("ADMIN"), "wrong-issuer-user", FIXED_SUBJECT,
                AccessTokenValidators.ACCESS_TOKEN_AUDIENCE, AccessTokenValidators.ACCESS_TOKEN_TYPE,
                "attacker-issuer", Instant.now().plus(Duration.ofMinutes(15)));
    }

    public static String expired() {
        Instant now = Instant.now();
        return token(Set.of("ADMIN"), "expired-user", FIXED_SUBJECT,
                AccessTokenValidators.ACCESS_TOKEN_AUDIENCE, AccessTokenValidators.ACCESS_TOKEN_TYPE,
                ISSUER, now.minus(Duration.ofMinutes(10)));
    }

    /** A valid RS256 token whose signature bytes have been altered. */
    public static String tampered() {
        String jwt = admin();
        int separator = jwt.lastIndexOf('.');
        String signature = jwt.substring(separator + 1);
        char first = signature.charAt(0) == 'A' ? 'B' : 'A';
        return jwt.substring(0, separator + 1) + first + signature.substring(1);
    }

    /** A correctly shaped JWT signed with HMAC instead of the expected RS256 key. */
    public static String hs256() {
        try {
            Instant now = Instant.now();
            JWTClaimsSet claims = new JWTClaimsSet.Builder()
                    .issuer(ISSUER)
                    .audience(AccessTokenValidators.ACCESS_TOKEN_AUDIENCE)
                    .subject(FIXED_SUBJECT)
                    .issueTime(Date.from(now))
                    .expirationTime(Date.from(now.plus(Duration.ofMinutes(15))))
                    .claim("type", AccessTokenValidators.ACCESS_TOKEN_TYPE)
                    .claim("roles", List.of("ADMIN"))
                    .claim("username", "alg-confusion-user")
                    .build();
            JWSHeader header = new JWSHeader(JWSAlgorithm.HS256);
            JWSSigner signer = new MACSigner(
                    "attacker-secret-with-at-least-32-bytes".getBytes(StandardCharsets.UTF_8));
            SignedJWT signed = new SignedJWT(header, claims);
            signed.sign(signer);
            return signed.serialize();
        } catch (Exception e) {
            throw new IllegalStateException("HS256 token generation failed", e);
        }
    }

    private static String token(Set<String> roles, String username, String subject, String audience,
                                String type, String issuer, Instant expiresAt) {
        Instant issuedAt = Instant.now();
        JWTClaimsSet.Builder builder = new JWTClaimsSet.Builder()
                .issuer(issuer)
                .subject(subject)
                .issueTime(Date.from(issuedAt.minus(Duration.ofMinutes(1))))
                .expirationTime(Date.from(expiresAt))
                .claim("roles", roles.stream().toList())
                .claim("permissions", List.of())
                .claim("username", username)
                .claim("email", username + "@smartportx.test");
        if (audience != null) {
            builder.audience(audience);
        }
        if (type != null) {
            builder.claim("type", type);
        }
        return sign(builder.build());
    }

    private static String sign(JWTClaimsSet claims) {
        try {
            JWSHeader header = new JWSHeader(JWSAlgorithm.RS256);
            JWSSigner signer = new RSASSASigner(RSA_KEY.toPrivateKey());
            SignedJWT signed = new SignedJWT(header, claims);
            signed.sign(signer);
            return signed.serialize();
        } catch (Exception e) {
            throw new IllegalStateException("token signing failed", e);
        }
    }

    private static RSAKey generateKey() {
        try {
            KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
            generator.initialize(2048);
            KeyPair keyPair = generator.generateKeyPair();
            return new RSAKey.Builder((RSAPublicKey) keyPair.getPublic())
                    .privateKey(keyPair.getPrivate())
                    .keyID(UUID.randomUUID().toString())
                    .build();
        } catch (Exception e) {
            throw new IllegalStateException("RSA key generation failed", e);
        }
    }
}
