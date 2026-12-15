"""Read-only access to the source-backed route catalogs stored at repository root."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any
import re
import unicodedata

REPOSITORY_ROOT = Path(__file__).resolve().parents[2]
DATA_ROOT = REPOSITORY_ROOT / "data"


def _read_catalog(filename: str) -> dict[str, Any]:
    path = DATA_ROOT / filename
    with path.open("r", encoding="utf-8") as catalog_file:
        return json.load(catalog_file)


def get_wbtc_catalog() -> dict[str, Any]:
    """Return the original 107-route register with a non-destructive PDF overlay."""
    catalog = _read_catalog("wbtc_routes.json")
    pdf = _read_catalog("pdf_route_sequences.json")
    indexes = {_route_key(route.get("routeNumber", "")): route for route in catalog.get("routes", [])}
    variants = []
    applied = []
    for update in pdf.get("routes", []):
        number = str(update.get("routeNumber", ""))
        record = {
            "routeNumber": number,
            "origin": update.get("stops", [None])[0],
            "destination": update.get("stops", [None])[-1],
            "stopSequence": list(update.get("stops", [])),
            "stopCount": len(update.get("stops", [])),
            "sourceFile": pdf.get("sourceFile"),
            "updateStatus": "user_supplied_pdf_stop_order",
        }
        existing = indexes.get(_route_key(number))
        if existing is not None:
            existing["pdfRouteUpdate"] = record
            applied.append(number)
        else:
            variants.append(record)
    catalog["pdfUpdateSummary"] = {
        "sourceFile": pdf.get("sourceFile"),
        "pdfRouteCount": len(pdf.get("routes", [])),
        "matchedRegisterRouteCount": len(applied),
        "newRouteVariantCount": len(variants),
        "unchangedRegisterRouteCount": max(0, len(catalog.get("routes", [])) - len(applied)),
    }
    catalog["pdfRouteVariants"] = variants

    # Reflect the coordinate-backed runtime activation separately from source
    # transcription QA. A route can be journey-searchable while its register
    # transcription still awaits visual review and road geometry is on-demand.
    complete_path = REPOSITORY_ROOT / "backend" / "data" / "complete_route_catalog.json"
    ready_keys: set[str] = set()
    ready_by_key: dict[str, dict[str, Any]] = {}
    if complete_path.exists():
        try:
            complete = json.loads(complete_path.read_text(encoding="utf-8"))
            for ready_route in complete.get("routes", []):
                key = _route_key(ready_route.get("busNumber", ""))
                ready_keys.add(key)
                ready_by_key[key] = ready_route
        except (OSError, json.JSONDecodeError):
            pass
    for route in catalog.get("routes", []):
        ready = ready_by_key.get(_route_key(route.get("routeNumber", "")))
        if ready:
            route["routeActivationStatus"] = "active"
            route["stopGeocodingStatus"] = "coordinate_backed"
            route["roadGeometryStatus"] = "generated_on_demand_osrm_approximation"
            route["journeyReadyRouteId"] = ready.get("id")
            route["journeyReadyStopCount"] = len(ready.get("stopIds", []))
    for variant in variants:
        ready = ready_by_key.get(_route_key(variant.get("routeNumber", "")))
        variant["routeActivationStatus"] = "active" if ready else "incomplete_coordinates"
        variant["roadGeometryStatus"] = "generated_on_demand_osrm_approximation" if ready else "not_available"
        if ready:
            variant["journeyReadyRouteId"] = ready.get("id")
    return catalog


def get_private_catalog() -> dict[str, Any]:
    return _read_catalog("private_routes.json")


def get_stop_review_queue() -> dict[str, Any]:
    """Return the draft stop-name matching queue; it contains no inferred coordinates."""
    return _read_catalog("stop_review_queue.json")


def _route_key(value: str) -> str:
    raw = unicodedata.normalize("NFKD", str(value)).encode("ascii", "ignore").decode().lower()
    key = re.sub(r"[^a-z0-9]+", "", raw)
    aliases = {
        "ac30s": "ac30sitspl", "d17": "d17", "s30itspecial": "s30itspl",
        "34b": "s34b", "eb12variant1": "eb12",
    }
    return aliases.get(key, key)


def get_route_stop_sequences() -> dict[str, Any]:
    """Return the 107-route register with supplied-PDF updates overlaid.

    The PDF is an update sheet: listed routes receive its exact stop order;
    register routes not listed in the PDF remain unchanged.
    """
    base = _read_catalog("route_stop_sequences.json")
    pdf = _read_catalog("pdf_route_sequences.json")
    routes = list(base.get("routes", []))
    indexes = {_route_key(route.get("routeNumber", "")): i for i, route in enumerate(routes)}
    updated = []
    added = []
    for pdf_route in pdf.get("routes", []):
        number = str(pdf_route.get("routeNumber", ""))
        labels = list(pdf_route.get("stops", []))
        if len(labels) < 2:
            continue
        origin = labels[0]
        destination = labels[-1]
        sequence = [
            {
                "sequence": i + 1,
                "label": label,
                "normalizedLabel": re.sub(r"[^a-z0-9]+", " ", unicodedata.normalize("NFKD", label).encode("ascii", "ignore").decode().lower()).strip(),
                "stopKey": re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", label).encode("ascii", "ignore").decode().lower())).strip("-"),
                "segmentType": "route_origin" if i == 0 else "route_destination" if i == len(labels) - 1 else "published_stoppage_candidate",
                "delimiterBefore": None if i == 0 else "pdf_order",
                "segmentationReviewStatus": "source_pdf_order",
                "matchStatus": "coordinate_geocoding_pending",
                "matchedExistingStopId": None,
            }
            for i, label in enumerate(labels)
        ]
        record = {
            "routeNumber": number,
            "origin": origin,
            "destination": destination,
            "source": {"file": pdf.get("sourceFile"), "pageCount": pdf.get("sourcePageCount")},
            "publishedStoppagesTranscription": " → ".join(labels[1:-1]),
            "transcriptionNote": "Stop names and exact order are taken from the user-supplied cleaned PDF.",
            "stopSequence": sequence,
            "canonicalStopSequence": sequence[1:-1],
            "canonicalSequenceSource": "user_supplied_pdf",
            "endpointOverlapReview": {
                "originIncludedInPublishedStoppages": True,
                "destinationIncludedInPublishedStoppages": True,
                "handling": "The supplied PDF lists both terminal endpoints in stop order; each is retained once.",
            },
            "directionReview": {"status": "source_pdf_stop_order"},
            "sequenceReviewStatus": "user_supplied_pdf_update",
            "canonicalSequenceReviewStatus": "user_supplied_pdf_update",
            "reviewFlags": ["approximate_coordinates_pending", "road_geometry_is_approximate"],
            "stopCount": len(labels),
        }
        key = _route_key(number)
        if key in indexes:
            routes[indexes[key]] = {**routes[indexes[key]], **record, "registerRouteNumber": routes[indexes[key]].get("routeNumber", number)}
            updated.append(number)
        else:
            routes.append(record)
            added.append(number)
    summary = dict(base.get("reviewSummary", {}))
    summary.update({
        "pdfUpdateRouteCount": len(updated),
        "pdfAddedRouteVariantCount": len(added),
        "unchangedRegisterRouteCount": max(0, len(base.get("routes", [])) - len(updated)),
        "pdfUpdatedRouteNumbers": updated,
        "pdfAddedRouteNumbers": added,
    })
    return {
        **base,
        "routes": routes,
        "routeCount": len(routes),
        "registerRouteCount": len(base.get("routes", [])),
        "pdfSourceRouteCount": len(pdf.get("routes", [])),
        "reviewSummary": summary,
        "updateSource": pdf.get("sourceFile"),
    }


def get_pdf_route_catalog_status() -> dict[str, Any]:
    """Report the complete merged route register and coordinate-backed activation."""
    sequences = _read_catalog("pdf_route_sequences.json")
    merged = get_route_stop_sequences()
    summary = merged.get("reviewSummary", {})
    complete_path = REPOSITORY_ROOT / "backend" / "data" / "complete_route_catalog.json"
    if complete_path.exists():
        complete = json.loads(complete_path.read_text(encoding="utf-8"))
        counts = complete.get("summary", {})
        return {
            "sourceFile": sequences.get("sourceFile"),
            "sourceRouteCount": sequences.get("routeCount", len(sequences.get("routes", []))),
            "sourceStopOccurrences": sequences.get("stopOccurrenceCount"),
            "registerRouteCount": merged.get("registerRouteCount", 0),
            "pdfUpdatedRouteCount": summary.get("pdfUpdateRouteCount", 0),
            "unchangedRegisterRouteCount": summary.get("unchangedRegisterRouteCount", 0),
            "addedPdfRouteVariantCount": summary.get("pdfAddedRouteVariantCount", 0),
            "mergedRouteCount": counts.get("mergedRouteCount", complete.get("routeCount", 0)),
            "geocodingComplete": counts.get("incompleteRoutes", 0) == 0,
            "activeRouteCount": complete.get("journeyReadyRouteCount", 0),
            "pendingRouteCount": counts.get("incompleteRoutes", 0),
            "geocodedStopCount": len(complete.get("stops", [])),
            "coordinatePolicy": "Existing project coordinates and user-supplied workbook coordinates; no inferred coordinates",
            "message": "Complete WBTC register merged with PDF updates. Route GPS is simulated and road geometry is approximate.",
        }

    return {
        "sourceFile": sequences.get("sourceFile"),
        "sourceRouteCount": sequences.get("routeCount", len(sequences.get("routes", []))),
        "sourceStopOccurrences": sequences.get("stopOccurrenceCount"),
        "registerRouteCount": merged.get("registerRouteCount", 0),
        "pdfUpdatedRouteCount": summary.get("pdfUpdateRouteCount", 0),
        "unchangedRegisterRouteCount": summary.get("unchangedRegisterRouteCount", 0),
        "addedPdfRouteVariantCount": summary.get("pdfAddedRouteVariantCount", 0),
        "mergedRouteCount": merged.get("routeCount", 0),
        "geocodingComplete": False,
        "activeRouteCount": 0,
        "pendingRouteCount": merged.get("routeCount", 0),
        "geocodedStopCount": 0,
        "coordinatePolicy": "Awaiting coordinate catalogue build; no inferred coordinates",
        "message": "Run scripts/activate_complete_catalog.py with the supplied coordinate workbook.",
    }
