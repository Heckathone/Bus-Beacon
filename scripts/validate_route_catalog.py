from __future__ import annotations
import json
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
catalog = json.loads((root / 'data/wbtc_routes.json').read_text(encoding='utf-8'))
private = json.loads((root / 'data/private_routes.json').read_text(encoding='utf-8'))
stops = json.loads((root / 'data/stops.json').read_text(encoding='utf-8'))
routes = catalog['routes']
assert catalog['registerEntryCount'] == 107
assert len(routes) == 107
assert [r['registerEntry'] for r in routes] == list(range(1, 108))
assert len({r['routeNumber'] for r in routes}) == 107
for route in routes:
    assert route['routeNumber'].strip()
    assert route['origin'].strip() and route['destination'].strip()
    assert route['publishedStoppagesTranscription'].strip()
    assert route['source']['url'] == catalog['sourceUrl']
    assert route['source']['pageNumber'] in range(1, 7)
    assert route['recordStatus'] == 'transcribed_pending_visual_qa'
    assert route['operatingStatus'] == 'unverified'
    assert route['routeActivationStatus'] in {
        'not_activated_until_stop_and_geometry_review',
        'existing_application_route_reviewed_against_register',
    }
assert private['routes'] == []
stop_rows = stops['stops']
assert len(stop_rows) == 55
assert len({s['id'] for s in stop_rows}) == len(stop_rows)
for stop in stop_rows:
    lat, lon = stop['coords']
    assert -90 <= lat <= 90 and -180 <= lon <= 180

# Ensure the existing app route set is represented in the official catalog.
ts = (root / 'src/data/kolkataTransit.ts').read_text(encoding='utf-8')
route_section = ts[ts.index('export const KOLKATA_ROUTES'):]
existing_route_numbers = re.findall(r'"busNumber":\s*"([^"]+)"', route_section)
register_numbers = {r['routeNumber'] for r in routes}
assert len(existing_route_numbers) == 12
assert set(existing_route_numbers) <= register_numbers


review = json.loads((root / 'data/stop_review_queue.json').read_text(encoding='utf-8'))
sequences = json.loads((root / 'data/route_stop_sequences.json').read_text(encoding='utf-8'))
assert len(review['stops']) == review['uniquePublishedStopLabels']
assert review['totalStopOccurrencesIncludingEndpoints'] == sum(
    len(route['stopSequence']) for route in sequences['routes']
)
assert len(sequences['routes']) == 107
assert len({route['routeNumber'] for route in sequences['routes']}) == 107
existing_ids = {stop['id'] for stop in stop_rows}
for item in review['stops']:
    if item['matchStatus'] == 'matched_existing_stop_exact_alias':
        assert item['matchedExistingStopId'] in existing_ids
    else:
        assert item['matchedExistingStopId'] is None
assert sequences['datasetVersion'] == '2026-12-sequence-review-v1'
assert review['datasetVersion'] == '2026-12-phase2b-segmentation-draft'
assert review['segmentationSummary']['slash_compounds_requiring_manual_review'] > 0
assert review['segmentationSummary']['consecutive_duplicate_pairs_retained'] > 0
assert len(json.loads((root / 'data/stop_match_review_overrides.json').read_text(encoding='utf-8'))['items']) == 72
for route in sequences['routes']:
    assert route['stopSequence']
    assert route['canonicalStopSequence']
    assert route['canonicalSequenceSource'] == 'published_stoppages_transcription'
    assert route['canonicalSequenceReviewStatus'] == 'not_approved_for_activation'
    assert route['sequenceReviewStatus'] in {'needs_manual_review', 'needs_visual_pdf_qa'}
    assert [s['sequence'] for s in route['stopSequence']] == list(range(1, len(route['stopSequence']) + 1))
    published_candidates = [s for s in route['stopSequence'] if s.get('segmentType') == 'published_stoppage_candidate']
    assert [s['label'] for s in route['canonicalStopSequence']] == [s['label'] for s in published_candidates]
    assert [s['sequence'] for s in route['canonicalStopSequence']] == list(range(1, len(route['canonicalStopSequence']) + 1))
    assert route['endpointOverlapReview']['handling'].startswith('retained_once_in_canonical_sequence')
    for stop_ref in route['stopSequence']:
        assert stop_ref['stopKey']
        if stop_ref['matchedExistingStopId'] is not None:
            assert stop_ref['matchedExistingStopId'] in existing_ids
        if '/' in stop_ref['label']:
            assert stop_ref['segmentationReviewStatus'] == 'needs_manual_review_slash_compound'
            assert stop_ref['matchedExistingStopId'] is None
        assert len(stop_ref['label']) <= 70

summary = sequences['reviewSummary']
assert summary['routeCount'] == 107
assert summary['endpointOverlapRoutes'] == 30
assert summary['endpointOverlapOccurrences'] == 36
assert summary['slashCompoundLabels'] == 41
assert summary['directionConflictRoutes'] == 1
by_number = {route['routeNumber']: route for route in sequences['routes']}
route_15_labels = [item['label'] for item in by_number['15']['stopSequence']]
assert 'Khanna' in route_15_labels and 'Hatibagan' in route_15_labels
assert 'Howrah Stn..' in route_15_labels
route_33 = by_number['33']
assert route_33['directionReview']['status'] == 'conflict'
assert route_33['canonicalStopSequence'][0]['label'] == 'Paikpara'
assert route_33['canonicalStopSequence'][-1]['label'] == 'Chetla.'
route_ac2_labels = [item['label'] for item in by_number['AC-2']['stopSequence']]
assert 'Kaikhali/Haldiram' in route_ac2_labels  # slash alternatives stay intact
route_e77_labels = [item['label'] for item in by_number['E77']['stopSequence']]
assert 'NH-6 Crossing' in route_e77_labels  # internal hyphen stays intact
assert review['totalStopOccurrencesIncludingEndpoints'] == sum(len(r['stopSequence']) for r in sequences['routes'])

print('PASS: 107 WBTC entries; 55 existing stops; canonical sequences preserve published order; 30 endpoint overlaps represented once; all 41 slash compounds flagged; Route 33 direction conflict retained; no coordinates or activation inferred.')
