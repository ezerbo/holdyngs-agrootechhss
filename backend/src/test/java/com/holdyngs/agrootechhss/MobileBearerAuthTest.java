package com.holdyngs.agrootechhss;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.holdyngs.agrootechhss.dto.Dtos.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.*;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The mobile app (mobile/) cannot use the web's httpOnly cookie. It keeps the
 * {@code accessToken} from the login/register response body and sends it as
 * {@code Authorization: Bearer}. These tests pin that contract so a change to the
 * cookie flow cannot silently lock the mobile client out.
 */
class MobileBearerAuthTest extends AbstractIntegrationTest {

    @Autowired
    ObjectMapper json;

    @Test
    void loginBody_carriesAToken_thatAuthenticatesWithoutAnyCookie() {
        String email = register("bearer");

        ResponseEntity<AuthResponse> login = rest.postForEntity("/api/auth/login",
                new LoginRequest(email, "password123"), AuthResponse.class);
        assertThat(login.getStatusCode()).isEqualTo(HttpStatus.OK);
        String token = login.getBody().accessToken();
        assertThat(token).isNotBlank();

        ResponseEntity<String> me = rest.exchange("/api/auth/me", HttpMethod.GET,
                new HttpEntity<>(bearer(token)), String.class);
        assertThat(me.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(me.getBody()).contains(email);
    }

    @Test
    void missingOrInvalidBearer_is401_not403() {
        assertThat(rest.exchange("/api/auth/me", HttpMethod.GET, HttpEntity.EMPTY, String.class)
                .getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(rest.exchange("/api/farms", HttpMethod.GET,
                new HttpEntity<>(bearer("not-a-jwt")), String.class)
                .getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void bearerClient_runsTheCustomerFlow_andOnlySeesItsOwnFarms() throws Exception {
        String mine = token(register("mine"));
        String other = token(register("other"));

        FarmRequest req = new FarmRequest("Champ mobile", "GPS_WALK",
                List.of(new double[]{-1.53, 12.36}, new double[]{-1.52, 12.36},
                        new double[]{-1.52, 12.37}, new double[]{-1.53, 12.37}), 1.0);
        ResponseEntity<FarmView> farm = rest.exchange("/api/farms", HttpMethod.POST,
                new HttpEntity<>(req, bearer(mine)), FarmView.class);
        assertThat(farm.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(farm.getBody().source()).isEqualTo("GPS_WALK");

        JsonNode mineList = json.readTree(rest.exchange("/api/farms", HttpMethod.GET,
                new HttpEntity<>(bearer(mine)), String.class).getBody());
        assertThat(mineList.get("items")).hasSize(1);
        assertThat(mineList.get("items").get(0).get("id").asText()).isEqualTo(farm.getBody().id());

        JsonNode otherList = json.readTree(rest.exchange("/api/farms", HttpMethod.GET,
                new HttpEntity<>(bearer(other)), String.class).getBody());
        assertThat(otherList.get("items")).isEmpty();

        ResponseEntity<AnalysisSummary> analysis = rest.exchange("/api/analyses", HttpMethod.POST,
                new HttpEntity<>(new CreateAnalysisRequest(farm.getBody().id(), List.of("Maize")),
                        bearer(mine)), AnalysisSummary.class);
        assertThat(analysis.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(analysis.getBody().status()).isEqualTo("AWAITING_PAYMENT");
    }

    // ── cookieless sessions (MobileAuthController) ─────────────────────────────────

    @Test
    void tokenEndpoint_returnsAPair_andSetsNoCookie() {
        String email = register("pair");
        ResponseEntity<TokenPairResponse> resp = rest.postForEntity("/api/auth/token",
                new LoginRequest(email, "password123"), TokenPairResponse.class);

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(resp.getHeaders().get(HttpHeaders.SET_COOKIE)).isNullOrEmpty();
        assertThat(resp.getBody().accessToken()).isNotBlank();
        assertThat(resp.getBody().refreshToken()).isNotBlank();
        assertThat(resp.getBody().expiresIn()).isPositive();
        assertThat(rest.exchange("/api/auth/me", HttpMethod.GET,
                new HttpEntity<>(bearer(resp.getBody().accessToken())), String.class)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void tokenEndpoint_withWrongPassword_is401() {
        String email = register("wrongpw");
        assertThat(rest.postForEntity("/api/auth/token", new LoginRequest(email, "nope-nope"),
                String.class).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void tokenRegister_createsTheAccount_withoutCookies_andKeepsThePhoneRule() {
        String email = "treg-" + UUID.randomUUID().toString().substring(0, 8) + "@test.com";
        ResponseEntity<TokenPairResponse> ok = rest.postForEntity("/api/auth/token/register",
                new RegisterRequest("Awa", email, "password123", "+22670000012", "fr"),
                TokenPairResponse.class);
        assertThat(ok.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(ok.getHeaders().get(HttpHeaders.SET_COOKIE)).isNullOrEmpty();
        assertThat(ok.getBody().emailVerified()).isFalse();

        ResponseEntity<String> french = rest.postForEntity("/api/auth/token/register",
                new RegisterRequest("Jean", "x" + email, "password123", "+33612345678", "fr"), String.class);
        assertThat(french.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void refresh_rotates_andAReplayedTokenRevokesTheWholeFamily() {
        TokenPairResponse first = pair(register("rotate"));

        TokenPairResponse second = rest.postForEntity("/api/auth/refresh",
                new RefreshRequest(first.refreshToken()), TokenPairResponse.class).getBody();
        assertThat(second.refreshToken()).isNotEqualTo(first.refreshToken());
        assertThat(rest.exchange("/api/auth/me", HttpMethod.GET,
                new HttpEntity<>(bearer(second.accessToken())), String.class)
                .getStatusCode()).isEqualTo(HttpStatus.OK);

        // Replaying the rotated token is treated as theft...
        assertThat(rest.postForEntity("/api/auth/refresh", new RefreshRequest(first.refreshToken()),
                String.class).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        // ...so the legitimate newer token is revoked too.
        assertThat(rest.postForEntity("/api/auth/refresh", new RefreshRequest(second.refreshToken()),
                String.class).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void revoke_endsTheSession_andIsSilentForUnknownTokens() {
        TokenPairResponse p = pair(register("revoke"));
        assertThat(rest.postForEntity("/api/auth/revoke", new RefreshRequest(p.refreshToken()),
                Void.class).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(rest.postForEntity("/api/auth/refresh", new RefreshRequest(p.refreshToken()),
                String.class).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(rest.postForEntity("/api/auth/revoke", new RefreshRequest("unknown"),
                Void.class).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
    }

    @Test
    void passwordChange_revokesRefreshTokens() {
        String email = register("pwchange");
        TokenPairResponse p = pair(email);

        var u = users.findByEmail(email).orElseThrow();
        u.setPasswordHash("$2a$10$abcdefghijklmnopqrstuuJ0lQ0p7E2vYqLwYc8Gm8yqzVwK1lW6e");
        users.save(u);

        assertThat(rest.postForEntity("/api/auth/refresh", new RefreshRequest(p.refreshToken()),
                String.class).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    // ── helpers ──────────────────────────────────────────────────────────────────

    /** Registers a verified customer and returns their email. */
    private String register(String prefix) {
        String email = prefix + "-" + UUID.randomUUID().toString().substring(0, 8) + "@test.com";
        ResponseEntity<AuthResponse> resp = rest.postForEntity("/api/auth/register",
                new RegisterRequest("Mobile " + prefix, email, "password123", "+22670000010", "fr"),
                AuthResponse.class);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.OK);
        markEmailVerified(email);
        return email;
    }

    private String token(String email) {
        return rest.postForEntity("/api/auth/login", new LoginRequest(email, "password123"),
                AuthResponse.class).getBody().accessToken();
    }

    private TokenPairResponse pair(String email) {
        ResponseEntity<TokenPairResponse> r = rest.postForEntity("/api/auth/token",
                new LoginRequest(email, "password123"), TokenPairResponse.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
        return r.getBody();
    }

    private static HttpHeaders bearer(String token) {
        HttpHeaders h = new HttpHeaders();
        h.setBearerAuth(token);
        h.setContentType(MediaType.APPLICATION_JSON);
        return h;
    }
}
