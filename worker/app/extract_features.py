"""Turn lab-measured soil samples into the training CSV app.train expects.

Usage (from worker/, with COPERNICUS_CLIENT_ID / COPERNICUS_CLIENT_SECRET set):
    python -m app.extract_features data/lab_samples.csv data/soil_samples.csv

Input columns:  sample_id,lat,lon,date,ph,carbon,n,p,k,salinity,moisture
Output columns: sample_id,lat,lon,date,ndvi,savi,bsi,ndwi,clay,iron,salinity_index,
                ph,carbon,n,p,k,salinity,moisture
"""
import csv
import sys

import numpy as np

from . import indices, pipeline, satellite
from .soil_model import FEATURE_ORDER, PROPERTIES


def square_around(lat: float, lon: float, half_side_m: float = 25.0) -> dict:
    """A small square parcel centred on the sample point (50 m x 50 m by default)."""
    dlat = half_side_m / 111_132.0
    dlon = half_side_m / (111_320.0 * np.cos(np.radians(lat)))
    ring = [[lon - dlon, lat - dlat], [lon + dlon, lat - dlat],
            [lon + dlon, lat + dlat], [lon - dlon, lat + dlat], [lon - dlon, lat - dlat]]
    return {"type": "Polygon", "coordinates": [ring]}


def features_at(lat: float, lon: float) -> dict:
    polygon = square_around(lat, lon)
    # Call Copernicus directly: satellite.fetch() would silently return the SYNTHETIC
    # scene in MOCK_MODE, and a model trained on synthetic features is worthless.
    scene = satellite.fetch_copernicus(polygon)
    mask = pipeline.usable_mask(scene, polygon)          # inside the square, cloud-free
    feats = indices.feature_stack(scene)
    return {name: round(float(np.nanmean(feats[name][mask])), 5) for name in FEATURE_ORDER}


def main(src: str, dst: str) -> None:
    with open(src, newline="") as f:
        samples = list(csv.DictReader(f))

    rows = []
    for i, s in enumerate(samples, 1):
        try:
            feats = features_at(float(s["lat"]), float(s["lon"]))
        except Exception as e:                            # one bad point must not stop the batch
            print(f"[{i}/{len(samples)}] {s['sample_id']}: skipped ({e})")
            continue
        row = {"sample_id": s["sample_id"], "lat": s["lat"], "lon": s["lon"], "date": s["date"]}
        row.update(feats)
        for prop in PROPERTIES:
            row[prop] = s.get(prop, "")
        rows.append(row)
        print(f"[{i}/{len(samples)}] {s['sample_id']}: ok")

    with open(dst, "w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)
    print(f"\nWrote {len(rows)} rows to {dst}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
