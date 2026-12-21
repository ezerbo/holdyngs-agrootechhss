package com.holdyngs.agrootechhss.service;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/**
 * A report download that can't be served. Still a 404 (with the curated message) for API
 * callers; the download endpoint turns it into a redirect to the frontend's localized error
 * page when a browser navigated to it, so the customer never sees raw JSON.
 */
public class ReportUnavailableException extends ResponseStatusException {

    public enum Reason {
        /** No such analysis, or not the caller's: identical, so ids can't be probed. */
        NOT_FOUND("not-found"),
        /** The analysis hasn't finished, so no report exists yet. */
        NOT_READY("not-ready"),
        /** The analysis is DONE but no report was recorded. */
        NO_REPORT("no-report"),
        /** A report row exists but its object is missing from storage. */
        MISSING("missing");

        public final String slug;
        Reason(String slug) { this.slug = slug; }
    }

    private final Reason why;

    public ReportUnavailableException(Reason why, String message) {
        super(HttpStatus.NOT_FOUND, message);
        this.why = why;
    }

    public Reason why() { return why; }
}
