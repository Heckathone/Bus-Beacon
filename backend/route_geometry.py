"""Road-network route geometry service.

Uses OSRM's public demo server by default. This is a road-network approximation
using the driving profile, NOT verified WBTC bus-service geometry.
For production, configure a self-hosted OSRM instance or a provider/profile
explicitly suitable for buses.
"""
from __future__ import annotations

import asyncio
import json
import os
import time
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

from fastapi import HTTPException

from data.kolkata_routes import KOLKATA_ROUTES, STOP_BY_ID

OSRM_BASE_URL = os.getenv("OSRM_BASE_URL", "https://router.project-osrm.org").rstrip("/")
OSRM_PROFILE = os.getenv("OSRM_PROFILE", "driving")
OSRM_TIMEOUT_SECONDS = float(os.getenv("OSRM_TIMEOUT_SECONDS", "12"))
ROUTE_CACHE_TTL_SECONDS = int(os.getenv("ROUTE_CACHE_TTL_SECONDS", "86400"))
_MAX_WAYPOINTS = 80
_cache: dict[str, tuple[float, dict[str, Any]]] = {}
_locks: dict[str, asyncio.Lock] = {}


def _fetch_osrm(route_id: str, stop_ids: list[str]) -> dict[str, Any]:
    coords: list[tuple[float, float]] = []
    for stop_id in stop_ids:
        stop = STOP_BY_ID.get(stop_id)
        if not stop:
            raise HTTPException(status_code=422, detail=f"Route {route_id} references unknown stop '{stop_id}'.")
        lat, lon = stop["coords"]
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            raise HTTPException(status_code=422, detail=f"Invalid coordinates for stop '{stop_id}'.")
        point = (float(lon), float(lat))
        if not coords or point != coords[-1]:
            coords.append(point)

    if len(coords) < 2:
        raise HTTPException(status_code=422, detail="At least two distinct valid stops are required.")
    if len(coords) > _MAX_WAYPOINTS:
        raise HTTPException(status_code=422, detail=f"Route has too many waypoints (max {_MAX_WAYPOINTS}).")

    encoded = ";".join(f"{lon:.6f},{lat:.6f}" for lon, lat in coords)
    url = (
        f"{OSRM_BASE_URL}/route/v1/{quote(OSRM_PROFILE, safe='')}/{encoded}"
        "?overview=full&geometries=geojson&steps=false&alternatives=false"
    )
    request = Request(url, headers={"User-Agent": "BusBeacon/1.0 route-geometry"})
    try:
        with urlopen(request, timeout=OSRM_TIMEOUT_SECONDS) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"Routing service returned HTTP {exc.code}.") from exc
    except (URLError, TimeoutError, OSError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=502, detail="Road routing service is unavailable or returned invalid data.") from exc

    if payload.get("code") != "Ok" or not payload.get("routes"):
        raise HTTPException(status_code=422, detail=f"No road route found ({payload.get('code', 'unknown')}).")

    geometry = payload["routes"][0].get("geometry", {})
    raw = geometry.get("coordinates") if isinstance(geometry, dict) else None
    if not isinstance(raw, list) or len(raw) < 2:
        raise HTTPException(status_code=502, detail="Routing service returned incomplete route geometry.")

    lat_lng: list[list[float]] = []
    for pair in raw:
        if not isinstance(pair, list) or len(pair) < 2:
            continue
        lon, lat = float(pair[0]), float(pair[1])
        if not (-180 <= lon <= 180 and -90 <= lat <= 90):
            raise HTTPException(status_code=502, detail="Routing service returned out-of-range coordinates.")
        point = [lat, lon]
        if not lat_lng or point != lat_lng[-1]:
            lat_lng.append(point)

    if len(lat_lng) < 2:
        raise HTTPException(status_code=502, detail="Routing service returned unusable geometry.")

    route = payload["routes"][0]
    return {
        "routeId": route_id,
        "geometry": {"type": "LineString", "coordinates": [[p[1], p[0]] for p in lat_lng]},
        "coordinates": lat_lng,
        "distanceMeters": route.get("distance"),
        "durationSeconds": route.get("duration"),
        "geometrySource": "OpenStreetMap road network via OSRM",
        "geometryType": "road-network-approximation",
        "profile": OSRM_PROFILE,
        "isActualBusServiceGeometry": False,
        "notice": "Approximate road route using the configured OSRM profile; not verified against the operator's actual bus path.",
        "stopIds": stop_ids,
    }


async def get_route_geometry(route_id: str) -> dict[str, Any]:
    route = next((r for r in KOLKATA_ROUTES if r["id"] == route_id), None)
    if route is None:
        raise HTTPException(status_code=404, detail="Unknown route ID.")
    stop_ids = route.get("stopIds", [])
    if len(stop_ids) < 2:
        raise HTTPException(status_code=422, detail="This route has fewer than two mapped stops.")

    now = time.monotonic()
    cached = _cache.get(route_id)
    if cached and now - cached[0] < ROUTE_CACHE_TTL_SECONDS:
        return {**cached[1], "cached": True}

    lock = _locks.setdefault(route_id, asyncio.Lock())
    async with lock:
        now = time.monotonic()
        cached = _cache.get(route_id)
        if cached and now - cached[0] < ROUTE_CACHE_TTL_SECONDS:
            return {**cached[1], "cached": True}
        result = await asyncio.to_thread(_fetch_osrm, route_id, stop_ids)
        _cache[route_id] = (time.monotonic(), result)
        return {**result, "cached": False}
