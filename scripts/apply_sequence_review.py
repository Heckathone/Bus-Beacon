from __future__ import annotations
import csv, json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'
path = DATA / 'route_stop_sequences.json'
dataset = json.loads(path.read_text(encoding='utf-8'))

def norm(value: str) -> str:
    return re.sub(r'[^a-z0-9]+', ' ', value.casefold()).strip()

summary = {
    'routeCount': len(dataset['routes']),
    'canonicalSequenceCount': 0,
    'endpointOverlapRoutes': 0,
    'endpointOverlapOccurrences': 0,
    'slashCompoundRoutes': 0,
    'slashCompoundLabels': 0,
    'directionConflictRoutes': 0,
    'routesPendingVisualPdfQa': 0,
}
rows = []
for route in dataset['routes']:
    source_sequence = route['stopSequence']
    published = [item for item in source_sequence if item.get('segmentType') == 'published_stoppage_candidate']
    # Canonical sequence is the published stoppage order only. Origin/destination
    # metadata remain separate and are not duplicated as additional stop visits.
    canonical = []
    for index, item in enumerate(published, start=1):
        copied = dict(item)
        copied['sequence'] = index
        canonical.append(copied)
    route['canonicalStopSequence'] = canonical
    route['canonicalSequenceSource'] = 'published_stoppages_transcription'

    first_matches_origin = bool(published) and norm(published[0]['label']) == norm(route['origin'])
    last_matches_destination = bool(published) and norm(published[-1]['label']) == norm(route['destination'])
    overlaps = []
    if first_matches_origin:
        overlaps.append('origin_included_in_published_stoppages')
    if last_matches_destination:
        overlaps.append('destination_included_in_published_stoppages')
    route['endpointOverlapReview'] = {
        'originIncludedInPublishedStoppages': first_matches_origin,
        'destinationIncludedInPublishedStoppages': last_matches_destination,
        'handling': 'retained_once_in_canonical_sequence; endpoint metadata kept separately',
    }

    slash_labels = [item['label'] for item in source_sequence if '/' in item['label']]
    route33_conflict = route['routeNumber'] == '33'
    flags = ['visual_pdf_qa_required']
    if overlaps:
        flags.append('endpoint_overlap_normalized')
        summary['endpointOverlapRoutes'] += 1
        summary['endpointOverlapOccurrences'] += len(overlaps)
    if slash_labels:
        flags.append('slash_compound_pending')
        summary['slashCompoundRoutes'] += 1
        summary['slashCompoundLabels'] += len(slash_labels)
    if route33_conflict:
        flags.append('direction_conflict')
        route['directionReview'] = {
            'status': 'conflict',
            'registerOrigin': route['origin'],
            'registerDestination': route['destination'],
            'publishedSequenceFirstStop': published[0]['label'] if published else None,
            'publishedSequenceLastStop': published[-1]['label'] if published else None,
            'note': 'Official register columns show Chetla to Paikpara, while the published stoppage list runs Paikpara to Chetla. Preserve source order; do not reverse automatically.',
        }
        summary['directionConflictRoutes'] += 1
    else:
        route['directionReview'] = {'status': 'not_flagged_by_exact_endpoint_check'}

    route['reviewFlags'] = flags
    route['sequenceReviewStatus'] = 'needs_manual_review' if slash_labels or route33_conflict else 'needs_visual_pdf_qa'
    route['canonicalSequenceReviewStatus'] = 'not_approved_for_activation'
    summary['canonicalSequenceCount'] += len(canonical)
    summary['routesPendingVisualPdfQa'] += 1
    rows.append({
        'registerEntry': route['registerEntry'],
        'routeNumber': route['routeNumber'],
        'origin': route['origin'],
        'destination': route['destination'],
        'publishedStopCount': len(published),
        'canonicalStopCount': len(canonical),
        'originIncludedInStoppages': first_matches_origin,
        'destinationIncludedInStoppages': last_matches_destination,
        'slashCompoundCount': len([item for item in published if '/' in item['label']]),
        'slashCompoundCountIncludingEndpoints': len(slash_labels),
        'directionConflict': route33_conflict,
        'reviewFlags': ';'.join(flags),
        'sequenceReviewStatus': route['sequenceReviewStatus'],
    })

dataset['datasetVersion'] = '2026-12-sequence-review-v1'
dataset['reviewSummary'] = summary
dataset['note'] = (
    'Original stopSequence and publishedStoppagesTranscription are preserved. '
    'canonicalStopSequence contains only the ordered published stoppage candidates; '
    'route origin/destination metadata are not duplicated as extra visits. Exact endpoint '
    'overlaps are recorded separately. Slash compounds remain intact and flagged. '
    'Route 33 direction discrepancy is explicitly flagged. All routes still require visual PDF QA; '
    'no coordinates, geometry, operating status, or activation are inferred.'
)
path.write_text(json.dumps(dataset, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

(DATA / 'route_sequence_review_audit.json').write_text(json.dumps({
    'datasetVersion': dataset['datasetVersion'],
    'sourceUrl': dataset['sourceUrl'],
    'summary': summary,
    'routes': rows,
}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
with (DATA / 'route_sequence_review_audit.csv').open('w', newline='', encoding='utf-8-sig') as f:
    writer = csv.DictWriter(f, fieldnames=list(rows[0]))
    writer.writeheader(); writer.writerows(rows)

print(json.dumps(summary, indent=2))
