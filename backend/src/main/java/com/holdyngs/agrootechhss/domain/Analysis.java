package com.holdyngs.agrootechhss.domain;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.time.OffsetDateTime;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "analysis")
public class Analysis {
    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "farm_id")
    private UUID farmId;

    @Column(name = "user_id")
    private UUID userId;

    @Builder.Default
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "desired_crops_json")
    private String desiredCropsJson = "[]";

    @Builder.Default
    @Enumerated(EnumType.STRING)
    private Enums.AnalysisStatus status = Enums.AnalysisStatus.AWAITING_PAYMENT;

    @Builder.Default
    @Column(name = "requested_at")
    private OffsetDateTime requestedAt = OffsetDateTime.now();

    @Column(name = "completed_at")
    private OffsetDateTime completedAt;

    @Column(name = "error_message")
    private String errorMessage;
}
