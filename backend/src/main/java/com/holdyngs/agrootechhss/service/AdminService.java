package com.holdyngs.agrootechhss.service;

import com.holdyngs.agrootechhss.domain.*;
import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.repo.*;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.*;

@Service
public class AdminService {
    private final AnalysisRepository analyses;
    private final FarmRepository farms;
    private final PaymentRepository payments;
    private final UserRepository users;
    private final ThresholdRepository thresholds;
    private final CropRepository crops;

    public AdminService(AnalysisRepository analyses, FarmRepository farms, PaymentRepository payments,
                        UserRepository users, ThresholdRepository thresholds, CropRepository crops) {
        this.analyses = analyses; this.farms = farms; this.payments = payments;
        this.users = users; this.thresholds = thresholds; this.crops = crops;
    }

    // ---- analyses list with optional filters ----
    public List<AnalysisSummary> analyses(String from, String to, String email, String status) {
        UUID userId = null;
        if (email != null && !email.isBlank()) {
            userId = users.findByEmail(email.toLowerCase()).map(User::getId).orElse(UUID.randomUUID()); // no match -> none
        }
        final UUID uid = userId;
        Specification<Analysis> spec = (root, q, cb) -> {
            List<Predicate> ps = new ArrayList<>();
            if (uid != null) ps.add(cb.equal(root.get("userId"), uid));
            if (status != null && !status.isBlank())
                ps.add(cb.equal(root.get("status"), Enums.AnalysisStatus.valueOf(status)));
            if (from != null && !from.isBlank())
                ps.add(cb.greaterThanOrEqualTo(root.get("requestedAt"), OffsetDateTime.parse(from)));
            if (to != null && !to.isBlank())
                ps.add(cb.lessThanOrEqualTo(root.get("requestedAt"), OffsetDateTime.parse(to)));
            return cb.and(ps.toArray(new Predicate[0]));
        };
        List<AnalysisSummary> out = new ArrayList<>();
        for (Analysis a : analyses.findAll(spec)) {
            Farm f = farms.findById(a.getFarmId()).orElse(null);
            Payment p = payments.findByAnalysisId(a.getId()).orElse(null);
            out.add(new AnalysisSummary(a.getId().toString(),
                    f != null ? f.getName() : "?", f != null ? f.getAreaHa().doubleValue() : 0,
                    a.getStatus().name(), a.getRequestedAt().toString(),
                    p != null ? p.getStatus().name() : "—"));
        }
        return out;
    }

    public List<CustomerView> customers() {
        List<CustomerView> out = new ArrayList<>();
        for (User u : users.findByRole(Enums.Role.CUSTOMER)) {
            long n = analyses.findByUserIdOrderByRequestedAtDesc(u.getId()).size();
            out.add(new CustomerView(u.getId().toString(), u.getName(), u.getEmail(),
                    u.getPhone(), n, u.getCreatedAt().toString()));
        }
        return out;
    }

    // ---- thresholds ----
    public List<ThresholdView> listThresholds() {
        return thresholds.findAll().stream().map(t -> new ThresholdView(
                t.getId().toString(), t.getElement(), t.getUnit(),
                t.getLowMax().doubleValue(), t.getAcceptableMax().doubleValue(),
                t.getDirection().name(),
                t.getOptimalMin() != null ? t.getOptimalMin().doubleValue() : null,
                t.getOptimalMax() != null ? t.getOptimalMax().doubleValue() : null)).toList();
    }

    public ThresholdView updateThreshold(UUID id, ThresholdUpdate u) {
        Threshold t = thresholds.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Threshold not found"));
        t.setLowMax(BigDecimal.valueOf(u.lowMax()));
        t.setAcceptableMax(BigDecimal.valueOf(u.acceptableMax()));
        t.setDirection(Enums.ThresholdDirection.valueOf(u.direction()));
        t.setOptimalMin(u.optimalMin() != null ? BigDecimal.valueOf(u.optimalMin()) : null);
        t.setOptimalMax(u.optimalMax() != null ? BigDecimal.valueOf(u.optimalMax()) : null);
        thresholds.save(t);
        return listThresholds().stream().filter(v -> v.id().equals(id.toString())).findFirst().orElseThrow();
    }

    // ---- crops ----
    public List<CropView> listCrops() {
        return crops.findAll().stream().map(AdminService::toView).toList();
    }

    public CropView createCrop(CropUpsert u) {
        Crop c = new Crop();
        apply(c, u);
        return toView(crops.save(c));
    }

    public CropView updateCrop(UUID id, CropUpsert u) {
        Crop c = crops.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Crop not found"));
        apply(c, u);
        return toView(crops.save(c));
    }

    /** Validates the request and copies it onto the entity; bad input is a 400, not a DB error. */
    private static void apply(Crop c, CropUpsert u) {
        if (u.phMin() > u.phMax())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "pH min must not exceed pH max");
        if (u.tempMinC() != null && u.tempMaxC() != null && u.tempMinC() > u.tempMaxC())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Minimum temperature must not exceed maximum temperature");
        c.setName(u.name());
        c.setCategory(parse(Enums.CropCategory.class, u.category(), "category"));
        c.setPhMin(BigDecimal.valueOf(u.phMin()));
        c.setPhMax(BigDecimal.valueOf(u.phMax()));
        c.setWater(parse(Enums.WaterNeed.class, u.water(), "water need"));
        c.setTempMinC(u.tempMinC() != null ? BigDecimal.valueOf(u.tempMinC()) : null);
        c.setTempMaxC(u.tempMaxC() != null ? BigDecimal.valueOf(u.tempMaxC()) : null);
    }

    private static CropView toView(Crop c) {
        return new CropView(c.getId().toString(), c.getName(), c.getCategory().name(),
                c.getPhMin().doubleValue(), c.getPhMax().doubleValue(), c.getWater().name(),
                c.getTempMinC() != null ? c.getTempMinC().doubleValue() : null,
                c.getTempMaxC() != null ? c.getTempMaxC().doubleValue() : null);
    }

    private static <E extends Enum<E>> E parse(Class<E> type, String raw, String field) {
        try {
            return Enum.valueOf(type, raw.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown " + field + ": " + raw);
        }
    }

    public void deleteCrop(UUID id) { crops.deleteById(id); }
}
