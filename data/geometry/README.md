# Road geometry

Road-following GeoJSON is not generated yet. A route can receive geometry only after its ordered stops have verified coordinates. Geometry should be routed over a road network (for example, OSRM backed by OpenStreetMap), then checked for corridor fidelity and stop order. Store reviewed output here, keyed by stable route ID, with routing-engine and data-version provenance. Do not use straight-line segments as a substitute for road geometry.
