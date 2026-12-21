"""Render the branded PDF report (Jinja2 template -> WeasyPrint)."""
from __future__ import annotations

from datetime import date
from pathlib import Path

from jinja2 import Environment, FileSystemLoader

from . import soil_model

_TPL_DIR = Path(__file__).parent / "templates"
_env = Environment(loader=FileSystemLoader(str(_TPL_DIR)), autoescape=True)

_STRINGS = {
    "fr": {"report_title": "Rapport d'analyse de sol", "farm": "Parcelle", "date": "Date",
           "reliability": "Fiabilité du modèle", "soil": "Analyse du sol par zone",
           "element": "Élément", "reference": "Référence", "crops": "Cultures recommandées",
           "crop": "Culture", "score": "Score", "verdict": "Verdict",
           "advice": "Conseil", "your_choice": "Cultures que vous avez choisies",
           "disclaimer": "Prédictions satellites — un prélèvement en laboratoire reste conseillé avant un investissement important."},
    "en": {"report_title": "Soil analysis report", "farm": "Farm", "date": "Date",
           "reliability": "Model reliability", "soil": "Per-zone soil analysis",
           "element": "Element", "reference": "Reference", "crops": "Recommended crops",
           "crop": "Crop", "score": "Score", "verdict": "Verdict",
           "advice": "Advice", "your_choice": "The crops you selected",
           "disclaimer": "Satellite predictions — a laboratory soil test is still advised before a major investment."},
}

_ELEMENT_LABELS = {
    "fr": {"ph": "pH", "carbon": "Carbone organique", "n": "Azote (N)", "p": "Phosphore (P)",
           "k": "Potassium (K)", "salinity": "Salinité", "moisture": "Humidité"},
    "en": {"ph": "pH", "carbon": "Organic carbon", "n": "Nitrogen (N)", "p": "Phosphorus (P)",
           "k": "Potassium (K)", "salinity": "Salinity", "moisture": "Moisture"},
}

_RATING_LABELS = {
    "fr": {"LOW": "Faible", "ACCEPTABLE": "Passable", "GOOD": "Bon"},
    "en": {"LOW": "Low", "ACCEPTABLE": "Acceptable", "GOOD": "Good"},
}

_VERDICT_LABELS = {
    "fr": {"RECOMMENDED": "Recommandée", "POSSIBLE_WITH_AMENDMENTS": "Possible avec amendements",
           "NOT_ADVISED": "Déconseillée"},
    "en": {"RECOMMENDED": "Recommended", "POSSIBLE_WITH_AMENDMENTS": "Possible with amendments",
           "NOT_ADVISED": "Not advised"},
}

_RATING_CLASS = {"LOW": "low", "ACCEPTABLE": "acc", "GOOD": "good"}


def build_context(farm_name: str, area_ha: float, zone_summary: dict, recos: list[dict],
                  thresholds: dict, accuracy: dict, locale: str = "fr") -> dict:
    """Shape the pipeline output into the flat structure the template renders."""
    locale = "en" if locale == "en" else "fr"
    zone_keys = sorted(zone_summary)
    labels = _ELEMENT_LABELS[locale]
    ratings = _RATING_LABELS[locale]

    soil_rows = []
    for prop in soil_model.PROPERTIES:
        cells = []
        for key in zone_keys:
            element = zone_summary[key]["elements"][prop]
            cells.append({"value": f"{element['value']} {element['unit']}".strip(),
                          "rating": f"({ratings.get(element['rating'], element['rating'])})",
                          "cls": _RATING_CLASS.get(element["rating"], "")})
        soil_rows.append({"label": labels.get(prop, prop),
                          "cells": cells,
                          "reference": _reference_text(thresholds.get(prop))})

    return {
        "locale": locale,
        "t": _STRINGS[locale],
        "farm_name": farm_name,
        "area_ha": area_ha,
        "date": date.today().isoformat(),
        "model_r2": accuracy.get("r2") if accuracy.get("r2") is not None
                    else ("estimation non calibrée" if locale == "fr" else "uncalibrated estimate"),
        "zones": [k.replace("zone", "Zone ") for k in zone_keys],
        "soil_rows": soil_rows,
        # The template reads `crop`; the pipeline/API speak `cropName`.
        "recos": [{"crop": r["cropName"],
                   "score": r["score"],
                   "verdict": _VERDICT_LABELS[locale].get(r["verdict"], r["verdict"]),
                   "rationale": r.get("rationale", ""),
                   "is_desired": r.get("isDesired", False)}
                  for r in recos],
    }


def _reference_text(threshold: dict | None) -> str:
    if not threshold:
        return "—"
    unit = threshold.get("unit") or ""
    if threshold["direction"] == "RANGE" and threshold.get("optimalMin") is not None:
        return f"{threshold['optimalMin']}–{threshold['optimalMax']} {unit}".strip()
    if threshold["direction"] == "LOWER":
        return f"< {threshold['lowMax']} {unit}".strip()
    return f"> {threshold['acceptableMax']} {unit}".strip()


def render_pdf(context: dict) -> bytes:
    from weasyprint import HTML          # imported lazily so the module loads without native libs
    html = _env.get_template("report.html").render(**context)
    return HTML(string=html).write_pdf()
