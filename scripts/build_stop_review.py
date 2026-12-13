"""Build conservative WBTC draft stop sequences and a name-only review queue.

This script never geocodes, activates routes, or treats slash-separated labels as
separate stops. Commas and route-list hyphens are segmentation candidates only;
all output remains pending visual comparison with the official PDF.
"""
from __future__ import annotations

import csv
import json
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
SOURCE_URL = "https://wbtconline.in/assets/pdf/INTRA_CITY_RTS_Latest-small.pdf"
DATASET_VERSION = "2026-12-phase2b-segmentation-draft"


def normalize_label(value: str) -> str:
    value = unicodedata.normalize("NFKD", value)
    value = "".join(ch for ch in value if not unicodedata.combining(ch))
    value = value.casefold()
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def make_key(value: str) -> str:
    return normalize_label(value).replace(" ", "-")


def split_stoppages(raw: str) -> list[dict[str, Any]]:
    """Split only list punctuation; retain slash compounds for human review."""
    protected: dict[str, str] = {}

    def protect(match: re.Match[str]) -> str:
        token = f"ZZPROTECTED{len(protected)}ZZ"
        protected[token] = match.group(0)
        return token

    text = raw.replace("—", "-").replace("–", "-").replace("−", "-")
    # These hyphens belong inside a single stop label, not between stops.
    text = re.sub(r"\bNH\s*-\s*6\b", protect, text, flags=re.IGNORECASE)
    text = re.sub(r"\bNo\s*\.\s*-\s*(\d+)\b", protect, text, flags=re.IGNORECASE)

    # Commas and hyphens are treated as segmentation candidates, never as
    # proof of physical stop identity. Empty segments are ignored but flagged.
    pieces: list[tuple[str, str | None]] = []
    cursor = 0
    delimiter: str | None = None
    for match in re.finditer(r"[,\-]", text):
        piece = text[cursor:match.start()].strip()
        if piece:
            pieces.append((piece, delimiter))
        cursor = match.end()
        delimiter = "comma" if match.group(0) == "," else "hyphen"
    tail = text[cursor:].strip()
    if tail:
        pieces.append((tail, delimiter))

    result: list[dict[str, Any]] = []
    for raw_piece, delimiter_before in pieces:
        label = raw_piece
        for token, original in protected.items():
            label = label.replace(token, original)
        label = re.sub(r"^\s*Via\s*:\s*", "", label, flags=re.IGNORECASE).strip()
        if not label:
            continue
        normalized = normalize_label(label)
        if not normalized:
            continue
        slash_ambiguous = "/" in label or "\\" in label
        result.append({
            "label": label,
            "normalizedLabel": normalized,
            "stopKey": make_key(label),
            "delimiterBefore": delimiter_before,
            "segmentationReviewStatus": (
                "needs_manual_review_slash_compound" if slash_ambiguous
                else "needs_visual_pdf_qa"
            ),
            "slashAmbiguous": slash_ambiguous,
        })
    return result


