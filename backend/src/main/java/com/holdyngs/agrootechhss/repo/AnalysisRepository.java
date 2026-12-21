package com.holdyngs.agrootechhss.repo;

import com.holdyngs.agrootechhss.domain.Analysis;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import java.util.List;
import java.util.UUID;

public interface AnalysisRepository extends JpaRepository<Analysis, UUID>,
        JpaSpecificationExecutor<Analysis> {
    List<Analysis> findByUserIdOrderByRequestedAtDesc(UUID userId);
}
