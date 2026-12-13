from __future__ import annotations

import unittest
from fastapi.testclient import TestClient

from main import app


class CatalogApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.client = TestClient(app)

    @classmethod
    def tearDownClass(cls) -> None:
        cls.client.close()

    def test_health_and_active_routes_remain_available(self) -> None:
        self.assertEqual(self.client.get("/api/health").status_code, 200)
        stops = self.client.get("/api/stops")
        routes = self.client.get("/api/routes")
        self.assertEqual(stops.status_code, 200)
        self.assertEqual(routes.status_code, 200)
        self.assertEqual(stops.json()["count"], 55)
        self.assertEqual(routes.json()["count"], 12)

    def test_wbtc_catalog_contract(self) -> None:
        response = self.client.get("/api/catalog/wbtc")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["registerEntryCount"], 107)
        self.assertEqual(len(body["routes"]), 107)
        self.assertEqual(body["routes"][0]["recordStatus"], "transcribed_pending_visual_qa")

    def test_private_catalog_remains_separate_and_empty(self) -> None:
        response = self.client.get("/api/catalog/private")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["routes"], [])

    def test_stop_review_contract(self) -> None:
        response = self.client.get("/api/catalog/stop-review")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["uniquePublishedStopLabels"], len(body["stops"]))
        self.assertEqual(body["uniquePublishedStopLabels"], 679)
        self.assertEqual(body["totalStopOccurrencesIncludingEndpoints"], 1680)

    def test_sequence_contract_and_route_33_conflict(self) -> None:
        response = self.client.get("/api/catalog/route-stop-sequences")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(len(body["routes"]), 107)
        self.assertEqual(body["reviewSummary"]["canonicalSequenceCount"], 1466)
        route_33 = next(route for route in body["routes"] if route["routeNumber"] == "33")
        self.assertEqual(route_33["directionReview"]["status"], "conflict")
        self.assertEqual(route_33["canonicalStopSequence"][0]["label"], "Paikpara")
        self.assertEqual(route_33["canonicalSequenceReviewStatus"], "not_approved_for_activation")


if __name__ == "__main__":
    unittest.main()
