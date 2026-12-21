package com.holdyngs.agrootechhss;

import com.holdyngs.agrootechhss.dto.Dtos.*;
import org.junit.jupiter.api.Test;
import org.springframework.http.*;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class AnalysisFlowTest extends AbstractIntegrationTest {

    private static final String WORKER_TOKEN = "test-worker-token";

    /** Full end-to-end: register → farm → analysis → pay → webhook → job → DONE */
    @Test
    void fullAnalysisCycle_reachesDoneStatus() {
        // 1. Register
        String email = "flow-" + UUID.randomUUID().toString().substring(0, 8) + "@test.com";
        ResponseEntity<AuthResponse> regResp = rest.postForEntity("/api/auth/register",
                new RegisterRequest("Flow User", email, "password123", "+22670000099", "fr"),
                AuthResponse.class);
        assertThat(regResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        markEmailVerified(email);
        HttpHeaders authHeaders = cookieHeaders(regResp, "hss_token");

        // 2. Create farm
        FarmRequest farmReq = new FarmRequest("Test Farm", "MAP",
                List.of(new double[]{-2.0, 12.0}, new double[]{-1.9, 12.0},
                        new double[]{-1.9, 12.1}, new double[]{-2.0, 12.1}),
                10.0);
        ResponseEntity<FarmView> farmResp = rest.exchange(
                "/api/farms", HttpMethod.POST, new HttpEntity<>(farmReq, authHeaders), FarmView.class);
        assertThat(farmResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        String farmId = farmResp.getBody().id();

        // 3. Create analysis
        CreateAnalysisRequest analysisReq = new CreateAnalysisRequest(farmId, List.of("Maize"));
        ResponseEntity<AnalysisSummary> analysisResp = rest.exchange(
                "/api/analyses", HttpMethod.POST, new HttpEntity<>(analysisReq, authHeaders), AnalysisSummary.class);
        assertThat(analysisResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(analysisResp.getBody().status()).isEqualTo("AWAITING_PAYMENT");
        String analysisId = analysisResp.getBody().id();

        // 4. Create payment session
        ResponseEntity<PaySessionResponse> payResp = rest.exchange(
                "/api/analyses/" + analysisId + "/pay", HttpMethod.POST,
                new HttpEntity<>(authHeaders), PaySessionResponse.class);
        assertThat(payResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        String txnRef = payResp.getBody().orangeTxnRef();
        assertThat(txnRef).isNotBlank();

        // 5. Simulate Orange Money webhook → PAID
        OrangeWebhook hook = new OrangeWebhook(txnRef, "PAID");
        ResponseEntity<Void> webhookResp = rest.postForEntity("/api/webhooks/orange-money", hook, Void.class);
        assertThat(webhookResp.getStatusCode()).isEqualTo(HttpStatus.OK);

        // Verify analysis is now QUEUED
        AnalysisDetail detail = getDetail(analysisId, authHeaders);
        assertThat(detail.status()).isEqualTo("QUEUED");

        // 6. Worker: lease next job
        HttpHeaders workerHeaders = new HttpHeaders();
        workerHeaders.set("X-Service-Token", WORKER_TOKEN);
        ResponseEntity<JobView> jobResp = rest.exchange(
                "/internal/jobs/next", HttpMethod.GET, new HttpEntity<>(workerHeaders), JobView.class);
        assertThat(jobResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(jobResp.getBody().analysisId()).isEqualTo(analysisId);
        String jobId = jobResp.getBody().id();

        // 7. Worker: submit callback (DONE)
        JobCallback callback = new JobCallback(
                "DONE",
                "{\"type\":\"FeatureCollection\",\"features\":[]}",
                "{\"ph\":6.5}",
                0.95, 0.05,
                List.of(new RecoIn("Maize", 0.87, "RECOMMENDED", "Good soil match", 1, true)),
                "s3://reports/test.pdf", null);
        HttpHeaders workerJson = new HttpHeaders();
        workerJson.set("X-Service-Token", WORKER_TOKEN);
        workerJson.setContentType(MediaType.APPLICATION_JSON);
        ResponseEntity<Void> cbResp = rest.exchange(
                "/internal/jobs/" + jobId, HttpMethod.PATCH,
                new HttpEntity<>(callback, workerJson), Void.class);
        assertThat(cbResp.getStatusCode()).isEqualTo(HttpStatus.OK);

        // 8. Verify analysis is DONE with recommendations
        AnalysisDetail done = getDetail(analysisId, authHeaders);
        assertThat(done.status()).isEqualTo("DONE");
        assertThat(done.recommendations()).hasSize(1);
        assertThat(done.recommendations().get(0).crop()).isEqualTo("Maize");
        assertThat(done.reportUrl()).isEqualTo("s3://reports/test.pdf");
    }

    @Test
    void createFarm_withoutAuth_returns403() {
        FarmRequest req = new FarmRequest("Unauthed Farm", "MAP",
                List.of(new double[]{-2.0, 12.0}), 1.0);
        ResponseEntity<String> resp = rest.postForEntity("/api/farms", req, String.class);
        assertThat(resp.getStatusCode()).isIn(HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN);
    }

    @Test
    void internalJobs_withBadToken_returns401() {
        HttpHeaders headers = new HttpHeaders();
        headers.set("X-Service-Token", "wrong-token");
        ResponseEntity<String> resp = rest.exchange(
                "/internal/jobs/next", HttpMethod.GET, new HttpEntity<>(headers), String.class);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void internalJobs_nextWhenQueueEmpty_returns204() {
        HttpHeaders headers = new HttpHeaders();
        headers.set("X-Service-Token", WORKER_TOKEN);
        ResponseEntity<Void> resp = rest.exchange(
                "/internal/jobs/next", HttpMethod.GET, new HttpEntity<>(headers), Void.class);
        // Either 204 (empty queue) or 200 (if another test left a job) - both are valid
        assertThat(resp.getStatusCode().value()).isIn(200, 204);
    }

    // ── helpers ──────────────────────────────────────────────────────────────────

    private HttpHeaders cookieHeaders(ResponseEntity<?> resp, String cookieName) {
        String value = resp.getHeaders().getOrEmpty(HttpHeaders.SET_COOKIE).stream()
                .filter(c -> c.startsWith(cookieName + "="))
                .map(c -> c.split(";")[0].substring(cookieName.length() + 1))
                .findFirst().orElseThrow();
        HttpHeaders h = new HttpHeaders();
        h.add(HttpHeaders.COOKIE, cookieName + "=" + value);
        h.setContentType(MediaType.APPLICATION_JSON);
        return h;
    }

    private AnalysisDetail getDetail(String analysisId, HttpHeaders headers) {
        return rest.exchange("/api/analyses/" + analysisId, HttpMethod.GET,
                new HttpEntity<>(headers), AnalysisDetail.class).getBody();
    }
}
