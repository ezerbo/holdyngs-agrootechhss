"""Rating soil elements against admin thresholds, and scoring crops against soil.

Both the thresholds and the crop catalogue come from the API (`/internal/reference`),
so an agronomist's edits in the admin screens take effect on the next job.
"""
from __future__ import annotations


WATER_RANK = {"LOW": 1, "MODERATE": 2, "HIGH": 3}
RATING_RANK = {"LOW": 1, "ACCEPTABLE": 2, "GOOD": 3}


# ---------------------------------------------------------------- thresholds

def rate(value: float, threshold: dict) -> str:
    """Low / Acceptable / Good for one element, honouring the threshold's direction."""
    low_max = threshold["lowMax"]
    acceptable_max = threshold["acceptableMax"]
    direction = threshold["direction"]

    if direction == "HIGHER":              # more is better (carbon, N, P, K)
        if value <= low_max:
            return "LOW"
        return "ACCEPTABLE" if value <= acceptable_max else "GOOD"

    if direction == "LOWER":               # less is better (salinity)
        if value <= low_max:
            return "GOOD"
        return "ACCEPTABLE" if value <= acceptable_max else "LOW"

    # RANGE (pH, moisture): inside the optimal band is Good, inside the wider
    # acceptable band is Acceptable, anything outside is Low.
    optimal_min = threshold.get("optimalMin")
    optimal_max = threshold.get("optimalMax")
    if optimal_min is not None and optimal_max is not None and optimal_min <= value <= optimal_max:
        return "GOOD"
    return "ACCEPTABLE" if low_max <= value <= acceptable_max else "LOW"


def thresholds_by_element(reference: dict) -> dict[str, dict]:
    """Index the API's threshold list by the lower-case element key used in results."""
    return {t["element"].lower(): t for t in reference.get("thresholds", [])}


# ---------------------------------------------------------------- crop scoring

def _ph_score(ph: float, needs: dict) -> float:
    low, high = needs.get("phMin", 5.5), needs.get("phMax", 7.5)
    if low <= ph <= high:
        return 1.0
    distance = (low - ph) if ph < low else (ph - high)
    return max(0.0, 1.0 - distance)          # one full pH unit outside = no points


def _water_score(moisture_rating: str, needs: dict) -> float:
    wanted = WATER_RANK.get(needs.get("water", "MODERATE"), 2)
    available = RATING_RANK.get(moisture_rating, 2)
    # A thirsty crop on dry ground is penalised; surplus moisture matters less.
    gap = wanted - available
    return max(0.0, 1.0 - (0.30 * gap if gap > 0 else 0.10 * -gap))


def _fertility_score(ratings: dict[str, str]) -> float:
    """Mean of the nutrient ratings (carbon, N, P, K) mapped onto 0-1."""
    keys = [k for k in ("carbon", "n", "p", "k") if k in ratings]
    if not keys:
        return 0.5
    return sum((RATING_RANK.get(ratings[k], 2) - 1) / 2 for k in keys) / len(keys)


def _salinity_penalty(ratings: dict[str, str]) -> float:
    return {"GOOD": 0.0, "ACCEPTABLE": 0.10, "LOW": 0.30}.get(ratings.get("salinity", "GOOD"), 0.0)


def verdict(score: float) -> str:
    if score >= 0.70:
        return "RECOMMENDED"
    if score >= 0.50:
        return "POSSIBLE_WITH_AMENDMENTS"
    return "NOT_ADVISED"


def score_crop(zone: dict, needs: dict) -> tuple[float, dict]:
    """
    Score one crop against the best zone of the parcel.

    `zone` is a zone summary: {"values": {element: number}, "ratings": {element: rating}}.
    Returns the score in [0, 1] and the component breakdown used for the rationale.
    """
    values = zone["values"]
    ratings = zone["ratings"]

    parts = {
        "ph": _ph_score(values.get("ph", 6.5), needs),
        "water": _water_score(ratings.get("moisture", "ACCEPTABLE"), needs),
        "fertility": _fertility_score(ratings),
    }
    score = 0.40 * parts["ph"] + 0.25 * parts["water"] + 0.35 * parts["fertility"]
    score = max(0.0, score - _salinity_penalty(ratings))
    return round(score, 3), parts


