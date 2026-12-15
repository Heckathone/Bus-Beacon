from __future__ import annotations

import bisect
import hashlib
import math
import random
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

from data.kolkata_routes import KOLKATA_ROUTES, STOP_BY_ID, BusRouteData, BusStopData

GPS_INTERVAL_SECONDS = 1.5
APPROACH_DISTANCE_METERS = 180.0
ARRIVING_DISTANCE_METERS = 45.0
MAX_ACCELERATION_MPS2 = 1.35


def haversine_m(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Distance between two (latitude, longitude) points in metres."""
    lat1, lon1, lat2, lon2 = map(math.radians, (*a, *b))
    dlat, dlon = lat2 - lat1, lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 6_371_000 * 2 * math.asin(min(1.0, math.sqrt(h)))


@dataclass
class VehicleState:
    route: BusRouteData
    coords: list[tuple[float, float]]
    cumulative_m: list[float]
    stop_offsets_m: list[float]
    distance_m: float
    speed_mps: float
    target_speed_mps: float
    rng: random.Random
    direction: int = 1
    dwell_remaining_s: float = 0.0
    dwelling_stop_id: str | None = None
    last_departed_stop_id: str | None = None
    seconds_since_departure: float = 0.0
    last_gps_update: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    movement_state: str = "accelerating"
    traffic_factor: float = 1.0
    eta_smoothing: dict[str, float] = field(default_factory=dict)
    visited_stop_ids: set[str] = field(default_factory=set)

    @property
    def total_m(self) -> float:
        return self.cumulative_m[-1] if self.cumulative_m else 0.0


class SimulatedGpsEngine:
    """One persistent, route-aware simulated vehicle state per catalog route."""

    mode = "simulated"

    def __init__(self) -> None:
        self.tick = 0
        self.paused = False
        self._vehicles: dict[str, VehicleState] = {}

    def set_route_geometry(self, route_id: str, coordinates: list[list[float]] | list[tuple[float, float]]) -> None:
        if route_id in self._vehicles:
            return
        route = next((r for r in KOLKATA_ROUTES if r["id"] == route_id), None)
        if route is None or len(coordinates) < 2:
            return
        coords = [(float(point[0]), float(point[1])) for point in coordinates]
        cumulative = [0.0]
        for a, b in zip(coords, coords[1:]):
            cumulative.append(cumulative[-1] + haversine_m(a, b))
        if cumulative[-1] <= 1:
            return

        stop_offsets: list[float] = []
        search_from = 0
        for stop_id in route.get("stopIds", []):
            stop = STOP_BY_ID.get(stop_id)
            if not stop:
                continue
            target = (float(stop["coords"][0]), float(stop["coords"][1]))
            offset, segment_index = self._project_stop_to_geometry(target, coords, cumulative, search_from)
            stop_offsets.append(offset)
            search_from = segment_index
        if len(stop_offsets) != len(route.get("stopIds", [])):
            return

        seed = int.from_bytes(hashlib.sha256(route_id.encode()).digest()[:8], "big")
        rng = random.Random(seed)
        start_fraction = (float(route.get("initialProgress", 0.15)) + (seed % 19) / 100) % 0.68 + 0.08
        cruise = 7.5 + ((seed >> 8) % 45) / 10
        self._vehicles[route_id] = VehicleState(
            route=route, coords=coords, cumulative_m=cumulative, stop_offsets_m=stop_offsets,
            distance_m=cumulative[-1] * start_fraction,
            speed_mps=cruise * 0.62, target_speed_mps=cruise, rng=rng,
        )

    def remove_route_geometry(self, route_id: str) -> None:
        self._vehicles.pop(route_id, None)

    def has_route_geometry(self, route_id: str) -> bool:
        return route_id in self._vehicles

    @staticmethod
    def _project_stop_to_geometry(
        target: tuple[float, float],
        coords: list[tuple[float, float]],
        cumulative_m: list[float],
        search_from: int,
    ) -> tuple[float, int]:
        """Project a stop onto the nearest forward polyline segment, including sub-vertex positions."""
        best_distance_sq = float("inf")
        best_offset = cumulative_m[search_from]
        best_segment = search_from
        lat_scale = 111_320.0
        lon_scale = lat_scale * math.cos(math.radians(target[0]))
        tx, ty = target[1] * lon_scale, target[0] * lat_scale
        for index in range(max(0, search_from), len(coords) - 1):
            a, b = coords[index], coords[index + 1]
            ax, ay = a[1] * lon_scale, a[0] * lat_scale
            bx, by = b[1] * lon_scale, b[0] * lat_scale
            dx, dy = bx - ax, by - ay
            length_sq = dx * dx + dy * dy
            portion = 0.0 if length_sq == 0 else max(0.0, min(1.0, ((tx - ax) * dx + (ty - ay) * dy) / length_sq))
            px, py = ax + portion * dx, ay + portion * dy
            distance_sq = (tx - px) ** 2 + (ty - py) ** 2
            if distance_sq < best_distance_sq:
                segment_length = cumulative_m[index + 1] - cumulative_m[index]
                best_distance_sq = distance_sq
                best_offset = cumulative_m[index] + portion * segment_length
                best_segment = index
        return best_offset, best_segment

    def get_route_segment(self, route_id: str, pickup_id: str, destination_id: str) -> dict[str, Any] | None:
        """Return a derived clipped route between two route stops in the requested direction."""
        state = self._vehicles.get(route_id)
        if state is None:
            return None
        stop_ids = list(state.route.get("stopIds", []))
        if pickup_id == destination_id:
            return None
        pairs = [(i, j) for i, stop in enumerate(stop_ids) if stop == pickup_id
                 for j, dest in enumerate(stop_ids) if dest == destination_id and j > i]
        reverse = False
        if pairs:
            pickup_index, destination_index = min(pairs, key=lambda pair: pair[1] - pair[0])
        else:
            reverse_pairs = [(i, j) for i, stop in enumerate(stop_ids) if stop == pickup_id
                             for j, dest in enumerate(stop_ids) if dest == destination_id and j < i]
            if not reverse_pairs:
                return None
            pickup_index, destination_index = min(reverse_pairs, key=lambda pair: pair[0] - pair[1])
            reverse = True
        pickup_offset = state.stop_offsets_m[pickup_index]
        destination_offset = state.stop_offsets_m[destination_index]
        start_m, end_m = sorted((pickup_offset, destination_offset))

        def point_at(distance_m: float) -> tuple[float, float]:
            segment = min(len(state.cumulative_m) - 2, max(0, bisect.bisect_right(state.cumulative_m, distance_m) - 1))
            segment_start, segment_end = state.cumulative_m[segment], state.cumulative_m[segment + 1]
            portion = 0.0 if segment_end == segment_start else (distance_m - segment_start) / (segment_end - segment_start)
            a, b = state.coords[segment], state.coords[segment + 1]
            return a[0] + (b[0] - a[0]) * portion, a[1] + (b[1] - a[1]) * portion

        segment_coords = [point_at(start_m)]
        segment_coords.extend(
            point for point, offset in zip(state.coords, state.cumulative_m)
            if start_m < offset < end_m
        )
        segment_coords.append(point_at(end_m))
        if reverse:
            ordered_ids = list(reversed(stop_ids[destination_index:pickup_index + 1]))
        else:
            ordered_ids = stop_ids[pickup_index:destination_index + 1]
        if reverse or pickup_offset > destination_offset:
            segment_coords.reverse()
        stops = [STOP_BY_ID[stop_id] for stop_id in ordered_ids]
        distance_m = abs(destination_offset - pickup_offset)
        intermediate_stops = stops[1:-1]
        duration_minutes = round((distance_m / 8.5 + len(intermediate_stops) * 9) / 60, 1)
        return {
            "routeId": route_id,
            "pickupStop": STOP_BY_ID[pickup_id],
            "destinationStop": STOP_BY_ID[destination_id],
            "stopIds": ordered_ids,
            "stops": stops,
            "intermediateStops": intermediate_stops,
            "coordinates": [[round(lat, 6), round(lon, 6)] for lat, lon in segment_coords],
            "distanceMeters": round(distance_m),
            "estimatedDurationMinutes": duration_minutes,
            "geometrySource": "OpenStreetMap road network via OSRM",
            "geometryType": "road-network-approximation",
        }

    def step(self, elapsed_s: float = GPS_INTERVAL_SECONDS) -> None:
        if self.paused:
            return
        dt = max(0.1, min(5.0, elapsed_s))
        self.tick += 1
        now = datetime.now(timezone.utc).isoformat()
        for state in self._vehicles.values():
            self._step_vehicle(state, dt, now)

    def _step_vehicle(self, state: VehicleState, dt: float, timestamp: str) -> None:
        total = state.total_m
        if total <= 1:
            return
        state.seconds_since_departure += dt
        if state.dwell_remaining_s > 0:
            state.dwell_remaining_s = max(0.0, state.dwell_remaining_s - dt)
            state.speed_mps = 0.0
            state.movement_state = "dwelling"
            if state.dwell_remaining_s == 0:
                state.last_departed_stop_id = state.dwelling_stop_id
                state.seconds_since_departure = 0.0
                state.dwelling_stop_id = None
                state.target_speed_mps = self._cruise_speed(state)
            state.last_gps_update = timestamp
            return

        # Deterministic but independent target changes model traffic without jittering coordinates.
        if self.tick % 20 == 1:
            slowdown = state.rng.random() < 0.16
            state.traffic_factor = state.rng.uniform(0.38, 0.72) if slowdown else state.rng.uniform(0.88, 1.08)
            state.target_speed_mps = self._cruise_speed(state) * state.traffic_factor

        ahead = self._next_stop_index(state)
        target_distance = state.stop_offsets_m[ahead] if ahead is not None else (total if state.direction > 0 else 0.0)
        remaining = abs(target_distance - state.distance_m)
        if remaining < 260:
            # Cap speed using a comfortable braking distance rather than snapping to a stop.
            braking_cap = math.sqrt(max(0.0, 2 * MAX_ACCELERATION_MPS2 * max(0.0, remaining - 5)))
            state.target_speed_mps = min(state.target_speed_mps, max(1.2, braking_cap))
            state.movement_state = "arriving" if remaining < APPROACH_DISTANCE_METERS else "decelerating"
        elif state.traffic_factor < 0.8:
            state.movement_state = "traffic_slowdown"
        else:
            state.movement_state = "accelerating" if state.speed_mps < state.target_speed_mps - 0.4 else "cruising"

        speed_delta = max(-MAX_ACCELERATION_MPS2 * dt, min(MAX_ACCELERATION_MPS2 * dt, state.target_speed_mps - state.speed_mps))
        state.speed_mps = max(0.0, min(16.0, state.speed_mps + speed_delta))
        travel = state.speed_mps * dt
        if remaining <= max(5.0, travel) and state.speed_mps <= 3.5 and ahead is not None:
            state.distance_m = target_distance
            stop_id = state.route["stopIds"][ahead]
            state.visited_stop_ids.add(stop_id)
            state.dwelling_stop_id = stop_id
            terminal = ahead in (0, len(state.stop_offsets_m) - 1)
            state.dwell_remaining_s = float(state.rng.uniform(15, 23) if terminal else state.rng.uniform(6, 12))
            state.speed_mps = 0.0
            state.movement_state = "dwelling"
            state.last_gps_update = timestamp
            return

        state.distance_m += travel * state.direction
        if state.distance_m >= total or state.distance_m <= 0:
            state.distance_m = max(0.0, min(total, state.distance_m))
            if "bidirectional" in str(state.route.get("direction", "")).casefold():
                state.direction *= -1
                state.movement_state = "turning_at_terminal"
            else:
                state.speed_mps = 0.0
                state.movement_state = "at_terminal"
        state.last_gps_update = timestamp

    @staticmethod
    def _cruise_speed(state: VehicleState) -> float:
        seed = int.from_bytes(hashlib.sha256(state.route["id"].encode()).digest()[8:12], "big")
        return 7.5 + (seed % 45) / 10

    @staticmethod
    def _next_stop_index(state: VehicleState) -> int | None:
        if state.direction > 0:
            index = bisect.bisect_right(state.stop_offsets_m, state.distance_m + 0.05)
            return index if index < len(state.stop_offsets_m) else None
        index = bisect.bisect_left(state.stop_offsets_m, state.distance_m - 0.05) - 1
        return index if index >= 0 else None

    def pause(self) -> None:
        self.paused = True

    def resume(self) -> None:
        self.paused = False

    def reset(self) -> None:
        self.tick = 0
        self.paused = False
        geometries = {rid: [[lat, lon] for lat, lon in state.coords] for rid, state in self._vehicles.items()}
        self._vehicles.clear()
        for route_id, geometry in geometries.items():
            self.set_route_geometry(route_id, geometry)

    def get_buses_for_journey(self, source_id: str, destination_id: str) -> list[dict[str, Any]]:
        if not source_id or not destination_id or source_id == destination_id:
            return []
        results = []
        for route_id, state in self._vehicles.items():
            ordered_ids, offsets = self._oriented_stops(state)
            if source_id not in ordered_ids or destination_id not in ordered_ids:
                continue
            source_indices = [i for i, stop_id in enumerate(ordered_ids) if stop_id == source_id]
            destination_indices = [i for i, stop_id in enumerate(ordered_ids) if stop_id == destination_id]
            pairs = [(src, dst) for src in source_indices for dst in destination_indices if dst > src]
            if not pairs:
                continue
            source_index, destination_index = min(pairs, key=lambda pair: pair[1] - pair[0])
            bus = self._serialize(state, source_id)
            preceding_index = destination_index - 1
            bus.update({
                "sourceStop": STOP_BY_ID[source_id], "destinationStop": STOP_BY_ID[destination_id],
                "precedingStop": STOP_BY_ID[ordered_ids[preceding_index]] if preceding_index >= 0 else None,
                "precedingStopIndex": preceding_index, "destinationIndex": destination_index,
                "stopsBetween": [STOP_BY_ID[sid] for sid in ordered_ids[source_index:destination_index + 1]],
                "etaToSourceMinutes": bus["etaToStationMinutes"] if bus["etaToStationMinutes"] is not None else 0,
                "tripDurationMinutes": max(1, round((offsets[destination_index] - offsets[source_index]) / 8.5 / 60)),
                "isDirect": True,
                "journeyProgressPercent": round(max(0.0, min(100.0, (bus["currentStopFloatIndex"] - source_index) / max(1, destination_index - source_index) * 100))),
                "hasDepartedPrecedingStop": preceding_index >= 0 and bus["currentStopFloatIndex"] > preceding_index + 0.05 and bus["currentStopFloatIndex"] < destination_index,
                "hasReachedDestination": bus["currentStopFloatIndex"] >= destination_index - 0.02,
            })
            results.append(bus)
        return sorted(results, key=lambda bus: (bus["etaToSourceMinutes"], bus["busNumber"]))

    def get_all_fleet_positions(self) -> list[dict[str, Any]]:
        """Return one current position for every route-backed simulated vehicle."""
        results: list[dict[str, Any]] = []
        for state in self._vehicles.values():
            ordered_ids, _ = self._oriented_stops(state)
            if not ordered_ids:
                continue
            progress_index = max(0, min(len(ordered_ids) - 1, bisect.bisect_right(
                self._oriented_stops(state)[1],
                state.distance_m if state.direction > 0 else state.total_m - state.distance_m,
            ) - 1))
            target_id = ordered_ids[min(progress_index + 1, len(ordered_ids) - 1)]
            bus = self._serialize(state, target_id)
            bus.update({
                "currentStop": STOP_BY_ID[ordered_ids[progress_index]],
                "nextStop": STOP_BY_ID[target_id],
                "directionOfTravel": f"{STOP_BY_ID[ordered_ids[0]]['shortName']} → {STOP_BY_ID[ordered_ids[-1]]['shortName']}",
            })
            results.append(bus)
        return sorted(results, key=lambda item: str(item.get("busNumber", item.get("id", ""))))

    def get_buses_for_station(self, station_id: str) -> list[dict[str, Any]]:
        if not station_id or station_id not in STOP_BY_ID:
            return []
        results = []
        for state in self._vehicles.values():
            if station_id not in state.route.get("stopIds", []):
                continue
            ordered_ids, _ = self._oriented_stops(state)
            if station_id not in ordered_ids:
                continue
            bus = self._serialize(state, station_id)
            station_index = ordered_ids.index(station_id)
            terminal_id = ordered_ids[-1]
            bus.update({
                "sourceStop": STOP_BY_ID[station_id], "destinationStop": STOP_BY_ID[terminal_id],
                "precedingStop": STOP_BY_ID[ordered_ids[station_index - 1]] if station_index > 0 else None,
                "precedingStopIndex": max(0, station_index - 1), "destinationIndex": len(ordered_ids) - 1,
                "stopsBetween": [STOP_BY_ID[sid] for sid in ordered_ids[station_index:]],
                "etaToSourceMinutes": bus["etaToStationMinutes"] if bus["etaToStationMinutes"] is not None else 0,
                "tripDurationMinutes": max(1, round(state.total_m / 8.5 / 60)), "isDirect": True,
                "journeyProgressPercent": 0,
                "hasDepartedPrecedingStop": bus["stationStatus"] == "JUST_DEPARTED",
                "hasReachedDestination": bus["stationStatus"] == "AT_STATION",
            })
            results.append(bus)
        return sorted(results, key=lambda bus: (bus["etaToStationMinutes"] is None, bus["etaToStationMinutes"] or 0, bus["busNumber"]))

    def _oriented_stops(self, state: VehicleState) -> tuple[list[str], list[float]]:
        ids = list(state.route.get("stopIds", []))
        offsets = list(state.stop_offsets_m)
        if state.direction < 0:
            ids.reverse()
            offsets = [state.total_m - offset for offset in reversed(offsets)]
        return ids, offsets

    def _coordinates_at(self, state: VehicleState) -> tuple[float, float]:
        index = min(len(state.cumulative_m) - 2, max(0, bisect.bisect_right(state.cumulative_m, state.distance_m) - 1))
        start, end = state.cumulative_m[index], state.cumulative_m[index + 1]
        portion = 0 if end == start else (state.distance_m - start) / (end - start)
        a, b = state.coords[index], state.coords[index + 1]
        return (a[0] + (b[0] - a[0]) * portion, a[1] + (b[1] - a[1]) * portion)

    def _serialize(self, state: VehicleState, target_station_id: str) -> dict[str, Any]:
        ids, offsets = self._oriented_stops(state)
        directed_distance = state.distance_m if state.direction > 0 else state.total_m - state.distance_m
        progress_index = max(0, bisect.bisect_right(offsets, directed_distance) - 1)
        if progress_index >= len(ids) - 1:
            float_index = float(len(ids) - 1)
        else:
            segment = max(1.0, offsets[progress_index + 1] - offsets[progress_index])
            float_index = progress_index + max(0.0, min(1.0, (directed_distance - offsets[progress_index]) / segment))
        current_id = ids[min(progress_index, len(ids) - 1)]
        next_id = ids[min(progress_index + 1, len(ids) - 1)]
        previous_id = ids[progress_index - 1] if progress_index > 0 else None
        target_offset = offsets[ids.index(target_station_id)] if target_station_id in ids else None
        ahead = target_offset is not None and target_offset >= directed_distance - 1.0
        distance_to_target = abs(target_offset - directed_distance) if target_offset is not None else None
        at_target = state.dwell_remaining_s > 0 and state.dwelling_stop_id == target_station_id
        just_departed = state.last_departed_stop_id == target_station_id and state.seconds_since_departure < 90
        if target_offset is None:
            status = "NOT_REACHABLE"
        elif at_target:
            status = "AT_STATION"
        elif just_departed:
            status = "JUST_DEPARTED"
        elif ahead and distance_to_target is not None and distance_to_target <= ARRIVING_DISTANCE_METERS:
            status = "ARRIVING"
        elif ahead:
            status = "APPROACHING"
        elif target_station_id in state.visited_stop_ids:
            status = "PASSED"
        else:
            status = "NOT_REACHABLE"

        eta: float | None = None
        if ahead and not at_target and distance_to_target is not None:
            expected_mps = max(4.0, (state.speed_mps * 0.55 + state.target_speed_mps * 0.45) * 0.88)
            travel_seconds = distance_to_target / expected_mps
            lo, hi = sorted((directed_distance, target_offset))
            dwell_stops = sum(1 for offset in offsets if lo < offset < hi)
            raw_eta = (travel_seconds + dwell_stops * 9 + (state.dwell_remaining_s if state.dwell_remaining_s else 0)) / 60
            prior_eta = state.eta_smoothing.get(target_station_id)
            if status == "ARRIVING":
                eta = round(min(0.8, raw_eta), 1)
            elif prior_eta is None:
                eta = round(raw_eta, 1)
            else:
                eta = round(prior_eta + max(-0.25, min(0.25, raw_eta - prior_eta)), 1)
            state.eta_smoothing[target_station_id] = eta
        elif status == "AT_STATION":
            eta = 0.0
            state.eta_smoothing[target_station_id] = eta
        elif target_offset is not None:
            state.eta_smoothing.pop(target_station_id, None)

        coord = self._coordinates_at(state)
        path_index = min(len(state.coords) - 2, max(0, bisect.bisect_right(state.cumulative_m, state.distance_m) - 1))
        if state.direction > 0:
            origin, target = state.coords[path_index], state.coords[path_index + 1]
        else:
            origin, target = state.coords[path_index + 1], state.coords[path_index]
        bearing = math.degrees(math.atan2(
            math.sin(math.radians(target[1] - origin[1])) * math.cos(math.radians(target[0])),
            math.cos(math.radians(origin[0])) * math.sin(math.radians(target[0])) - math.sin(math.radians(origin[0])) * math.cos(math.radians(target[0])) * math.cos(math.radians(target[1] - origin[1])),
        ))
        seconds_to_target = max(0, int(state.dwell_remaining_s)) if at_target else (round(eta * 60) if eta is not None else None)
        return {
            **state.route, "stopIds": ids, "currentCoords": [round(coord[0], 6), round(coord[1], 6)],
            "currentStopFloatIndex": float_index, "currentStop": STOP_BY_ID[current_id],
            "previousStop": STOP_BY_ID[previous_id] if previous_id else None, "nextStop": STOP_BY_ID[next_id],
            "currentSpeedKph": round(state.speed_mps * 3.6, 1), "directionOfTravel": f"{STOP_BY_ID[ids[0]]['shortName']} → {STOP_BY_ID[ids[-1]]['shortName']}",
            "headingDegrees": round((bearing + 360) % 360, 1), "movementState": state.movement_state,
            "stationStatus": status, "etaToStationMinutes": eta, "departureEtaSeconds": seconds_to_target if at_target else None,
            "distanceToStationMeters": round(distance_to_target, 1) if distance_to_target is not None else None,
            "lastGpsUpdate": state.last_gps_update, "gpsMode": self.mode,
            "hasDepartedPrecedingStop": just_departed, "hasReachedDestination": at_target,
        }

