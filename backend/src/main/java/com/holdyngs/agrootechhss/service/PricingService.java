package com.holdyngs.agrootechhss.service;

import com.holdyngs.agrootechhss.domain.AnalysisPrice;
import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.repo.AnalysisPriceRepository;
import com.holdyngs.agrootechhss.repo.UserRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
public class PricingService {
    private final AnalysisPriceRepository prices;
    private final UserRepository users;

    public PricingService(AnalysisPriceRepository prices, UserRepository users) {
        this.prices = prices; this.users = users;
    }

    /** Current price = latest effectiveFrom. */
    public PriceView current() {
        return prices.findFirstByOrderByEffectiveFromDesc().map(this::toView)
                .orElse(new PriceView(0, "XOF", null, null, null));
    }

    /** History (immutable): newest first. */
    public PageResponse<PriceView> history(Pageable pageable) {
        return PageResponse.of(prices.findAll(pageable), this::toView);
    }

    /** Setting a new price ALWAYS inserts a new row (never update/delete) to keep the audit trail. */
    public PriceView setPrice(UUID adminId, SetPriceRequest req) {
        AnalysisPrice p = new AnalysisPrice();
        p.setAmountFcfa(req.amountFcfa());
        p.setNote(req.note());
        p.setSetByUserId(adminId);
        return toView(prices.save(p));
    }

    private PriceView toView(AnalysisPrice p) {
        String setBy = users.findById(p.getSetByUserId()).map(u -> u.getEmail()).orElse("—");
        return new PriceView(p.getAmountFcfa(), p.getCurrency(), p.getNote(), setBy,
                p.getEffectiveFrom().toString());
    }
}
