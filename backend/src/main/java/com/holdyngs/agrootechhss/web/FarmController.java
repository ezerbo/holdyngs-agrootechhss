package com.holdyngs.agrootechhss.web;

import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.service.FarmService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.UUID;

@RestController
@RequestMapping("/api/farms")
public class FarmController {
    private final FarmService farms;
    public FarmController(FarmService farms) { this.farms = farms; }

    @PostMapping
    public FarmView create(@AuthenticationPrincipal String userId, @Valid @RequestBody FarmRequest req) {
        return farms.create(UUID.fromString(userId), req);
    }
}
