package com.holdyngs.agrootechhss;

import com.holdyngs.agrootechhss.dto.Dtos.*;
import org.junit.jupiter.api.Test;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.*;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** List endpoints return a {@link PageResponse} whose totals cover every row, not just the page. */
class PaginationTest extends AbstractIntegrationTest {

    @Test
    void customerAnalyses_arePagedNewestFirst_withTheFullTotal() {
        HttpHeaders auth = registerAndAuth();
        String first = createAnalysis(auth);
        createAnalysis(auth);
        String last = createAnalysis(auth);

        PageResponse<AnalysisSummary> page0 = get("/api/analyses?page=0&size=2", auth,
                new ParameterizedTypeReference<>() {});
        assertThat(page0.items()).hasSize(2);
        assertThat(page0.totalElements()).isEqualTo(3);
        assertThat(page0.totalPages()).isEqualTo(2);
        assertThat(page0.page()).isZero();
        assertThat(page0.items().get(0).id()).isEqualTo(last);

        PageResponse<AnalysisSummary> page1 = get("/api/analyses?page=1&size=2", auth,
                new ParameterizedTypeReference<>() {});
        assertThat(page1.items()).extracting(AnalysisSummary::id).containsExactly(first);
    }

    @Test
    void pageSizeIsCapped_andNegativeValuesAreClamped() {
        HttpHeaders auth = registerAndAuth();
        createAnalysis(auth);

        PageResponse<AnalysisSummary> page = get("/api/analyses?page=-3&size=100000", auth,
                new ParameterizedTypeReference<>() {});
        assertThat(page.page()).isZero();
        assertThat(page.size()).isEqualTo(100);
        assertThat(page.items()).hasSize(1);
    }

    @Test
    void farmsList_onlyShowsTheCallersOwnParcels() {
        HttpHeaders owner = registerAndAuth();
        HttpHeaders stranger = registerAndAuth();
        createAnalysis(owner);

        PageResponse<FarmView> mine = get("/api/farms", owner, new ParameterizedTypeReference<>() {});
        PageResponse<FarmView> theirs = get("/api/farms", stranger, new ParameterizedTypeReference<>() {});
        assertThat(mine.totalElements()).isEqualTo(1);
        assertThat(theirs.totalElements()).isZero();
    }

    @Test
    void adminLists_arePaged() {
        HttpHeaders admin = admin();

        PageResponse<ThresholdView> thresholds = get("/api/admin/thresholds?size=3", admin,
                new ParameterizedTypeReference<>() {});
        assertThat(thresholds.items()).hasSize(3);
        assertThat(thresholds.totalElements()).isGreaterThan(3);

        PageResponse<CropView> crops = get("/api/admin/crops?size=5", admin,
                new ParameterizedTypeReference<>() {});
        assertThat(crops.items()).hasSize(5);
        assertThat(crops.totalElements()).isGreaterThanOrEqualTo(13);

        PageResponse<PriceView> prices = get("/api/admin/pricing", admin,
                new ParameterizedTypeReference<>() {});
        assertThat(prices.totalElements()).isPositive();

        PageResponse<AnalysisSummary> analyses = get("/api/admin/analyses?size=1", admin,
                new ParameterizedTypeReference<>() {});
        assertThat(analyses.items()).hasSizeLessThanOrEqualTo(1);
    }

    @Test
    void adminCustomers_canBeSearchedServerSide() {
        String tag = UUID.randomUUID().toString().substring(0, 8);
        registerAndAuth("Needle " + tag);
        registerAndAuth("Someone else");

        PageResponse<CustomerView> found = get("/api/admin/customers?q=" + tag.toUpperCase(), admin(),
                new ParameterizedTypeReference<>() {});
        assertThat(found.items()).extracting(CustomerView::name).containsExactly("Needle " + tag);
        assertThat(found.totalElements()).isEqualTo(1);
    }

    @Test
    void workerReferenceSnapshot_isStillTheFullUnpagedList() {
        HttpHeaders worker = new HttpHeaders();
        worker.set("X-Service-Token", "test-worker-token");
        ReferenceData ref = rest.exchange("/internal/reference", HttpMethod.GET,
                new HttpEntity<>(worker), ReferenceData.class).getBody();
        assertThat(ref).isNotNull();
        assertThat(ref.thresholds()).hasSizeGreaterThanOrEqualTo(7);
        assertThat(ref.crops()).hasSizeGreaterThanOrEqualTo(13);
    }

    // ── helpers ──────────────────────────────────────────────────────────────────

    private <T> T get(String path, HttpHeaders auth, ParameterizedTypeReference<T> type) {
        ResponseEntity<T> resp = rest.exchange(path, HttpMethod.GET, new HttpEntity<>(auth), type);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.OK);
        return resp.getBody();
    }

    private HttpHeaders registerAndAuth() {
        return registerAndAuth("Paging User");
    }

    private HttpHeaders registerAndAuth(String name) {
        String email = "page-" + UUID.randomUUID().toString().substring(0, 8) + "@test.com";
        ResponseEntity<AuthResponse> resp = rest.postForEntity("/api/auth/register",
                new RegisterRequest(name, email, "password123", "+22670000060", "fr"),
                AuthResponse.class);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.OK);
        markEmailVerified(email);
        return bearer(resp.getBody().accessToken());
    }

    private HttpHeaders admin() {
        AuthResponse auth = rest.postForEntity("/api/auth/login",
                new LoginRequest("admin@holdyngsagrootechhss.com", "admin1234"), AuthResponse.class).getBody();
        return bearer(auth.accessToken());
    }

    private static HttpHeaders bearer(String token) {
        HttpHeaders h = new HttpHeaders();
        h.add(HttpHeaders.AUTHORIZATION, "Bearer " + token);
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
