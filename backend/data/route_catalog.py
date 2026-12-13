"""Read-only access to the source-backed route catalogs stored at repository root."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

REPOSITORY_ROOT = Path(__file__).resolve().parents[2]
DATA_ROOT = REPOSITORY_ROOT / "data"


def _read_catalog(filename: str) -> dict[str, Any]:
    path = DATA_ROOT / filename
    with path.open("r", encoding="utf-8") as catalog_file:
        return json.load(catalog_file)


def get_wbtc_catalog() -> dict[str, Any]:
    return _read_catalog("wbtc_routes.json")


def get_private_catalog() -> dict[str, Any]:
    return _read_catalog("private_routes.json")


def get_stop_review_queue() -> dict[str, Any]:
    """Return the draft stop-name matching queue; it contains no inferred coordinates."""
    return _read_catalog("stop_review_queue.json")


def get_route_stop_sequences() -> dict[str, Any]:
    """Return published and canonical draft sequences plus explicit review flags."""
    return _read_catalog("route_stop_sequences.json")
