#!/usr/bin/env python3
"""Merge user-supplied remaining stop coordinates and activate the full WBTC register.

This script is run against the copied project. It never geocodes or invents coordinates.
Routes with missing/conflicting coordinates remain in the report and are excluded
from the passenger journey-ready runtime list.
"""
from __future__ import annotations
import argparse, json, re, sys, unicodedata
from pathlib import Path
from collections import defaultdict
from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
from data.kolkata_routes import KOLKATA_STOPS, KOLKATA_ROUTES as EXISTING_RUNTIME_ROUTES
from data.route_catalog import get_route_stop_sequences


def norm(value: str) -> str:
    raw = unicodedata.normalize('NFKD', str(value)).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', ' ', raw).strip()


def slug(value: str) -> str:
    return re.sub(r'-+', '-', re.sub(r'[^a-z0-9]+', '-', norm(value))).strip('-') or 'unnamed'


def route_key(value: str) -> str:
    key = re.sub(r'[^a-z0-9]+', '', norm(value))
    aliases = {'ac30s': 'ac30sitspl', 's30itspecial': 's30itspl', '34b': 's34b', 'eb12variant1': 'eb12'}
    return aliases.get(key, key)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--workbook', type=Path, required=True)
    args = ap.parse_args()
    cache_path = ROOT / 'data/geocoding/osm_stop_cache.json'
    cache = json.loads(cache_path.read_text(encoding='utf-8'))
    report = {'workbook': args.workbook.name, 'workbookRows': 0, 'workbookCoordinatesImported': 0,
              'invalidWorkbookRows': [], 'coordinateConflicts': [], 'duplicateWorkbookLabels': [],
              'routes': {}, 'routeDetails': [], 'stopCount': 0}

    # Index existing app stop records by exact normalized names and aliases.
    existing_by_norm = {}
    for stop in KOLKATA_STOPS:
        for label in (stop.get('name'), stop.get('shortName')):
            if label:
                existing_by_norm.setdefault(norm(label), stop)

    # Add all 270 supplied rows to the existing coordinate cache. Never infer a coordinate.
    wb = load_workbook(args.workbook, data_only=True, read_only=True)
    ws = wb['Remaining PDF Stops']
    seen_sheet = {}
    for row_num, row in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
        name, occurrences, refs, lat, lon, notes = (list(row) + [None] * 6)[:6]
        if not name:
            continue
        report['workbookRows'] += 1
        if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)) or not (-90 <= lat <= 90) or not (-180 <= lon <= 180):
            report['invalidWorkbookRows'].append({'row': row_num, 'name': name, 'latitude': lat, 'longitude': lon})
            continue
        key = norm(name)
        pair = [float(lat), float(lon)]
        if key in seen_sheet and seen_sheet[key]['coords'] != pair:
            report['duplicateWorkbookLabels'].append({'name': name, 'first': seen_sheet[key], 'row': row_num, 'coords': pair})
            continue
        seen_sheet[key] = {'name': name, 'coords': pair, 'row': row_num}
        old = cache.get(key)
        if isinstance(old, dict) and isinstance(old.get('lat'), (int, float)) and isinstance(old.get('lon'), (int, float)):
            old_pair = [float(old['lat']), float(old['lon'])]
            if old_pair != pair:
                report['coordinateConflicts'].append({'name': name, 'existing': old_pair, 'workbook': pair, 'existingSource': old.get('source')})
                # Preserve the already imported valid coordinate; do not silently overwrite it.
                continue
        cache[key] = {'lat': pair[0], 'lon': pair[1], 'displayName': str(name),
                      'coordinateStatus': 'user_supplied_coordinate', 'source': 'Bus-Beacon-Remaining-PDF-Stops-Filled.xlsx'}
        report['workbookCoordinatesImported'] += 1
    cache_path.write_text(json.dumps(cache, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    # Create a single exact-name coordinate index. Existing project stop IDs take precedence.
    coord_by_norm = {}
    for key, value in cache.items():
        if isinstance(value, dict) and isinstance(value.get('lat'), (int, float)) and isinstance(value.get('lon'), (int, float)):
            n = norm(key)
            if n and n not in coord_by_norm:
                coord_by_norm[n] = {'coords': [float(value['lat']), float(value['lon'])],
                                    'source': value.get('source', value.get('coordinateStatus', 'existing_coordinate_cache')),
                                    'verified': False}
    for n, stop in existing_by_norm.items():
        coord_by_norm[n] = {'coords': [float(stop['coords'][0]), float(stop['coords'][1])],
                            'source': stop.get('coordSource', 'existing_project_stop_registry'),
                            'verified': bool(stop.get('coordsVerified', False)), 'existing': stop}

    # Load the authoritative 107-route register with the 74-route PDF overlay.
    merged = get_route_stop_sequences()
    old_routes_by_key = {route_key(str(r.get('busNumber', ''))): r for r in EXISTING_RUNTIME_ROUTES}
    stops_by_id = {s['id']: dict(s) for s in KOLKATA_STOPS}
    stop_id_by_norm = {}
    for s in KOLKATA_STOPS:
        stop_id_by_norm[norm(s['name'])] = s['id']
        stop_id_by_norm[norm(s['shortName'])] = s['id']
    route_ready = []
    route_details = []
    all_catalog = []
    for index, source_route in enumerate(merged['routes'], start=1):
        number = str(source_route.get('routeNumber', '')).strip()
        labels = [str(item.get('label', '')).strip() for item in source_route.get('stopSequence', [])]
        labels = [label for label in labels if label]
        if len(labels) < 2:
            continue
        missing = []
        stop_ids = []
        for label in labels:
            n = norm(label)
            stop_id = stop_id_by_norm.get(n)
            coord = coord_by_norm.get(n)
            # Route descriptor fields are metadata, not physical stops. The only
            # such source labels in this catalogue are S-30A's loop descriptors.
            if coord is None and label in {source_route.get('origin'), source_route.get('destination')} and number == 'S-30A':
                continue
            if coord is None:
                missing.append(label)
                continue
            if stop_id is None:
                stop_id = f'wbtc-stop-{slug(label)}'
                if stop_id not in stops_by_id:
                    stops_by_id[stop_id] = {
                        'id': stop_id, 'name': label, 'shortName': label,
                        'area': 'Kolkata metropolitan area', 'coords': coord['coords'],
                        'coordsVerified': bool(coord.get('verified', False)),
                        'coordSource': str(coord.get('source', 'user-supplied coordinate registry')),
                    }
                stop_id_by_norm[n] = stop_id
            stop_ids.append(stop_id)

        old = old_routes_by_key.get(route_key(number))
        route_id = old.get('id') if old else f'wbtc-{slug(number)}'
        is_pdf_update = source_route.get('canonicalSequenceSource') == 'user_supplied_pdf'
        status = 'READY' if not missing else 'INCOMPLETE_COORDINATES'
        detail = {'routeNumber': number, 'routeId': route_id, 'stopCount': len(labels),
                  'coordinateBackedStopCount': len(stop_ids), 'missingStops': missing,
                  'status': status, 'source': 'user_supplied_pdf' if is_pdf_update else 'original_wbtc_register',
                  'sequenceVerificationStatus': 'user_supplied_pdf_sequence_pending_visual_qa' if is_pdf_update else 'register_transcription_pending_visual_qa',
                  'roadGeometryStatus': 'generated_on_demand_not_precomputed', 'gpsStatus': 'simulated_not_live'}
        route_details.append(detail)
        all_catalog.append({**detail, 'origin': source_route.get('origin'), 'destination': source_route.get('destination'),
                            'officialStopSequence': labels, 'reviewFlags': source_route.get('reviewFlags', []),
                            'sequenceVerificationStatus': detail['sequenceVerificationStatus'],
                            'roadGeometryStatus': detail['roadGeometryStatus'], 'gpsStatus': detail['gpsStatus']})
        if missing or len(stop_ids) < 2:
            continue
        # Preserve existing UI fields/IDs where available, but use the complete
        # authoritative sequence and full stop list for every journey-ready route.
        base = dict(old or {})
        base.update({
            'id': route_id, 'busNumber': number,
            'name': f"{source_route.get('origin', labels[0])} — {source_route.get('destination', labels[-1])}",
            'category': base.get('category') or 'WBTC',
            'operator': 'West Bengal Transport Corporation (WBTC)',
            'originTerminal': source_route.get('origin') or labels[0],
            'destinationTerminal': source_route.get('destination') or labels[-1],
            'direction': 'Published stop sequence; direction follows source order',
            'operatingStatus': 'published_in_register_unverified',
            'liveStatusVerified': False,
            'sourceUrl': 'https://wbtconline.in/assets/pdf/INTRA_CITY_RTS_Latest-small.pdf',
            'verificationStatus': 'published_route_sequence_coordinates_user_supplied_or_existing',
            'fareInr': base.get('fareInr'), 'stopIds': stop_ids,
            'officialStopSequence': labels,
            'routeDataNote': 'Complete route stop sequence merged from the WBTC register and supplied PDF updates. GPS is simulated; road geometry is approximate.',
            'initialProgress': base.get('initialProgress', 0.18),
            'speedPerTick': base.get('speedPerTick', 0.014),
            'occupancy': base.get('occupancy'), 'occupancyPercent': base.get('occupancyPercent'),
            'baseEtaMinutes': base.get('baseEtaMinutes', 5),
            'nextHeadwayMinutes': base.get('nextHeadwayMinutes', 15),
            'vehicleReg': base.get('vehicleReg'),
            'coordinateVerification': 'mixed_existing_and_user_supplied_coordinates_unverified_in_field',
            'gpsDataSource': 'simulated_not_vehicle_telemetry',
            'routeCatalogueSource': 'WBTC register with PDF update overlay' if is_pdf_update else 'WBTC register',
        })
        route_ready.append(base)

    report['stopCount'] = len(stops_by_id)
    report['routes'] = {
        'originalRegisterRoutes': merged.get('registerRouteCount', 0),
        'pdfSourceRoutes': merged.get('pdfSourceRouteCount', 0),
        'pdfUpdatedRegisterRoutes': merged.get('reviewSummary', {}).get('pdfUpdateRouteCount', 0),
        'pdfAddedVariants': merged.get('reviewSummary', {}).get('pdfAddedRouteVariantCount', 0),
        'unchangedRegisterRoutes': merged.get('reviewSummary', {}).get('unchangedRegisterRouteCount', 0),
        'mergedRouteCount': len(merged.get('routes', [])),
        'journeyReadyRoutes': len(route_ready),
        'incompleteRoutes': len(route_details) - len(route_ready),
    }
    report['routeDetails'] = route_details
    (ROOT / 'backend/data').mkdir(parents=True, exist_ok=True)
    (ROOT / 'backend/data/complete_route_catalog.json').write_text(json.dumps({
        'datasetVersion': 'complete-wbtc-register-pdf-overlay-v1',
        'routeCount': len(merged.get('routes', [])), 'journeyReadyRouteCount': len(route_ready),
        'routes': route_ready, 'catalogRoutes': all_catalog,
        'stops': list(stops_by_id.values()),
        'summary': report['routes'],
    }, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    (ROOT / 'data/complete_catalog_validation_report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(report['routes'], indent=2))
    print('coordinate conflicts:', len(report['coordinateConflicts']), 'invalid workbook rows:', len(report['invalidWorkbookRows']))
    print('incomplete routes:', [r['routeNumber'] for r in route_details if r['status'] != 'READY'])

if __name__ == '__main__':
    main()
