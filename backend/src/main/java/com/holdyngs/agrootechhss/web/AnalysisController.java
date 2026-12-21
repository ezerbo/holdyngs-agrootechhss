package com.holdyngs.agrootechhss.web;

import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.service.AnalysisService;
import com.holdyngs.agrootechhss.service.AuthService;
import com.holdyngs.agrootechhss.service.PaymentService;
import com.holdyngs.agrootechhss.service.ReportUnavailableException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.net.URL;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/analyses")
public class AnalysisController {

    private static final Set<String> LOCALES = Set.of("fr", "en");

    private final AnalysisService analyses;

    private final PaymentService payments;

    private final AuthService auth;

    private final String frontendBaseUrl;

    public AnalysisController(AnalysisService analyses, PaymentService payments, AuthService auth,
                              @Value("${app.frontend-base-url}") String frontendBaseUrl) {
        this.analyses = analyses;
        this.payments = payments;
        this.auth = auth;
        this.frontendBaseUrl = frontendBaseUrl;
    }

    @PostMapping
    public AnalysisSummary create(@AuthenticationPrincipal String userId,
                                  @Valid @RequestBody CreateAnalysisRequest req) {
        return analyses.create(UUID.fromString(userId), req);
    }

    /** The signed-in customer's analyses, newest first. */
    @GetMapping
    public PageResponse<AnalysisSummary> mine(@AuthenticationPrincipal String userId,
                                              @RequestParam(defaultValue = "0") int page,
                                              @RequestParam(defaultValue = "20") int size) {
        return analyses.mine(UUID.fromString(userId), Paging.of(page, size,
                Sort.by(Sort.Order.desc("requestedAt"), Sort.Order.desc("id"))));
    }

    @GetMapping("/{id}")
    public AnalysisDetail detail(@AuthenticationPrincipal String userId, @PathVariable UUID id) {
        return analyses.detailForUser(UUID.fromString(userId), id);
    }

    @PostMapping("/{id}/pay")
    public PaySessionResponse pay(@AuthenticationPrincipal String userId, @PathVariable UUID id) {
        return payments.createSession(UUID.fromString(userId), id);
    }

    /**
     * Redirects to a short-lived signed URL for the PDF report. Following this from a plain
     * link keeps the bucket private while still letting the browser download directly.
     *
     * When a browser navigated here (Sec-Fetch-Mode: navigate, or Accept: text/html) and the
     * report can't be served, this is a 302 to the frontend's localized error page
     * {@code <app.frontend-base-url>/<fr|en>/report-unavailable?analysisId=<id>&reason=<reason>}
     * with reason one of not-found, not-ready, no-report, missing; a signed-out browser is sent
     * to {@code /<locale>/login?next=/<locale>/analyses/<id>}. Every other client (bearer,
     * JSON) keeps the JSON 404 / 401. The path is reachable anonymously (see SecurityConfig)
     * only so a signed-out browser can be redirected rather than shown a bare 401.
     */
    @GetMapping("/{id}/report")
    public ResponseEntity<Void> report(@AuthenticationPrincipal Object principal,
                                       @PathVariable UUID id,
                                       @RequestParam(required = false) String lang,
                                       HttpServletRequest request) {
        boolean browser = isBrowserNavigation(request);
        UUID userId = userId(principal);
        if (userId == null) {
            if (!browser) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Not authenticated");
            String locale = locale(lang, null);
            return redirect(UriComponentsBuilder.fromUriString(frontendBaseUrl)
                    .pathSegment(locale, "login")
                    .queryParam("next", "/" + locale + "/analyses/" + id)
                    .build().toUri());
        }
        try {
            URL url = analyses.reportDownloadUrl(userId, id);
            return redirect(URI.create(url.toString()));
        } catch (ReportUnavailableException e) {
            if (!browser) throw e;
            return redirect(UriComponentsBuilder.fromUriString(frontendBaseUrl)
                    .pathSegment(locale(lang, userId), "report-unavailable")
                    .queryParam("analysisId", id)
                    .queryParam("reason", e.why().slug)
                    .build().toUri());
        }
    }

    /** JSON variant for native clients: {url, expiresAt}; 404 with a reason message otherwise. */
    @GetMapping("/{id}/report-url")
    public ReportUrlResponse reportUrl(@AuthenticationPrincipal String userId, @PathVariable UUID id) {
        return analyses.reportUrl(UUID.fromString(userId), id);
    }

    private static ResponseEntity<Void> redirect(URI to) {
        return ResponseEntity.status(HttpStatus.FOUND).location(to).build();
    }

    private static boolean isBrowserNavigation(HttpServletRequest request) {
        if ("navigate".equalsIgnoreCase(request.getHeader("Sec-Fetch-Mode"))) return true;
        String accept = request.getHeader(HttpHeaders.ACCEPT);
        return accept != null && accept.contains("text/html");
    }

    /** The JWT filter's principal is the user id; anonymous requests carry "anonymousUser". */
    private static UUID userId(Object principal) {
        if (!(principal instanceof String s)) return null;
        try {
            return UUID.fromString(s);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    /** Whitelisted: an explicit ?lang=, else the account's preferred locale, else French. */
    private String locale(String lang, UUID userId) {
        if (lang != null && LOCALES.contains(lang)) return lang;
        if (userId != null) {
            String preferred = auth.getMe(userId).preferredLocale();
            if (preferred != null && LOCALES.contains(preferred)) return preferred;
        }
        return "fr";
    }
}
