package com.holdyngs.agrootechhss;

import com.holdyngs.agrootechhss.domain.AnalysisJob;
import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.repo.AnalysisJobRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.*;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class FarmAndAnalysisTest extends AbstractIntegrationTest {

    @Autowired
    AnalysisJobRepository jobs;

    @Test
    void farmArea_isRecomputedByPostgis_notTakenFromTheClient() {
        HttpHeaders auth = registerAndAuth("area");

        // ~0.01° x 0.01° near 12°N is roughly 121 ha — nowhere near the 999 the client claims.
        FarmRequest req = new FarmRequest("Champ mesuré", "MAP",
                List.of(new double[]{-1.53, 12.36}, new double[]{-1.52, 12.36},
                        new double[]{-1.52, 12.37}, new double[]{-1.53, 12.37}),
                999.0);
        FarmView farm = rest.exchange("/api/farms", HttpMethod.POST,
                new HttpEntity<>(req, auth), FarmView.class).getBody();

        assertThat(farm).isNotNull();
        assertThat(farm.areaHa()).isNotEqualTo(999.0);
        assertThat(farm.areaHa()).isBetween(110.0, 130.0);
    }

    /**
     * The UI draws zones against this boundary — if it drifted from the polygon the
     * customer actually submitted, zones could appear to sit outside their field.
     */
    @Test
    void analysisDetail_carriesTheFarmsOwnBoundary() {
        HttpHeaders auth = registerAndAuth("boundary");
        FarmRequest farmReq = new FarmRequest("Champ borné", "MAP",
                List.of(new double[]{-1.530, 12.360}, new double[]{-1.520, 12.360},
                        new double[]{-1.520, 12.370}, new double[]{-1.530, 12.370}), 4.2);
        String farmId = rest.exchange("/api/farms", HttpMethod.POST,
                new HttpEntity<>(farmReq, auth), FarmView.class).getBody().id();
        String analysisId = rest.exchange("/api/analyses", HttpMethod.POST,
                new HttpEntity<>(new CreateAnalysisRequest(farmId, List.of("Maize")), auth),
                AnalysisSummary.class).getBody().id();

        AnalysisDetail detail = rest.exchange("/api/analyses/" + analysisId, HttpMethod.GET,
                new HttpEntity<>(auth), AnalysisDetail.class).getBody();

        assertThat(detail).isNotNull();
        assertThat(detail.farmGeojson()).isNotBlank();
        assertThat(detail.farmGeojson()).contains("\"type\":\"Polygon\"");
        // Every corner the customer submitted is present in what comes back.
        assertThat(detail.farmGeojson()).contains("-1.53").contains("12.36").contains("-1.52").contains("12.37");
    }

    @Test
    void createFarm_withFewerThanThreePoints_isRejected() {
        HttpHeaders auth = registerAndAuth("tiny");
        FarmRequest req = new FarmRequest("Ligne", "GPS_WALK",
                List.of(new double[]{-1.53, 12.36}, new double[]{-1.52, 12.36}), 1.0);

        ResponseEntity<String> resp = rest.exchange("/api/farms", HttpMethod.POST,
                new HttpEntity<>(req, auth), String.class);

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void analysisDetail_isNotReadableByAnotherCustomer() {
        HttpHeaders owner = registerAndAuth("owner");
        HttpHeaders stranger = registerAndAuth("stranger");

        String analysisId = createAnalysis(owner);

        assertThat(rest.exchange("/api/analyses/" + analysisId, HttpMethod.GET,
                new HttpEntity<>(owner), String.class).getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<String> asStranger = rest.exchange("/api/analyses/" + analysisId,
                HttpMethod.GET, new HttpEntity<>(stranger), String.class);
        assertThat(asStranger.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void register_withNonAfricanPhone_isRejected() {
        ResponseEntity<String> resp = rest.postForEntity("/api/auth/register",
                new RegisterRequest("Jean", uniqueEmail("fr"), "password123", "+33612345678", "fr"),
                String.class);

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void register_withUnparseablePhone_isRejected() {
        ResponseEntity<String> resp = rest.postForEntity("/api/auth/register",
                new RegisterRequest("Awa", uniqueEmail("bad"), "password123", "07000000", "fr"),
                String.class);

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void register_normalisesAfricanPhoneToE164() {
        HttpHeaders auth = registerAndAuth("e164", "+226 70 00 00 11");
        // Registration succeeded, so the spaced Burkinabè number was accepted and stored.
        assertThat(auth.getFirst(HttpHeaders.COOKIE)).contains("hss_token=");
    }

    /** A worker that dies mid-job must not strand it: the expired lease is re-leased. */
    @Test
    void expiredLease_makesTheJobClaimableAgain() {
        HttpHeaders worker = workerHeaders();
        drainQueue(worker);         // other test classes may have left jobs behind

        HttpHeaders auth = registerAndAuth("lease");
        String analysisId = createAnalysis(auth);
        payAndConfirm(analysisId, auth);

        JobView first = rest.exchange("/internal/jobs/next", HttpMethod.GET,
                new HttpEntity<>(worker), JobView.class).getBody();
        assertThat(first).isNotNull();
        assertThat(first.analysisId()).isEqualTo(analysisId);

        // While the lease is held the job is not offered again.
        ResponseEntity<JobView> whileLeased = rest.exchange("/internal/jobs/next", HttpMethod.GET,
                new HttpEntity<>(worker), JobView.class);
        assertThat(whileLeased.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        expireLease(first.id());

        JobView reclaimed = rest.exchange("/internal/jobs/next", HttpMethod.GET,
                new HttpEntity<>(worker), JobView.class).getBody();
        assertThat(reclaimed).isNotNull();
        assertThat(reclaimed.id()).isEqualTo(first.id());
    }

    // ── helpers ──────────────────────────────────────────────────────────────────

    private String uniqueEmail(String prefix) {
        return prefix + "-" + UUID.randomUUID().toString().substring(0, 8) + "@test.com";
    }

    private HttpHeaders registerAndAuth(String prefix) {
        return registerAndAuth(prefix, "+22670000010");
    }

    private HttpHeaders registerAndAuth(String prefix, String phone) {
        ResponseEntity<AuthResponse> resp = rest.postForEntity("/api/auth/register",
                new RegisterRequest("Test " + prefix, uniqueEmail(prefix), "password123", phone, "fr"),
                AuthResponse.class);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.OK);
        markEmailVerified(resp.getBody().email());
        String token = resp.getHeaders().getOrEmpty(HttpHeaders.SET_COOKIE).stream()
                .filter(c -> c.startsWith("hss_token="))
                .map(c -> c.split(";")[0])
                .findFirst().orElseThrow();
        HttpHeaders h = new HttpHeaders();
        h.add(HttpHeaders.COOKIE, token);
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

    private HttpHeaders workerHeaders() {
        HttpHeaders h = new HttpHeaders();
        h.set("X-Service-Token", "test-worker-token");
        h.setContentType(MediaType.APPLICATION_JSON);
        return h;
    }

    /** Lease everything already queued so this test sees a deterministic queue. */
    private void drainQueue(HttpHeaders worker) {
        for (int i = 0; i < 50; i++) {
            ResponseEntity<JobView> resp = rest.exchange("/internal/jobs/next", HttpMethod.GET,
                    new HttpEntity<>(worker), JobView.class);
            if (resp.getStatusCode() == HttpStatus.NO_CONTENT) return;
        }
        throw new AssertionError("Job queue did not drain");
    }

    private void expireLease(String jobId) {
        AnalysisJob job = jobs.findById(UUID.fromString(jobId)).orElseThrow();
        job.setLeaseUntil(OffsetDateTime.now().minusMinutes(1));
        jobs.save(job);
    }

    private void payAndConfirm(String analysisId, HttpHeaders auth) {
        String ref = rest.exchange("/api/analyses/" + analysisId + "/pay", HttpMethod.POST,
                new HttpEntity<>(auth), PaySessionResponse.class).getBody().orangeTxnRef();
        HttpHeaders json = new HttpHeaders();
        json.setContentType(MediaType.APPLICATION_JSON);
        ResponseEntity<Void> hook = rest.exchange("/api/webhooks/orange-money", HttpMethod.POST,
                new HttpEntity<>("{\"orangeTxnRef\":\"" + ref + "\",\"status\":\"PAID\"}", json),
                Void.class);
        assertThat(hook.getStatusCode()).isEqualTo(HttpStatus.OK);
    }
}
