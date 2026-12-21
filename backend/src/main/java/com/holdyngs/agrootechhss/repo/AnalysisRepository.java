package com.holdyngs.agrootechhss.repo;

import com.holdyngs.agrootechhss.domain.Analysis;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface AnalysisRepository extends JpaRepository<Analysis, UUID>,
        JpaSpecificationExecutor<Analysis> {
    List<Analysis> findByUserIdOrderByRequestedAtDesc(UUID userId);

    Page<Analysis> findByUserId(UUID userId, Pageable pageable);

    long countByUserId(UUID userId);

    /** [userId, count] pairs, one query for a whole page of customers. */
    @Query("select a.userId, count(a) from Analysis a where a.userId in :userIds group by a.userId")
    List<Object[]> countByUserIds(@Param("userIds") Collection<UUID> userIds);
}
