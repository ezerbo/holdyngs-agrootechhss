package com.holdyngs.agrootechhss.service;

import com.holdyngs.agrootechhss.config.GeoUtil;
import com.holdyngs.agrootechhss.domain.Enums;
import com.holdyngs.agrootechhss.domain.Farm;
import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.repo.FarmRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.UUID;

@Service
public class FarmService {
    private final FarmRepository farms;
    public FarmService(FarmRepository farms) { this.farms = farms; }

    @Transactional
    public FarmView create(UUID userId, FarmRequest req) {
        if (req.ring().size() < 3)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "A parcel needs at least 3 boundary points");

        Farm f = new Farm();
        f.setUserId(userId);
        f.setName(req.name());
        f.setGeometry(GeoUtil.polygon(req.ring()));
        f.setAreaHa(BigDecimal.valueOf(req.areaHa()));
        f.setSource(Enums.FarmSource.valueOf(req.source()));
        farms.saveAndFlush(f);

        // The client's area is only a drawing/walking estimate; PostGIS is authoritative.
        Double measured = farms.geodesicAreaHa(f.getId());
        if (measured != null && measured > 0) {
            f.setAreaHa(BigDecimal.valueOf(measured).setScale(2, RoundingMode.HALF_UP));
            farms.save(f);
        }
        return toView(f);
    }

    public PageResponse<FarmView> mine(UUID userId, Pageable pageable) {
        return PageResponse.of(farms.findByUserId(userId, pageable), FarmService::toView);
    }

    private static FarmView toView(Farm f) {
        return new FarmView(f.getId().toString(), f.getName(), f.getAreaHa().doubleValue(),
                f.getSource().name());
    }
}
