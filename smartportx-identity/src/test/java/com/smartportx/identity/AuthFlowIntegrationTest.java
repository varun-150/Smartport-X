package com.smartportx.identity;

import com.nimbusds.jwt.SignedJWT;
import com.smartportx.common.security.AccessTokenValidators;
import com.smartportx.identity.domain.RoleName;
import com.smartportx.identity.repository.UserRepository;
import com.smartportx.identity.web.dto.ChangePasswordRequest;
import com.smartportx.identity.web.dto.LoginResponse;
import com.smartportx.identity.web.dto.RefreshRequest;
import com.smartportx.identity.web.dto.RefreshResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AuthFlowIntegrationTest extends BaseIdentityIntegrationTest {

    private static final String PASSWORD2 = "N3w!Strong05";

    @Autowired
    private UserRepository users;

    @Test
    void loginReturnsTokensAndUserProfile() throws Exception {
        String username = unique("loginu");
        createUser(username, PASSWORD, RoleName.TERMINAL_OP);

        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new com.smartportx.identity.web.dto.LoginRequest(username, PASSWORD))))
                .andExpect(status().isOk())
                .andExpect(header().exists("X-Correlation-Id"))
                .andReturn();

        LoginResponse login = parse(result, LoginResponse.class);
        assertThat(login.accessToken()).isNotBlank();
        assertThat(login.refreshToken()).isNotBlank();
        assertThat(login.expiresIn()).isEqualTo(900L);
        assertThat(login.tokenType()).isEqualTo("Bearer");
        assertThat(login.user().username()).isEqualTo(username);
        assertThat(login.user().role()).isEqualTo("TERMINAL_OP");
        assertThat(login.user().status()).isEqualTo("ACTIVE");
        assertThat(login.user().permissions()).contains("vessels.read", "vessels.write");
        assertThat(login.user().lastLoginAt()).isNotNull();
    }

    @Test
    void issuedAccessTokensCarryExplicitTypeAudienceAndNotBefore() throws Exception {
        String username = unique("claims");
        createUser(username, PASSWORD, RoleName.READONLY);
        LoginResponse login = login(username, PASSWORD);

        var access = SignedJWT.parse(login.accessToken()).getJWTClaimsSet();
        assertThat(access.getAudience()).contains(AccessTokenValidators.ACCESS_TOKEN_AUDIENCE);
        assertThat(access.getStringClaim("type")).isEqualTo("access");
        assertThat(access.getNotBeforeTime()).isNotNull();
        assertThat(access.getIssueTime()).isNotNull();
        assertThat(access.getExpirationTime()).isAfter(access.getIssueTime());

        var refresh = SignedJWT.parse(login.refreshToken()).getJWTClaimsSet();
        assertThat(refresh.getStringClaim("type")).isEqualTo("refresh");
        assertThat(refresh.getAudience()).doesNotContain(AccessTokenValidators.ACCESS_TOKEN_AUDIENCE);
    }

    @Test
    void refreshTokenCannotAuthenticateAsBearerAtIdentityService() throws Exception {
        String username = unique("refreshbearer");
        createUser(username, PASSWORD, RoleName.ADMIN);
        LoginResponse login = login(username, PASSWORD);

        mockMvc.perform(get("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, bearer(login.refreshToken())))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("unauthorized"));
    }

    @Test
    void refreshRotatesTokensAndLogoutRevokesAll() throws Exception {
        String username = unique("rotat");
        createUser(username, PASSWORD, RoleName.READONLY);
        LoginResponse first = login(username, PASSWORD);

        MvcResult rotated = mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new RefreshRequest(first.refreshToken()))))
                .andExpect(status().isOk())
                .andReturn();
        RefreshResponse refresh = parse(rotated, RefreshResponse.class);
        assertThat(refresh.refreshToken()).isNotEqualTo(first.refreshToken());
        assertThat(refresh.accessToken()).isNotBlank();

        mockMvc.perform(post("/api/v1/auth/logout")
                        .header(HttpHeaders.AUTHORIZATION, bearer(refresh.accessToken())))
                .andExpect(status().isNoContent());

        mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new RefreshRequest(refresh.refreshToken()))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("credentials_invalid"));
    }

    @Test
    void reuseOfRotatedRefreshTokenRevokesSuccessor() throws Exception {
        String username = unique("reuse");
        createUser(username, PASSWORD, RoleName.READONLY);
        LoginResponse first = login(username, PASSWORD);

        MvcResult rotated = mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new RefreshRequest(first.refreshToken()))))
                .andExpect(status().isOk())
                .andReturn();
        RefreshResponse refresh = parse(rotated, RefreshResponse.class);

        mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new RefreshRequest(first.refreshToken()))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("credentials_invalid"));

        mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new RefreshRequest(refresh.refreshToken()))))
                .andExpect(status().isUnauthorized());

        assertThat(performLogin(username, PASSWORD).getResponse().getStatus()).isEqualTo(200);
    }

    @Test
    void refreshIsDeniedAfterProgressiveAutoDisable() throws Exception {
        String username = unique("autodis");
        createUser(username, PASSWORD, RoleName.READONLY);
        LoginResponse first = login(username, PASSWORD);

        // Simulate AccountSecurity's threshold action, which disables without calling
        // UserService.disable() and therefore does not revoke tokens through that path.
        var user = users.findByUsernameIgnoreCase(username).orElseThrow();
        user.setEnabled(false);
        user.setLockoutUntil(null);
        users.save(user);

        mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new RefreshRequest(first.refreshToken()))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("credentials_invalid"));
    }

    @Test
    void refreshIsDeniedWhileAccountIsTemporarilyLocked() throws Exception {
        String username = unique("locked");
        createUser(username, PASSWORD, RoleName.READONLY);
        LoginResponse first = login(username, PASSWORD);

        var user = users.findByUsernameIgnoreCase(username).orElseThrow();
        user.setLockoutUntil(java.time.Instant.now().plusSeconds(300));
        users.save(user);

        mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new RefreshRequest(first.refreshToken()))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("credentials_invalid"));

        user.setLockoutUntil(null);
        users.save(user);
        assertThat(performLogin(username, PASSWORD).getResponse().getStatus()).isEqualTo(200);
    }

    @Test
    void concurrentRefreshCannotCreateTwoReusableSuccessors() throws Exception {
        String username = unique("parallel");
        createUser(username, PASSWORD, RoleName.READONLY);
        LoginResponse first = login(username, PASSWORD);
        var start = new java.util.concurrent.CountDownLatch(1);
        try (var executor = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            java.util.concurrent.Callable<MvcResult> rotate = () -> {
                start.await();
                return mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new RefreshRequest(first.refreshToken())))).andReturn();
            };
            var one = executor.submit(rotate);
            var two = executor.submit(rotate);
            start.countDown();
            var results = java.util.List.of(
                    one.get(10, java.util.concurrent.TimeUnit.SECONDS),
                    two.get(10, java.util.concurrent.TimeUnit.SECONDS));
            assertThat(results).extracting(result -> result.getResponse().getStatus())
                    .containsExactlyInAnyOrder(200, 401);
            MvcResult winner = results.stream()
                    .filter(result -> result.getResponse().getStatus() == 200).findFirst().orElseThrow();
            RefreshResponse successor = parse(winner, RefreshResponse.class);
            mockMvc.perform(post("/api/v1/auth/refresh")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(new RefreshRequest(successor.refreshToken()))))
                    .andExpect(status().isUnauthorized());
        }
    }

    @Test
    void changePasswordValidatesPolicyAndRevokesSessions() throws Exception {
        String username = unique("passw");
        createUser(username, PASSWORD, RoleName.GATE_OPERATOR);
        LoginResponse login = login(username, PASSWORD);

        mockMvc.perform(put("/api/v1/auth/password")
                        .header(HttpHeaders.AUTHORIZATION, bearer(login))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new ChangePasswordRequest(PASSWORD, "weak"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("validation_failed"));

        mockMvc.perform(put("/api/v1/auth/password")
                        .header(HttpHeaders.AUTHORIZATION, bearer(login))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new ChangePasswordRequest(WRONG_PASSWORD, PASSWORD2))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("credentials_invalid"));

        mockMvc.perform(put("/api/v1/auth/password")
                        .header(HttpHeaders.AUTHORIZATION, bearer(login))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new ChangePasswordRequest(PASSWORD, PASSWORD2))))
                .andExpect(status().isNoContent());

        assertThat(performLogin(username, PASSWORD).getResponse().getStatus()).isEqualTo(401);
        LoginResponse relogin = login(username, PASSWORD2);
        assertThat(relogin.accessToken()).isNotBlank();

        mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new RefreshRequest(login.refreshToken()))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("credentials_invalid"));

        mockMvc.perform(put("/api/v1/auth/password")
                        .header(HttpHeaders.AUTHORIZATION, bearer(relogin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new ChangePasswordRequest(PASSWORD2, PASSWORD))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("password_policy"));
    }

    @Test
    void jwksExposesPublicKeyForVerification() throws Exception {
        mockMvc.perform(get("/api/v1/auth/jwks"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.keys").isArray())
                .andExpect(jsonPath("$.keys[0].kty").value("RSA"))
                .andExpect(jsonPath("$.keys[0].kid").isNotEmpty())
                .andExpect(jsonPath("$.keys[0].d").doesNotExist())
                .andExpect(jsonPath("$.keys[0].p").doesNotExist())
                .andExpect(jsonPath("$.keys[0].q").doesNotExist())
                .andExpect(jsonPath("$.keys[0].dp").doesNotExist())
                .andExpect(jsonPath("$.keys[0].dq").doesNotExist())
                .andExpect(jsonPath("$.keys[0].qi").doesNotExist());
    }
}
