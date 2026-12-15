from __future__ import annotations

import unittest
from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient

from main import app, gps_engine
from data.kolkata_routes import KOLKATA_ROUTES, STOP_BY_ID


class CatalogApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        async def geometry_for(route_id: str) -> dict:
            route = next(route for route in KOLKATA_ROUTES if route["id"] == route_id)
            coordinates = [STOP_BY_ID[stop_id]["coords"] for stop_id in route["stopIds"]]
            return {
                "coordinates": coordinates,
                "geometry": {"type": "LineString", "coordinates": [[point[1], point[0]] for point in coordinates]},
                "geometryType": "road-network-approximation",
                "geometrySource": "Test fixture",
                "distanceMeters": 1000,
                "durationSeconds": 120,
                "isActualBusServiceGeometry": False,
            }

        cls.geometry_patch = patch("main.get_route_geometry", new_callable=AsyncMock, side_effect=geometry_for)
        cls.geometry_patch.start()
        cls.client = TestClient(app)

    def setUp(self) -> None:
        gps_engine.reset()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.client.close()
        cls.geometry_patch.stop()

    def test_health_and_active_routes_remain_available(self) -> None:
        self.assertEqual(self.client.get("/api/health").status_code, 200)
        stops = self.client.get("/api/stops")
        routes = self.client.get("/api/routes")
        self.assertEqual(stops.status_code, 200)
        self.assertEqual(routes.status_code, 200)
        self.assertEqual(stops.json()["count"], 769)
        self.assertEqual(routes.json()["count"], 110)

    def test_station_search_and_station_wide_routes(self) -> None:
        search = self.client.get("/api/stations/search", params={"q": "howrah sta"})
        self.assertEqual(search.status_code, 200)
        self.assertTrue(any(stop["id"] == "howrah-station" for stop in search.json()["stations"]))

        # The expanded catalogue must expose every route serving a coordinate-backed stop.
        routes = self.client.get("/api/stations/kankurgachi/routes")
        self.assertEqual(routes.status_code, 200)
        self.assertGreater(routes.json()["count"], 0)
        self.assertTrue(all("kankurgachi" in route["stopIds"] for route in routes.json()["routes"]))

        buses = self.client.get("/api/stations/kankurgachi/buses")
        self.assertEqual(buses.status_code, 200)
        self.assertEqual({bus["id"] for bus in buses.json()["buses"]}, {route["id"] for route in routes.json()["routes"]})
        self.assertTrue(all("currentCoords" in bus for bus in buses.json()["buses"]))

    def test_route_geometry_endpoint_uses_validated_geometry(self) -> None:
        response = self.client.get("/api/routes/wbtc-ac-2/geometry")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["geometryType"], "road-network-approximation")
        self.assertEqual(body["coordinates"][0], STOP_BY_ID["barasat"]["coords"])
        self.assertGreaterEqual(len(body["coordinates"]), 2)

    def test_journey_segment_is_clipped_and_reverses_direction(self) -> None:
        route = next(route for route in KOLKATA_ROUTES if route["id"] == "wbtc-ac-2")
        pickup, destination = route["stopIds"][1], route["stopIds"][3]
        forward = self.client.get("/api/journey/segment", params={"route_id": route["id"], "pickup_id": pickup, "destination_id": destination})
        reverse = self.client.get("/api/journey/segment", params={"route_id": route["id"], "pickup_id": destination, "destination_id": pickup})
        self.assertEqual(forward.status_code, 200)
        self.assertEqual(reverse.status_code, 200)
        body = forward.json()
        self.assertEqual(body["stopIds"], route["stopIds"][1:4])
        self.assertEqual(body["coordinates"][0], STOP_BY_ID[pickup]["coords"])
        self.assertEqual(body["coordinates"][-1], STOP_BY_ID[destination]["coords"])
        self.assertEqual(reverse.json()["coordinates"], list(reversed(body["coordinates"])))
        self.assertGreater(len(body["coordinates"]), 2)

    def test_journey_options_reject_invalid_stations_and_return_route_candidates(self) -> None:
        invalid = self.client.get("/api/journey/options", params={"pickup_id": "not-a-stop", "destination_id": "howrah-station"})
        self.assertEqual(invalid.status_code, 400)
        same = self.client.get("/api/journey/options", params={"pickup_id": "howrah-station", "destination_id": "howrah-station"})
        self.assertEqual(same.status_code, 400)
        options = self.client.get("/api/journey/options", params={"pickup_id": "barasat", "destination_id": "airport-gate-1"})
        self.assertEqual(options.status_code, 200)
        self.assertTrue(all("barasat" in route["stopIds"] and "airport-gate-1" in route["stopIds"] for route in options.json()["routes"]))
        # Journey map must include every assigned vehicle, including buses farther
        # from pickup; stationStatus is presented as proximity metadata, not a filter.
        self.assertTrue(all("stationStatus" in bus and "currentCoords" in bus for route in options.json()["routes"] for bus in route["buses"]))

    def test_unknown_station_returns_not_found(self) -> None:
        self.assertEqual(self.client.get("/api/stations/not-a-station/routes").status_code, 404)
        self.assertEqual(self.client.get("/api/stations/not-a-station/buses").status_code, 404)

    def test_websocket_sends_the_same_route_aware_gps_state(self) -> None:
        with TestClient(app) as client:
            with client.websocket_connect("/ws/tracking?source=howrah-station&destination=airport-gate-1") as socket:
                frame = socket.receive_json()
                self.assertEqual(frame["type"], "gps_update")
                self.assertGreater(len(frame["buses"]), 0)
                bus = frame["buses"][0]
                self.assertIn("currentSpeedKph", bus)
                self.assertIn("stationStatus", bus)
                self.assertIn("lastGpsUpdate", bus)
                self.assertEqual(len(bus["currentCoords"]), 2)

    def test_wbtc_catalog_contract(self) -> None:
        response = self.client.get("/api/catalog/wbtc")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["registerEntryCount"], 107)
        self.assertEqual(len(body["routes"]), 107)
        self.assertEqual(body["routes"][0]["recordStatus"], "transcribed_pending_visual_qa")
        self.assertEqual(body["routes"][0]["routeActivationStatus"], "active")
        self.assertTrue(all(route["routeActivationStatus"] == "active" for route in body["routes"]))
        self.assertEqual(body["pdfUpdateSummary"]["pdfRouteCount"], 74)
        self.assertEqual(body["pdfUpdateSummary"]["matchedRegisterRouteCount"], 71)
        self.assertEqual(body["pdfUpdateSummary"]["unchangedRegisterRouteCount"], 36)
        ac23a = next(route for route in body["routes"] if route["routeNumber"] == "AC-23A")
        self.assertEqual(ac23a["pdfRouteUpdate"]["stopSequence"][0], "Karunamoyee Bus Terminus")
        status = self.client.get("/api/catalog/pdf-routes/status")
        self.assertEqual(status.status_code, 200)
        self.assertEqual(status.json()["pdfUpdatedRouteCount"], 71)
        self.assertEqual(status.json()["unchangedRegisterRouteCount"], 36)

    def test_complete_catalog_activates_register_and_pdf_variants(self) -> None:
        response = self.client.get("/api/catalog/complete")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["summary"]["originalRegisterRoutes"], 107)
        self.assertEqual(body["summary"]["pdfSourceRoutes"], 74)
        self.assertEqual(body["summary"]["pdfUpdatedRegisterRoutes"], 71)
        self.assertEqual(body["summary"]["unchangedRegisterRoutes"], 36)
        self.assertEqual(body["summary"]["pdfAddedVariants"], 3)
        self.assertEqual(body["journeyReadyRouteCount"], 110)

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
        self.assertEqual(len(body["routes"]), 110)
        self.assertEqual(body["reviewSummary"]["canonicalSequenceCount"], 1466)
        self.assertEqual(body["reviewSummary"]["pdfUpdateRouteCount"], 71)
        self.assertEqual(body["reviewSummary"]["pdfAddedRouteVariantCount"], 3)
        self.assertEqual(body["reviewSummary"]["unchangedRegisterRouteCount"], 36)
        pdf_route = next(route for route in body["routes"] if route["routeNumber"] == "AC-23A")
        self.assertEqual(pdf_route["origin"], "Karunamoyee Bus Terminus")
        self.assertEqual(pdf_route["canonicalStopSequence"][0]["label"], "Tank No. 10")
        route_33 = next(route for route in body["routes"] if route["routeNumber"] == "33")
        self.assertEqual(route_33["directionReview"]["status"], "conflict")
        self.assertEqual(route_33["canonicalStopSequence"][0]["label"], "Paikpara")
        self.assertEqual(route_33["canonicalSequenceReviewStatus"], "not_approved_for_activation")


if __name__ == "__main__":
    unittest.main()
