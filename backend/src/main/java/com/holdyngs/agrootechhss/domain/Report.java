package com.holdyngs.agrootechhss.domain;

import jakarta.persistence.*;
import lombok.*;
import java.time.OffsetDateTime;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "report")
public class Report {
    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "analysis_id")
    private UUID analysisId;

    @Column(name = "pdf_url")
    private String pdfUrl;

    @Builder.Default
    @Column(name = "generated_at")
    private OffsetDateTime generatedAt = OffsetDateTime.now();
}
