package com.holdyngs.agrootechhss.domain;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.math.BigDecimal;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "soil_result")
public class SoilResult {
    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "analysis_id")
    private UUID analysisId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "zones_geojson")
    private String zonesGeojson;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "properties_json")
    private String propertiesJson;

    @Column(name = "model_r2")
    private BigDecimal modelR2;

    @Column(name = "model_rmse")
    private BigDecimal modelRmse;
}
