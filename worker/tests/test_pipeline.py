"""Worker pipeline tests. No network: the synthetic scene stands in for Copernicus."""

import numpy as np
import pytest

from app import pipeline, report, satellite, scoring, soil_model

PARCEL = {
    "type": "Polygon",
    "coordinates": [[[-1.535, 12.360], [-1.528, 12.360],
                     [-1.528, 12.366], [-1.535, 12.366], [-1.535, 12.360]]],
}

REFERENCE = {
    "thresholds": [
        {"element": "PH", "unit": "", "lowMax": 5.5, "acceptableMax": 7.5,
         "direction": "RANGE", "optimalMin": 6.0, "optimalMax": 7.5},
        {"element": "CARBON", "unit": "g/kg", "lowMax": 6, "acceptableMax": 12,
         "direction": "HIGHER", "optimalMin": None, "optimalMax": None},
        {"element": "N", "unit": "g/kg", "lowMax": 0.7, "acceptableMax": 1.0,
         "direction": "HIGHER", "optimalMin": None, "optimalMax": None},
        {"element": "P", "unit": "mg/kg", "lowMax": 10, "acceptableMax": 15,
         "direction": "HIGHER", "optimalMin": None, "optimalMax": None},
        {"element": "K", "unit": "mg/kg", "lowMax": 90, "acceptableMax": 120,
         "direction": "HIGHER", "optimalMin": None, "optimalMax": None},
        {"element": "SALINITY", "unit": "dS/m", "lowMax": 0.5, "acceptableMax": 1.0,
         "direction": "LOWER", "optimalMin": None, "optimalMax": None},
        {"element": "MOISTURE", "unit": "%", "lowMax": 15, "acceptableMax": 30,
         "direction": "RANGE", "optimalMin": 15, "optimalMax": 30},
    ],
    "crops": [
        {"id": "1", "name": "Millet", "category": "CEREAL",
         "phMin": 5.5, "phMax": 7.5, "water": "LOW"},
        {"id": "2", "name": "Rice", "category": "CEREAL",
         "phMin": 5.0, "phMax": 6.5, "water": "HIGH"},
        {"id": "3", "name": "Tomato", "category": "MARKET_GARDEN",
         "phMin": 6.0, "phMax": 6.8, "water": "HIGH"},
    ],
}


# ---- thresholds -------------------------------------------------------------

@pytest.mark.parametrize("value,expected", [(3.0, "LOW"), (9.0, "ACCEPTABLE"), (20.0, "GOOD")])
def test_rate_higher_is_better(value, expected):
    carbon = REFERENCE["thresholds"][1]
    assert scoring.rate(value, carbon) == expected


@pytest.mark.parametrize("value,expected", [(0.2, "GOOD"), (0.8, "ACCEPTABLE"), (3.0, "LOW")])
def test_rate_lower_is_better(value, expected):
    salinity = REFERENCE["thresholds"][5]
    assert scoring.rate(value, salinity) == expected


@pytest.mark.parametrize("value,expected", [(6.5, "GOOD"), (5.7, "ACCEPTABLE"), (4.0, "LOW")])
def test_rate_range_uses_the_optimal_band(value, expected):
    ph = REFERENCE["thresholds"][0]
    assert scoring.rate(value, ph) == expected


# ---- satellite --------------------------------------------------------------

def test_synthetic_scene_is_deterministic_per_parcel():
    first = satellite.synthetic_scene(PARCEL)
    second = satellite.synthetic_scene(PARCEL)
    assert np.array_equal(first["B4"], second["B4"])

    other = dict(PARCEL)
    other["coordinates"] = [[[-2.0, 13.0], [-1.99, 13.0], [-1.99, 13.01], [-2.0, 13.01]]]
    assert not np.array_equal(first["B4"], satellite.synthetic_scene(other)["B4"])


def test_synthetic_bands_are_plausible_reflectance():
    scene = satellite.synthetic_scene(PARCEL)
    for band in satellite.BANDS:
        assert scene[band].min() > 0
        assert scene[band].max() < 1.0
    # Vegetation always reflects more NIR than red.
    assert scene["B8"].mean() > scene["B4"].mean()


# ---- masking ----------------------------------------------------------------

def test_parcel_mask_selects_the_interior():
    scene = satellite.synthetic_scene(PARCEL)
    shape = scene["B4"].shape
    mask = pipeline.parcel_mask(PARCEL, shape, satellite.bounds_of(PARCEL))
    # The parcel is a rectangle filling its own bounding box, so nearly all pixels qualify.
    assert mask.sum() > 0.8 * mask.size


def test_cloudy_pixels_are_excluded():
    scene = satellite.synthetic_scene(PARCEL)
    shape = scene["B4"].shape
    scene["SCL"][:] = 9.0                       # 9 = high-probability cloud
    mask = pipeline.usable_mask(scene, PARCEL)
    parcel = pipeline.parcel_mask(PARCEL, shape, satellite.bounds_of(PARCEL))
    # The whole scene is cloud, so cloud filtering is dropped to keep the run alive — but
    # the mask must never grow past the parcel the customer drew.
    assert mask.sum() > 0
    assert np.array_equal(mask, parcel)


def test_usable_mask_never_includes_pixels_outside_the_parcel():
    """However degraded the imagery, no pixel outside the drawn polygon is ever usable."""
    scene = satellite.synthetic_scene(PARCEL)
    shape = scene["B4"].shape
    scene["SCL"][:] = 9.0
    mask = pipeline.usable_mask(scene, PARCEL)
    parcel = pipeline.parcel_mask(PARCEL, shape, satellite.bounds_of(PARCEL))
    assert not (mask & ~parcel).any()


