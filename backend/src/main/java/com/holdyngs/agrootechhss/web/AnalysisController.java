package com.holdyngs.agrootechhss.web;

import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.service.AnalysisService;
import com.holdyngs.agrootechhss.service.PaymentService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.net.URL;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/analyses")
@RequiredArgsConstructor
public class AnalysisController {

    private final AnalysisService analyses;

    private final PaymentService payments;

    @PostMapping
    public AnalysisSummary create(@AuthenticationPrincipal String userId,
                                  @Valid @RequestBody CreateAnalysisRequest req) {
        return analyses.create(UUID.fromString(userId), req);
    }

    @GetMapping
    public List<AnalysisSummary> mine(@AuthenticationPrincipal String userId) {
        return analyses.mine(UUID.fromString(userId));
    }

    @GetMapping("/{id}")
    public AnalysisDetail detail(@AuthenticationPrincipal String userId, @PathVariable String id) {
        return analyses.detailForUser(UUID.fromString(userId), UUID.fromString(id));
    }

    @PostMapping("/{id}/pay")
    public PaySessionResponse pay(@AuthenticationPrincipal String userId, @PathVariable String id) {
        return payments.createSession(UUID.fromString(userId), UUID.fromString(id));
    }

    /**
     * Redirects to a short-lived signed URL for the PDF report. Following this from a plain
     * link keeps the bucket private while still letting the browser download directly.
     */
    @GetMapping("/{id}/report")
    public ResponseEntity<Void> report(@AuthenticationPrincipal String userId,
                                       @PathVariable String id) {
        URL url = analyses.reportDownloadUrl(UUID.fromString(userId), UUID.fromString(id));
        return ResponseEntity.status(HttpStatus.FOUND).location(URI.create(url.toString())).build();
    }
}
