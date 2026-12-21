package com.holdyngs.agrootechhss.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.holdyngs.agrootechhss.config.GeoUtil;
import com.holdyngs.agrootechhss.domain.*;
import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.repo.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;

@Service
@RequiredArgsConstructor
public class AnalysisService {

    private final AnalysisRepository analyses;

    private final FarmRepository farms;

    private final PaymentRepository payments;

    private final SoilResultRepository soil;

    private final CropRecoRepository recos;

    private final ReportRepository reports;

    private final CropRepository crops;

    private final ReportStorageService storage;

    private final ObjectMapper json;

    public AnalysisSummary create(UUID userId, CreateAnalysisRequest req) {
        Farm farm = farms.findByIdAndUserId(UUID.fromString(req.farmId()), userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Farm not found"));
        Analysis a = new Analysis();
        a.setFarmId(farm.getId());
        a.setUserId(userId);
        try {
            a.setDesiredCropsJson(json.writeValueAsString(Optional.ofNullable(req.desiredCrops())
                    .orElse(List.of())));
        } catch (Exception e) { a.setDesiredCropsJson("[]"); }
        a.setStatus(Enums.AnalysisStatus.AWAITING_PAYMENT);
        analyses.save(a);
        return summary(a, farm, null);
    }

    public PageResponse<AnalysisSummary> mine(UUID userId, Pageable pageable) {
        return summaries(analyses.findByUserId(userId, pageable));
    }

    /** Maps a page of analyses with two batch lookups (farms, payments) instead of 2 per row. */
    public PageResponse<AnalysisSummary> summaries(Page<Analysis> page) {
        Set<UUID> farmIds = new HashSet<>();
        Set<UUID> analysisIds = new HashSet<>();
        page.forEach(a -> { farmIds.add(a.getFarmId()); analysisIds.add(a.getId()); });
        Map<UUID, Farm> farmById = new HashMap<>();
        farms.findAllById(farmIds).forEach(f -> farmById.put(f.getId(), f));
        Map<UUID, Payment> paymentByAnalysis = new HashMap<>();
        if (!analysisIds.isEmpty())
            payments.findByAnalysisIdIn(analysisIds).forEach(p -> paymentByAnalysis.put(p.getAnalysisId(), p));
        return PageResponse.of(page, a -> summary(a, farmById.get(a.getFarmId()), paymentByAnalysis.get(a.getId())));
    }

    /** Customer-facing detail: only the owner may read an analysis. */
    public AnalysisDetail detailForUser(UUID userId, UUID analysisId) {
        Analysis a = analyses.findById(analysisId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Analysis not found"));
        if (!a.getUserId().equals(userId))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Analysis not found");
        return detail(analysisId);
    }

    /** Unrestricted detail — admin endpoints only. */
    public AnalysisDetail detail(UUID analysisId) {
        Analysis a = analyses.findById(analysisId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Analysis not found"));
        Farm f = farms.findById(a.getFarmId()).orElse(null);
        Payment p = payments.findByAnalysisId(a.getId()).orElse(null);
        SoilResult sr = soil.findByAnalysisId(a.getId()).orElse(null);
        Report rep = reports.findByAnalysisId(a.getId()).orElse(null);

        List<RecoView> recoViews = new ArrayList<>();
        for (CropReco r : recos.findByAnalysisIdOrderByRankAsc(a.getId())) {
            Crop c = crops.findById(r.getCropId()).orElse(null);
            recoViews.add(new RecoView(
                    c != null ? c.getName() : "?",
                    c != null ? c.getCategory().name() : "?",
                    r.getSuitabilityScore().doubleValue(), r.getVerdict().name(),
                    r.getRationale(), r.getRank(), r.isDesired()));
        }
        return new AnalysisDetail(
                a.getId().toString(), a.getStatus().name(),
                f != null ? f.getName() : "?", f != null ? f.getAreaHa().doubleValue() : 0,
                a.getRequestedAt().toString(), a.getCompletedAt() != null ? a.getCompletedAt().toString() : null,
                f != null ? GeoUtil.toGeoJson(f.getGeometry()) : null,
                sr != null ? sr.getZonesGeojson() : null, sr != null ? sr.getPropertiesJson() : null,
                sr != null && sr.getModelR2() != null ? sr.getModelR2().doubleValue() : null,
                sr != null && sr.getModelRmse() != null ? sr.getModelRmse().doubleValue() : null,
                recoViews, rep != null ? rep.getPdfUrl() : null,
                p != null ? p.getAmountFcfa() : 0,
                p != null ? p.getStatus().name() : "—",
                p != null ? p.getOrangeTxnRef() : null);
    }

    private AnalysisSummary summary(Analysis a, Farm f, Payment p) {
        return new AnalysisSummary(a.getId().toString(),
                f != null ? f.getName() : "?", f != null ? f.getAreaHa().doubleValue() : 0,
                a.getStatus().name(), a.getRequestedAt().toString(),
                p != null ? p.getStatus().name() : "—");
    }

    /**
     * Signed, time-limited link to the owner's PDF report. Every failure is a
     * {@link ReportUnavailableException} carrying why, so the controller can pick the page.
     */
    public java.net.URL reportDownloadUrl(UUID userId, UUID analysisId) {
        Analysis a = analyses.findById(analysisId)
                .filter(x -> x.getUserId().equals(userId))
                .orElseThrow(() -> new ReportUnavailableException(ReportUnavailableException.Reason.NOT_FOUND,
                        "Analysis not found"));

        Report report = reports.findByAnalysisId(analysisId).orElseThrow(() ->
                a.getStatus() == Enums.AnalysisStatus.DONE
                        ? new ReportUnavailableException(ReportUnavailableException.Reason.NO_REPORT,
                                "No report was recorded for this analysis")
                        : new ReportUnavailableException(ReportUnavailableException.Reason.NOT_READY,
                                "No report has been generated for this analysis yet"));

        // Don't hand out a link to an object that isn't there: the customer would land on
        // the storage provider's raw XML error instead of a download.
        if (!storage.exists(report.getPdfUrl()))
            throw new ReportUnavailableException(ReportUnavailableException.Reason.MISSING,
                    "The report file for this analysis is no longer available. "
                    + "Please run the analysis again.");

        Farm farm = farms.findById(a.getFarmId()).orElse(null);
        String filename = "HAGROTECHHS-" + slug(farm != null ? farm.getName() : "analyse")
                          + "-" + analysisId.toString().substring(0, 8) + ".pdf";
        return storage.downloadUrl(report.getPdfUrl(), filename);
    }

    /** For native clients: the signed URL plus when it stops working. */
    public ReportUrlResponse reportUrl(UUID userId, UUID analysisId) {
        java.time.OffsetDateTime expiresAt = java.time.OffsetDateTime.now().plus(storage.ttl());
        return new ReportUrlResponse(reportDownloadUrl(userId, analysisId).toString(), expiresAt.toString());
    }

    private static String slug(String raw) {
        String ascii = java.text.Normalizer.normalize(raw, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "");
        String cleaned = ascii.replaceAll("[^A-Za-z0-9]+", "-").replaceAll("(^-|-$)", "");
        return cleaned.isBlank() ? "analyse" : cleaned.toLowerCase();
    }

    /** GeoJSON of a farm's polygon (used to build the worker job payload). */
    public String farmGeoJson(UUID farmId) {
        return farms.findById(farmId).map(f -> GeoUtil.toGeoJson(f.getGeometry())).orElse(null);
    }
}
