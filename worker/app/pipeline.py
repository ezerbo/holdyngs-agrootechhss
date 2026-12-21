"""The analysis pipeline, from parcel polygon to the payload the API stores.

Steps: fetch imagery -> mask cloud and clip to the parcel -> spectral features ->
per-pixel soil prediction -> management zones -> per-zone ratings -> crop scores.
"""
from __future__ import annotations

import logging

import numpy as np
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler

from . import indices, satellite, scoring, soil_model

log = logging.getLogger(__name__)

# Sentinel-2 scene classification values that are unusable for soil work.
SCL_REJECT = {0, 1, 3, 8, 9, 10, 11}   # no data, saturated, shadow, clouds, cirrus, snow

ZONE_LABELS = ["A", "B", "C", "D"]
MIN_PIXELS_PER_ZONE = 12


# ---- Step 3: pre-process -----------------------------------------------------

def parcel_mask(polygon_geojson: dict, shape: tuple[int, int],
                bbox: tuple[float, float, float, float]) -> np.ndarray:
    """True inside the parcel. Ray casting keeps this dependency-free."""
    lng_grid, lat_grid = satellite.pixel_coords(bbox, shape)
    ring = polygon_geojson["coordinates"][0]
    x, y = lng_grid.ravel(), lat_grid.ravel()
    inside = np.zeros(x.shape, dtype=bool)

    for i in range(len(ring) - 1):
        x1, y1 = ring[i]
        x2, y2 = ring[i + 1]
        straddles = (y1 > y) != (y2 > y)
        with np.errstate(divide="ignore", invalid="ignore"):
            crossing_x = (x2 - x1) * (y - y1) / (y2 - y1) + x1
        inside ^= straddles & (x < crossing_x)
    return inside.reshape(shape)


def _nearest_pixel_mask(polygon_geojson: dict, shape: tuple[int, int],
                        bbox: tuple[float, float, float, float]) -> np.ndarray:
    """
    A single True pixel, the closest grid cell to the parcel's centroid.

    For a sliver polygon thin enough that no pixel centre falls inside it, this is the
    only way to stay geographically honest: better one point that is *of* the parcel than
    a mask that spills into the bounding box's corners, which are not.
    """
    lng_grid, lat_grid = satellite.pixel_coords(bbox, shape)
    ring = polygon_geojson["coordinates"][0][:-1]   # closed ring: drop the repeated point
    centroid_lng = sum(p[0] for p in ring) / len(ring)
    centroid_lat = sum(p[1] for p in ring) / len(ring)

    dist2 = (lng_grid - centroid_lng) ** 2 + (lat_grid - centroid_lat) ** 2
    flat_index = int(np.argmin(dist2))
    mask = np.zeros(shape, dtype=bool)
    mask.flat[flat_index] = True
    return mask


def usable_mask(scene: dict, polygon_geojson: dict) -> np.ndarray:
    """
    Pixels that are both inside the parcel and free of cloud/shadow.

    Every fallback below stays inside the polygon the customer drew. Relaxing the cloud
    filter can pull in a hazier reading; widening the mask to the bounding box cannot —
    that rectangle includes ground outside the parcel, and zones built from it would show
    up on the map outside the boundary the customer selected.
    """
    shape = scene["B4"].shape
    bbox = satellite.bounds_of(polygon_geojson)
    parcel = parcel_mask(polygon_geojson, shape, bbox)

    scl = scene.get("SCL")
    clear = (~np.isin(np.rint(scl).astype(int), list(SCL_REJECT))
             if scl is not None else np.ones(shape, dtype=bool))

    mask = parcel & clear
    if mask.sum() >= MIN_PIXELS_PER_ZONE:
        return mask

    if parcel.sum() > 0:
        # Not enough cloud-free coverage: keep every in-parcel pixel regardless of cloud
        # rather than lose the shape of the field the customer actually drew.
        log.warning("Only %d cloud-free in-parcel pixels — using all %d in-parcel pixels "
                    "regardless of cloud cover.", int(mask.sum()), int(parcel.sum()))
        return parcel

    # The polygon is thinner than the grid: no pixel centre lands inside it at all.
    log.warning("Parcel is smaller than one grid cell — using its nearest single pixel.")
    return _nearest_pixel_mask(polygon_geojson, shape, bbox)


# ---- Step 4: features --------------------------------------------------------

def compute_features(scene: dict) -> dict[str, np.ndarray]:
    return indices.feature_stack(scene)


# ---- Step 7: management zones ------------------------------------------------

