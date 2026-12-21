package com.holdyngs.agrootechhss.repo;

import com.holdyngs.agrootechhss.domain.AnalysisPrice;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AnalysisPriceRepository extends JpaRepository<AnalysisPrice, UUID> {
    List<AnalysisPrice> findAllByOrderByEffectiveFromDesc();
    Optional<AnalysisPrice> findFirstByOrderByEffectiveFromDesc(); // current price
}
