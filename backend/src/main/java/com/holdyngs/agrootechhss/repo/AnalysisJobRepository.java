package com.holdyngs.agrootechhss.repo;

import com.holdyngs.agrootechhss.domain.AnalysisJob;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.QueryHints;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.QueryHint;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;

public interface AnalysisJobRepository extends JpaRepository<AnalysisJob, UUID> {

    /**
     * Next job a worker may claim: anything QUEUED, plus RUNNING jobs whose lease expired
     * (the worker holding them died). Locked FOR UPDATE SKIP LOCKED so concurrent workers
     * never lease the same job.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "-2")) // -2 = SKIP LOCKED
    @Query("""
           select j from AnalysisJob j
           where j.status = com.holdyngs.agrootechhss.domain.Enums.JobStatus.QUEUED
              or (j.status = com.holdyngs.agrootechhss.domain.Enums.JobStatus.RUNNING
                  and j.leaseUntil is not null and j.leaseUntil < :now)
           order by j.id asc
           limit 1
           """)
    Optional<AnalysisJob> findNextClaimable(@Param("now") OffsetDateTime now);
}
