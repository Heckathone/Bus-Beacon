from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"


def load(name: str):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def main() -> None:
    wbtc = load("wbtc_routes.json")
    stops = load("stops.json")
    private = load("private_routes.json")
    queue = load("stop_review_queue.json")
    sequences = load("route_stop_sequences.json")
    route_numbers = [route["routeNumber"] for route in wbtc["routes"]]
    canonical_count = sum(len(route["canonicalStopSequence"]) for route in sequences["routes"])
    stop_occurrences = sum(len(route["stopSequence"]) for route in sequences["routes"])
    slash_count = sum(
        1 for route in sequences["routes"]
        for stop in route["stopSequence"] if "/" in stop["label"]
    )
    direction_conflicts = [
        route["routeNumber"] for route in sequences["routes"]
        if route["directionReview"]["status"] == "conflict"
    ]
    endpoint_overlap_routes = [
        route["routeNumber"] for route in sequences["routes"]
        if route["endpointOverlapReview"].get("originIncludedInPublishedStoppages")
        or route["endpointOverlapReview"].get("destinationIncludedInPublishedStoppages")
    ]
    report = {
        "generatedFrom": "checked-in project data",
        "counts": {
            "wbtcRoutes": len(wbtc["routes"]),
            "uniqueWbtcRouteNumbers": len(set(route_numbers)),
            "existingStops": len(stops["stops"]),
            "privateRoutes": len(private["routes"]),
            "draftStopLabels": len(queue["stops"]),
            "draftStopOccurrencesIncludingEndpoints": stop_occurrences,
            "canonicalSequenceEntries": canonical_count,
            "slashCompoundLabels": slash_count,
            "directionConflictRoutes": len(direction_conflicts),
            "endpointOverlapRoutes": len(endpoint_overlap_routes),
            "endpointOverlapOccurrences": sequences["reviewSummary"]["endpointOverlapOccurrences"],
            "routesPendingVisualPdfQa": sum(
                route["canonicalSequenceReviewStatus"] == "not_approved_for_activation"
                for route in sequences["routes"]
            ),
        },
        "directionConflictRouteNumbers": direction_conflicts,
        "policy": {
            "coordinatesInferred": False,
            "routeGeometryGenerated": False,
            "catalogRoutesActivated": False,
            "visualPdfQaCompleted": False,
        },
    }
    output = ROOT / "data" / "validation_report.json"
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
