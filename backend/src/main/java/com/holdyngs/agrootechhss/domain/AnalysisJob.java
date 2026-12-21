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
@Table(name = "analysis_job")
public class AnalysisJob {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "analysis_id")
    private UUID analysisId;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    private Enums.JobStatus status = Enums.JobStatus.QUEUED;

    @Column(name = "lease_until")
    private OffsetDateTime leaseUntil;

    @Builder.Default
    private int attempts = 0;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "payload_json")
    private String payloadJson;
}
