package com.holdyngs.agrootechhss.domain;

import jakarta.persistence.*;
import lombok.*;
import java.time.OffsetDateTime;
import java.util.UUID;

/** Immutable price-change log. A new row is inserted on every change;
 *  the current price is the row with the latest effectiveFrom. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "analysis_price")
public class AnalysisPrice {
    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "amount_fcfa")
    private int amountFcfa;

    @Builder.Default
    private String currency = "XOF";

    @Column(name = "set_by_user_id")
    private UUID setByUserId;

    private String note;

    @Builder.Default
    @Column(name = "effective_from")
    private OffsetDateTime effectiveFrom = OffsetDateTime.now();

    @Builder.Default
    @Column(name = "created_at")
    private OffsetDateTime createdAt = OffsetDateTime.now();
}
