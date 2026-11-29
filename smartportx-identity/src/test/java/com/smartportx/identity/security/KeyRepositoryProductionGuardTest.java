package com.smartportx.identity.security;

import com.smartportx.identity.config.SecurityProperties;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class KeyRepositoryProductionGuardTest {

    private static final SecurityProperties PROPERTIES = new SecurityProperties(null, 12, 5, true);

    @Test
    void productionWithoutKeystoreFailsClosed() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("prod");

        assertThatThrownBy(() -> new KeyRepository(PROPERTIES, environment))
                .isInstanceOf(IllegalStateException.class)
                .satisfies(thrown -> assertThat(thrown.getCause())
                        .hasMessageContaining("Production requires JWT_KEYSTORE_LOCATION"));
    }

    @Test
    void productionWithIncompleteKeystoreConfigurationFailsClosed() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("prod");
        environment.setProperty("JWT_KEYSTORE_LOCATION", "/keys/signing.p12");

        assertThatThrownBy(() -> new KeyRepository(PROPERTIES, environment))
                .isInstanceOf(IllegalStateException.class)
                .satisfies(thrown -> assertThat(thrown.getCause())
                        .hasMessageContaining("configuration is incomplete"));
    }

    @Test
    void nonProductionGeneratesEphemeralRsaKeyAndPublishesPublicJwksOnly() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("test");

        KeyRepository repository = new KeyRepository(PROPERTIES, environment);
        String jwks = repository.jwks();

        assertThat(jwks).contains("\"kty\":\"RSA\"").contains("\"kid\":\"identity-1\"");
        assertThat(jwks).doesNotContain("\"d\"").doesNotContain("\"p\"").doesNotContain("\"q\"");
        assertThat(repository.decoder()).isNotNull();
        assertThat(repository.encoder()).isNotNull();
    }
}
