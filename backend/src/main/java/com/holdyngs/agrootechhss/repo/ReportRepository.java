package com.holdyngs.agrootechhss.repo;

import com.holdyngs.agrootechhss.domain.Report;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
import java.util.UUID;

public interface ReportRepository extends JpaRepository<Report, UUID> {
    Optional<Report> findByAnalysisId(UUID analysisId);
}
