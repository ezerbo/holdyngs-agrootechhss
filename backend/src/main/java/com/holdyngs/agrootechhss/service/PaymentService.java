package com.holdyngs.agrootechhss.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.holdyngs.agrootechhss.domain.*;
import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.payment.PaymentGateway;
import com.holdyngs.agrootechhss.repo.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.*;

@Service
public class PaymentService {
    private final AnalysisRepository analyses;
    private final PaymentRepository payments;
    private final AnalysisJobRepository jobs;
    private final PricingService pricing;
    private final AnalysisService analysisService;
    private final UserRepository users;
    private final FarmRepository farms;
    private final PaymentGateway gateway;
    private final String frontendBaseUrl;
    private final ObjectMapper json;

    public PaymentService(AnalysisRepository analyses, PaymentRepository payments, AnalysisJobRepository jobs,
                          PricingService pricing, AnalysisService analysisService,
                          UserRepository users, FarmRepository farms, PaymentGateway gateway,
                          @Value("${app.frontend-base-url}") String frontendBaseUrl, ObjectMapper json) {
        this.analyses = analyses; this.payments = payments; this.jobs = jobs;
        this.pricing = pricing; this.analysisService = analysisService;
        this.users = users; this.farms = farms; this.gateway = gateway;
        this.frontendBaseUrl = frontendBaseUrl; this.json = json;
    }

    /** Create an Orange Money payment session for an analysis (price snapshotted now). */
    @Transactional
    public PaySessionResponse createSession(UUID userId, UUID analysisId) {
        Analysis a = analyses.findById(analysisId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Analysis not found"));
        if (!a.getUserId().equals(userId))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not your analysis");

        // An analysis may only be launched from a confirmed address.
        User user = users.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        if (user.getEmailVerifiedAt() == null)
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Confirm your email address before launching an analysis");

        if (a.getStatus() != Enums.AnalysisStatus.AWAITING_PAYMENT)
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "This analysis has already been paid for");

        int amount = pricing.current().amountFcfa();      // snapshot the current list price
        Payment p = payments.findByAnalysisId(analysisId).orElseGet(Payment::new);
        p.setAnalysisId(analysisId);
        p.setUserId(userId);
        p.setAmountFcfa(amount);
        p.setStatus(Enums.PaymentStatus.PENDING);
        payments.save(p);

        // Whether this is the mock or the real Orange Money API is a matter of config.
        String returnUrl = frontendBaseUrl + "/"
                + ("en".equals(user.getPreferredLocale()) ? "en" : "fr")
                + "/analyses/" + analysisId;
        PaymentGateway.Session session = gateway.start(p, user, returnUrl);

        p.setOrangeTxnRef(session.providerRef());
        payments.save(p);

        return new PaySessionResponse(session.paymentUrl(), session.providerRef(), amount);
    }

    /** Orange Money webhook: idempotent; on PAID, enqueue the analysis job. */
    @Transactional
    public void handleWebhook(OrangeWebhook hook) {
        Payment p = payments.findByOrangeTxnRef(hook.orangeTxnRef())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown transaction"));
        if (p.getStatus() == Enums.PaymentStatus.PAID) return;    // idempotent

        if (!"PAID".equalsIgnoreCase(hook.status())) {
            p.setStatus(Enums.PaymentStatus.FAILED);
            payments.save(p);
            return;
        }
        p.setStatus(Enums.PaymentStatus.PAID);
        p.setPaidAt(OffsetDateTime.now());
        payments.save(p);

        Analysis a = analyses.findById(p.getAnalysisId()).orElseThrow();
        a.setStatus(Enums.AnalysisStatus.QUEUED);
        analyses.save(a);

        // enqueue a job carrying the farm polygon + desired crops + locale
        AnalysisJob job = new AnalysisJob();
        job.setAnalysisId(a.getId());
        job.setStatus(Enums.JobStatus.QUEUED);
        Map<String, Object> payload = new HashMap<>();
        payload.put("analysisId", a.getId().toString());
        payload.put("farm", safeTree(analysisService.farmGeoJson(a.getFarmId())));
        payload.put("desiredCrops", safeTree(a.getDesiredCropsJson()));
        farms.findById(a.getFarmId()).ifPresent(f -> {
            payload.put("farmName", f.getName());
            payload.put("areaHa", f.getAreaHa());
        });
        // The report is rendered in the language the customer signed up in.
        payload.put("locale", users.findById(a.getUserId())
                .map(User::getPreferredLocale).orElse("fr"));
        try { job.setPayloadJson(json.writeValueAsString(payload)); }
        catch (Exception e) { job.setPayloadJson("{}"); }
        jobs.save(job);
    }

    private Object safeTree(String s) {
        try { return s == null ? null : json.readTree(s); } catch (Exception e) { return s; }
    }
}
