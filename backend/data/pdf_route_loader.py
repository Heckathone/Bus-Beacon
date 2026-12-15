"""Merge geocoded PDF route updates into the existing coordinate-backed fleet.

The PDF is an update sheet, not a replacement catalogue: matching routes are
replaced by the supplied stop order; routes absent from the PDF are retained.
New PDF variants are added as additional routes. Coordinates remain explicitly
approximate until independently field-verified.
"""
from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path
from typing import Any

GENERATED_PATH = Path(__file__).resolve().parents[1] / "data" / "pdf_routes_geocoded.json"

# Route labels differ slightly between the register and the cleaned PDF.
ALIASES = {
    "ac30s": "ac30sitspl",  # AC-30S -> AC-30S (IT Spl.)
    "d17": "d17",        # D-17 -> D17
    "s30itspecial": "s30itspl",
    "34b": "s34b",
    "eb12variant1": "eb12",
}


def route_key(value: str) -> str:
    raw = unicodedata.normalize("NFKD", str(value)).encode("ascii", "ignore").decode().lower()
    key = re.sub(r"[^a-z0-9]+", "", raw)
    return ALIASES.get(key, key)


def load_geocoded_pdf_payload(path: Path = GENERATED_PATH) -> dict[str, Any] | None:
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    if not isinstance(payload, dict):
        return None
    return payload


def merge_pdf_routes(
    routes: list[dict[str, Any]],
    stops: list[dict[str, Any]],
    payload: dict[str, Any] | None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Return merged route/stop lists without dropping routes outside the PDF."""
    if not payload:
        return routes, stops

    merged_stops = list(stops)
    stop_by_id = {str(stop.get("id")): stop for stop in merged_stops}
    for stop in payload.get("stops", []):
        stop_id = str(stop.get("id", ""))
        coords = stop.get("coords")
        if not stop_id or not isinstance(coords, list) or len(coords) != 2:
            continue
        if not all(isinstance(value, (int, float)) for value in coords):
            continue
        lat, lon = float(coords[0]), float(coords[1])
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            continue
        if stop_id not in stop_by_id:
            merged_stops.append(stop)
            stop_by_id[stop_id] = stop

    merged_routes = list(routes)
    index_by_key = {
        route_key(str(route.get("busNumber") or route.get("id") or "")): i
        for i, route in enumerate(merged_routes)
    }
    for incoming in payload.get("routes", []):
        stop_ids = incoming.get("stopIds", [])
        if len(stop_ids) < 2 or any(stop_id not in stop_by_id for stop_id in stop_ids):
            continue
        key = route_key(str(incoming.get("busNumber", "")))
        if not key:
            continue
        index = index_by_key.get(key)
        route = dict(incoming)
        if index is not None:
            # Preserve stable IDs so existing driver accounts and UI references
            # continue to resolve after a route's stop sequence is updated.
            route["id"] = merged_routes[index]["id"]
            route["updatedExistingRoute"] = True
            route["previousBusNumber"] = merged_routes[index].get("busNumber")
            merged_routes[index] = {**merged_routes[index], **route}
        else:
            route["updatedExistingRoute"] = False
            merged_routes.append(route)
            index_by_key[key] = len(merged_routes) - 1

    return merged_routes, merged_stops
