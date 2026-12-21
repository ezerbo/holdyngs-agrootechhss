package com.holdyngs.agrootechhss;

import com.holdyngs.agrootechhss.domain.Report;
import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.payment.PaymentGateway;
import com.holdyngs.agrootechhss.repo.ReportRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.*;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** The dev payment path and the signed report download the customer ends on. */
class PaymentAndReportTest extends AbstractIntegrationTest {

    @Autowired PaymentGateway gateway;
    @Autowired ReportRepository reports;

    @Test
    void devUsesTheMockGateway() {
        assertThat(gateway.name()).isEqualTo("MOCK");
    }

    @Test
    void payReturnsACheckoutUrlPointingAtTheMockScreen() {
        HttpHeaders auth = registerAndAuth();
        String analysisId = createAnalysis(auth);

        PaySessionResponse session = rest.exchange("/api/analyses/" + analysisId + "/pay",
                HttpMethod.POST, new HttpEntity<>(auth), PaySessionResponse.class).getBody();

        assertThat(session).isNotNull();
        assertThat(session.amountFcfa()).isPositive();
        assertThat(session.orangeTxnRef()).startsWith("OM-");
        // Carries everything the mock screen needs to complete and return the customer.
        assertThat(session.paymentUrl()).contains("/pay/mock");
        assertThat(session.paymentUrl()).contains("ref=" + session.orangeTxnRef());
        assertThat(session.paymentUrl()).contains("analysis=" + analysisId);
    }

    /** Paying does not settle anything: only the webhook may mark a payment PAID. */
    @Test
    void openingCheckoutLeavesThePaymentPending() {
        HttpHeaders auth = registerAndAuth();
        String analysisId = createAnalysis(auth);
        rest.exchange("/api/analyses/" + analysisId + "/pay", HttpMethod.POST,
                new HttpEntity<>(auth), PaySessionResponse.class);

        AnalysisDetail detail = detail(analysisId, auth);
        assertThat(detail.paymentStatus()).isEqualTo("PENDING");
        assertThat(detail.status()).isEqualTo("AWAITING_PAYMENT");
    }

    @Test
    void anAlreadyPaidAnalysisCannotBePaidTwice() {
        HttpHeaders auth = registerAndAuth();
        String analysisId = createAnalysis(auth);
        String ref = pay(analysisId, auth).orangeTxnRef();
        confirmWebhook(ref);

        ResponseEntity<String> second = rest.exchange("/api/analyses/" + analysisId + "/pay",
                HttpMethod.POST, new HttpEntity<>(auth), String.class);
        assertThat(second.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
    }

    @Test
    void reportDownloadIsRefusedToAnotherCustomer() {
        HttpHeaders owner = registerAndAuth();
        HttpHeaders stranger = registerAndAuth();
        String analysisId = createAnalysis(owner);
        storeReport(analysisId);

        ResponseEntity<String> resp = rest.exchange("/api/analyses/" + analysisId + "/report",
                HttpMethod.GET, new HttpEntity<>(stranger), String.class);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        // Refused because it isn't theirs — not because the file happens to be absent.
        assertThat(resp.getBody()).contains("Analysis not found");
    }

    @Test
    void reportDownloadIs404BeforeTheWorkerHasProducedOne() {
        HttpHeaders auth = registerAndAuth();
        String analysisId = createAnalysis(auth);

        ResponseEntity<String> resp = rest.exchange("/api/analyses/" + analysisId + "/report",
                HttpMethod.GET, new HttpEntity<>(auth), String.class);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    /** A browser followed a plain link: send it to the frontend's error page, not raw JSON. */
    @Test
    void aBrowserIsRedirectedToTheErrorPageBeforeTheWorkerHasProducedOne() {
        HttpHeaders api = registerAndAuth();
        String analysisId = createAnalysis(api);
        HttpHeaders auth = browser(api);

        ResponseEntity<String> resp = rest.exchange("/api/analyses/" + analysisId + "/report?lang=en",
                HttpMethod.GET, new HttpEntity<>(auth), String.class);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.FOUND);
        assertThat(resp.getHeaders().getLocation()).hasToString(
                "http://localhost:3000/en/report-unavailable?analysisId=" + analysisId + "&reason=not-ready");
    }

    /** Unknown ?lang= falls back to the account's preferred locale (registered as fr). */
    @Test
    void reportErrorRedirectUsesTheAccountLocaleForAnUnknownLang() {
        HttpHeaders api = registerAndAuth();
        String analysisId = createAnalysis(api);
        HttpHeaders auth = browser(api);

        ResponseEntity<String> resp = rest.exchange("/api/analyses/" + analysisId + "/report?lang=xx",
                HttpMethod.GET, new HttpEntity<>(auth), String.class);
        assertThat(resp.getHeaders().getLocation().getPath()).isEqualTo("/fr/report-unavailable");
    }

    /** Someone else's analysis looks exactly like one that doesn't exist. */
    @Test
    void aStrangersBrowserGetsTheSameNotFoundPageAsForAMissingAnalysis() {
        HttpHeaders owner = registerAndAuth();
        HttpHeaders stranger = browser(registerAndAuth());
        String analysisId = createAnalysis(owner);
        storeReport(analysisId);

        String theirs = rest.exchange("/api/analyses/" + analysisId + "/report", HttpMethod.GET,
                new HttpEntity<>(stranger), String.class).getHeaders().getLocation().getQuery();
        UUID random = UUID.randomUUID();
        String missing = rest.exchange("/api/analyses/" + random + "/report", HttpMethod.GET,
                new HttpEntity<>(stranger), String.class).getHeaders().getLocation().getQuery();
        assertThat(theirs).isEqualTo("analysisId=" + analysisId + "&reason=not-found");
        assertThat(missing).isEqualTo("analysisId=" + random + "&reason=not-found");
    }

    @Test
    void aSignedOutBrowserIsSentToLoginWithASafeNext() {
        HttpHeaders anon = new HttpHeaders();
        anon.set("Sec-Fetch-Mode", "navigate");
        UUID id = UUID.randomUUID();
        ResponseEntity<String> resp = rest.exchange("/api/analyses/" + id + "/report?lang=en",
                HttpMethod.GET, new HttpEntity<>(anon), String.class);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.FOUND);
        assertThat(resp.getHeaders().getLocation()).hasToString(
                "http://localhost:3000/en/login?next=/en/analyses/" + id);
    }

