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
@Table(name = "payment")
public class Payment {
    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "analysis_id")
    private UUID analysisId;

    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "amount_fcfa")
    private int amountFcfa;

    @Builder.Default
    private String provider = "ORANGE_MONEY";

    @Column(name = "orange_txn_ref")
    private String orangeTxnRef;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    private Enums.PaymentStatus status = Enums.PaymentStatus.PENDING;

    @Builder.Default
    @Column(name = "created_at")
    private OffsetDateTime createdAt = OffsetDateTime.now();

    @Column(name = "paid_at")
    private OffsetDateTime paidAt;
}
