#!/usr/bin/env python3
"""Geocode the supplied PDF stop labels once and cache every result locally.

Public Nominatim is opt-in because it is a shared community service. This script
runs single-threaded, sends an identifying User-Agent, waits between requests,
and persists its cache after every successful lookup. Review the provider policy
before running a large one-off batch.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import unicodedata
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
SEQUENCES = ROOT / "data" / "pdf_route_sequences.json"
CACHE = ROOT / "data" / "geocoding" / "osm_stop_cache.json"
OUTPUT = ROOT / "backend" / "data" / "pdf_routes_geocoded.json"
USER_AGENT = os.getenv("BUS_BEACON_GEOCODER_USER_AGENT", "BusBeacon/1.0 (https://github.com/Saksham-Tyagi-COODINGMASTER/bus-beacon)")
ENDPOINT = os.getenv("BUS_BEACON_GEOCODER_URL", "https://nominatim.openstreetmap.org/search")
DELAY = max(1.05, float(os.getenv("BUS_BEACON_GEOCODER_DELAY_SECONDS", "1.1")))


def norm(value: str) -> str:
    value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", value).strip()


def slug(value: str) -> str:
    return re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", norm(value))).strip("-") or "unnamed"


def load_json(path: Path, fallback):
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return fallback


def geocode(label: str) -> dict | None:
    params = urlencode({
        "q": f"{label}, Kolkata, West Bengal, India",
        "format": "jsonv2", "limit": 5, "addressdetails": 1,
        "countrycodes": "in",
        "viewbox": "87.8,23.0,88.9,21.9",
        "bounded": 1,
    })
    request = Request(f"{ENDPOINT}?{params}", headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urlopen(request, timeout=25) as response:
        candidates = json.loads(response.read().decode("utf-8"))
    for item in candidates:
        lat, lon = float(item["lat"]), float(item["lon"])
        # Reject results outside the Kolkata metropolitan search envelope.
        if 21.9 <= lat <= 23.0 and 87.8 <= lon <= 88.9:
            return {
                "lat": lat, "lon": lon,
                "displayName": item.get("display_name", ""),
                "osmType": item.get("osm_type"), "osmId": item.get("osm_id"),
                "importance": item.get("importance"),
                "coordinateStatus": "approximate_name_geocode",
            }
    return None


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--sequences", type=Path, default=SEQUENCES)
    parser.add_argument("--cache", type=Path, default=CACHE)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--max-new-lookups", type=int, default=0, help="Optional cap for a trial run; 0 means all missing labels")
    parser.add_argument("--dry-run", action="store_true", help="Report geocoding workload without making network requests")
    args = parser.parse_args()

    sequences = json.loads(args.sequences.read_text(encoding="utf-8"))
    labels = list(dict.fromkeys(stop for route in sequences["routes"] for stop in route["stops"]))
    cache = load_json(args.cache, {})

    # Reuse exact-name coordinates already present in the application.
    sys.path.insert(0, str(ROOT / "backend"))
    from data.kolkata_routes import KOLKATA_STOPS  # noqa: E402
    existing = {}
    for stop in KOLKATA_STOPS:
        for key in (stop["name"], stop["shortName"]):
            existing.setdefault(norm(key), {
                "lat": float(stop["coords"][0]), "lon": float(stop["coords"][1]),
                "displayName": stop["name"], "coordinateStatus": "existing_project_coordinate",
                "existingStopId": stop["id"],
            })
    for label in labels:
        if norm(label) in existing and label not in cache:
            cache[label] = existing[norm(label)]

    # Retry unresolved labels on each run; successful cache entries are reused.
    missing = [
        label for label in labels
        if not isinstance(cache.get(label), dict)
        or not isinstance(cache[label].get("lat"), (int, float))
        or not isinstance(cache[label].get("lon"), (int, float))
    ]
    if args.max_new_lookups:
        missing = missing[:args.max_new_lookups]
    if args.dry_run:
        print(f"PDF routes: {len(sequences['routes'])}; unique stop labels: {len(labels)}")
        print(f"Cached or existing coordinates available: {len(labels) - len(missing)}")
        print(f"New geocoding lookups required: {len(missing)}")
        print(f"Estimated minimum request interval time: {max(0, len(missing) - 1) * DELAY / 60:.1f} minutes")
        return
    args.cache.parent.mkdir(parents=True, exist_ok=True)
    for index, label in enumerate(missing, 1):
        try:
            result = geocode(label)
        except Exception as exc:
            # Keep successful work and allow a safe resume after transient failures.
            args.cache.write_text(json.dumps(cache, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            raise SystemExit(f"Geocoding stopped at {label!r} ({index}/{len(missing)}): {exc}. Cache saved; rerun to resume.")
        cache[label] = result or {"coordinateStatus": "unresolved"}
        args.cache.write_text(json.dumps(cache, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        if index < len(missing):
            time.sleep(DELAY)
        print(f"[{index}/{len(missing)}] {'OK' if result else 'UNRESOLVED'}: {label}")

    # Build stop records and routes. A route is enabled only if every listed stop
    # has a coordinate; no guessed/fallback coordinates are inserted.
    stop_records: dict[str, dict] = {}
    label_to_id: dict[str, str] = {}
    for label in labels:
        result = cache.get(label) or {}
        if not isinstance(result.get("lat"), (int, float)) or not isinstance(result.get("lon"), (int, float)):
            continue
        existing_id = result.get("existingStopId")
        stop_id = existing_id or f"pdf-{slug(label)}"
        label_to_id[label] = stop_id
        if existing_id:
            continue
        stop_records[stop_id] = {
            "id": stop_id, "name": label, "shortName": label,
            "area": "Kolkata metropolitan area (approximate geocode)",
            "coords": [round(float(result["lat"]), 6), round(float(result["lon"]), 6)],
            "coordsVerified": False,
            "coordSource": "OpenStreetMap name geocoding; approximate and not field-verified",
            "coordinateStatus": result.get("coordinateStatus", "approximate_name_geocode"),
            "geocodeDisplayName": result.get("displayName", ""),
        }

    active_routes = []
    pending_routes = []
    for route in sequences["routes"]:
        missing_labels = [label for label in route["stops"] if label not in label_to_id]
        route_id = f"pdf-{slug(route['routeNumber'])}"
        if missing_labels:
            pending_routes.append({"routeNumber": route["routeNumber"], "missingStops": missing_labels})
            continue
        stop_ids = [label_to_id[label] for label in route["stops"]]
        active_routes.append({
            "id": route_id, "busNumber": route["routeNumber"],
            "sourcePdfRouteNumber": route["routeNumber"],
            "name": route["terminalText"].replace(" - ", " — "),
            "category": "WBTC", "operator": "West Bengal Transport Corporation (WBTC)",
            "originTerminal": route["terminalText"].split(" - ", 1)[0],
            "destinationTerminal": route["terminalText"].rsplit(" - ", 1)[-1],
            "direction": "PDF stop order (direction not independently verified)",
            "operatingStatus": "published_in_supplied_pdf_unverified",
            "liveStatusVerified": False,
            "sourceUrl": "user-supplied BUS_ROUTES_BACKEND_READY.pdf",
            "verificationStatus": "pdf_sequence_with_approximate_osm_geocodes",
            "stopIds": stop_ids,
            "officialStopSequence": route["stops"],
            "initialProgress": 0.18,
            "speedPerTick": 0.014,
            "baseEtaMinutes": 5,
            "nextHeadwayMinutes": 15,
            "routeDataNote": "Stop order comes from the supplied PDF; stop coordinates are approximate name geocodes; road geometry is an OSRM approximation, not verified WBTC service geometry.",
            "coordinateVerification": "unverified_approximate",
            "gpsDataSource": "simulated_not_vehicle_telemetry",
        })

    matched_existing_count = sum(1 for label in labels if label_to_id.get(label) and label_to_id[label] in {s["id"] for s in KOLKATA_STOPS})
    output = {
        "sourceFile": sequences.get("sourceFile"),
        "geocoder": "OpenStreetMap Nominatim-compatible endpoint",
        "coordinatePolicy": "Approximate stop-name geocodes; coordsVerified=false",
        "routeCountInSource": len(sequences["routes"]),
        "activeRouteCount": len(active_routes),
        "pendingRouteCount": len(pending_routes),
        "geocodedStopCount": len(stop_records) + matched_existing_count,
        "routes": active_routes,
        "stops": list(stop_records.values()),
        "pendingRoutes": pending_routes,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {args.output}: {len(active_routes)}/{len(sequences['routes'])} routes ready; {len(pending_routes)} pending")


if __name__ == "__main__":
    main()
