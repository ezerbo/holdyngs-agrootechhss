package com.holdyngs.agrootechhss;

import com.holdyngs.agrootechhss.dto.Dtos.*;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.*;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** With a secret configured, the payment webhook must reject anything it cannot verify. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
                properties = "app.orange.webhook-secret=" + WebhookSignatureTest.SECRET)
class WebhookSignatureTest extends AbstractIntegrationTest {

    static final String SECRET = "test-webhook-secret";

    @Test
    void webhook_withoutSignature_isRejected() {
        String body = bodyFor(newPaymentRef());
        assertThat(post(body, null).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void webhook_withWrongSignature_isRejected() {
        String body = bodyFor(newPaymentRef());
        assertThat(post(body, hmac(body, "not-the-secret")).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void webhook_withValidSignature_marksThePaymentPaid() {
        HttpHeaders auth = registerAndAuth();
        String analysisId = createAnalysis(auth);
        String ref = payRef(analysisId, auth);

        String body = bodyFor(ref);
        assertThat(post(body, hmac(body, SECRET)).getStatusCode()).isEqualTo(HttpStatus.OK);

        AnalysisDetail detail = rest.exchange("/api/analyses/" + analysisId, HttpMethod.GET,
                new HttpEntity<>(auth), AnalysisDetail.class).getBody();
        assertThat(detail).isNotNull();
        assertThat(detail.paymentStatus()).isEqualTo("PAID");
        assertThat(detail.status()).isEqualTo("QUEUED");
    }

    // ── helpers ──────────────────────────────────────────────────────────────────

    private ResponseEntity<String> post(String body, String signature) {
        HttpHeaders h = new HttpHeaders();
        h.setContentType(MediaType.APPLICATION_JSON);
        if (signature != null) h.set("X-Signature", signature);
        return rest.exchange("/api/webhooks/orange-money", HttpMethod.POST,
                new HttpEntity<>(body, h), String.class);
    }

    private static String bodyFor(String ref) {
        return "{\"orangeTxnRef\":\"" + ref + "\",\"status\":\"PAID\"}";
    }

    private static String hmac(String payload, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** A reference that exists but whose signature checks run before any lookup. */
    private String newPaymentRef() {
        HttpHeaders auth = registerAndAuth();
        return payRef(createAnalysis(auth), auth);
    }

    private String payRef(String analysisId, HttpHeaders auth) {
        return rest.exchange("/api/analyses/" + analysisId + "/pay", HttpMethod.POST,
                new HttpEntity<>(auth), PaySessionResponse.class).getBody().orangeTxnRef();
    }

    private HttpHeaders registerAndAuth() {
        String email = "hook-" + UUID.randomUUID().toString().substring(0, 8) + "@test.com";
        ResponseEntity<AuthResponse> resp = rest.postForEntity("/api/auth/register",
                new RegisterRequest("Hook User", email, "password123", "+22670000020", "fr"),
                AuthResponse.class);
        markEmailVerified(email);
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
}
