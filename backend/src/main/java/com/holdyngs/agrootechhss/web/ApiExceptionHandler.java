package com.holdyngs.agrootechhss.web;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

/**
 * Returns the reason we deliberately attached to a {@link ResponseStatusException} so the UI
 * can tell the customer what went wrong — "confirm your email first", "this report is no
 * longer available" — instead of a bare status code.
 *
 * Only these curated messages are exposed. Unexpected exceptions keep Spring's default
 * handling, so an internal failure never leaks its message to a caller.
 */
@RestControllerAdvice
public class ApiExceptionHandler {

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, Object>> handle(ResponseStatusException e) {
        HttpStatus status = HttpStatus.resolve(e.getStatusCode().value());
        return ResponseEntity.status(e.getStatusCode())
                .body(Map.of(
                        "status", e.getStatusCode().value(),
                        "error", status != null ? status.getReasonPhrase() : "Error",
                        "message", e.getReason() != null ? e.getReason() : ""));
    }
}
