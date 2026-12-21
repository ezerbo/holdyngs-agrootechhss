package com.holdyngs.agrootechhss.repo;

import com.holdyngs.agrootechhss.domain.SoilResult;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
import java.util.UUID;

public interface SoilResultRepository extends JpaRepository<SoilResult, UUID> {
    Optional<SoilResult> findByAnalysisId(UUID analysisId);
}
