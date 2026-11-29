package com.smartportx.identity.repository;

import com.smartportx.identity.domain.RefreshTokenEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface RefreshTokenRepository extends JpaRepository<RefreshTokenEntity, UUID> {

    Optional<RefreshTokenEntity> findByTokenHash(String tokenHash);

    /**
     * Atomically claims an unused refresh token. Exactly one concurrent transaction can
     * receive 1; every later claim on the same row receives 0 and is treated as replay.
     */
    @Modifying
    @Query("update RefreshTokenEntity t set t.usedAt = :usedAt " +
            "where t.id = :id and t.usedAt is null and t.revoked = false")
    int claimIfUnused(@Param("id") UUID id, @Param("usedAt") Instant usedAt);

    @Modifying
    @Query("update RefreshTokenEntity t set t.revoked = true where t.familyId = :familyId")
    int revokeByFamily(@Param("familyId") UUID familyId);

    @Modifying
    @Query("update RefreshTokenEntity t set t.revoked = true where t.user.id = :userId")
    int revokeByUser(@Param("userId") UUID userId);
}