package com.holdyngs.agrootechhss.web;

import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.service.FarmService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Sort;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.UUID;

@RestController
@RequestMapping("/api/farms")
public class FarmController {
    private final FarmService farms;
    public FarmController(FarmService farms) { this.farms = farms; }

    /** The signed-in customer's parcels, newest first. */
    @GetMapping
    public PageResponse<FarmView> mine(@AuthenticationPrincipal String userId,
                                       @RequestParam(defaultValue = "0") int page,
                                       @RequestParam(defaultValue = "20") int size) {
        return farms.mine(UUID.fromString(userId),
                Paging.of(page, size, Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"))));
    }

    @PostMapping
    public FarmView create(@AuthenticationPrincipal String userId, @Valid @RequestBody FarmRequest req) {
        return farms.create(UUID.fromString(userId), req);
    }
}
