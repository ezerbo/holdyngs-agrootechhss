package com.holdyngs.agrootechhss.web;

import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.service.JobService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.UUID;

@RestController
@RequestMapping("/internal/jobs")
public class InternalJobController {
    private final JobService jobs;
    private final String serviceToken;

    public InternalJobController(JobService jobs, @Value("${app.worker-service-token}") String serviceToken) {
        this.jobs = jobs; this.serviceToken = serviceToken;
    }

    private void auth(String token) {
        if (token == null || !token.equals(serviceToken))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Bad service token");
    }

    @GetMapping("/next")
    public ResponseEntity<JobView> next(@RequestHeader(value = "X-Service-Token", required = false) String token) {
        auth(token);
        return jobs.nextJob().map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
    }

    @PatchMapping("/{id}")
    public void callback(@RequestHeader(value = "X-Service-Token", required = false) String token,
                         @PathVariable String id, @RequestBody JobCallback cb) {
        auth(token);
        jobs.callback(UUID.fromString(id), cb);
    }
}
