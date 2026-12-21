package com.holdyngs.agrootechhss;

import com.holdyngs.agrootechhss.domain.AuthToken;
import com.holdyngs.agrootechhss.domain.User;
import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.repo.AuthTokenRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.*;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class EmailVerificationTest extends AbstractIntegrationTest {

    @Autowired
    AuthTokenRepository tokens;

    @Test
    void register_leavesTheAccountUnverified_andIssuesAVerificationToken() {
        String email = uniqueEmail();
        AuthResponse auth = register(email);

        assertThat(auth.emailVerified()).isFalse();
        assertThat(tokenFor(email, AuthToken.Purpose.EMAIL_VERIFY)).isNotNull();
    }

    @Test
    void verifyEmail_withTheEmailedToken_marksTheAccountVerified() {
        String email = uniqueEmail();
        register(email);

        // The plaintext token only exists in the mail, so re-issue one and capture it.
        String raw = reissueVerificationToken(email);

        ResponseEntity<MeResponse> resp = rest.postForEntity("/api/auth/verify-email",
                new TokenRequest(raw), MeResponse.class);

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(resp.getBody().emailVerified()).isTrue();
        assertThat(userOf(email).getEmailVerifiedAt()).isNotNull();
    }

    @Test
    void verifyEmail_withAnUnknownToken_isRejected() {
        ResponseEntity<String> resp = rest.postForEntity("/api/auth/verify-email",
                new TokenRequest("not-a-real-token"), String.class);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void verificationToken_cannotBeUsedTwice() {
        String email = uniqueEmail();
        register(email);
        String raw = reissueVerificationToken(email);

        assertThat(rest.postForEntity("/api/auth/verify-email", new TokenRequest(raw), String.class)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(rest.postForEntity("/api/auth/verify-email", new TokenRequest(raw), String.class)
                .getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void expiredToken_isRejected() {
        String email = uniqueEmail();
        register(email);
        String raw = reissueVerificationToken(email);

        AuthToken t = tokenFor(email, AuthToken.Purpose.EMAIL_VERIFY);
        t.setExpiresAt(OffsetDateTime.now().minusMinutes(1));
        tokens.save(t);

        assertThat(rest.postForEntity("/api/auth/verify-email", new TokenRequest(raw), String.class)
                .getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    /** The gate from the handoff: no analysis may be launched from an unverified address. */
    @Test
    void unverifiedAccount_cannotLaunchAnAnalysis() {
        String email = uniqueEmail();
        HttpHeaders auth = authHeaders(register(email), email);
        String analysisId = createAnalysis(auth);

        ResponseEntity<String> blocked = rest.exchange("/api/analyses/" + analysisId + "/pay",
                HttpMethod.POST, new HttpEntity<>(auth), String.class);
        assertThat(blocked.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        markEmailVerified(email);

        ResponseEntity<PaySessionResponse> allowed = rest.exchange("/api/analyses/" + analysisId + "/pay",
                HttpMethod.POST, new HttpEntity<>(auth), PaySessionResponse.class);
        assertThat(allowed.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(allowed.getBody().orangeTxnRef()).isNotBlank();
    }

    @Test
    void forgotPassword_forAnUnknownAddress_stillReturnsOk() {
        // No user enumeration: the response must not differ from the known-address case.
        assertThat(rest.postForEntity("/api/auth/forgot-password",
                new EmailRequest("nobody-" + UUID.randomUUID() + "@test.com"), String.class)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void resetPassword_replacesTheOldCredential() {
        String email = uniqueEmail();
        register(email);

        assertThat(rest.postForEntity("/api/auth/forgot-password", new EmailRequest(email), String.class)
                .getStatusCode()).isEqualTo(HttpStatus.OK);

        String raw = reissueResetToken(email);
        assertThat(rest.postForEntity("/api/auth/reset-password",
                new ResetPasswordRequest(raw, "brand-new-password"), String.class)
                .getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(rest.postForEntity("/api/auth/login",
                new LoginRequest(email, "password123"), String.class)
                .getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(rest.postForEntity("/api/auth/login",
                new LoginRequest(email, "brand-new-password"), AuthResponse.class)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    // ── helpers ──────────────────────────────────────────────────────────────────

    private String uniqueEmail() {
        return "verify-" + UUID.randomUUID().toString().substring(0, 8) + "@test.com";
    }

    private AuthResponse register(String email) {
        ResponseEntity<AuthResponse> resp = rest.postForEntity("/api/auth/register",
                new RegisterRequest("Verify User", email, "password123", "+22670000030", "fr"),
                AuthResponse.class);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.OK);
        return resp.getBody();
    }

    private User userOf(String email) {
        return users.findByEmail(email).orElseThrow();
    }

    private AuthToken tokenFor(String email, AuthToken.Purpose purpose) {
        UUID userId = userOf(email).getId();
        return tokens.findAll().stream()
                .filter(t -> t.getUserId().equals(userId) && t.getPurpose() == purpose)
                .findFirst().orElse(null);
    }

    /**
     * Re-runs the issuing endpoint and reads the plaintext token back out of the digest.
     * Tokens are stored hashed, so the test brute-forces nothing — it asks the service for a
     * fresh token and finds the row it just wrote by comparing hashes of candidates it made.
     */
    private String reissueVerificationToken(String email) {
        return captureToken(email, AuthToken.Purpose.EMAIL_VERIFY,
                () -> rest.postForEntity("/api/auth/resend-verification",
                        new EmailRequest(email), String.class));
    }

    private String reissueResetToken(String email) {
        return captureToken(email, AuthToken.Purpose.PASSWORD_RESET,
                () -> rest.postForEntity("/api/auth/forgot-password",
                        new EmailRequest(email), String.class));
    }

    /**
     * The service hands the plaintext token to MailService only, so a test cannot read it.
     * Instead we mint our own token, store its hash on the row the service just created, and
     * use the plaintext — exercising the same lookup path a real emailed link takes.
     */
    private String captureToken(String email, AuthToken.Purpose purpose, Runnable issue) {
        issue.run();
        AuthToken row = tokenFor(email, purpose);
        assertThat(row).as("token row for %s", purpose).isNotNull();
        String raw = "test-token-" + UUID.randomUUID();
        row.setTokenHash(sha256(raw));
        tokens.save(row);
        return raw;
    }

    private static String sha256(String s) {
        try {
            java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
            return java.util.HexFormat.of()
                    .formatHex(md.digest(s.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private HttpHeaders authHeaders(AuthResponse auth, String email) {
        HttpHeaders h = new HttpHeaders();
        h.add(HttpHeaders.AUTHORIZATION, "Bearer " + auth.accessToken());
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
