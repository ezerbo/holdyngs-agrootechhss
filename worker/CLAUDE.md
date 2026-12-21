# Worker: satellite analysis pipeline

Python 3.12 and FastAPI. On startup it launches a background poll loop that leases QUEUED analysis
jobs from the Spring API, runs the soil pipeline, renders a PDF report, uploads it to S3, and posts the results back.

## Commands
```bash
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8100   # GET /health -> {"status":"ok","mock":...}
pytest -q                                    # no network needed
python -m app.train ...                      # train XGBoost soil models from a SoilGrids/AfSIS CSV
```
Native libraries are required: `brew install pango libomp` (WeasyPrint and XGBoost). Without pango the
analysis still completes, just without a PDF. A local `.venv/` exists.

## Pinned versions (don't bump casually)
- `pydyf==0.10.0`: WeasyPrint 62.x breaks on 0.11+.
- `rasterio==1.4.4`: 1.3.x has no linux/arm64 wheel.

## Modules (`app/`)
| File | Role |
|---|---|
| `main.py` | FastAPI app, `/health`, poll loop, `process_job` |
| `config.py` | Env config: `API_BASE`, `WORKER_SERVICE_TOKEN`, `POLL_SECONDS`, `MOCK_MODE`, Copernicus, grid size, `S3_BUCKET` |
| `api.py` | HTTP client for the backend's `/internal/*` endpoints (`X-Service-Token` header) |
| `pipeline.py` | fetch → cloud/parcel mask → spectral features → per-pixel soil prediction → KMeans zones → per-zone ratings → crop scores |
| `satellite.py` | Copernicus Data Space Process API (OAuth2 `client_credentials` with `COPERNICUS_CLIENT_ID`/`COPERNICUS_CLIENT_SECRET`, token cached until near expiry), plus a deterministic synthetic scene when `MOCK_MODE=true` or no credentials are set |
| `indices.py` | Spectral indices |
| `soil_model.py` | Loads XGBoost artifacts from `worker/models/` if present. Otherwise uses an uncalibrated baseline and reports `model_r2 = null` (never fake a score) |
| `scoring.py` | Threshold ratings (HIGHER/LOWER/RANGE). Crops are scored on the area-weighted parcel, not the best zone |
| `report.py` + `templates/report.html` | Bilingual PDF via WeasyPrint and Jinja2 |
| `storage.py` | S3/MinIO upload to `reports/<analysisId>.pdf` |
| `extract_features.py` | Lab samples CSV → training CSV: adds the 7 Sentinel-2 features per point (always calls Copernicus, never the synthetic scene) |
| `train.py` | Model training entry point. Full walkthrough in the root `ML-TRAINING.md` |

## Rules
- A report failure must degrade to "results without a PDF", never lose the analysis.
- `MOCK_MODE` defaults to `true`. With no Copernicus credentials the pipeline must still run end to end.
- Thresholds and crops come from the backend (`/internal/reference`), not hard-coded values.
- `worker/models/` doesn't exist yet: no trained models have been produced.
