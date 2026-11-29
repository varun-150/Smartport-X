package com.smartportx.yard;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import com.smartportx.common.security.AccessTokenValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

@TestConfiguration
public class YardTestSecurityConfig {

    @Bean
    public JwtDecoder jwtDecoder() {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withPublicKey(YardTestTokens.publicKey()).build();
        decoder.setJwtValidator(AccessTokenValidators.forIssuer(YardTestTokens.ISSUER));
        return decoder;
    }
}