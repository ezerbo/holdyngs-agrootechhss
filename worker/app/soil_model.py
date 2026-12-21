"""Step 5 — predict soil properties per pixel from the spectral feature stack.

Two paths, chosen at runtime:

* **Trained models** — if `worker/models/<property>.json` XGBoost boosters exist they are
  used, together with `models/metrics.json` (the held-out R²/RMSE recorded at training
  time). Train them with `python -m app.train` against a SoilGrids/AfSIS extract; see
  that module for the expected CSV columns.

* **Uncalibrated baseline** — with no artifacts present the worker falls back to published
  spectral relationships for Sahelian soils. These are *indicative only*: the pipeline
  reports `model_r2 = None` so the API, the report and the UI can say so plainly rather
  than dressing a heuristic up as a trained prediction.
"""
from __future__ import annotations

import json
import logging
from pathlib import Path

import numpy as np

log = logging.getLogger(__name__)

MODEL_DIR = Path(__file__).resolve().parent.parent / "models"

# Order matters: it is the feature order used at training time.
# The salinity *index* is named apart from the measured "salinity" property: a training
# CSV holds both, and a shared name would make the salinity model learn from its own label.
FEATURE_ORDER = ["ndvi", "savi", "bsi", "ndwi", "clay", "iron", "salinity_index"]

# The properties the report and the crop scoring need, with their units.
PROPERTIES = {
    "ph": "",
    "carbon": "g/kg",
    "n": "g/kg",
    "p": "mg/kg",
    "k": "mg/kg",
    "salinity": "dS/m",
    "moisture": "%",
}


def _feature_matrix(features: dict[str, np.ndarray]) -> np.ndarray:
    return np.column_stack([features[k].ravel() for k in FEATURE_ORDER])


def available_models() -> dict[str, Path]:
    if not MODEL_DIR.is_dir():
        return {}
    return {prop: MODEL_DIR / f"{prop}.json"
            for prop in PROPERTIES
            if (MODEL_DIR / f"{prop}.json").is_file()}


def predict(features: dict[str, np.ndarray]) -> tuple[dict[str, np.ndarray], dict]:
    """Returns ({property: (h, w) array}, accuracy metadata)."""
    models = available_models()
    if len(models) == len(PROPERTIES):
        return _predict_trained(features, models)
    if models:
        log.warning("Only %d/%d soil models present — falling back to the baseline.",
                    len(models), len(PROPERTIES))
    return _predict_baseline(features)


def _predict_trained(features, models) -> tuple[dict[str, np.ndarray], dict]:
    import xgboost as xgb

    shape = features[FEATURE_ORDER[0]].shape
    matrix = xgb.DMatrix(_feature_matrix(features), feature_names=FEATURE_ORDER)
    out = {}
    for prop, path in models.items():
        booster = xgb.Booster()
        booster.load_model(str(path))
        out[prop] = booster.predict(matrix).reshape(shape)

    metrics_file = MODEL_DIR / "metrics.json"
    metrics = json.loads(metrics_file.read_text()) if metrics_file.is_file() else {}
    return out, {"trained": True,
                 "r2": metrics.get("r2"),
                 "rmse": metrics.get("rmse")}


def _predict_baseline(features) -> tuple[dict[str, np.ndarray], dict]:
    """
    Indicative transfer functions from the spectral indices.

    Directions (not magnitudes) follow the soil-spectroscopy literature: organic carbon
    darkens soil and tracks vegetation vigour; the SWIR clay ratio tracks texture and
    therefore nutrient retention; NDWI tracks moisture; brightness in green/red tracks
    salt crusts; iron-oxide ratio tracks weathering, which pushes pH down.
    """
    ndvi = features["ndvi"]
    bsi = features["bsi"]
    ndwi = features["ndwi"]
    clay = features["clay"]
    iron = features["iron"]
    salt = features["salinity_index"]

    # Organic carbon (g/kg): vigorous, non-bare pixels carry more.
    carbon = np.clip(4.0 + 14.0 * np.clip(ndvi, 0, 1) - 4.0 * np.clip(bsi, 0, 1), 1.0, 40.0)
    # Total nitrogen follows carbon at roughly the classic 1:10 C:N of cultivated soils.
    nitrogen = np.clip(carbon / 11.0, 0.05, 4.0)
    # Phosphorus and potassium retention rise with clay content and organic matter.
    clay_n = np.clip((clay - 1.0) / 1.2, 0, 1)
    phosphorus = np.clip(4.0 + 16.0 * clay_n + 0.45 * carbon, 1.0, 60.0)
    potassium = np.clip(40.0 + 130.0 * clay_n + 3.0 * carbon, 10.0, 400.0)
    # pH: weathered, iron-rich soils are more acidic; salt-affected pixels more alkaline.
    ph = np.clip(6.6 - 1.5 * np.clip(iron - 1.6, 0, 1.2) + 2.0 * np.clip(salt - 0.09, 0, 0.1),
                 4.0, 9.0)
    # Salinity (dS/m) from brightness in the visible.
    salinity = np.clip((salt - 0.07) * 12.0, 0.0, 8.0)
    # Volumetric moisture (%) from NDWI.
    moisture = np.clip(14.0 + 40.0 * ndwi, 1.0, 60.0)

    return ({"ph": ph, "carbon": carbon, "n": nitrogen, "p": phosphorus,
             "k": potassium, "salinity": salinity, "moisture": moisture},
            {"trained": False, "r2": None, "rmse": None})
