package com.holdyngs.agrootechhss.web;

import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.service.AdminService;
import com.holdyngs.agrootechhss.service.AnalysisService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import java.util.List;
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
    public List<AnalysisSummary> analyses(@RequestParam(required = false) String from,
                                          @RequestParam(required = false) String to,
                                          @RequestParam(required = false) String email,
                                          @RequestParam(required = false) String status) {
        return admin.analyses(from, to, email, status);
    }

    @GetMapping("/analyses/{id}")
    public AnalysisDetail analysisDetail(@PathVariable String id) {
        return analyses.detail(UUID.fromString(id));
    }

    @GetMapping("/customers")
    public List<CustomerView> customers() { return admin.customers(); }

    // ---- reference data ----
    @GetMapping("/thresholds")
    public List<ThresholdView> thresholds() { return admin.listThresholds(); }

    @PutMapping("/thresholds/{id}")
    public ThresholdView updateThreshold(@PathVariable String id, @Valid @RequestBody ThresholdUpdate u) {
        return admin.updateThreshold(UUID.fromString(id), u);
    }

    @GetMapping("/crops")
    public List<CropView> crops() { return admin.listCrops(); }

    @PostMapping("/crops")
    public CropView createCrop(@Valid @RequestBody CropUpsert u) { return admin.createCrop(u); }

    @PutMapping("/crops/{id}")
    public CropView updateCrop(@PathVariable String id, @Valid @RequestBody CropUpsert u) {
        return admin.updateCrop(UUID.fromString(id), u);
    }

    @DeleteMapping("/crops/{id}")
    public void deleteCrop(@PathVariable String id) { admin.deleteCrop(UUID.fromString(id)); }
}
