import csv
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from backend.gtfs_service import GTFSFeed


def write_csv(zf, name, rows):
    if not rows:
        return
    import io
    stream = io.StringIO()
    writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
    writer.writeheader(); writer.writerows(rows)
    zf.writestr(name, stream.getvalue())


class GTFSParserTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = Path(self.temp.name) / "wbtc.zip"
        with zipfile.ZipFile(self.path, "w") as z:
            write_csv(z, "agency.txt", [{"agency_id":"a", "agency_name":"WBTC community feed", "agency_url":"https://example.test", "agency_timezone":"Asia/Kolkata"}])
            write_csv(z, "routes.txt", [{"route_id":"r1", "agency_id":"a", "route_short_name":"S1", "route_type":"3"}])
            write_csv(z, "trips.txt", [
                {"route_id":"r1", "service_id":"wk", "trip_id":"out", "direction_id":"0", "shape_id":"shape-out"},
                {"route_id":"r1", "service_id":"wk", "trip_id":"back", "direction_id":"1", "shape_id":"shape-back"},
                {"route_id":"r1", "service_id":"wk", "trip_id":"missing", "direction_id":"0", "shape_id":"absent"},
            ])
            write_csv(z, "stops.txt", [
                {"stop_id":"s1", "stop_name":"One", "stop_lat":"22.5", "stop_lon":"88.3"},
                {"stop_id":"s2", "stop_name":"Two", "stop_lat":"22.6", "stop_lon":"88.4"},
                {"stop_id":"bad", "stop_name":"Bad", "stop_lat":"999", "stop_lon":"88"},
            ])
            write_csv(z, "stop_times.txt", [
                {"trip_id":"out", "stop_id":"s2", "stop_sequence":"2", "arrival_time":"10:10:00"},
                {"trip_id":"out", "stop_id":"s1", "stop_sequence":"1", "arrival_time":"10:00:00"},
                {"trip_id":"back", "stop_id":"s1", "stop_sequence":"1", "arrival_time":"11:00:00"},
                {"trip_id":"back", "stop_id":"s2", "stop_sequence":"2", "arrival_time":"11:10:00"},
                {"trip_id":"missing", "stop_id":"s1", "stop_sequence":"1", "arrival_time":"12:00:00"},
                {"trip_id":"missing", "stop_id":"s2", "stop_sequence":"2", "arrival_time":"12:10:00"},
            ])
            write_csv(z, "shapes.txt", [
                {"shape_id":"shape-out", "shape_pt_lat":"22.5", "shape_pt_lon":"88.3", "shape_pt_sequence":"2"},
                {"shape_id":"shape-out", "shape_pt_lat":"22.4", "shape_pt_lon":"88.2", "shape_pt_sequence":"1"},
                {"shape_id":"shape-back", "shape_pt_lat":"22.6", "shape_pt_lon":"88.4", "shape_pt_sequence":"1"},
                {"shape_id":"shape-back", "shape_pt_lat":"22.5", "shape_pt_lon":"88.3", "shape_pt_sequence":"2"},
            ])
        self.feed = GTFSFeed(self.path); self.feed.load()

    def tearDown(self):
        self.temp.cleanup()

    def test_route_trip_and_direction_association(self):
        self.assertEqual({t["trip_id"] for t in self.feed.route_trips("r1")}, {"out", "back", "missing"})
        self.assertEqual(self.feed.route_summary("r1")["directions"], ["0", "1"])

    def test_stops_are_sorted_by_stop_sequence(self):
        self.assertEqual([s["stop_id"] for s in self.feed.trip_stops("out")], ["s1", "s2"])

    def test_shapes_are_sorted_and_geojson_lon_lat(self):
        geometry = self.feed.source_geometry(self.feed.trips["out"])
        self.assertEqual(geometry["geometry"]["coordinates"], [[88.2, 22.4], [88.3, 22.5]])
        self.assertEqual(geometry["properties"]["geometry_source"], "gtfs_shape")

    def test_missing_shape_has_separate_labelled_fallback(self):
        with patch("backend.gtfs_service._osrm_route", return_value=None):
            geometry = self.feed.geometry(self.feed.trips["missing"])
        self.assertEqual(geometry["properties"]["geometry_source"], "generated_straight_line_approximation")
        self.assertEqual(geometry["geometry"]["type"], "LineString")

    def test_invalid_stop_coordinates_are_rejected(self):
        self.assertNotIn("bad", self.feed.stops)

    def test_direction_trip_geometry_is_independent(self):
        self.assertEqual(self.feed.source_geometry(self.feed.trips["out"])["geometry"]["coordinates"][0], [88.2, 22.4])
        self.assertEqual(self.feed.source_geometry(self.feed.trips["back"])["geometry"]["coordinates"][0], [88.4, 22.6])

    def test_route_geometry_api_filters_directions_and_returns_geojson(self):
        import sys
        backend_dir = str(Path(__file__).resolve().parents[1] / "backend")
        if backend_dir not in sys.path:
            sys.path.insert(0, backend_dir)
        import main
        with patch.object(main, "get_feed", return_value=self.feed):
            outbound = main.gtfs_route_geometry("r1", direction_id="0")
            inbound = main.gtfs_route_geometry("r1", direction_id="1")
        self.assertEqual(outbound["geometry"]["type"], "MultiLineString")
        self.assertEqual(outbound["properties"]["direction_id"], "0")
        self.assertEqual(inbound["properties"]["direction_id"], "1")
        self.assertEqual(inbound["geometry"]["coordinates"][0], [88.4, 22.6])


if __name__ == "__main__":
    unittest.main()
