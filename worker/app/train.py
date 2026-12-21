"""Train the per-property soil models used by `soil_model.predict`.

Usage:
    python -m app.train --samples data/soil_samples.csv

The CSV is one row per ground-truth sample, with the spectral features extracted for
that location (same indices, same names as `app.indices.feature_stack`) and the measured
soil properties:

    ndvi,savi,bsi,ndwi,clay,iron,salinity_index,ph,carbon,n,p,k,salinity,moisture

Build it from a SoilGrids or AfSIS extract joined to Sentinel-2 composites over the
sample points. Output: `worker/models/<property>.json` boosters plus `metrics.json`
holding the held-out R²/RMSE that the worker reports as model reliability.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
import xgboost as xgb

from .soil_model import FEATURE_ORDER, MODEL_DIR, PROPERTIES

PARAMS = {
    "objective": "reg:squarederror",
    "max_depth": 6,
    "eta": 0.05,
    "subsample": 0.8,
    "colsample_bytree": 0.8,
    "min_child_weight": 5,
    "seed": 42,
}
ROUNDS = 600
EARLY_STOPPING = 40


def train(samples_csv: Path, out_dir: Path = MODEL_DIR) -> dict:
    df = pd.read_csv(samples_csv)
    missing = [c for c in FEATURE_ORDER if c not in df.columns]
    if missing:
        raise SystemExit(f"Missing feature columns in {samples_csv}: {missing}")

    out_dir.mkdir(parents=True, exist_ok=True)
    scores: dict[str, dict] = {}

    for prop in PROPERTIES:
        if prop not in df.columns:
            print(f"  {prop:9s} skipped — no column in the sample set")
            continue
        frame = df[FEATURE_ORDER + [prop]].dropna()
        if len(frame) < 50:
            print(f"  {prop:9s} skipped — only {len(frame)} usable rows")
            continue

        x_train, x_test, y_train, y_test = train_test_split(
            frame[FEATURE_ORDER].to_numpy(), frame[prop].to_numpy(),
            test_size=0.2, random_state=42)

        d_train = xgb.DMatrix(x_train, label=y_train, feature_names=FEATURE_ORDER)
        d_test = xgb.DMatrix(x_test, label=y_test, feature_names=FEATURE_ORDER)
        booster = xgb.train(PARAMS, d_train, num_boost_round=ROUNDS,
                            evals=[(d_test, "test")], early_stopping_rounds=EARLY_STOPPING,
                            verbose_eval=False)

        pred = booster.predict(d_test)
        scores[prop] = {
            "r2": round(float(r2_score(y_test, pred)), 3),
            "rmse": round(float(np.sqrt(mean_squared_error(y_test, pred))), 3),
            "n": int(len(frame)),
        }
        booster.save_model(str(out_dir / f"{prop}.json"))
        print(f"  {prop:9s} R2={scores[prop]['r2']:.3f} RMSE={scores[prop]['rmse']:.3f} "
              f"(n={scores[prop]['n']})")

    # The worker shows a single headline reliability: the mean across properties.
    if scores:
        metrics = {
            "r2": round(float(np.mean([s["r2"] for s in scores.values()])), 3),
            "rmse": round(float(np.mean([s["rmse"] for s in scores.values()])), 3),
            "per_property": scores,
        }
        (out_dir / "metrics.json").write_text(json.dumps(metrics, indent=2))
        print(f"\nWrote {len(scores)} models to {out_dir}")
        return metrics

    raise SystemExit("No models trained — check the sample set.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--samples", type=Path, required=True,
                        help="CSV of spectral features joined to measured soil properties")
    parser.add_argument("--out", type=Path, default=MODEL_DIR)
    args = parser.parse_args()
    train(args.samples, args.out)


if __name__ == "__main__":
    main()
