package com.holdyngs.agrootechhss.repo;

import com.holdyngs.agrootechhss.domain.Payment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
import java.util.UUID;

public interface PaymentRepository extends JpaRepository<Payment, UUID> {
    Optional<Payment> findByAnalysisId(UUID analysisId);
    Optional<Payment> findByOrangeTxnRef(String orangeTxnRef);
}
