from __future__ import annotations

import unittest

from data.kolkata_routes import KOLKATA_ROUTES, STOP_BY_ID
from gps_engine import GPS_INTERVAL_SECONDS, SimulatedGpsEngine, haversine_m


def road_shape(route_id: str) -> list[list[float]]:
    route = next(route for route in KOLKATA_ROUTES if route["id"] == route_id)
    stops = [STOP_BY_ID[stop_id]["coords"] for stop_id in route["stopIds"]]
    points: list[list[float]] = []
    for a, b in zip(stops, stops[1:]):
        points.append(list(a))
        points.append([(a[0] + b[0]) / 2 + 0.00012, (a[1] + b[1]) / 2])
    points.append(list(stops[-1]))
    return points


class GpsEngineTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = SimulatedGpsEngine()
        self.route = next(route for route in KOLKATA_ROUTES if route["id"] == "wbtc-ac-2")
        self.engine.set_route_geometry(self.route["id"], road_shape(self.route["id"]))
        self.state = self.engine._vehicles[self.route["id"]]

    def test_position_advances_on_loaded_road_geometry_and_never_jumps(self) -> None:
        station_id = "wbtc-stop-lake-town-xing"
        previous = self.engine.get_buses_for_station(station_id)[0]["currentCoords"]
        for _ in range(8):
            old_speed = self.state.speed_mps
            self.engine.step()
            self.assertLessEqual(abs(self.state.speed_mps - old_speed), 1.35 * GPS_INTERVAL_SECONDS + 1e-6)
            current = self.engine.get_buses_for_station(station_id)[0]["currentCoords"]
            self.assertLess(haversine_m(tuple(previous), tuple(current)), 40)
            previous = current

    def test_route_segment_clips_polyline_and_supports_reverse_direction(self) -> None:
        stop_ids = self.route["stopIds"]
        forward = self.engine.get_route_segment(self.route["id"], stop_ids[1], stop_ids[4])
        reverse = self.engine.get_route_segment(self.route["id"], stop_ids[4], stop_ids[1])
        self.assertIsNotNone(forward)
        self.assertIsNotNone(reverse)
        assert forward is not None and reverse is not None
        self.assertEqual(forward["stopIds"], stop_ids[1:5])
        self.assertEqual(forward["coordinates"][0], list(STOP_BY_ID[stop_ids[1]]["coords"]))
        self.assertEqual(forward["coordinates"][-1], list(STOP_BY_ID[stop_ids[4]]["coords"]))
        self.assertEqual(reverse["coordinates"], list(reversed(forward["coordinates"])))
        self.assertEqual(forward["intermediateStops"], forward["stops"][1:-1])

    def test_stop_projection_supports_a_position_between_vertices(self) -> None:
        coords = [(22.0, 88.0), (22.001, 88.0), (22.002, 88.0)]
        cumulative = [0.0, haversine_m(coords[0], coords[1]), haversine_m(coords[0], coords[2])]
        offset, segment = self.engine._project_stop_to_geometry((22.0005, 88.00001), coords, cumulative, 0)
        self.assertEqual(segment, 0)
        self.assertAlmostEqual(offset, cumulative[1] / 2, delta=2)

    def test_station_status_transitions_use_route_distance_and_direction(self) -> None:
        station_id = "wbtc-stop-lake-town-xing"
        station_index = self.route["stopIds"].index(station_id)
        offset = self.state.stop_offsets_m[station_index]

        self.state.distance_m = offset - 500
        self.state.direction = 1
        self.state.speed_mps = 7
        bus = self.engine.get_buses_for_station(station_id)[0]
        self.assertEqual(bus["stationStatus"], "APPROACHING")
        self.assertGreater(bus["etaToStationMinutes"], 0)

        self.state.distance_m = offset - 30
        bus = self.engine.get_buses_for_station(station_id)[0]
        self.assertEqual(bus["stationStatus"], "ARRIVING")
        self.assertGreaterEqual(bus["etaToStationMinutes"], 0)

        self.state.distance_m = offset
        self.state.speed_mps = 0
        self.state.dwell_remaining_s = 8
        self.state.dwelling_stop_id = station_id
        bus = self.engine.get_buses_for_station(station_id)[0]
        self.assertEqual(bus["stationStatus"], "AT_STATION")
        self.assertEqual(bus["departureEtaSeconds"], 8)

        self.state.dwell_remaining_s = 0
        self.state.distance_m = offset + 20
        self.state.last_departed_stop_id = station_id
        self.state.seconds_since_departure = 15
        self.state.visited_stop_ids.add(station_id)
        bus = self.engine.get_buses_for_station(station_id)[0]
        self.assertEqual(bus["stationStatus"], "JUST_DEPARTED")

        self.state.seconds_since_departure = 120
        bus = self.engine.get_buses_for_station(station_id)[0]
        self.assertEqual(bus["stationStatus"], "PASSED")
        self.assertIsNone(bus["etaToStationMinutes"])

    def test_eta_changes_are_smoothed_between_gps_fixes(self) -> None:
        index = self.route["stopIds"].index("wbtc-stop-lake-town-xing")
        self.state.distance_m = self.state.stop_offsets_m[index] - 700
        self.state.direction = 1
        self.state.speed_mps = 8
        station_id = "wbtc-stop-lake-town-xing"
        first = self.engine.get_buses_for_station(station_id)[0]["etaToStationMinutes"]
        self.engine.step()
        second = self.engine.get_buses_for_station(station_id)[0]["etaToStationMinutes"]
        self.assertIsNotNone(first)
        self.assertIsNotNone(second)
        self.assertLessEqual(abs(first - second), 0.25)

    def test_bus_dwells_at_waypoint_with_longer_terminal_stops(self) -> None:
        mid_index = 5
        mid_offset = self.state.stop_offsets_m[mid_index]
        self.state.distance_m = mid_offset - 2.0
        self.state.speed_mps = 1.0
        self.state.target_speed_mps = 1.0
        self.engine.step()
        self.assertEqual(self.state.movement_state, "dwelling")
        self.assertGreaterEqual(self.state.dwell_remaining_s, 6)
        self.assertLessEqual(self.state.dwell_remaining_s, 12)

        self.state.dwell_remaining_s = 0
        last_offset = self.state.stop_offsets_m[-1]
        self.state.distance_m = last_offset - 2.0
        self.state.speed_mps = 1.0
        self.state.target_speed_mps = 1.0
        self.engine.step()
        self.assertGreaterEqual(self.state.dwell_remaining_s, 15)
        self.assertLessEqual(self.state.dwell_remaining_s, 23)

    def test_reverse_direction_respects_ordered_route_sequence(self) -> None:
        station_id = "wbtc-stop-lake-town-xing"
        index = self.route["stopIds"].index(station_id)
        offset = self.state.stop_offsets_m[index]
        self.state.direction = -1
        self.state.distance_m = offset + 300
        bus = self.engine.get_buses_for_station(station_id)[0]
        self.assertEqual(bus["stationStatus"], "APPROACHING")
        self.assertEqual(bus["stopIds"][0], self.route["stopIds"][-1])
        self.assertGreaterEqual(bus["headingDegrees"], 0)

    def test_unserved_station_is_not_reachable_and_eta_is_not_fabricated(self) -> None:
        buses = self.engine.get_buses_for_station("joka")
        self.assertEqual(buses, [])
        bus = self.engine._serialize(self.state, "joka")
        self.assertEqual(bus["stationStatus"], "NOT_REACHABLE")
        self.assertIsNone(bus["etaToStationMinutes"])

    def test_station_behind_initial_position_is_not_called_passed_without_a_visit(self) -> None:
        index = self.route["stopIds"].index("wbtc-stop-lake-town-xing")
        self.state.direction = 1
        self.state.distance_m = self.state.stop_offsets_m[index] + 250
        self.state.visited_stop_ids.clear()
        bus = self.engine.get_buses_for_station("wbtc-stop-lake-town-xing")[0]
        self.assertEqual(bus["stationStatus"], "NOT_REACHABLE")

    def test_admin_fleet_positions_include_each_loaded_vehicle_once(self) -> None:
        self.engine.set_route_geometry("wbtc-ac-30", road_shape("wbtc-ac-30"))
        buses = self.engine.get_all_fleet_positions()
        self.assertEqual({bus["id"] for bus in buses}, {"wbtc-ac-2", "wbtc-ac-30"})
        for bus in buses:
            self.assertEqual(len(bus["currentCoords"]), 2)
            self.assertIsNotNone(bus["currentStop"])
            self.assertIsNotNone(bus["nextStop"])
            self.assertEqual(bus["gpsMode"], "simulated")

    def test_station_wide_results_include_distinct_routes_and_persistent_state(self) -> None:
        self.engine.set_route_geometry("wbtc-ac-30", road_shape("wbtc-ac-30"))
        first_ids = {bus["id"] for bus in self.engine.get_buses_for_station("kankurgachi")}
        self.assertTrue({"wbtc-ac-2", "wbtc-ac-30"}.issubset(first_ids))
        self.engine.step()
        positions = {bus["id"]: bus["currentCoords"] for bus in self.engine.get_buses_for_station("kankurgachi")}
        self.assertEqual(set(positions), first_ids)

    def test_reset_is_deterministic_and_pause_freezes_state(self) -> None:
        initial_distance = self.state.distance_m
        self.engine.pause()
        self.engine.step()
        self.assertEqual(self.state.distance_m, initial_distance)
        self.engine.resume()
        self.engine.step()
        self.engine.reset()
        self.assertAlmostEqual(self.engine._vehicles[self.route["id"]].distance_m, initial_distance)


if __name__ == "__main__":
    unittest.main()
