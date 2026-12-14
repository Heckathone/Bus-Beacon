"""Download the community-maintained WBTC GTFS feed into backend/data/gtfs."""
from __future__ import annotations
import hashlib
import urllib.request
from pathlib import Path

URL = "https://maps.reclaim.city/gtfs/wbtc.zip"
DEST = Path(__file__).resolve().parents[1] / "backend" / "data" / "gtfs" / "wbtc.zip"

def main() -> None:
    DEST.parent.mkdir(parents=True, exist_ok=True)
    request = urllib.request.Request(URL, headers={"User-Agent": "BusBeacon/1.0"})
    with urllib.request.urlopen(request, timeout=45) as response:
        payload = response.read()
    if not payload.startswith(b"PK"):
        raise SystemExit("Download did not return a ZIP archive; existing feed was not replaced.")
    DEST.write_bytes(payload)
    print(f"Saved {DEST} ({len(payload):,} bytes)")
    print(f"SHA-256: {hashlib.sha256(payload).hexdigest()}")

if __name__ == "__main__":
    main()
