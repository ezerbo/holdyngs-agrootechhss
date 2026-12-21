"""Step 2 — obtain a Sentinel-2 surface-reflectance stack for the parcel.

Production path: Copernicus Data Space Sentinel Hub Process API, authenticated with
the OAuth2 client_credentials grant (a Sentinel Hub client id + secret). Local path (MOCK_MODE): a deterministic synthetic scene derived from
the polygon itself, so every downstream step runs on real arrays without credentials.
"""
from __future__ import annotations

import hashlib
import logging
import threading
import time

import httpx
import numpy as np

from . import config

log = logging.getLogger(__name__)

BANDS = ["B2", "B3", "B4", "B8", "B11", "B12"]

# Sentinel Hub evalscript: surface reflectance for the bands the indices need,
# plus the scene classification layer used for cloud masking. Units are per band: SCL
# is a class code and only exists as DN ("REFLECTANCE" on it is a 400).
EVALSCRIPT = """
//VERSION=3
function setup() {
  return {
    input: [{
      bands: ["B02","B03","B04","B08","B11","B12","SCL"],
      units: ["REFLECTANCE","REFLECTANCE","REFLECTANCE","REFLECTANCE","REFLECTANCE","REFLECTANCE","DN"]
    }],
    output: { bands: 7, sampleType: "FLOAT32" }
  };
}
function evaluatePixel(s) {
  return [s.B02, s.B03, s.B04, s.B08, s.B11, s.B12, s.SCL];
}
"""


def bounds_of(polygon_geojson: dict) -> tuple[float, float, float, float]:
    ring = polygon_geojson["coordinates"][0]
    lngs = [p[0] for p in ring]
    lats = [p[1] for p in ring]
    return min(lngs), min(lats), max(lngs), max(lats)


def grid_shape(bbox: tuple[float, float, float, float]) -> tuple[int, int]:
    """Pixel grid for the bbox at the configured resolution, capped by MAX_GRID_SIDE."""
    min_lng, min_lat, max_lng, max_lat = bbox
    mid_lat = np.deg2rad((min_lat + max_lat) / 2)
    metres_per_deg_lat = 111_132.0
    metres_per_deg_lng = 111_320.0 * np.cos(mid_lat)

    height = (max_lat - min_lat) * metres_per_deg_lat / config.GRID_RESOLUTION_M
    width = (max_lng - min_lng) * metres_per_deg_lng / config.GRID_RESOLUTION_M
    h = int(np.clip(round(height), 8, config.MAX_GRID_SIDE))
    w = int(np.clip(round(width), 8, config.MAX_GRID_SIDE))
    return h, w


def pixel_coords(bbox: tuple[float, float, float, float],
                 shape: tuple[int, int]) -> tuple[np.ndarray, np.ndarray]:
    """Lon/lat of every pixel centre, as two (h, w) arrays."""
    min_lng, min_lat, max_lng, max_lat = bbox
    h, w = shape
    lats = np.linspace(max_lat, min_lat, h)      # north to south, like a raster
    lngs = np.linspace(min_lng, max_lng, w)
    lng_grid, lat_grid = np.meshgrid(lngs, lats)
    return lng_grid, lat_grid


def fetch(polygon_geojson: dict) -> dict:
    """Returns {band: (h, w) float array in 0-1 reflectance, 'SCL': classification}."""
    if config.MOCK_MODE or not has_credentials():
        if not config.MOCK_MODE:
            log.warning("COPERNICUS_CLIENT_ID / COPERNICUS_CLIENT_SECRET not set — "
                        "using a synthetic scene.")
        return synthetic_scene(polygon_geojson)
    return fetch_copernicus(polygon_geojson)


# ---------------------------------------------------------------- real fetch

def has_credentials() -> bool:
    return bool(config.COPERNICUS_CLIENT_ID and config.COPERNICUS_CLIENT_SECRET)


# Refresh this long before the token's stated expiry, so a request never starts with a
# token that lapses mid-flight.
_EXPIRY_MARGIN_S = 60
_token_lock = threading.Lock()
_token: dict = {"value": None, "expires_at": 0.0}


