from __future__ import annotations

import math
from abc import ABC, abstractmethod
from typing import Any

from data.kolkata_routes import KOLKATA_ROUTES, STOP_BY_ID, BusRouteData, BusStopData


class GpsProvider(ABC):
    """Abstraction layer separating simulated GPS from future real-time GPS/GTFS-RT feeds."""

    mode: str = "unknown"

    @abstractmethod
    def get_buses_for_journey(self, source_id: str, destination_id: str) -> list[dict[str, Any]]:
        ...

    @abstractmethod
    def step(self) -> None:
        ...

    @abstractmethod
    def pause(self) -> None:
        ...

    @abstractmethod
    def resume(self) -> None:
        ...

    @abstractmethod
    def reset(self) -> None:
        ...


def interpolate_route_position(stop_ids: list[str], progress: float) -> dict[str, Any]:
    clamped = max(0.0, min(1.0, progress))
    max_idx = len(stop_ids) - 1
    float_index = clamped * max_idx
    idx_a = min(max_idx, math.floor(float_index))
    idx_b = min(max_idx, idx_a + 1)
    t = float_index - idx_a

    stop_a = STOP_BY_ID[stop_ids[idx_a]]
    stop_b = STOP_BY_ID[stop_ids[idx_b]]

    lat = stop_a["coords"][0] + (stop_b["coords"][0] - stop_a["coords"][0]) * t
    lng = stop_a["coords"][1] + (stop_b["coords"][1] - stop_a["coords"][1]) * t

    return {
        "coords": [round(lat, 6), round(lng, 6)],
        "floatIndex": float_index,
        "currentStop": stop_a,
        "previousStop": STOP_BY_ID[stop_ids[idx_a - 1]] if idx_a > 0 else None,
        "nextStop": stop_b,
    }


class SimulatedGpsEngine(GpsProvider):
    """Simulated GPS engine advancing buses along predefined ordered Kolkata routes."""

    mode: str = "simulated"

    def __init__(self) -> None:
        self.tick: int = 0
        self.paused: bool = False

    def step(self) -> None:
        if not self.paused:
            self.tick += 1

    def pause(self) -> None:
        self.paused = True

    def resume(self) -> None:
        self.paused = False

    def reset(self) -> None:
        self.tick = 0
        self.paused = False

    def get_buses_for_journey(self, source_id: str, destination_id: str) -> list[dict[str, Any]]:
        if (
            not source_id
            or not destination_id
            or source_id == destination_id
            or source_id not in STOP_BY_ID
            or destination_id not in STOP_BY_ID
        ):
            return []

        matches: list[dict[str, Any]] = []

        for route in KOLKATA_ROUTES:
            matches.extend(self._evaluate_route(route, source_id, destination_id))

        matches.sort(key=lambda b: b["etaToSourceMinutes"])
        return matches

    def _evaluate_route(
        self, route: BusRouteData, source_id: str, destination_id: str
    ) -> list[dict[str, Any]]:
        raw_stops = route["stopIds"]
        if source_id not in raw_stops or destination_id not in raw_stops:
            return []

        src_idx = raw_stops.index(source_id)
        dst_idx = raw_stops.index(destination_id)
        ordered_stop_ids = raw_stops if src_idx < dst_idx else list(reversed(raw_stops))

        ordered_src_idx = ordered_stop_ids.index(source_id)
        ordered_dst_idx = ordered_stop_ids.index(destination_id)
        preceding_idx = ordered_dst_idx - 1
        preceding_stop: BusStopData | None = (
            STOP_BY_ID[ordered_stop_ids[preceding_idx]] if preceding_idx >= 0 else None
        )

        stops_between = [
            STOP_BY_ID[sid] for sid in ordered_stop_ids[ordered_src_idx : ordered_dst_idx + 1]
        ]

        start_progress = max(
            0.0,
            ordered_src_idx / max(1, len(ordered_stop_ids) - 1) - 0.06,
        )
        simulated_progress = min(
            1.0,
            start_progress + self.tick * (route["speedPerTick"] * 2.2),
        )

        pos = interpolate_route_position(ordered_stop_ids, simulated_progress)
        stop_diff = max(1, ordered_dst_idx - ordered_src_idx)
        journey_span = max(0.001, float(ordered_dst_idx - ordered_src_idx))
        journey_progress_pct = round(
            max(0.0, min(100.0, ((pos["floatIndex"] - ordered_src_idx) / journey_span) * 100.0))
        )

        has_departed_preceding = (
            preceding_idx >= 0
            and pos["floatIndex"] > preceding_idx + 0.05
            and pos["floatIndex"] < ordered_dst_idx
        )
        has_reached_destination = pos["floatIndex"] >= ordered_dst_idx - 0.02

        eta_to_source = max(
            0,
            round(route["baseEtaMinutes"] + max(0.0, ordered_src_idx - pos["floatIndex"]) * 2.5),
        )
        trip_duration = stop_diff * 6 + 4

        return [
            {
                **route,
                "stopIds": ordered_stop_ids,
                "sourceStop": STOP_BY_ID[source_id],
                "destinationStop": STOP_BY_ID[destination_id],
                "precedingStop": preceding_stop,
                "precedingStopIndex": preceding_idx,
                "destinationIndex": ordered_dst_idx,
                "stopsBetween": stops_between,
                "etaToSourceMinutes": eta_to_source,
                "tripDurationMinutes": trip_duration,
                "isDirect": True,
                "currentStopFloatIndex": pos["floatIndex"],
                "currentStop": pos["currentStop"],
                "previousStop": pos["previousStop"],
                "currentCoords": pos["coords"],
                "nextStop": pos["nextStop"],
                "journeyProgressPercent": journey_progress_pct,
                "hasDepartedPrecedingStop": has_departed_preceding,
                "hasReachedDestination": has_reached_destination,
                "gpsMode": self.mode,
            }
        ]
