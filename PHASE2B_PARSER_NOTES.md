# Phase 2B — WBTC sequence parser correction

## What changed

The previous draft parser split on hyphens but left comma-delimited lists as one long label. The regenerated parser now:

- Splits comma- and list-hyphen-delimited text into candidate stop labels.
- Protects internal forms such as `NH-6` and `No.-1` from being mistaken for delimiters.
- Keeps slash-separated alternatives/compounds intact and marks them for manual review.
- Keeps route origin and destination as explicit endpoint records.
- Retains consecutive duplicate labels and flags them rather than silently deduplicating.
- Preserves the previous 72 fuzzy-match suggestions as manual-review-only suggestions.
- Does not generate coordinates, route geometry, or activation status changes.

## Regenerated draft counts

| Measure | Result |
|---|---:|
| WBTC register routes | 107 |
| Existing stop registry | 55 |
| Unique parsed labels | 679 |
| Occurrences including endpoints | 1,680 |
| Exact normalized name matches | 59 |
| Manual match review | 104 |
| New stop verification | 516 |
| Slash compounds requiring manual review | 41 |
| Consecutive duplicate pairs retained | 36 |

These are parser and name-matching outputs, not verified counts of physical bus stops. Every route sequence still needs visual comparison with the official six-page PDF.

## Rebuild and validate

From the project root:

```powershell
py scripts/build_stop_review.py
py scripts/validate_route_catalog.py
py -m compileall -q backend
```

## Important

Do not use the new sequence candidates to geocode stops or activate routes until the rendered PDF has been visually checked and stop identities have been confirmed.


## Phase 2C — canonical sequence and review metadata

The original `stopSequence` and `publishedStoppagesTranscription` remain unchanged. The new `canonicalStopSequence` contains only the ordered published stoppage candidates; origin and destination metadata are kept separately, so a route endpoint that is already printed as the first/last stoppage is represented only once in the canonical sequence. This removes 36 metadata/stoppage overlaps across 30 routes without deduplicating any repeated intermediate visit in the published list.

Additional outputs:
- `data/route_sequence_review_audit.json` — machine-readable per-route audit.
- `data/route_sequence_review_audit.csv` — spreadsheet-friendly per-route audit.
- `reviewFlags` — endpoint overlap, slash compound, direction conflict, and visual-PDF-QA flags.
- `directionReview` — Route 33 is flagged because the register's origin/destination columns say Chetla → Paikpara while its stoppage list is printed Paikpara → Chetla. The printed order is preserved; no automatic reversal is performed.

Current review totals: 107 routes; 1,466 canonical published stoppage candidates; 30 routes with 36 endpoint overlaps represented once; 41 slash compounds across 24 routes; one explicit direction conflict (Route 33). All 107 routes remain pending visual PDF QA. No stop coordinates, road geometry, operating status, or activation is inferred.
