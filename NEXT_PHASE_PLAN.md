# Bus Beacon — Next Phase Plan

## Current gate

The source-backed route catalog and draft stop-review pipeline are present. The four catalog endpoints are now consumed by a read-only frontend review workspace. The next correct phase is **visual source QA and stop identity resolution**, not route geometry or live GPS.

## Ordered work

### Phase 3A — Visual PDF QA
- Render the official six-page WBTC register at readable resolution.
- Review all 107 route numbers, origins, destinations and stoppage text.
- Record page/region evidence and reviewer/date for every correction.
- Resolve punctuation, OCR/transcription ambiguity and candidate delimiter boundaries.
- Preserve raw transcription and an auditable correction history.
- Explicitly resolve Route 33 direction discrepancy without assuming the route should be reversed.

Exit criteria: every route transcription has a recorded visual-QA state and unresolved ambiguities remain flagged.

### Phase 3B — Stop identity resolution
- Review 679 draft labels against source context and existing 55 stop records.
- Treat 59 exact-name matches as candidate links, not proof of physical identity.
- Resolve 104 manual match reviews and 516 new stop verification candidates.
- Keep slash compounds intact until evidence establishes whether they represent one place or alternatives.
- Create canonical stop IDs only after reviewer confirmation.
- Record source evidence and review timestamps.

Exit criteria: each published candidate is linked to a verified stop identity or explicitly remains unresolved.

### Phase 3C — Coordinate verification
- Identify an authoritative geospatial source for each confirmed stop.
- Record source, retrieval date, coordinate precision and reviewer.
- Preserve current coordinates and provenance until replacement evidence is approved.
- Do not geocode labels alone where multiple plausible places exist.

Exit criteria: ordered route stops have verified coordinates and no unresolved stop identity is silently mapped.

### Phase 3D — Road geometry
- Generate route paths only from verified ordered stop coordinates.
- Use a routable road network or trusted transit geometry source.
- Review geometry against roads and actual service patterns.
- Store provenance, algorithm/source version and review state.
- Do not substitute straight-line interpolation for road geometry.

Exit criteria: each geometry is validated and approved before journey-planner exposure.

### Phase 3E — Approval and audit workflow
- Define backend reviewer roles and authorization.
- Store review events, evidence URLs/attachments, timestamps and status transitions.
- Validate all changes server-side.
- Require explicit checks for stop identity, sequence, coordinates and geometry before route activation.
- Keep private operator approval independent from WBTC records.

Exit criteria: approvals are auditable, backend-enforced and cannot be bypassed by frontend state.

### Phase 4 — Real-time transit data
- Identify an actual WBTC/GTFS-RT/operator feed or authorized vehicle telemetry provider.
- Verify coverage, update frequency, licensing and reliability.
- Implement a provider abstraction and freshness/staleness monitoring.
- Only calculate operational ETA when real positions and reviewed route geometry are available.
- Keep the existing simulation as a clearly labelled demo mode.

Exit criteria: live status and ETA are backed by a named, available, monitored data source.

## Immediate next task

Start Phase 3A by rendering the official WBTC PDF and preparing a route-by-route visual QA sheet. The current environment did not include a rendered PDF or reviewer evidence, so the 107 routes remain pending.