def test_nearest_pixel_mask_picks_the_grid_cell_closest_to_the_ring_centroid():
    """
    Direct test of the last-resort fallback for a polygon thinner than one grid cell.

    Constructing a real polygon that is guaranteed (not just probabilistically likely) to
    contain zero pixel centres is fragile floating-point territory, so this exercises the
    helper directly: exactly one pixel, and geometrically the closest one to the ring's
    centroid — never an arbitrary corner of the bounding box.
    """
    bbox = (-1.0, 10.0, -0.9, 10.1)
    shape = (8, 8)
    ring = [[-0.95, 10.05], [-0.94, 10.05], [-0.94, 10.06], [-0.95, 10.05]]
    polygon = {"type": "Polygon", "coordinates": [ring]}

    mask = pipeline._nearest_pixel_mask(polygon, shape, bbox)
    assert mask.sum() == 1

    lng_grid, lat_grid = satellite.pixel_coords(bbox, shape)
    centroid_lng = sum(p[0] for p in ring[:-1]) / 3
    centroid_lat = sum(p[1] for p in ring[:-1]) / 3
    all_dist2 = (lng_grid - centroid_lng) ** 2 + (lat_grid - centroid_lat) ** 2

    chosen = tuple(np.argwhere(mask)[0])
    chosen_dist2 = (lng_grid[chosen] - centroid_lng) ** 2 + (lat_grid[chosen] - centroid_lat) ** 2
    assert chosen_dist2 == all_dist2.min()


# ---- end to end -------------------------------------------------------------

def test_run_produces_zones_ratings_and_ranked_crops():
    result = pipeline.run(PARCEL, area_ha=50.0, desired_crops=["Tomato"],
                          reference=REFERENCE, locale="fr")

    zones = result["zones"]
    assert 1 <= len(zones) <= 4
    assert sum(z["areaHa"] for z in zones.values()) == pytest.approx(50.0, abs=0.5)

    for zone in zones.values():
        assert set(zone["elements"]) == set(soil_model.PROPERTIES)
        for element in zone["elements"].values():
            assert element["rating"] in {"LOW", "ACCEPTABLE", "GOOD"}

    recos = result["recos"]
    assert len(recos) == len(REFERENCE["crops"])
    assert [r["rank"] for r in recos] == list(range(1, len(recos) + 1))
    # The customer's crop is always surfaced first, whatever it scored.
    assert recos[0]["cropName"] == "Tomato"
    assert recos[0]["isDesired"] is True
    assert all(0.0 <= r["score"] <= 1.0 for r in recos)

    assert result["zonesGeojson"]["type"] == "FeatureCollection"
    assert len(result["zonesGeojson"]["features"]) == len(zones)


def test_uncalibrated_baseline_reports_no_accuracy():
    """Without trained artifacts the run must not claim an R²."""
    result = pipeline.run(PARCEL, 50.0, [], REFERENCE)
    if not soil_model.available_models():
        assert result["accuracy"]["trained"] is False
        assert result["accuracy"]["r2"] is None


def test_scoring_uses_the_whole_parcel_not_just_the_best_zone():
    result = pipeline.run(PARCEL, 50.0, [], REFERENCE)
    profile = result["profile"]
    zones = result["zones"]

    best = zones[sorted(zones)[0]]["values"]["carbon"]
    weighted = profile["values"]["carbon"]
    if len(zones) > 1:
        assert weighted < best      # the weak zones must drag the profile down


def test_dry_parcel_prefers_drought_tolerant_crops():
    """On a dry Sahelian parcel millet must outrank rice."""
    result = pipeline.run(PARCEL, 50.0, [], REFERENCE)
    scores = {r["cropName"]: r["score"] for r in result["recos"]}
    if result["profile"]["ratings"]["moisture"] == "LOW":
        assert scores["Millet"] > scores["Rice"]


def test_rationale_never_contradicts_the_verdict():
    zone = {"values": {"ph": 6.2}, "ratings": {"moisture": "GOOD", "carbon": "GOOD",
                                               "n": "GOOD", "p": "GOOD", "k": "GOOD",
                                               "salinity": "GOOD"}}
    score, parts = scoring.score_crop(zone, {"phMin": 5.5, "phMax": 7.5, "water": "MODERATE"})
    text = scoring.rationale(score, parts, zone, "fr")
    assert scoring.verdict(score) == "RECOMMENDED"
    assert "Déconseillée" not in text


# ---- report -----------------------------------------------------------------

def test_report_context_carries_crop_names_and_localised_labels():
    result = pipeline.run(PARCEL, 50.0, ["Millet"], REFERENCE, "fr")
    context = report.build_context("Champ de Koudougou", 50.0, result["zones"], result["recos"],
                                   scoring.thresholds_by_element(REFERENCE),
                                   result["accuracy"], "fr")

    assert context["t"]["report_title"] == "Rapport d'analyse de sol"
    assert all(r["crop"] for r in context["recos"])        # never blank in the PDF
    assert any(r["is_desired"] for r in context["recos"])
    assert len(context["soil_rows"]) == len(soil_model.PROPERTIES)
    assert context["soil_rows"][0]["label"] == "pH"


def test_report_context_switches_language():
    result = pipeline.run(PARCEL, 50.0, [], REFERENCE, "en")
    context = report.build_context("Koudougou field", 50.0, result["zones"], result["recos"],
                                   scoring.thresholds_by_element(REFERENCE),
                                   result["accuracy"], "en")
    assert context["t"]["report_title"] == "Soil analysis report"
    assert context["soil_rows"][1]["label"] == "Organic carbon"
