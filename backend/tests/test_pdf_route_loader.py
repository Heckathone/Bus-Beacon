import unittest

from data.pdf_route_loader import merge_pdf_routes


class PdfRouteLoaderTests(unittest.TestCase):
    def test_pdf_updates_replace_matching_routes_and_keep_unlisted_routes(self):
        base_routes = [
            {"id": "wbtc-ac-30", "busNumber": "AC-30", "stopIds": ["old-a", "old-b"]},
            {"id": "wbtc-ac-2", "busNumber": "AC-2", "stopIds": ["keep-a", "keep-b"]},
        ]
        base_stops = [
            {"id": "old-a", "coords": [22.5, 88.3]},
            {"id": "old-b", "coords": [22.6, 88.4]},
            {"id": "keep-a", "coords": [22.5, 88.3]},
            {"id": "keep-b", "coords": [22.6, 88.4]},
        ]
        payload = {
            "stops": [{"id": "pdf-stop", "coords": [22.55, 88.35]}],
            "routes": [{
                "id": "pdf-ac-30", "busNumber": "AC-30",
                "stopIds": ["pdf-stop", "old-b"],
                "officialStopSequence": ["New stop", "Old end"],
            }, {
                "id": "pdf-d5-1", "busNumber": "D5/1",
                "stopIds": ["pdf-stop", "keep-b"],
            }],
        }

        routes, stops = merge_pdf_routes(base_routes, base_stops, payload)
        self.assertEqual(len(routes), 3)
        updated = next(route for route in routes if route["busNumber"] == "AC-30")
        self.assertEqual(updated["id"], "wbtc-ac-30")
        self.assertTrue(updated["updatedExistingRoute"])
        self.assertEqual(next(route for route in routes if route["busNumber"] == "AC-2")["stopIds"], ["keep-a", "keep-b"])
        self.assertTrue(next(route for route in routes if route["busNumber"] == "D5/1")["updatedExistingRoute"] is False)
        self.assertIn("pdf-stop", {stop["id"] for stop in stops})


if __name__ == "__main__":
    unittest.main()
