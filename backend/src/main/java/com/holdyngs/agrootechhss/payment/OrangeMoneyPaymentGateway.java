package com.holdyngs.agrootechhss.payment;

import com.holdyngs.agrootechhss.domain.Payment;
import com.holdyngs.agrootechhss.domain.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;
import java.util.UUID;

/**
 * Production gateway: the Orange Money Web Payment API, reached through the aggregator
 * configured in {@code ORANGE_MONEY_BASE_URL}.
 *
 * The aggregator answers with a hosted checkout URL and its own transaction reference;
 * settlement arrives asynchronously on {@code POST /api/webhooks/orange-money}, signed with
 * {@code ORANGE_MONEY_WEBHOOK_SECRET}. Nothing is marked PAID here — only the webhook does
 * that, so a customer who abandons the checkout never gets a free analysis.
 */
@Component
@ConditionalOnProperty(name = "app.payment.gateway", havingValue = "orange")
public class OrangeMoneyPaymentGateway implements PaymentGateway {
    private static final Logger log = LoggerFactory.getLogger(OrangeMoneyPaymentGateway.class);

    private final RestClient http;
    private final String merchantId;
    private final String callbackUrl;

    public OrangeMoneyPaymentGateway(RestClient.Builder builder,
                                     @Value("${app.orange.base-url:}") String baseUrl,
                                     @Value("${app.orange.merchant-id:}") String merchantId,
                                     @Value("${app.orange.api-key:}") String apiKey,
                                     @Value("${app.public-base-url}") String publicBaseUrl) {
        // Fail at startup rather than on a customer's first payment attempt.
        require(baseUrl, "ORANGE_MONEY_BASE_URL");
        require(merchantId, "ORANGE_MONEY_MERCHANT_ID");
        require(apiKey, "ORANGE_MONEY_API_KEY");

        this.merchantId = merchantId;
        this.callbackUrl = publicBaseUrl + "/api/webhooks/orange-money";
        this.http = builder
                .baseUrl(baseUrl)
                .defaultHeader("Authorization", "Bearer " + apiKey)
                .defaultHeader("Accept", MediaType.APPLICATION_JSON_VALUE)
                .build();
        log.info("Orange Money gateway enabled against {}", baseUrl);
    }

    private static void require(String value, String envName) {
        if (value == null || value.isBlank())
            throw new IllegalStateException(
                    "app.payment.gateway=orange requires " + envName + " to be set");
    }

    @Override
    public Session start(Payment payment, User customer, String returnUrl) {
        // Our own idempotency key: the aggregator echoes it back on the webhook.
        String orderId = "HA-" + payment.getAnalysisId().toString().substring(0, 8).toUpperCase()
                         + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();

        Map<String, Object> request = Map.of(
                "merchant_id", merchantId,
                "order_id", orderId,
                "amount", payment.getAmountFcfa(),
                "currency", "XOF",
                "customer_msisdn", customer.getPhone(),
                "description", "HAGROTECHHS - analyse de sol",
                "return_url", returnUrl,
                "cancel_url", returnUrl,
                "notif_url", callbackUrl);

        Map<String, Object> response;
        try {
            response = http.post()
                    .uri("/webpayment")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(request)
                    .retrieve()
                    .body(Map.class);
        } catch (Exception e) {
            log.error("Orange Money session for analysis {} failed: {}",
                      payment.getAnalysisId(), e.getMessage());
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "The payment provider is unavailable, please try again shortly");
        }

        String paymentUrl = firstString(response, "payment_url", "paymentUrl", "url");
        String providerRef = firstString(response, "pay_token", "transaction_id", "token");
        if (paymentUrl == null)
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "The payment provider returned no checkout URL");

        // Fall back to our own order id so the webhook can always be matched to a payment.
        return new Session(paymentUrl, providerRef != null ? providerRef : orderId);
    }

    private static String firstString(Map<String, Object> body, String... keys) {
        if (body == null) return null;
        for (String key : keys) {
            Object value = body.get(key);
            if (value instanceof String s && !s.isBlank()) return s;
        }
        return null;
    }

    @Override
    public String name() {
        return "ORANGE_MONEY";
    }
}
