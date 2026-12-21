package com.holdyngs.agrootechhss.web;

import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.service.AdminService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * Reference data for the worker: the agronomic thresholds and the crop catalogue.
 * The worker reads these on every job so admin edits take effect without a redeploy.
 */
@RestController
@RequestMapping("/internal/reference")
public class InternalReferenceController {
    private final AdminService admin;
    private final String serviceToken;

    public InternalReferenceController(AdminService admin,
                                       @Value("${app.worker-service-token}") String serviceToken) {
        this.admin = admin;
        this.serviceToken = serviceToken;
    }

    @GetMapping
    public ReferenceData reference(
            @RequestHeader(value = "X-Service-Token", required = false) String token) {
        if (token == null || !token.equals(serviceToken))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Bad service token");
        return new ReferenceData(admin.listThresholds(), admin.listCrops());
    }
}
