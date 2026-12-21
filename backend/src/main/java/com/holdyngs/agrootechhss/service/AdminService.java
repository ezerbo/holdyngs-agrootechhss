package com.holdyngs.agrootechhss.service;

import com.holdyngs.agrootechhss.domain.*;
import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.repo.*;
import jakarta.persistence.criteria.Predicate;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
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
    private final AnalysisService analysisService;

    public AdminService(AnalysisRepository analyses, FarmRepository farms, PaymentRepository payments,
                        UserRepository users, ThresholdRepository thresholds, CropRepository crops,
                        AnalysisService analysisService) {
        this.analyses = analyses; this.farms = farms; this.payments = payments;
        this.users = users; this.thresholds = thresholds; this.crops = crops;
        this.analysisService = analysisService;
    }

    // ---- analyses list with optional filters ----
    public PageResponse<AnalysisSummary> analyses(String from, String to, String email, String status,
                                                  Pageable pageable) {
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
        return analysisService.summaries(analyses.findAll(spec, pageable));
    }

    /** Customer accounts, optionally filtered by a name / email / phone substring. */
    public PageResponse<CustomerView> customers(String search, Pageable pageable) {
        String needle = search == null ? "" : search.trim().toLowerCase();
        Specification<User> spec = (root, q, cb) -> {
            Predicate customer = cb.equal(root.get("role"), Enums.Role.CUSTOMER);
            if (needle.isEmpty()) return customer;
            String like = "%" + needle.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            return cb.and(customer, cb.or(
                    cb.like(cb.lower(root.get("name")), like, '\\'),
                    cb.like(cb.lower(root.get("email")), like, '\\'),
                    cb.like(root.get("phone"), like, '\\')));
        };
        var page = users.findAll(spec, pageable);
        // One grouped count for the whole page rather than a query per customer.
        Map<UUID, Long> counts = new HashMap<>();
        List<UUID> ids = page.map(User::getId).getContent();
        if (!ids.isEmpty())
            for (Object[] row : analyses.countByUserIds(ids)) counts.put((UUID) row[0], (Long) row[1]);
        return PageResponse.of(page, u -> new CustomerView(
                u.getId().toString(), u.getName(), u.getEmail(), u.getPhone(),
                counts.getOrDefault(u.getId(), 0L), u.getCreatedAt().toString()));
    }

    // ---- thresholds ----
    /** Full list: the worker's reference snapshot needs every row. */
    public List<ThresholdView> listThresholds() {
        return thresholds.findAll().stream().map(AdminService::toView).toList();
    }

    public PageResponse<ThresholdView> pageThresholds(Pageable pageable) {
        return PageResponse.of(thresholds.findAll(pageable), AdminService::toView);
    }

    private static ThresholdView toView(Threshold t) {
        return new ThresholdView(
                t.getId().toString(), t.getElement(), t.getUnit(),
                t.getLowMax().doubleValue(), t.getAcceptableMax().doubleValue(),
                t.getDirection().name(),
                t.getOptimalMin() != null ? t.getOptimalMin().doubleValue() : null,
                t.getOptimalMax() != null ? t.getOptimalMax().doubleValue() : null);
    }

    public ThresholdView updateThreshold(UUID id, ThresholdUpdate u) {
        Threshold t = thresholds.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Threshold not found"));
        Enums.ThresholdDirection direction = parse(Enums.ThresholdDirection.class, u.direction(), "direction");
        validate(direction, u);
        t.setLowMax(BigDecimal.valueOf(u.lowMax()));
        t.setAcceptableMax(BigDecimal.valueOf(u.acceptableMax()));
        t.setDirection(direction);
        t.setOptimalMin(u.optimalMin() != null ? BigDecimal.valueOf(u.optimalMin()) : null);
        t.setOptimalMax(u.optimalMax() != null ? BigDecimal.valueOf(u.optimalMax()) : null);
        return toView(thresholds.save(t));
    }

    /**
     * HIGHER / LOWER: lowMax must be below acceptableMax. RANGE: both optimum bounds are
     * required and lowMax ≤ optimalMin ≤ optimalMax ≤ acceptableMax. The admin dialog
     * mirrors these rules; this is the authority.
     */
    private static void validate(Enums.ThresholdDirection direction, ThresholdUpdate u) {
        if (direction == Enums.ThresholdDirection.RANGE) {
            if (u.optimalMin() == null || u.optimalMax() == null)
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "A RANGE threshold needs both an optimal min and an optimal max");
            if (!(u.lowMax() <= u.optimalMin() && u.optimalMin() <= u.optimalMax()
                  && u.optimalMax() <= u.acceptableMax()))
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "A RANGE threshold needs low max ≤ optimal min ≤ optimal max ≤ acceptable max");
        } else if (u.lowMax() >= u.acceptableMax()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Low max must be below acceptable max");
        }
    }

    // ---- crops ----
    /** Full list: the worker's reference snapshot needs every row. */
    public List<CropView> listCrops() {
        return crops.findAll().stream().map(AdminService::toView).toList();
    }

    public PageResponse<CropView> pageCrops(Pageable pageable) {
        return PageResponse.of(crops.findAll(pageable), AdminService::toView);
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

    /** The customer-facing picker: the whole catalogue, by category then name. */
    public List<CropView> catalogue() {
        return crops.findAll(Sort.by("category", "name")).stream().map(AdminService::toView).toList();
    }

    /** A crop already used in recommendations can't be deleted: 409, not a 500 from the FK. */
    public void deleteCrop(UUID id) {
        Crop c = crops.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Crop not found"));
        try {
            crops.delete(c);
            crops.flush();
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "This crop is used by existing analysis results and can't be deleted");
        }
    }
}
