"""Worker service: leases QUEUED analysis jobs from the Spring API, runs the satellite
pipeline, uploads the PDF report to object storage, and reports the results back.

Auth is a shared service token (`X-Service-Token`). With MOCK_MODE=true (the default in
dev) the satellite fetch is replaced by a deterministic synthetic scene, so the whole
chain — features, soil prediction, zoning, crop scoring, PDF, S3 — runs locally without
Copernicus credentials.
"""
from __future__ import annotations

import json
import logging
import threading
import time

from . import api, config, pipeline, report, storage

logging.basicConfig(level=logging.INFO,
                    format="%(asctime)s %(levelname)-5s %(name)s: %(message)s")
log = logging.getLogger("worker")

try:
    from fastapi import FastAPI

    app = FastAPI(title="HOLDYNGS AGROOTECHHSS worker")

    @app.get("/health")
    def health():
        return {"status": "ok", "mock": config.MOCK_MODE}

    @app.on_event("startup")
    def start_worker():
        threading.Thread(target=poll_loop, daemon=True).start()

except ImportError:          # FastAPI absent (e.g. syntax-check env) — loop still importable
    app = None


def process_job(job: dict) -> None:
    job_id = job["id"]
    analysis_id = job["analysisId"]
    log.info("job %s: starting analysis %s", job_id, analysis_id)

    payload = api.job_payload(job)
    polygon = payload.get("farm")
    if not polygon or not polygon.get("coordinates"):
        raise ValueError("Job payload carries no parcel geometry")

    desired = payload.get("desiredCrops") or []
    if isinstance(desired, str):
        desired = json.loads(desired)
    area_ha = float(payload.get("areaHa") or 0) or 1.0
    farm_name = payload.get("farmName") or "Parcelle"
    locale = payload.get("locale") or "fr"

    reference = api.reference_data()

    stop_heartbeat = threading.Event()
    heart = threading.Thread(target=_heartbeat_loop, args=(job_id, stop_heartbeat), daemon=True)
    heart.start()
    try:
        result = pipeline.run(polygon, area_ha, desired, reference, locale)

        pdf_key = _render_and_upload(analysis_id, farm_name, area_ha, result, reference, locale)

        accuracy = result["accuracy"]
        api.complete(job_id, {
            "status": "DONE",
            "zonesGeojson": json.dumps(result["zonesGeojson"]),
            "propertiesJson": json.dumps(result["zones"]),
            "modelR2": accuracy.get("r2"),
            "modelRmse": accuracy.get("rmse"),
            "recos": result["recos"],
            "pdfUrl": pdf_key,
        })
        log.info("job %s: done (%d zones, %d crops scored, report %s)",
                 job_id, len(result["zones"]), len(result["recos"]), pdf_key)
    finally:
        stop_heartbeat.set()


def _render_and_upload(analysis_id: str, farm_name: str, area_ha: float,
                       result: dict, reference: dict, locale: str) -> str | None:
    """Renders the PDF and stores it. A report failure must not lose the analysis."""
    try:
        from .scoring import thresholds_by_element
        context = report.build_context(farm_name, area_ha, result["zones"], result["recos"],
                                       thresholds_by_element(reference), result["accuracy"],
                                       locale)
        pdf = report.render_pdf(context)
        return storage.upload_bytes(f"reports/{analysis_id}.pdf", pdf)
    except Exception as e:                       # noqa: BLE001 — degraded, not fatal
        log.error("job for analysis %s: report generation failed (%s); "
                  "returning results without a PDF", analysis_id, e)
        return None


def _heartbeat_loop(job_id: str, stop: threading.Event) -> None:
    """Keep the lease alive while a long scene is processed."""
    while not stop.wait(60):
        api.heartbeat(job_id)


def poll_loop() -> None:
    log.info("worker polling %s every %ss (mock=%s)",
             config.API_BASE, config.POLL_SECONDS, config.MOCK_MODE)
    while True:
        job = None
        try:
            job = api.next_job()
            if job:
                process_job(job)
                continue                          # drain the queue before sleeping again
        except Exception as e:                    # noqa: BLE001
            log.exception("job processing failed")
            if job:
                api.fail(job["id"], str(e))
        time.sleep(config.POLL_SECONDS)


if __name__ == "__main__":
    poll_loop()
