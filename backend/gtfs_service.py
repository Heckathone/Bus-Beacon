"""Cached, defensive reader for a community WBTC GTFS Schedule feed.

Source-provided shapes are never modified or labelled as official/verified.
Generated fallback geometry is returned separately with explicit provenance.
"""
from __future__ import annotations

import csv
import io
import json
import os
import threading
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from collections import defaultdict
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_FEED = ROOT / "backend" / "data" / "gtfs" / "wbtc.zip"
FEED_PATH = Path(os.getenv("BUS_BEACON_GTFS_PATH", str(DEFAULT_FEED)))
SOURCE_URL = "https://maps.reclaim.city/gtfs/wbtc.zip"
SOURCE_REPOSITORY = "https://github.com/reclaimchennai/India_GTFS"


def _rows(zf: zipfile.ZipFile, filename: str) -> list[dict[str, str]]:
    try:
        raw = zf.read(filename)
    except KeyError:
        return []
    with io.TextIOWrapper(io.BytesIO(raw), encoding="utf-8-sig", newline="") as stream:
        return [{str(k): (v or "").strip() for k, v in row.items() if k is not None}
                for row in csv.DictReader(stream)]


def _coord(lat: str, lon: str) -> tuple[float, float] | None:
    try:
        y, x = float(lat), float(lon)
    except (TypeError, ValueError):
        return None
    if not (-90 <= y <= 90 and -180 <= x <= 180):
        return None
    return (x, y)  # GeoJSON order: longitude, latitude


