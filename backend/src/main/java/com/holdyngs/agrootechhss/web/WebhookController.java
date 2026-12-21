package com.holdyngs.agrootechhss.web;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.service.PaymentService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;

@RestController
@RequestMapping("/api/webhooks")
public class WebhookController {
    private static final Logger log = LoggerFactory.getLogger(WebhookController.class);

    private final PaymentService payments;
    private final ObjectMapper json;
    private final String webhookSecret;

    public WebhookController(PaymentService payments, ObjectMapper json,
                             @Value("${app.orange.webhook-secret:}") String webhookSecret) {
        this.payments = payments;
        this.json = json;
        this.webhookSecret = webhookSecret;
    }

    /**
     * Orange Money / aggregator callback. The body is read raw so the HMAC is computed over
     * exactly the bytes that were signed.
     */
    @PostMapping("/orange-money")
    public void orangeMoney(@RequestBody String rawBody,
                            @RequestHeader(value = "X-Signature", required = false) String signature) {
        verifySignature(rawBody, signature);
        OrangeWebhook hook;
        try {
            hook = json.readValue(rawBody, OrangeWebhook.class);
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Malformed webhook payload");
        }
        if (hook.orangeTxnRef() == null || hook.orangeTxnRef().isBlank())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Missing orangeTxnRef");
        payments.handleWebhook(hook);
    }

    /**
     * With no secret configured (local dev) the callback is accepted unsigned so the
     * MOCK_MODE loop works; in every deployed environment the secret must be set.
     */
    private void verifySignature(String rawBody, String signature) {
        if (webhookSecret == null || webhookSecret.isBlank()) {
            log.warn("app.orange.webhook-secret is not set — accepting the payment webhook UNVERIFIED. "
                     + "Set it outside local development.");
            return;
        }
        if (signature == null || signature.isBlank())
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Missing webhook signature");

        String expected = hmacSha256Hex(rawBody, webhookSecret);
        byte[] a = expected.getBytes(StandardCharsets.UTF_8);
        byte[] b = signature.trim().toLowerCase().getBytes(StandardCharsets.UTF_8);
        if (!MessageDigest.isEqual(a, b))       // constant-time compare
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Bad webhook signature");
    }

    static String hmacSha256Hex(String payload, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("Cannot compute webhook HMAC", e);
        }
    }
}
