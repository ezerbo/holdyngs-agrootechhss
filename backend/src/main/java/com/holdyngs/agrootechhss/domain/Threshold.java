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
@Table(name = "threshold")
public class Threshold {
    @Id
    @GeneratedValue
    private UUID id;

    @Column(unique = true)
    private String element;      // PH, CARBON, N, P, K, SALINITY, MOISTURE

    private String unit;

    @Column(name = "low_max")
    private BigDecimal lowMax;

    @Column(name = "acceptable_max")
    private BigDecimal acceptableMax;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    private Enums.ThresholdDirection direction = Enums.ThresholdDirection.HIGHER;

    @Column(name = "optimal_min")
    private BigDecimal optimalMin;

    @Column(name = "optimal_max")
    private BigDecimal optimalMax;
}
