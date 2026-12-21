package com.holdyngs.agrootechhss;

import com.holdyngs.agrootechhss.domain.CropReco;
import com.holdyngs.agrootechhss.domain.Enums;
import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.repo.CropRecoRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Threshold validation, crop deletion, the public crop catalogue and the profile locale. */
class ReferenceRulesTest extends AbstractIntegrationTest {

    @Autowired
    CropRecoRepository recos;

    @Test
    void higherThreshold_needsLowBelowAcceptable() {
        ThresholdView carbon = threshold("CARBON");
        assertThat(put(carbon, new ThresholdUpdate(12.0, 6.0, "HIGHER", null, null)))
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void rangeThreshold_needsOrderedOptimumBounds() {
        ThresholdView ph = threshold("PH");
        assertThat(put(ph, new ThresholdUpdate(5.5, 7.5, "RANGE", null, 7.0)))
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(put(ph, new ThresholdUpdate(5.5, 7.5, "RANGE", 7.2, 6.0)))
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(put(ph, new ThresholdUpdate(5.5, 7.5, "RANGE", 5.0, 7.0)))
                .isEqualTo(HttpStatus.BAD_REQUEST);
        // The seeded values are valid and round-trip unchanged.
        assertThat(put(ph, new ThresholdUpdate(ph.lowMax(), ph.acceptableMax(), ph.direction(),
                ph.optimalMin(), ph.optimalMax()))).isEqualTo(HttpStatus.OK);
    }

    @Test
    void unknownDirection_is400Not500() {
        ThresholdView n = threshold("N");
        assertThat(put(n, new ThresholdUpdate(0.7, 1.0, "SIDEWAYS", null, null)))
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void anUnusedCropCanBeDeleted_aUsedOneIs409() {
        CropView unused = createCrop();
        assertThat(rest.exchange("/api/admin/crops/" + unused.id(), HttpMethod.DELETE,
                new HttpEntity<>(admin()), String.class).getStatusCode()).isEqualTo(HttpStatus.OK);

        CropView used = createCrop();
        CropReco reco = new CropReco();
        reco.setAnalysisId(someAnalysisId());
        reco.setCropId(UUID.fromString(used.id()));
        reco.setSuitabilityScore(BigDecimal.valueOf(0.5));
        reco.setVerdict(Enums.CropVerdict.RECOMMENDED);
        reco.setRank(1);
        recos.save(reco);

        assertThat(rest.exchange("/api/admin/crops/" + used.id(), HttpMethod.DELETE,
                new HttpEntity<>(admin()), String.class).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
    }

    @Test
    void cropCatalogue_isPublic() {
        ResponseEntity<List<CropView>> resp = rest.exchange("/api/crops", HttpMethod.GET, null,
                new ParameterizedTypeReference<>() {});
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(resp.getBody()).extracting(CropView::name).contains("Maize", "Cowpea");
    }

    @Test
    void preferredLocale_canBeChanged_andIsWhitelisted() {
        HttpHeaders auth = customer();
        ResponseEntity<MeResponse> ok = rest.exchange("/api/auth/me", HttpMethod.PATCH,
                new HttpEntity<>(Map.of("preferredLocale", "en"), auth), MeResponse.class);
        assertThat(ok.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(ok.getBody().preferredLocale()).isEqualTo("en");
        assertThat(ok.getBody().name()).isEqualTo("Locale User");

        assertThat(rest.exchange("/api/auth/me", HttpMethod.PATCH,
                new HttpEntity<>(Map.of("preferredLocale", "de"), auth), String.class).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    // ── helpers ──────────────────────────────────────────────────────────────────

    private ThresholdView threshold(String element) {
        return rest.exchange("/api/admin/thresholds?size=100", HttpMethod.GET, new HttpEntity<>(admin()),
                        new ParameterizedTypeReference<PageResponse<ThresholdView>>() {})
                .getBody().items().stream().filter(t -> t.element().equals(element)).findFirst().orElseThrow();
    }

    private HttpStatusCode put(ThresholdView t, ThresholdUpdate body) {
        return rest.exchange("/api/admin/thresholds/" + t.id(), HttpMethod.PUT,
                new HttpEntity<>(body, admin()), String.class).getStatusCode();
    }

    private CropView createCrop() {
        String name = "Del-" + UUID.randomUUID().toString().substring(0, 6);
        return rest.exchange("/api/admin/crops", HttpMethod.POST,
                new HttpEntity<>(new CropUpsert(name, "CEREAL", 6.0, 7.0, "LOW", null, null), admin()),
                CropView.class).getBody();
    }

    private UUID someAnalysisId() {
        HttpHeaders auth = customer();
        FarmRequest farmReq = new FarmRequest("Champ", "MAP",
                List.of(new double[]{-1.53, 12.36}, new double[]{-1.52, 12.36},
                        new double[]{-1.52, 12.37}, new double[]{-1.53, 12.37}), 4.2);
        String farmId = rest.exchange("/api/farms", HttpMethod.POST,
                new HttpEntity<>(farmReq, auth), FarmView.class).getBody().id();
        return UUID.fromString(rest.exchange("/api/analyses", HttpMethod.POST,
                new HttpEntity<>(new CreateAnalysisRequest(farmId, List.of("Maize")), auth),
                AnalysisSummary.class).getBody().id());
    }

    private HttpHeaders customer() {
        String email = "ref-" + UUID.randomUUID().toString().substring(0, 8) + "@test.com";
        AuthResponse resp = rest.postForEntity("/api/auth/register",
                new RegisterRequest("Locale User", email, "password123", "+22670000070", "fr"),
                AuthResponse.class).getBody();
        markEmailVerified(email);
        return bearer(resp.accessToken());
    }

    private HttpHeaders admin() {
        AuthResponse auth = rest.postForEntity("/api/auth/login",
                new LoginRequest("admin@holdyngsagrootechhss.com", "admin1234"), AuthResponse.class).getBody();
        return bearer(auth.accessToken());
    }

    private static HttpHeaders bearer(String token) {
        HttpHeaders h = new HttpHeaders();
        h.add(HttpHeaders.AUTHORIZATION, "Bearer " + token);
        h.setContentType(MediaType.APPLICATION_JSON);
        return h;
    }
}
