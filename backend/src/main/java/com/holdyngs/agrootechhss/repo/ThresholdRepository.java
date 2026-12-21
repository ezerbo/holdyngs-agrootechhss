package com.holdyngs.agrootechhss.repo;

import com.holdyngs.agrootechhss.domain.Threshold;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;

public interface ThresholdRepository extends JpaRepository<Threshold, UUID> {
}
