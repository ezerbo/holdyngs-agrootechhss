package com.holdyngs.agrootechhss.payment;

import com.holdyngs.agrootechhss.domain.Payment;
import com.holdyngs.agrootechhss.domain.User;

/**
 * A mobile-money checkout provider.
 *
 * Which implementation is wired is decided by {@code app.payment.gateway}: {@code mock}
 * (the default, for local development and tests) or {@code orange} in deployed
 * environments. Nothing else in the codebase knows the difference.
 */
public interface PaymentGateway {

    /**
     * Opens a checkout session for a pending payment.
     *
     * @param payment  the PENDING payment row, with the amount already snapshotted
     * @param customer who is paying — the provider bills their phone number
     * @param returnUrl where the provider should send the customer once they are done
     */
    Session start(Payment payment, User customer, String returnUrl);

    /**
     * @param paymentUrl where to send the customer to authorise the payment
     * @param providerRef the provider's own transaction reference, stored on the payment
     *                    and echoed back by the webhook
     */
    record Session(String paymentUrl, String providerRef) {}

    /** Shown in logs and in the payment session response so dev/prod are distinguishable. */
    String name();
}
