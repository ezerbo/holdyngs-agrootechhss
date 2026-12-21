package com.holdyngs.agrootechhss.repo;

import com.holdyngs.agrootechhss.domain.CropReco;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface CropRecoRepository extends JpaRepository<CropReco, UUID> {
    List<CropReco> findByAnalysisIdOrderByRankAsc(UUID analysisId);

    /**
     * flushAutomatically so the delete reaches the database before the replacement rows are
     * inserted — Hibernate would otherwise order the inserts first and hit the
     * (analysis_id, crop_id) unique constraint.
     */
    @org.springframework.data.jpa.repository.Modifying(flushAutomatically = true,
                                                       clearAutomatically = true)
    @org.springframework.data.jpa.repository.Query(
            "delete from CropReco r where r.analysisId = :analysisId")
    void deleteByAnalysisId(@org.springframework.data.repository.query.Param("analysisId")
                            UUID analysisId);
}
