package com.holdyngs.agrootechhss.service;

import com.holdyngs.agrootechhss.domain.*;
import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.repo.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.*;

@Service
public class JobService {
    private final AnalysisJobRepository jobs;
    private final AnalysisRepository analyses;
    private final SoilResultRepository soil;
    private final CropRecoRepository recos;
    private final ReportRepository reports;
    private final CropRepository crops;

    public JobService(AnalysisJobRepository jobs, AnalysisRepository analyses, SoilResultRepository soil,
                      CropRecoRepository recos, ReportRepository reports, CropRepository crops) {
        this.jobs = jobs; this.analyses = analyses; this.soil = soil;
        this.recos = recos; this.reports = reports; this.crops = crops;
    }

    /** A lease longer than the slowest pipeline run, short enough to recover quickly. */
    private static final int LEASE_MINUTES = 15;
    /** Total attempts allowed per job, whether it failed loudly or its lease expired. */
    static final int MAX_ATTEMPTS = 3;

    /** Lease the next claimable job (sets it RUNNING with a short lease). */
    @Transactional
    public Optional<JobView> nextJob() {
        Optional<AnalysisJob> opt = jobs.findNextClaimable(OffsetDateTime.now());
        if (opt.isEmpty()) return Optional.empty();
        AnalysisJob job = opt.get();

        // A job whose lease keeps expiring would otherwise be retried forever.
        if (job.getAttempts() >= MAX_ATTEMPTS) {
            fail(job, "Job abandoned after " + job.getAttempts() + " attempts");
            return Optional.empty();
        }
        job.setStatus(Enums.JobStatus.RUNNING);
        job.setLeaseUntil(OffsetDateTime.now().plusMinutes(LEASE_MINUTES));
        job.setAttempts(job.getAttempts() + 1);
        jobs.save(job);
        analyses.findById(job.getAnalysisId()).ifPresent(a -> {
            a.setStatus(Enums.AnalysisStatus.RUNNING); analyses.save(a);
        });
        return Optional.of(new JobView(job.getId().toString(), job.getAnalysisId().toString(), job.getPayloadJson()));
    }

    /** Worker callback: persist results (DONE) or handle failure with retry (max 2). */
    @Transactional
    public void callback(UUID jobId, JobCallback cb) {
        AnalysisJob job = jobs.findById(jobId).orElseThrow();
        Analysis a = analyses.findById(job.getAnalysisId()).orElseThrow();

        if ("DONE".equalsIgnoreCase(cb.status())) {
            SoilResult sr = soil.findByAnalysisId(a.getId()).orElseGet(SoilResult::new);
            sr.setAnalysisId(a.getId());
            sr.setZonesGeojson(cb.zonesGeojson());
            sr.setPropertiesJson(cb.propertiesJson());
            // Always overwrite: a re-run with an uncalibrated model reports no metrics, and
            // keeping the previous run's R² would overstate this result's reliability.
            sr.setModelR2(cb.modelR2() != null ? BigDecimal.valueOf(cb.modelR2()) : null);
            sr.setModelRmse(cb.modelRmse() != null ? BigDecimal.valueOf(cb.modelRmse()) : null);
            soil.save(sr);

            if (cb.recos() != null) {
                recos.deleteByAnalysisId(a.getId());   // a re-run replaces the previous ranking
                for (RecoIn r : cb.recos()) {
                    crops.findByName(r.cropName()).ifPresent(c -> {
                        CropReco reco = new CropReco();
                        reco.setAnalysisId(a.getId());
                        reco.setCropId(c.getId());
                        reco.setSuitabilityScore(BigDecimal.valueOf(r.score()));
                        reco.setVerdict(Enums.CropVerdict.valueOf(r.verdict()));
                        reco.setRationale(r.rationale());
                        reco.setRank(r.rank());
                        reco.setDesired(r.isDesired());
                        recos.save(reco);
                    });
                }
            }
            if (cb.pdfUrl() != null) {
                Report rep = reports.findByAnalysisId(a.getId()).orElseGet(Report::new);
                rep.setAnalysisId(a.getId());
                rep.setPdfUrl(cb.pdfUrl());
                reports.save(rep);
            }
            job.setStatus(Enums.JobStatus.DONE);
            jobs.save(job);
            a.setStatus(Enums.AnalysisStatus.DONE);
            a.setCompletedAt(OffsetDateTime.now());
            analyses.save(a);
        } else if ("RUNNING".equalsIgnoreCase(cb.status())) {   // heartbeat: extend the lease
            job.setLeaseUntil(OffsetDateTime.now().plusMinutes(LEASE_MINUTES));
            jobs.save(job);
        } else { // FAILED
            if (job.getAttempts() < MAX_ATTEMPTS) {   // requeue for another attempt
                job.setStatus(Enums.JobStatus.QUEUED);
                job.setLeaseUntil(null);
                jobs.save(job);
            } else {
                fail(job, cb.error());
            }
        }
    }

    private void fail(AnalysisJob job, String error) {
        job.setStatus(Enums.JobStatus.FAILED);
        job.setLeaseUntil(null);
        jobs.save(job);
        analyses.findById(job.getAnalysisId()).ifPresent(a -> {
            a.setStatus(Enums.AnalysisStatus.FAILED);
            a.setErrorMessage(error);
            analyses.save(a);
        });
    }
}