def _access_token(force_refresh: bool = False) -> str:
    """OAuth2 client_credentials token, cached until shortly before it expires."""
    with _token_lock:
        if not force_refresh and _token["value"] and time.monotonic() < _token["expires_at"]:
            return _token["value"]
        r = httpx.post(config.COPERNICUS_TOKEN_URL, timeout=30, data={
            "grant_type": "client_credentials",
            "client_id": config.COPERNICUS_CLIENT_ID,
            "client_secret": config.COPERNICUS_CLIENT_SECRET,
        })
        r.raise_for_status()
        body = r.json()
        lifetime = float(body.get("expires_in", 300))
        _token["value"] = body["access_token"]
        _token["expires_at"] = time.monotonic() + max(0.0, lifetime - _EXPIRY_MARGIN_S)
        return _token["value"]


def _process(body: dict) -> httpx.Response:
    """POST to the Process API; on a 401 (token revoked or expired early) refresh once."""
    def call(token: str) -> httpx.Response:
        return httpx.post(config.COPERNICUS_PROCESS_URL, timeout=180,
                          headers={"Authorization": f"Bearer {token}"}, json=body)

    r = call(_access_token())
    if r.status_code == 401:
        r = call(_access_token(force_refresh=True))
    if r.is_error:
        # Sentinel Hub explains a rejection (bad evalscript, no data, quota) in the body;
        # without it a 400 is undiagnosable from the worker log.
        raise httpx.HTTPStatusError(
            f"Copernicus Process API {r.status_code}: {r.text[:500]}",
            request=r.request, response=r)
    return r


def fetch_copernicus(polygon_geojson: dict) -> dict:
    """Least-cloudy recent acquisition over the parcel, as a TIFF-free float array."""
    bbox = bounds_of(polygon_geojson)
    h, w = grid_shape(bbox)
    body = {
        "input": {
            "bounds": {"bbox": list(bbox),
                       "properties": {"crs": "http://www.opengis.net/def/crs/EPSG/0/4326"}},
            "data": [{
                "type": "sentinel-2-l2a",
                "dataFilter": {"mosaickingOrder": "leastCC"},
            }],
        },
        "output": {"width": w, "height": h,
                   "responses": [{"identifier": "default", "format": {"type": "image/tiff"}}]},
        "evalscript": EVALSCRIPT,
    }
    r = _process(body)

    import rasterio                                  # imported lazily: heavy native deps
    from rasterio.io import MemoryFile
    with MemoryFile(r.content) as mem, mem.open() as src:
        stack = src.read().astype("float32")         # (7, h, w)
    scene = {band: stack[i] for i, band in enumerate(BANDS)}
    scene["SCL"] = stack[6]
    return scene


# ------------------------------------------------------------ synthetic scene

def synthetic_scene(polygon_geojson: dict) -> dict:
    """
    A reproducible stand-in for a real acquisition.

    The parcel's own geometry seeds the generator, so the same field always yields the
    same imagery (and therefore the same report), while different fields differ. Values
    sit in the reflectance ranges typical of Sahelian soils, with a smooth spatial
    gradient plus a distinct patch so zoning has something real to find.
    """
    bbox = bounds_of(polygon_geojson)
    h, w = grid_shape(bbox)
    seed = int(hashlib.sha256(str(polygon_geojson["coordinates"]).encode()).hexdigest()[:8], 16)
    rng = np.random.default_rng(seed)

    yy, xx = np.mgrid[0:h, 0:w] / max(h, w)
    gradient = 0.5 * xx + 0.5 * yy                        # slow fertility trend
    patch = np.exp(-(((xx - 0.7) ** 2 + (yy - 0.3) ** 2) / 0.02))   # a wetter hollow

    def band(base: float, spread: float, weight_grad: float, weight_patch: float):
        noise = rng.normal(0, 0.006, size=(h, w))
        arr = base + spread * (weight_grad * gradient + weight_patch * patch) + noise
        return np.clip(arr, 0.001, 1.0).astype("float32")

    scene = {
        "B2":  band(0.055, 0.030,  0.8, -0.3),    # blue
        "B3":  band(0.080, 0.040,  0.8, -0.3),    # green
        "B4":  band(0.115, 0.060,  1.0, -0.6),    # red: brighter on poor bare soil
        "B8":  band(0.230, 0.130, -0.5,  1.0),    # NIR: higher over the vigorous patch
        "B11": band(0.260, 0.090,  1.0, -0.9),    # SWIR1: drops where moisture is high
        "B12": band(0.180, 0.070,  1.0, -0.7),    # SWIR2
    }
    scene["SCL"] = np.full((h, w), 4.0, dtype="float32")   # 4 = vegetation, i.e. cloud-free
    return scene
