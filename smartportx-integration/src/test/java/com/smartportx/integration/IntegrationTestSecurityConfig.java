package com.smartportx.integration;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import com.smartportx.common.security.AccessTokenValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

@TestConfiguration
public class IntegrationTestSecurityConfig {

    @Bean
    public JwtDecoder jwtDecoder() {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withPublicKey(IntegrationTestTokens.publicKey()).build();
        decoder.setJwtValidator(AccessTokenValidators.forIssuer(IntegrationTestTokens.ISSUER));
        return decoder;
    }
}