class GTFSFeed:
    def __init__(self, path: Path):
        self.path = path
        self.loaded = False
        self.error: str | None = None
        self.agencies: list[dict[str, Any]] = []
        self.routes: dict[str, dict[str, Any]] = {}
        self.trips: dict[str, dict[str, Any]] = {}
        self.stops: dict[str, dict[str, Any]] = {}
        self.stop_times: dict[str, list[dict[str, Any]]] = defaultdict(list)
        self.shapes: dict[str, list[list[float]]] = {}

    def load(self) -> None:
        if self.loaded:
            return
        self.loaded = True
        if not self.path.is_file():
            self.error = f"GTFS feed not installed at {self.path}"
            return
        try:
            with zipfile.ZipFile(self.path) as zf:
                required = {"agency.txt", "routes.txt", "trips.txt", "stops.txt", "stop_times.txt"}
                missing = required - set(zf.namelist())
                if missing:
                    raise ValueError("Missing required GTFS files: " + ", ".join(sorted(missing)))
                self.agencies = _rows(zf, "agency.txt")
                for row in _rows(zf, "routes.txt"):
                    rid = row.get("route_id")
                    if rid:
                        self.routes[rid] = row
                for row in _rows(zf, "trips.txt"):
                    tid = row.get("trip_id")
                    if tid and row.get("route_id") in self.routes:
                        self.trips[tid] = row
                for row in _rows(zf, "stops.txt"):
                    sid = row.get("stop_id")
                    c = _coord(row.get("stop_lat", ""), row.get("stop_lon", ""))
                    if sid and c:
                        self.stops[sid] = {**row, "coordinates": list(c)}
                for row in _rows(zf, "stop_times.txt"):
                    tid, sid = row.get("trip_id"), row.get("stop_id")
                    if tid in self.trips and sid in self.stops:
                        try:
                            seq = int(row.get("stop_sequence", ""))
                        except ValueError:
                            continue
                        self.stop_times[tid].append({**row, "_sequence": seq})
                for rows in self.stop_times.values():
                    rows.sort(key=lambda r: r["_sequence"])
                shape_points: dict[str, list[tuple[int, list[float]]]] = defaultdict(list)
                for row in _rows(zf, "shapes.txt"):
                    sid = row.get("shape_id")
                    c = _coord(row.get("shape_pt_lat", ""), row.get("shape_pt_lon", ""))
                    try:
                        seq = int(row.get("shape_pt_sequence", ""))
                    except ValueError:
                        continue
                    if sid and c:
                        shape_points[sid].append((seq, list(c)))
                self.shapes = {sid: [p for _, p in sorted(points)]
                               for sid, points in shape_points.items() if len(points) >= 2}
        except (OSError, zipfile.BadZipFile, ValueError, KeyError) as exc:
            self.error = str(exc)
            self.routes.clear(); self.trips.clear(); self.stops.clear()
            self.stop_times.clear(); self.shapes.clear()

    def route_trips(self, route_id: str) -> list[dict[str, Any]]:
        return [t for t in self.trips.values() if t.get("route_id") == route_id]

    def trip_stops(self, trip_id: str) -> list[dict[str, Any]]:
        return [{**self.stops[r["stop_id"]], "stop_sequence": r["_sequence"],
                 "arrival_time": r.get("arrival_time", ""),
                 "departure_time": r.get("departure_time", "")}
                for r in self.stop_times.get(trip_id, []) if r["stop_id"] in self.stops]

    def source_geometry(self, trip: dict[str, Any]) -> dict[str, Any] | None:
        pts = self.shapes.get(trip.get("shape_id", ""))
        if not pts:
            return None
        return {"type": "Feature", "geometry": {"type": "LineString", "coordinates": pts},
                "properties": {"trip_id": trip["trip_id"], "route_id": trip["route_id"],
                               "shape_id": trip.get("shape_id"), "geometry_source": "gtfs_shape",
                               "provenance": "Community-maintained WBTC GTFS; not officially verified by WBTC."}}

    def route_summary(self, route_id: str) -> dict[str, Any]:
        route = self.routes[route_id]
        trips = self.route_trips(route_id)
        return {"route_id": route_id, "route_short_name": route.get("route_short_name", ""),
                "route_long_name": route.get("route_long_name", ""),
                "route_desc": route.get("route_desc", ""), "route_type": route.get("route_type", ""),
                "agency_id": route.get("agency_id", ""), "trip_count": len(trips),
                "directions": sorted({t.get("direction_id", "unknown") for t in trips}),
                "source": "community_maintained_wbtc_gtfs"}

    def geometry(self, trip: dict[str, Any], allow_fallback: bool = True) -> dict[str, Any]:
        feature = self.source_geometry(trip)
        if feature:
            return feature
        stops = self.trip_stops(trip["trip_id"])
        coords = [s["coordinates"] for s in stops]
        if allow_fallback and len(coords) >= 2:
            routed = _osrm_route(coords)
            if routed:
                return {"type": "Feature", "geometry": routed,
                        "properties": {"trip_id": trip["trip_id"], "route_id": trip["route_id"],
                                       "geometry_source": "generated_road_routing_fallback",
                                       "provenance": "Generated from stop coordinates using OSRM; not GTFS source geometry."}}
            return {"type": "Feature", "geometry": {"type": "LineString", "coordinates": coords},
                    "properties": {"trip_id": trip["trip_id"], "route_id": trip["route_id"],
                                   "geometry_source": "generated_straight_line_approximation",
                                   "provenance": "Generated from GTFS stop coordinates; not road-aligned or source geometry."}}
        return {"type": "Feature", "geometry": None,
                "properties": {"trip_id": trip["trip_id"], "route_id": trip["route_id"],
                               "geometry_source": "unavailable", "provenance": "No valid GTFS shape or fallback geometry."}}


def _osrm_route(coords: list[list[float]]) -> dict[str, Any] | None:
    if len(coords) < 2:
        return None
    # OSRM has a URL length limit; request only reasonable stop sequences.
    if len(coords) > 80:
        return None
    encoded = ";".join(f"{x},{y}" for x, y in coords)
    url = "https://router.project-osrm.org/route/v1/driving/" + encoded + "?overview=full&geometries=geojson&steps=false"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "BusBeacon/1.0 (GTFS geometry fallback)"})
        with urllib.request.urlopen(req, timeout=5) as response:
            payload = json.loads(response.read().decode("utf-8"))
        route = payload.get("routes", [{}])[0]
        geometry = route.get("geometry")
        if payload.get("code") == "Ok" and geometry and len(geometry.get("coordinates", [])) >= 2:
            return geometry
    except (OSError, ValueError, KeyError, IndexError, urllib.error.URLError):
        pass
    return None


_lock = threading.Lock()
_feed: GTFSFeed | None = None

def get_feed() -> GTFSFeed:
    global _feed
    with _lock:
        if _feed is None or _feed.path != FEED_PATH or (_feed.path.exists() and not _feed.loaded):
            _feed = GTFSFeed(FEED_PATH)
        _feed.load()
        return _feed


def reload_feed() -> GTFSFeed:
    global _feed
    with _lock:
        _feed = GTFSFeed(FEED_PATH)
        _feed.load()
        return _feed
