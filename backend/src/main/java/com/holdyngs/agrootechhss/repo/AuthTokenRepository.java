package com.holdyngs.agrootechhss.repo;

import com.holdyngs.agrootechhss.domain.AuthToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface AuthTokenRepository extends JpaRepository<AuthToken, UUID> {

    Optional<AuthToken> findByTokenHash(String tokenHash);

    /** Issuing a new token invalidates any earlier one of the same kind. */
    @Modifying
    @Query("delete from AuthToken t where t.userId = :userId and t.purpose = :purpose")
    void deleteByUserIdAndPurpose(@Param("userId") UUID userId,
                                  @Param("purpose") AuthToken.Purpose purpose);
}
