package com.holdyngs.agrootechhss;

import com.holdyngs.agrootechhss.payment.OrangeMoneyPaymentGateway;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.assertThatCode;

/**
 * Switching to the real gateway must fail at boot when its credentials are missing —
 * discovering that on a customer's first payment attempt would be far worse.
 */
class OrangeMoneyGatewayConfigTest {

    private static final String BASE = "https://sandbox.aggregator.test";

    @Test
    void refusesToStartWithoutABaseUrl() {
        assertThatThrownBy(() -> gateway("", "merchant", "key"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("ORANGE_MONEY_BASE_URL");
    }

    @Test
    void refusesToStartWithoutAMerchantId() {
        assertThatThrownBy(() -> gateway(BASE, "  ", "key"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("ORANGE_MONEY_MERCHANT_ID");
    }

    @Test
    void refusesToStartWithoutAnApiKey() {
        assertThatThrownBy(() -> gateway(BASE, "merchant", ""))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("ORANGE_MONEY_API_KEY");
    }

    @Test
    void startsWhenFullyConfigured() {
        assertThatCode(() -> gateway(BASE, "merchant", "key")).doesNotThrowAnyException();
    }

    private OrangeMoneyPaymentGateway gateway(String baseUrl, String merchantId, String apiKey) {
        return new OrangeMoneyPaymentGateway(RestClient.builder(), baseUrl, merchantId, apiKey,
                "https://api.holdyngsagrootechhss.com");
    }
}