    @Test
    void aSignedOutApiClientStillGets401() {
        ResponseEntity<String> resp = rest.getForEntity("/api/analyses/" + UUID.randomUUID() + "/report",
                String.class);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void malformedIdsAre400() {
        ResponseEntity<String> resp = rest.exchange("/api/analyses/not-a-uuid", HttpMethod.GET,
                new HttpEntity<>(registerAndAuth()), String.class);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void reportUrlIsJsonForNativeClients() {
        HttpHeaders auth = registerAndAuth();
        String analysisId = createAnalysis(auth);
        ResponseEntity<String> resp = rest.exchange("/api/analyses/" + analysisId + "/report-url",
                HttpMethod.GET, new HttpEntity<>(auth), String.class);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(resp.getBody()).contains("No report has been generated");
    }

    /** A copy of the caller's headers as a browser navigation would send them. */
    private static HttpHeaders browser(HttpHeaders api) {
        HttpHeaders h = new HttpHeaders();
        h.addAll(api);
        h.set(HttpHeaders.ACCEPT, "text/html,application/xhtml+xml");
        return h;
    }

    // ── helpers ──────────────────────────────────────────────────────────────────

    private void storeReport(String analysisId) {
        Report report = new Report();
        report.setAnalysisId(UUID.fromString(analysisId));
        report.setPdfUrl("reports/" + analysisId + ".pdf");
        reports.save(report);
    }

    private PaySessionResponse pay(String analysisId, HttpHeaders auth) {
        return rest.exchange("/api/analyses/" + analysisId + "/pay", HttpMethod.POST,
                new HttpEntity<>(auth), PaySessionResponse.class).getBody();
    }

    private void confirmWebhook(String ref) {
        HttpHeaders json = new HttpHeaders();
        json.setContentType(MediaType.APPLICATION_JSON);
        rest.exchange("/api/webhooks/orange-money", HttpMethod.POST,
                new HttpEntity<>("{\"orangeTxnRef\":\"" + ref + "\",\"status\":\"PAID\"}", json),
                Void.class);
    }

    private AnalysisDetail detail(String analysisId, HttpHeaders auth) {
        return rest.exchange("/api/analyses/" + analysisId, HttpMethod.GET,
                new HttpEntity<>(auth), AnalysisDetail.class).getBody();
    }

    private HttpHeaders registerAndAuth() {
        String email = "pay-" + UUID.randomUUID().toString().substring(0, 8) + "@test.com";
        ResponseEntity<AuthResponse> resp = rest.postForEntity("/api/auth/register",
                new RegisterRequest("Pay User", email, "password123", "+22670000040", "fr"),
                AuthResponse.class);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.OK);
        markEmailVerified(email);

        HttpHeaders h = new HttpHeaders();
        h.add(HttpHeaders.AUTHORIZATION, "Bearer " + resp.getBody().accessToken());
        h.setContentType(MediaType.APPLICATION_JSON);
        return h;
    }

    private String createAnalysis(HttpHeaders auth) {
        FarmRequest farmReq = new FarmRequest("Champ", "MAP",
                List.of(new double[]{-1.53, 12.36}, new double[]{-1.52, 12.36},
                        new double[]{-1.52, 12.37}, new double[]{-1.53, 12.37}), 4.2);
        String farmId = rest.exchange("/api/farms", HttpMethod.POST,
                new HttpEntity<>(farmReq, auth), FarmView.class).getBody().id();
        return rest.exchange("/api/analyses", HttpMethod.POST,
                new HttpEntity<>(new CreateAnalysisRequest(farmId, List.of("Maize")), auth),
                AnalysisSummary.class).getBody().id();
    }
}