def main() -> None:
    catalog = json.loads((DATA / "wbtc_routes.json").read_text(encoding="utf-8"))
    stop_registry = json.loads((DATA / "stops.json").read_text(encoding="utf-8"))["stops"]
    override_file = DATA / "stop_match_review_overrides.json"
    overrides = {item["normalizedLabel"]: item for item in json.loads(override_file.read_text(encoding="utf-8"))["items"]} if override_file.exists() else {}

    exact_index: dict[str, str] = {}
    for stop in stop_registry:
        for name in (stop.get("name", ""), stop.get("shortName", "")):
            normalized = normalize_label(name)
            if normalized:
                exact_index[normalized] = stop["id"]

    routes_out: list[dict[str, Any]] = []
    aggregate: dict[str, dict[str, Any]] = {}
    total_occurrences = 0
    segmentation_counts: Counter[str] = Counter()
    long_labels: list[dict[str, Any]] = []
    duplicate_adjacencies: list[dict[str, Any]] = []

    for route in catalog["routes"]:
        sequence: list[dict[str, Any]] = []
        route_labels: list[dict[str, Any]] = []

        def append_stop(label: str, segment_type: str, delimiter_before: str | None = None,
                        segmentation_status: str = "route_endpoint",
                        slash_ambiguous: bool = False) -> None:
            normalized = normalize_label(label)
            slash_ambiguous = slash_ambiguous or "/" in label or "\\" in label
            if slash_ambiguous:
                segmentation_status = "needs_manual_review_slash_compound"
            if not normalized:
                return
            matched_id = exact_index.get(normalized)
            if slash_ambiguous or normalized in overrides:
                match_status = "needs_manual_match_review"
                matched_id = None
            elif matched_id:
                match_status = "matched_existing_stop_exact_alias"
            else:
                match_status = "needs_new_stop_verification"
            item = {
                "sequence": len(sequence) + 1,
                "label": label,
                "normalizedLabel": normalized,
                "stopKey": make_key(label),
                "segmentType": segment_type,
                "delimiterBefore": delimiter_before,
                "segmentationReviewStatus": segmentation_status,
                "matchStatus": match_status,
                "matchedExistingStopId": matched_id,
            }
            sequence.append(item)
            route_labels.append(item)
            segmentation_counts[segmentation_status] += 1
            if len(label) > 70:
                long_labels.append({"routeNumber": route["routeNumber"], "sequence": item["sequence"], "label": label})

        append_stop(route["origin"], "route_origin")
        parsed = split_stoppages(route["publishedStoppagesTranscription"])
        for part in parsed:
            append_stop(
                part["label"],
                "published_stoppage_candidate",
                part["delimiterBefore"],
                part["segmentationReviewStatus"],
                part["slashAmbiguous"],
            )
        append_stop(route["destination"], "route_destination")

        for prev, current in zip(sequence, sequence[1:]):
            if prev["normalizedLabel"] == current["normalizedLabel"]:
                duplicate_adjacencies.append({
                    "routeNumber": route["routeNumber"],
                    "registerEntry": route["registerEntry"],
                    "sequenceBefore": prev["sequence"],
                    "sequenceAfter": current["sequence"],
                    "label": current["label"],
                    "note": "Consecutive duplicate retained; verify against the PDF rather than deduplicating automatically.",
                })

        routes_out.append({
            "registerEntry": route["registerEntry"],
            "routeNumber": route["routeNumber"],
            "origin": route["origin"],
            "destination": route["destination"],
            "source": route["source"],
            "publishedStoppagesTranscription": route["publishedStoppagesTranscription"],
            "transcriptionNote": route["transcriptionNote"],
            "stopSequence": sequence,
            "sequenceReviewStatus": "draft_pending_visual_pdf_qa",
        })

        for item in route_labels:
            key = item["normalizedLabel"]
            if key not in aggregate:
                aggregate[key] = {
                    "stopKey": item["stopKey"],
                    "normalizedLabel": key,
                    "labelCounts": Counter(),
                    "routeReferences": [],
                    "matchStatus": item["matchStatus"],
                    "matchedExistingStopId": item["matchedExistingStopId"],
                    "hasSlashAmbiguity": False,
                    "hasPriorManualReview": False,
                }
            entry = aggregate[key]
            entry["labelCounts"][item["label"]] += 1
            entry["routeReferences"].append({
                "routeNumber": route["routeNumber"],
                "registerEntry": route["registerEntry"],
                "sequence": item["sequence"],
            })
            entry["hasSlashAmbiguity"] = entry["hasSlashAmbiguity"] or (
                item["segmentationReviewStatus"] == "needs_manual_review_slash_compound"
            )
            entry["hasPriorManualReview"] = entry["hasPriorManualReview"] or (key in overrides)
            # A slash-compound occurrence must not be auto-linked, even if a
            # similar spelling happens to equal an existing short name.
            if entry["hasSlashAmbiguity"] or entry["hasPriorManualReview"]:
                entry["matchStatus"] = "needs_manual_match_review"
                entry["matchedExistingStopId"] = None
            elif item["matchStatus"] == "needs_new_stop_verification" and entry["matchStatus"] != "needs_manual_match_review":
                entry["matchStatus"] = "needs_new_stop_verification"
                entry["matchedExistingStopId"] = None

    review_stops: list[dict[str, Any]] = []
    for key, item in sorted(aggregate.items()):
        count = sum(item["labelCounts"].values())
        review_stops.append({
            "stopKey": item["stopKey"],
            "normalizedLabel": key,
            "labelVariants": [
                {"label": label, "occurrences": occurrences}
                for label, occurrences in sorted(item["labelCounts"].items())
            ],
            "occurrenceCount": count,
            "routeReferences": item["routeReferences"],
            "matchStatus": item["matchStatus"],
            "matchedExistingStopId": item["matchedExistingStopId"],
            "candidateExistingStops": overrides.get(key, {}).get("candidateExistingStops", []),
            "coordinateStatus": "not_assessed",
            "segmentationReviewStatus": (
                "needs_manual_review_slash_compound" if item["hasSlashAmbiguity"]
                else "needs_visual_pdf_qa"
            ),
            "reviewNote": (overrides.get(key, {}).get("reviewNote") if key in overrides else "Draft name segmentation only. Compare the source transcription with the rendered official PDF; do not infer coordinate identity or route geometry."),
        })
        total_occurrences += count

    summary = Counter(item["matchStatus"] for item in review_stops)
    review = {
        "datasetVersion": DATASET_VERSION,
        "sourceUrl": SOURCE_URL,
        "existingStopRegistryCount": len(stop_registry),
        "uniquePublishedStopLabels": len(review_stops),
        "totalStopOccurrencesIncludingEndpoints": total_occurrences,
        "matchingPolicy": "Exact normalized matches against existing stop name or shortName only. Slash-separated compounds are never auto-linked. No fuzzy matching, coordinates, or geometry are inferred.",
        "summary": dict(summary),
        "segmentationSummary": {
            "clear_delimiter_candidates_pending_visual_qa": segmentation_counts["needs_visual_pdf_qa"],
            "slash_compounds_requiring_manual_review": segmentation_counts["needs_manual_review_slash_compound"],
            "long_labels_over_70_characters": len(long_labels),
            "consecutive_duplicate_pairs_retained": len(duplicate_adjacencies),
        },
        "longLabelFlags": long_labels,
        "consecutiveDuplicateFlags": duplicate_adjacencies,
        "stops": review_stops,
    }
    sequences = {
        "datasetVersion": DATASET_VERSION,
        "sourceUrl": SOURCE_URL,
        "note": "Draft segmentation generated from the current WBTC stoppage transcription. Commas and list hyphens are candidate delimiters only; slash-separated compounds remain intact and are flagged. All sequences require visual PDF QA. Origin and destination are included as endpoint records.",
        "routes": routes_out,
    }

    (DATA / "stop_review_queue.json").write_text(json.dumps(review, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (DATA / "route_stop_sequences.json").write_text(json.dumps(sequences, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    with (DATA / "stop_review_queue.csv").open("w", newline="", encoding="utf-8-sig") as handle:
        writer = csv.writer(handle)
        writer.writerow(["stopKey", "normalizedLabel", "labelVariants", "occurrenceCount", "routeReferences", "matchStatus", "matchedExistingStopId", "segmentationReviewStatus", "coordinateStatus", "reviewNote"])
        for item in review_stops:
            writer.writerow([
                item["stopKey"], item["normalizedLabel"],
                " | ".join(f"{v['label']} ({v['occurrences']})" for v in item["labelVariants"]),
                item["occurrenceCount"],
                " | ".join(f"{r['routeNumber']}#{r['sequence']}" for r in item["routeReferences"]),
                item["matchStatus"], item["matchedExistingStopId"] or "",
                item["segmentationReviewStatus"], item["coordinateStatus"], item["reviewNote"],
            ])

    print(json.dumps({
        "routes": len(routes_out),
        "uniqueLabels": len(review_stops),
        "occurrencesIncludingEndpoints": total_occurrences,
        "matchSummary": dict(summary),
        "segmentationSummary": review["segmentationSummary"],
        "examples": {
            route["routeNumber"]: [s["label"] for s in route["stopSequence"]]
            for route in routes_out if route["routeNumber"] in {"15", "14A", "AC-2", "E77", "S-9C"}
        },
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
