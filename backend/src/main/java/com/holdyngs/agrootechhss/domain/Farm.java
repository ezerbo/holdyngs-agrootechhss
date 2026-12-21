package com.holdyngs.agrootechhss.domain;

import jakarta.persistence.*;
import lombok.*;
import org.locationtech.jts.geom.Polygon;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "farm")
public class Farm {
    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "user_id")
    private UUID userId;

    private String name;

    @Column(columnDefinition = "geometry(Polygon,4326)")
    private Polygon geometry;

    @Column(name = "area_ha")
    private BigDecimal areaHa;

    @Enumerated(EnumType.STRING)
    private Enums.FarmSource source;

    @Builder.Default
    @Column(name = "created_at")
    private OffsetDateTime createdAt = OffsetDateTime.now();
}
