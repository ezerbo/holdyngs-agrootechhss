package com.holdyngs.agrootechhss.web;

import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.service.PricingService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Sort;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
public class PricingController {
    private final PricingService pricing;
    public PricingController(PricingService pricing) { this.pricing = pricing; }

    /** Customer checkout reads the current price. */
    @GetMapping("/api/pricing/current")
    public PriceView current() { return pricing.current(); }

    /** Admin: full price history (shown on the admin page). */
    @GetMapping("/api/admin/pricing")
    public PageResponse<PriceView> history(@RequestParam(defaultValue = "0") int page,
                                           @RequestParam(defaultValue = "20") int size) {
        return pricing.history(Paging.of(page, size, Sort.by(Sort.Order.desc("effectiveFrom"), Sort.Order.desc("createdAt"), Sort.Order.desc("id"))));
    }

    /** Admin: set a new price (appends an immutable history row). */
    @PostMapping("/api/admin/pricing")
    public PriceView setPrice(@AuthenticationPrincipal String adminId,
                              @Valid @RequestBody SetPriceRequest req) {
        return pricing.setPrice(UUID.fromString(adminId), req);
    }
}