def zones(features: dict[str, np.ndarray], soil: dict[str, np.ndarray],
          mask: np.ndarray) -> tuple[np.ndarray, int]:
    """
    Cluster the parcel into management zones.

    KMeans over the standardised soil properties (not the raw spectra) so the zones mean
    something agronomically. The zone count follows parcel size: a small plot gets one or
    two zones, a large heterogeneous one up to four.
    """
    stack = np.column_stack([soil[p][mask] for p in soil])
    usable = len(stack)
    k = int(np.clip(usable // (MIN_PIXELS_PER_ZONE * 4), 1, len(ZONE_LABELS)))
    if k <= 1:
        labels = np.zeros(usable, dtype=int)
    else:
        scaled = StandardScaler().fit_transform(stack)
        labels = KMeans(n_clusters=k, n_init=10, random_state=42).fit_predict(scaled)

        # Order zones by fertility so "zone A" is always the best part of the field.
        carbon = soil["carbon"][mask]
        order = np.argsort([-carbon[labels == c].mean() for c in range(k)])
        remap = {old: new for new, old in enumerate(order)}
        labels = np.vectorize(remap.get)(labels)

    full = np.full(mask.shape, -1, dtype=int)
    full[mask] = labels
    return full, k


# ---- Step 6: per-zone values and ratings -------------------------------------

def summarise_zones(soil: dict[str, np.ndarray], zone_labels: np.ndarray, k: int,
                    thresholds: dict[str, dict], area_ha: float) -> dict:
    """{'zoneA': {'areaHa': .., 'values': {..}, 'ratings': {..}, 'elements': {..}}}."""
    total_pixels = int((zone_labels >= 0).sum())
    summary = {}

    for index in range(k):
        selection = zone_labels == index
        pixels = int(selection.sum())
        if pixels == 0:
            continue

        values, ratings, elements = {}, {}, {}
        for prop, unit in soil_model.PROPERTIES.items():
            value = float(np.nanmean(soil[prop][selection]))
            value = round(value, 2)
            threshold = thresholds.get(prop)
            rating = scoring.rate(value, threshold) if threshold else "ACCEPTABLE"
            values[prop] = value
            ratings[prop] = rating
            elements[prop] = {"value": value,
                              "unit": threshold["unit"] if threshold else unit,
                              "rating": rating}

        summary[f"zone{ZONE_LABELS[index]}"] = {
            "areaHa": round(area_ha * pixels / max(total_pixels, 1), 2),
            "values": values,
            "ratings": ratings,
            "elements": elements,
        }
    return summary


def parcel_profile(zone_summary: dict, thresholds: dict[str, dict]) -> dict:
    """
    Area-weighted profile of the whole parcel, used as the reference for crop scoring.

    Scoring against the best zone alone would recommend a crop on the strength of a few
    good hectares while most of the field is poor. The farmer plants the whole parcel,
    so the weighted profile is what the recommendation must reflect.
    """
    total = sum(z["areaHa"] for z in zone_summary.values()) or 1.0
    values, ratings = {}, {}
    for prop in soil_model.PROPERTIES:
        weighted = sum(z["values"][prop] * z["areaHa"] for z in zone_summary.values()) / total
        value = round(weighted, 2)
        values[prop] = value
        threshold = thresholds.get(prop)
        ratings[prop] = scoring.rate(value, threshold) if threshold else "ACCEPTABLE"
    return {"values": values, "ratings": ratings}


# ---- Zone geometry for the map ----------------------------------------------

def zones_geojson(zone_labels: np.ndarray, bbox, k: int) -> dict:
    """
    One MultiPoint feature per zone, on the analysis grid.

    Point-per-pixel keeps the payload honest about the raster's resolution; the UI draws
    them as a coloured grid over the parcel outline.
    """
    lng_grid, lat_grid = satellite.pixel_coords(bbox, zone_labels.shape)
    features = []
    for index in range(k):
        selection = zone_labels == index
        if not selection.any():
            continue
        coords = np.column_stack([lng_grid[selection], lat_grid[selection]])
        # Cap the point count so the stored GeoJSON stays small.
        if len(coords) > 2000:
            coords = coords[:: len(coords) // 2000 + 1]
        features.append({
            "type": "Feature",
            "properties": {"zone": ZONE_LABELS[index]},
            "geometry": {"type": "MultiPoint",
                         "coordinates": [[round(x, 6), round(y, 6)] for x, y in coords]},
        })
    return {"type": "FeatureCollection", "features": features}


# ---- Orchestration -----------------------------------------------------------

def run(polygon_geojson: dict, area_ha: float, desired_crops: list[str],
        reference: dict, locale: str = "fr") -> dict:
    """Runs every step and returns the result the API expects."""
    scene = satellite.fetch(polygon_geojson)
    mask = usable_mask(scene, polygon_geojson)

    features = compute_features(scene)
    soil, accuracy = soil_model.predict(features)

    zone_labels, k = zones(features, soil, mask)
    thresholds = scoring.thresholds_by_element(reference)
    zone_summary = summarise_zones(soil, zone_labels, k, thresholds, area_ha)

    profile = parcel_profile(zone_summary, thresholds)
    recos = scoring.score_catalogue(reference, profile, desired_crops, locale)

    return {
        "zones": zone_summary,
        "profile": profile,
        "zonesGeojson": zones_geojson(zone_labels, satellite.bounds_of(polygon_geojson), k),
        "recos": recos,
        "accuracy": accuracy,
    }
