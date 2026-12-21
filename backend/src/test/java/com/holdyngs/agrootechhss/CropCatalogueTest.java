package com.holdyngs.agrootechhss;

import com.holdyngs.agrootechhss.dto.Dtos.*;
import org.junit.jupiter.api.Test;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.*;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** The crop catalogue's agronomic needs are typed columns (V6), not a JSON blob. */
class CropCatalogueTest extends AbstractIntegrationTest {

    @Test
    void seededCrops_wereBackfilledFromTheirJson() {
        CropView cabbage = crops().stream().filter(c -> c.name().equals("Cabbage")).findFirst().orElseThrow();

        assertThat(cabbage.phMin()).isEqualTo(6.0);
        assertThat(cabbage.phMax()).isEqualTo(7.5);
        assertThat(cabbage.water()).isEqualTo("HIGH");
        assertThat(cabbage.tempMinC()).isEqualTo(15.0);
        assertThat(cabbage.tempMaxC()).isEqualTo(25.0);
    }

    @Test
    void createAndUpdate_roundTripEveryField() {
        String name = "Okra-" + UUID.randomUUID().toString().substring(0, 6);
        CropView created = rest.exchange("/api/admin/crops", HttpMethod.POST,
                new HttpEntity<>(new CropUpsert(name, "MARKET_GARDEN", 6.0, 6.8, "MODERATE", null, null),
                        admin()), CropView.class).getBody();

        assertThat(created).isNotNull();
        assertThat(created.water()).isEqualTo("MODERATE");
        assertThat(created.tempMinC()).isNull();       // temperatures are optional

        CropView updated = rest.exchange("/api/admin/crops/" + created.id(), HttpMethod.PUT,
                new HttpEntity<>(new CropUpsert(name, "MARKET_GARDEN", 5.8, 7.0, "HIGH", 20.0, 35.0),
                        admin()), CropView.class).getBody();

        assertThat(updated.phMin()).isEqualTo(5.8);
        assertThat(updated.phMax()).isEqualTo(7.0);
        assertThat(updated.water()).isEqualTo("HIGH");
        assertThat(updated.tempMinC()).isEqualTo(20.0);
        assertThat(updated.tempMaxC()).isEqualTo(35.0);
    }

    @Test
    void invertedPhRange_isRejected() {
        assertThat(post(new CropUpsert("Bad-ph", "CEREAL", 7.5, 6.0, "LOW", null, null)))
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void invertedTemperatureRange_isRejected() {
        assertThat(post(new CropUpsert("Bad-temp", "CEREAL", 6.0, 7.0, "LOW", 35.0, 20.0)))
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void unknownWaterNeed_isRejected() {
        assertThat(post(new CropUpsert("Bad-water", "CEREAL", 6.0, 7.0, "SOAKING", null, null)))
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void phOutsideTheScale_isRejected() {
        assertThat(post(new CropUpsert("Bad-scale", "CEREAL", 6.0, 15.0, "LOW", null, null)))
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    // ── helpers ──────────────────────────────────────────────────────────────────

    private HttpStatusCode post(CropUpsert body) {
        return rest.exchange("/api/admin/crops", HttpMethod.POST,
                new HttpEntity<>(body, admin()), String.class).getStatusCode();
    }

    private List<CropView> crops() {
        return rest.exchange("/api/admin/crops?size=100", HttpMethod.GET, new HttpEntity<>(admin()),
                new ParameterizedTypeReference<PageResponse<CropView>>() {}).getBody().items();
    }

    private HttpHeaders admin() {
        AuthResponse auth = rest.postForEntity("/api/auth/login",
                new LoginRequest("admin@holdyngsagrootechhss.com", "admin1234"), AuthResponse.class).getBody();
        HttpHeaders h = new HttpHeaders();
        h.add(HttpHeaders.AUTHORIZATION, "Bearer " + auth.accessToken());
        h.setContentType(MediaType.APPLICATION_JSON);
        return h;
    }
}
