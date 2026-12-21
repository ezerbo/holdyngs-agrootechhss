package com.holdyngs.agrootechhss.repo;

import com.holdyngs.agrootechhss.domain.Crop;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
import java.util.UUID;

public interface CropRepository extends JpaRepository<Crop, UUID> {
    Optional<Crop> findByName(String name);
}
