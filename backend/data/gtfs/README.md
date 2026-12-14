# WBTC GTFS feed installation

The GTFS archive is intentionally not committed to this source ZIP because it is a separately maintained community dataset and its redistribution terms are not stated. Install the current feed with:

```powershell
py scripts\download_wbtc_gtfs.py
```

Or place a GTFS ZIP containing `agency.txt`, `routes.txt`, `trips.txt`, `stops.txt`, `stop_times.txt` and optionally `shapes.txt` at `backend/data/gtfs/wbtc.zip`. Set `BUS_BEACON_GTFS_PATH` to use another path.

Source: `https://maps.reclaim.city/gtfs/wbtc.zip`, from `https://github.com/reclaimchennai/India_GTFS` (West Bengal / Kolkata / WBTC). The repository identifies the feed as built from WBTC's public online booking site. The feed is community-maintained, its source licence is listed as none stated, and it is not an official WBTC publication or official verification of routes. Check source terms before redistribution or commercial use.
