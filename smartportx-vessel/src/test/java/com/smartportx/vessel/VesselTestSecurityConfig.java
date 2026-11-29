package com.smartportx.vessel;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import com.smartportx.common.security.AccessTokenValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

@TestConfiguration
public class VesselTestSecurityConfig {

    @Bean
    public JwtDecoder jwtDecoder() {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withPublicKey(VesselTestTokens.publicKey()).build();
        decoder.setJwtValidator(AccessTokenValidators.forIssuer(VesselTestTokens.ISSUER));
        return decoder;
    }
}