def rationale(score: float, parts: dict, zone: dict, locale: str = "fr") -> str:
    """
    One plain sentence in the customer's language.

    The verdict leads, so the text never contradicts it: a recommended crop reads as a
    recommendation with the limiting factor as a caveat, not as a warning.
    """
    fr = locale != "en"
    ph = zone["values"].get("ph", 6.5)
    weakest = min(parts, key=parts.get)

    caveat = {
        "ph": (f"surveiller le pH ({ph:.1f})" if fr else f"watch the pH ({ph:.1f})"),
        "water": ("prévoir une irrigation d'appoint" if fr
                  else "plan for supplementary irrigation"),
        "fertility": ("apporter une fumure organique ou minérale" if fr
                      else "apply organic or mineral fertiliser"),
    }[weakest]

    if score >= 0.70:
        if parts[weakest] >= 0.85:
            return (f"Sol bien adapté : pH {ph:.1f}, fertilité et humidité suffisantes."
                    if fr else
                    f"Well suited: pH {ph:.1f}, with adequate fertility and moisture.")
        return (f"Culture adaptée à cette parcelle ; pour sécuriser le rendement, {caveat}."
                if fr else
                f"A good fit for this parcel; to secure the yield, {caveat}.")

    if score >= 0.50:
        if weakest == "ph":
            return (f"Cultivable si le pH ({ph:.1f}) est corrigé : chaulage ou amendement "
                    f"organique avant le semis."
                    if fr else
                    f"Workable once the pH ({ph:.1f}) is corrected: lime or an organic "
                    f"amendment before sowing.")
        if weakest == "water":
            return ("Les besoins en eau de cette culture dépassent l'humidité observée ; "
                    "cultivable avec irrigation."
                    if fr else
                    "This crop needs more water than the parcel holds; workable with irrigation.")
        return ("Fertilité limitée (carbone/N/P/K) ; une fumure organique ou minérale "
                "améliorerait nettement le rendement."
                if fr else
                "Limited fertility (carbon/N/P/K); organic or mineral fertilisation would "
                "materially improve yield.")

    if weakest == "ph":
        return (f"Déconseillée : le pH ({ph:.1f}) est trop éloigné de l'optimum de cette culture."
                if fr else
                f"Not advised: pH ({ph:.1f}) is too far from this crop's optimum.")
    if weakest == "water":
        return ("Déconseillée sans irrigation : la parcelle est trop sèche pour cette culture."
                if fr else
                "Not advised without irrigation: the parcel is too dry for this crop.")
    return ("Déconseillée en l'état : la fertilité du sol est trop faible pour cette culture."
            if fr else
            "Not advised as things stand: soil fertility is too low for this crop.")


def crop_needs(crop: dict) -> dict:
    """The agronomic needs of one catalogue entry, as served by `/internal/reference`.

    Keys the API leaves null (temperatures are optional) are dropped, so the scorers'
    own defaults apply.
    """
    keys = ("phMin", "phMax", "water", "tempMinC", "tempMaxC")
    return {k: crop[k] for k in keys if crop.get(k) is not None}


def score_catalogue(reference: dict, zone: dict, desired: list[str],
                    locale: str = "fr") -> list[dict]:
    """
    Score every crop in the catalogue against the parcel's best zone.

    The customer's chosen crops are always included and flagged; the rest are ranked so
    the report can suggest alternatives. Ordering: desired first, then by score.
    """
    wanted = {name.strip().lower() for name in desired or []}
    scored = []
    for crop in reference.get("crops", []):
        score, parts = score_crop(zone, crop_needs(crop))
        scored.append({
            "cropName": crop["name"],
            "score": score,
            "verdict": verdict(score),
            "rationale": rationale(score, parts, zone, locale),
            "isDesired": crop["name"].strip().lower() in wanted,
        })

    scored.sort(key=lambda r: (not r["isDesired"], -r["score"], r["cropName"]))
    for rank, row in enumerate(scored, start=1):
        row["rank"] = rank
    return scored
