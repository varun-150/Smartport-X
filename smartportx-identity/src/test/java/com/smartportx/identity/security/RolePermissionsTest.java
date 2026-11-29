package com.smartportx.identity.security;

import com.smartportx.identity.domain.RoleName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class RolePermissionsTest {

    @Test
    void serviceAuthorityNamesUseIdentityNamespace() {
        assertThat(RolePermissions.of(RoleName.ADMIN)).contains(
                "vessels.read", "vessels.write", "integration.read", "integration.write");
        assertThat(RolePermissions.of(RoleName.TERMINAL_OP)).contains(
                "vessels.read", "vessels.write", "integration.read", "integration.write");
        assertThat(RolePermissions.of(RoleName.GATE_OPERATOR)).contains("vessels.read");
        assertThat(RolePermissions.of(RoleName.YARD_MANAGER)).contains("vessels.read");
        assertThat(RolePermissions.of(RoleName.READONLY)).contains("vessels.read");
    }

    @Test
    void noLegacyColonAliasesAreIssued() {
        for (RoleName role : RoleName.values()) {
            assertThat(RolePermissions.of(role))
                    .noneMatch(permission -> permission.contains(":"));
        }
    }
}
