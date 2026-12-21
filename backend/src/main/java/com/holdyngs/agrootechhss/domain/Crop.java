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
@Table(name = "crop")
public class Crop {
    @Id
    @GeneratedValue
    private UUID id;

    @Column(unique = true)
    private String name;

    @Enumerated(EnumType.STRING)
    private Enums.CropCategory category;

    @Column(name = "ph_min")
    private BigDecimal phMin;

    @Column(name = "ph_max")
    private BigDecimal phMax;

    @Enumerated(EnumType.STRING)
    private Enums.WaterNeed water;

    /** Optional: not every catalogue entry has a temperature band. */
    @Column(name = "temp_min_c")
    private BigDecimal tempMinC;

    @Column(name = "temp_max_c")
    private BigDecimal tempMaxC;
}
