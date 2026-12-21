package com.holdyngs.agrootechhss.domain;

import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "crop_reco")
public class CropReco {
    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "analysis_id")
    private UUID analysisId;

    @Column(name = "crop_id")
    private UUID cropId;

    @Column(name = "suitability_score")
    private BigDecimal suitabilityScore;

    @Enumerated(EnumType.STRING)
    private Enums.CropVerdict verdict;

    private String rationale;

    private int rank;

    @Column(name = "is_desired")
    private boolean isDesired;
}
