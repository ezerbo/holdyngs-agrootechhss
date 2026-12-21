package com.holdyngs.agrootechhss.web;

import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.service.AdminService;
import com.holdyngs.agrootechhss.service.AnalysisService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Sort;
import org.springframework.web.bind.annotation.*;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private final AdminService admin;
    private final AnalysisService analyses;

    public AdminController(AdminService admin, AnalysisService analyses) {
        this.admin = admin; this.analyses = analyses;
    }

    @GetMapping("/analyses")
    public PageResponse<AnalysisSummary> analyses(@RequestParam(required = false) String from,
                                                  @RequestParam(required = false) String to,
                                                  @RequestParam(required = false) String email,
                                                  @RequestParam(required = false) String status,
                                                  @RequestParam(defaultValue = "0") int page,
                                                  @RequestParam(defaultValue = "20") int size) {
        return admin.analyses(from, to, email, status,
                Paging.of(page, size, Sort.by(Sort.Order.desc("requestedAt"), Sort.Order.desc("id"))));
    }

    @GetMapping("/analyses/{id}")
    public AnalysisDetail analysisDetail(@PathVariable UUID id) {
        return analyses.detail(id);
    }

    /** Customer accounts, newest first; {@code q} matches name, email or phone. */
    @GetMapping("/customers")
    public PageResponse<CustomerView> customers(@RequestParam(required = false) String q,
                                                @RequestParam(defaultValue = "0") int page,
                                                @RequestParam(defaultValue = "20") int size) {
        return admin.customers(q, Paging.of(page, size, Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"))));
    }

    // ---- reference data ----
    @GetMapping("/thresholds")
    public PageResponse<ThresholdView> thresholds(@RequestParam(defaultValue = "0") int page,
                                                  @RequestParam(defaultValue = "20") int size) {
        return admin.pageThresholds(Paging.of(page, size, Sort.by("element", "id")));
    }

    @PutMapping("/thresholds/{id}")
    public ThresholdView updateThreshold(@PathVariable UUID id, @Valid @RequestBody ThresholdUpdate u) {
        return admin.updateThreshold(id, u);
    }

    @GetMapping("/crops")
    public PageResponse<CropView> crops(@RequestParam(defaultValue = "0") int page,
                                        @RequestParam(defaultValue = "20") int size) {
        return admin.pageCrops(Paging.of(page, size, Sort.by("name", "id")));
    }

    @PostMapping("/crops")
    public CropView createCrop(@Valid @RequestBody CropUpsert u) { return admin.createCrop(u); }

    @PutMapping("/crops/{id}")
    public CropView updateCrop(@PathVariable UUID id, @Valid @RequestBody CropUpsert u) {
        return admin.updateCrop(id, u);
    }

    @DeleteMapping("/crops/{id}")
    public void deleteCrop(@PathVariable UUID id) { admin.deleteCrop(id); }
}
