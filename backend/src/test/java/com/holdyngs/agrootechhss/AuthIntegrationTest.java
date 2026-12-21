package com.holdyngs.agrootechhss;

import com.holdyngs.agrootechhss.dto.Dtos.*;
import org.junit.jupiter.api.Test;
import org.springframework.http.*;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class AuthIntegrationTest extends AbstractIntegrationTest {

    @Test
    void register_returnsAuthResponseAndSetsCookies() {
        RegisterRequest req = new RegisterRequest(
                "Test User", uniqueEmail(), "password123", "+22670000001", "fr");
        ResponseEntity<AuthResponse> resp = rest.postForEntity("/api/auth/register", req, AuthResponse.class);

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(resp.getBody()).isNotNull();
        assertThat(resp.getBody().accessToken()).isNotBlank();
        assertThat(resp.getBody().role()).isEqualTo("CUSTOMER");
        assertThat(cookieValue(resp, "hss_token")).isNotBlank();
        assertThat(cookieValue(resp, "hss_ui")).isEqualTo(resp.getBody().email());
    }

    @Test
    void login_withValidCredentials_returnsTokenAndCookies() {
        String email = uniqueEmail();
        RegisterRequest reg = new RegisterRequest("Login Test", email, "password123", "+22670000002", "fr");
        rest.postForEntity("/api/auth/register", reg, AuthResponse.class);

        LoginRequest login = new LoginRequest(email, "password123");
        ResponseEntity<AuthResponse> resp = rest.postForEntity("/api/auth/login", login, AuthResponse.class);

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(resp.getBody().email()).isEqualTo(email);
        assertThat(cookieValue(resp, "hss_token")).isNotBlank();
    }

    @Test
    void login_withWrongPassword_returns401() {
        String email = uniqueEmail();
        rest.postForEntity("/api/auth/register",
                new RegisterRequest("Bad Login", email, "password123", "+22670000003", "fr"), AuthResponse.class);

        ResponseEntity<String> resp = rest.postForEntity("/api/auth/login",
                new LoginRequest(email, "wrong"), String.class);

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void me_withValidCookie_returnsUserInfo() {
        String email = uniqueEmail();
        ResponseEntity<AuthResponse> regResp = rest.postForEntity("/api/auth/register",
                new RegisterRequest("Me User", email, "password123", "+22670000004", "fr"), AuthResponse.class);

        String cookie = cookieValue(regResp, "hss_token");
        HttpHeaders headers = new HttpHeaders();
        headers.add(HttpHeaders.COOKIE, "hss_token=" + cookie);
        ResponseEntity<MeResponse> meResp = rest.exchange(
                "/api/auth/me", HttpMethod.GET, new HttpEntity<>(headers), MeResponse.class);

        assertThat(meResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(meResp.getBody().email()).isEqualTo(email);
        assertThat(meResp.getBody().role()).isEqualTo("CUSTOMER");
    }

    @Test
    void me_withoutAuth_returns401() {
        ResponseEntity<String> resp = rest.getForEntity("/api/auth/me", String.class);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void logout_clearsCookies() {
        ResponseEntity<AuthResponse> regResp = rest.postForEntity("/api/auth/register",
                new RegisterRequest("Logout User", uniqueEmail(), "password123", "+22670000005", "fr"),
                AuthResponse.class);

        String authCookie = "hss_token=" + cookieValue(regResp, "hss_token");
        HttpHeaders headers = new HttpHeaders();
        headers.add(HttpHeaders.COOKIE, authCookie);
        ResponseEntity<Void> logoutResp = rest.exchange(
                "/api/auth/logout", HttpMethod.POST, new HttpEntity<>(headers), Void.class);

        assertThat(logoutResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        // Cookie cleared: Max-Age=0
        List<String> setCookies = logoutResp.getHeaders().getOrEmpty(HttpHeaders.SET_COOKIE);
        assertThat(setCookies).anyMatch(c -> c.startsWith("hss_token=") && c.contains("Max-Age=0"));
    }

    // ── helpers ──────────────────────────────────────────────────────────────────

    private String uniqueEmail() {
        return "test-" + UUID.randomUUID().toString().substring(0, 8) + "@test.com";
    }

    private String cookieValue(ResponseEntity<?> resp, String name) {
        return resp.getHeaders().getOrEmpty(HttpHeaders.SET_COOKIE).stream()
                .filter(c -> c.startsWith(name + "="))
                .map(c -> c.split(";")[0].substring(name.length() + 1))
                .findFirst().orElseThrow(() -> new AssertionError("Cookie not found: " + name));
    }
}
