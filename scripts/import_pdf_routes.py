#!/usr/bin/env python3
"""Extract route headings and ordered stop bullets from BUS_ROUTES_BACKEND_READY.pdf."""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_PDF = ROOT / "data" / "source" / "BUS_ROUTES_BACKEND_READY.pdf"
DEFAULT_OUTPUT = ROOT / "data" / "pdf_route_sequences.json"
HEADING = re.compile(r"^(.+?)\s+\((.+)\)$")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--pdf", type=Path, default=DEFAULT_PDF)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()

    reader = PdfReader(str(args.pdf))
    text = "\n".join(page.extract_text() or "" for page in reader.pages)
    routes: list[dict] = []
    current: dict | None = None

    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("BUS ROUTES") or line.startswith("Cleaned backend reference"):
            continue
        if line.startswith(("•", "\x7f")):
            if current is not None:
                label = line.lstrip("•\x7f ").strip()
                if label:
                    current["stops"].append(label)
            continue
        match = HEADING.match(line)
        if match and " - " in match.group(2):
            if current is not None:
                routes.append(current)
            current = {
                "routeNumber": match.group(1).strip(),
                "heading": line,
                "terminalText": match.group(2).strip(),
                "stops": [],
            }
    if current is not None:
        routes.append(current)

    for route in routes:
        route["stopCount"] = len(route["stops"])
        route["source"] = "BUS_ROUTES_BACKEND_READY.pdf"

    payload = {
        "sourceFile": "BUS_ROUTES_BACKEND_READY.pdf",
        "sourcePageCount": len(reader.pages),
        "routeCount": len(routes),
        "stopOccurrenceCount": sum(route["stopCount"] for route in routes),
        "routes": routes,
        "notes": [
            "Route names and stop order are extracted from the supplied PDF.",
            "No coordinates, service status, fares, or actual bus GPS are asserted by this file.",
            "Geocoded road geometry is an approximation and must be labelled as such.",
        ],
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {args.output}: {len(routes)} routes, {payload['stopOccurrenceCount']} stop occurrences")


if __name__ == "__main__":
    main()
