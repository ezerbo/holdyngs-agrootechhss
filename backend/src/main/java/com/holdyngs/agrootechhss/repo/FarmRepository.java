package com.holdyngs.agrootechhss.repo;

import com.holdyngs.agrootechhss.domain.Farm;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.util.Optional;
import java.util.UUID;

public interface FarmRepository extends JpaRepository<Farm, UUID> {
    Optional<Farm> findByIdAndUserId(UUID id, UUID userId);

    Page<Farm> findByUserId(UUID userId, Pageable pageable);

    /** Authoritative area: geodesic square metres from PostGIS, converted to hectares. */
    @Query(value = "SELECT ST_Area(geometry::geography) / 10000 FROM farm WHERE id = :id",
           nativeQuery = true)
    Double geodesicAreaHa(@Param("id") UUID id);
}
