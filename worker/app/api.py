"""Client for the Spring API's internal, service-token-guarded endpoints."""
from __future__ import annotations

import json
import logging

import httpx

from . import config

log = logging.getLogger(__name__)


def next_job() -> dict | None:
    """Lease the next job, or None when the queue is empty."""
    r = httpx.get(f"{config.API_BASE}/internal/jobs/next",
                  headers=config.HEADERS, timeout=15)
    if r.status_code == 204 or not r.content:
        return None
    r.raise_for_status()
    return r.json()


def reference_data() -> dict:
    """Thresholds + crop catalogue, re-read per job so admin edits take effect."""
    r = httpx.get(f"{config.API_BASE}/internal/reference",
                  headers=config.HEADERS, timeout=15)
    r.raise_for_status()
    return r.json()


def heartbeat(job_id: str) -> None:
    """Extend the lease on a long-running job."""
    try:
        httpx.patch(f"{config.API_BASE}/internal/jobs/{job_id}",
                    headers=config.HEADERS, json={"status": "RUNNING"}, timeout=15)
    except Exception as e:                       # a missed heartbeat only costs a re-lease
        log.warning("heartbeat for job %s failed: %s", job_id, e)


def complete(job_id: str, result: dict) -> None:
    r = httpx.patch(f"{config.API_BASE}/internal/jobs/{job_id}",
                    headers=config.HEADERS, json=result, timeout=60)
    r.raise_for_status()


def fail(job_id: str, error: str) -> None:
    try:
        httpx.patch(f"{config.API_BASE}/internal/jobs/{job_id}", headers=config.HEADERS,
                    json={"status": "FAILED", "error": error[:1000]}, timeout=30)
    except Exception as e:
        log.error("could not report failure of job %s: %s", job_id, e)


def job_payload(job: dict) -> dict:
    """The payload column arrives as a JSON string or an already-decoded object."""
    payload = job.get("payloadJson")
    if isinstance(payload, str):
        return json.loads(payload)
    return payload or {}
