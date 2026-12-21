package com.holdyngs.agrootechhss;

import com.holdyngs.agrootechhss.dto.Dtos.*;
import org.junit.jupiter.api.Test;
import org.springframework.http.*;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The seeded accounts must actually be usable.
 *
 * V2 shipped an administrator whose password_hash was not a valid BCrypt digest of the
 * documented password, so the account could never sign in and nothing caught it. These
 * tests exercise the credentials exactly as the README states them.
 */
class SeededAccountsTest extends AbstractIntegrationTest {

    private static final String ADMIN_EMAIL = "admin@holdyngsagrootechhss.com";
    private static final String ADMIN_PASSWORD = "admin1234";
    private static final String CUSTOMER_EMAIL = "customer@holdyngsagrootechhss.com";
    private static final String CUSTOMER_PASSWORD = "customer1234";

    @Test
    void seededAdminCanSignInAndIsAnAdmin() {
        AuthResponse auth = login(ADMIN_EMAIL, ADMIN_PASSWORD);
        assertThat(auth.role()).isEqualTo("ADMIN");
        assertThat(auth.emailVerified()).isTrue();
    }

    @Test
    void seededAdminCanReachTheAdminApi() {
        ResponseEntity<String> resp = rest.exchange("/api/admin/analyses", HttpMethod.GET,
                new HttpEntity<>(bearer(ADMIN_EMAIL, ADMIN_PASSWORD)), String.class);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void seededCustomerCanSignInAndIsNotAnAdmin() {
        AuthResponse auth = login(CUSTOMER_EMAIL, CUSTOMER_PASSWORD);
        assertThat(auth.role()).isEqualTo("CUSTOMER");
        // Pre-verified, otherwise the account could not launch an analysis.
        assertThat(auth.emailVerified()).isTrue();
    }

    @Test
    void seededCustomerCannotReachTheAdminApi() {
        ResponseEntity<String> resp = rest.exchange("/api/admin/analyses", HttpMethod.GET,
                new HttpEntity<>(bearer(CUSTOMER_EMAIL, CUSTOMER_PASSWORD)), String.class);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    /** The point of pre-verifying: this account can walk the flow straight away. */
    @Test
    void seededCustomerCanCreateAndPayForAnAnalysis() {
        HttpHeaders auth = bearer(CUSTOMER_EMAIL, CUSTOMER_PASSWORD);

        FarmRequest farmReq = new FarmRequest("Champ de démonstration", "MAP",
                List.of(new double[]{-1.53, 12.36}, new double[]{-1.52, 12.36},
                        new double[]{-1.52, 12.37}, new double[]{-1.53, 12.37}), 4.2);
        FarmView farm = rest.exchange("/api/farms", HttpMethod.POST,
                new HttpEntity<>(farmReq, auth), FarmView.class).getBody();
        assertThat(farm).isNotNull();

        String analysisId = rest.exchange("/api/analyses", HttpMethod.POST,
                new HttpEntity<>(new CreateAnalysisRequest(farm.id(), List.of("Maize")), auth),
                AnalysisSummary.class).getBody().id();

        ResponseEntity<PaySessionResponse> pay = rest.exchange("/api/analyses/" + analysisId + "/pay",
                HttpMethod.POST, new HttpEntity<>(auth), PaySessionResponse.class);
        assertThat(pay.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(pay.getBody().orangeTxnRef()).isNotBlank();
    }

    // ── helpers ──────────────────────────────────────────────────────────────────

    private AuthResponse login(String email, String password) {
        ResponseEntity<AuthResponse> resp = rest.postForEntity("/api/auth/login",
                new LoginRequest(email, password), AuthResponse.class);
        assertThat(resp.getStatusCode())
                .as("seeded account %s must be able to sign in", email)
                .isEqualTo(HttpStatus.OK);
        return resp.getBody();
    }

    private HttpHeaders bearer(String email, String password) {
        HttpHeaders h = new HttpHeaders();
        h.add(HttpHeaders.AUTHORIZATION, "Bearer " + login(email, password).accessToken());
        h.setContentType(MediaType.APPLICATION_JSON);
        return h;
    }
}
