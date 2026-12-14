"""Unit tests for route geometry validation and GeoJSON conversion."""
import json
import unittest
from unittest.mock import patch

from route_geometry import _fetch_osrm


class FakeResponse:
    def __init__(self, payload):
        self.payload = payload

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def read(self):
        return json.dumps(self.payload).encode("utf-8")


class RouteGeometryTests(unittest.TestCase):
    @patch("route_geometry.urlopen")
    def test_returns_ordered_lat_lon_and_deduplicates_adjacent_points(self, mocked):
        mocked.return_value = FakeResponse({
            "code": "Ok",
            "routes": [{
                "distance": 1234,
                "duration": 321,
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[88.35, 22.57], [88.36, 22.58], [88.36, 22.58], [88.37, 22.59]],
                },
            }],
        })
        result = _fetch_osrm("wbtc-test", ["howrah-station", "howrah-bridge-east"])
        self.assertEqual(result["coordinates"], [[22.57, 88.35], [22.58, 88.36], [22.59, 88.37]])
        self.assertEqual(result["geometry"]["coordinates"][0], [88.35, 22.57])
        self.assertFalse(result["isActualBusServiceGeometry"])
        self.assertEqual(result["distanceMeters"], 1234)

    def test_unknown_stop_is_rejected_before_network_call(self):
        with patch("route_geometry.urlopen") as mocked:
            with self.assertRaises(Exception):
                _fetch_osrm("wbtc-test", ["not-a-stop", "howrah-station"])
            mocked.assert_not_called()


if __name__ == "__main__":
    unittest.main()
