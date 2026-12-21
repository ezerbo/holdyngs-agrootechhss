package com.holdyngs.agrootechhss.payment;

import com.holdyngs.agrootechhss.domain.Payment;
import com.holdyngs.agrootechhss.domain.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.web.util.UriComponentsBuilder;

import java.util.UUID;

/**
 * Development gateway: no money moves and no external call is made.
 *
 * It hands back a URL to the app's own {@code /pay/mock} screen, where the developer can
 * confirm or fail the payment. That screen posts the same webhook the real aggregator
 * would, so the rest of the flow — PAID, job enqueued, worker, report — is exercised for
 * real. This is the default so a fresh clone works end to end with no credentials.
 */
@Component
@ConditionalOnProperty(name = "app.payment.gateway", havingValue = "mock", matchIfMissing = true)
public class MockPaymentGateway implements PaymentGateway {
    private static final Logger log = LoggerFactory.getLogger(MockPaymentGateway.class);

    private final String frontendBaseUrl;

    public MockPaymentGateway(@Value("${app.frontend-base-url}") String frontendBaseUrl) {
        this.frontendBaseUrl = frontendBaseUrl;
        log.warn("Payments run through the MOCK gateway — no real Orange Money call is made. "
                 + "Set app.payment.gateway=orange (PAYMENT_GATEWAY=orange) in deployed environments.");
    }

    @Override
    public Session start(Payment payment, User customer, String returnUrl) {
        String reference = "OM-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String locale = "en".equals(customer.getPreferredLocale()) ? "en" : "fr";

        String url = UriComponentsBuilder.fromUriString(frontendBaseUrl)
                .pathSegment(locale, "pay", "mock")
                .queryParam("ref", reference)
                .queryParam("analysis", payment.getAnalysisId())
                .queryParam("amount", payment.getAmountFcfa())
                .build().toUriString();

        log.info("Mock checkout for analysis {} ({} FCFA) -> {}",
                 payment.getAnalysisId(), payment.getAmountFcfa(), url);
        return new Session(url, reference);
    }

    @Override
    public String name() {
        return "MOCK";
    }
}
