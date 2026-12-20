from __future__ import annotations
from dotenv import load_dotenv
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
import asyncio
import os
import time
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from data.kolkata_routes import KOLKATA_ROUTES, KOLKATA_STOPS, STOP_BY_ID
from data.route_catalog import (
    get_private_catalog,
    get_pdf_route_catalog_status,
    get_route_stop_sequences,
    get_stop_review_queue,
    get_wbtc_catalog,
)
from gps_engine import SimulatedGpsEngine
from route_geometry import get_route_geometry
from pathlib import Path
load_dotenv(Path(__file__).with_name(".env"))

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "").strip()
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pathlib import Path
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

gps_engine = SimulatedGpsEngine()
_admin_fleet_prepare_task: asyncio.Task | None = None
_admin_fleet_geometry_failures: dict[str, float] = {}


class ConnectionManager:
    def __init__(self) -> None:
        self.active: list[tuple[WebSocket, dict[str, str]]] = []

    async def connect(self, websocket: WebSocket, source: str, destination: str) -> None:
        await websocket.accept()
        self.active.append((websocket, {"source": source, "destination": destination}))

    def disconnect(self, websocket: WebSocket) -> None:
        self.active = [(ws, sub) for ws, sub in self.active if ws is not websocket]

    def update_subscription(self, websocket: WebSocket, source: str, destination: str) -> None:
        for i, (ws, _) in enumerate(self.active):
            if ws is websocket:
                self.active[i] = (ws, {"source": source, "destination": destination})
                break

    async def broadcast_frame(self) -> None:
        disconnected: list[WebSocket] = []
        for ws, sub in list(self.active):
            payload = build_gps_payload(sub["source"], sub["destination"])
            try:
                await ws.send_json(payload)
            except Exception:
                disconnected.append(ws)
        for ws in disconnected:
            self.disconnect(ws)


manager = ConnectionManager()


def build_gps_payload(source: str, destination: str) -> dict[str, Any]:
    return {
        "type": "gps_update",
        "gpsMode": gps_engine.mode,
        "paused": gps_engine.paused,
        "tick": gps_engine.tick,
        "sourceId": source,
        "destinationId": destination,
        "buses": gps_engine.get_buses_for_journey(source, destination),
    }


def routes_for_journey(source: str, destination: str) -> list[dict[str, Any]]:
    return [
        route for route in KOLKATA_ROUTES
        if source in route.get("stopIds", []) and destination in route.get("stopIds", [])
    ]


async def prepare_route_geometries(routes: list[dict[str, Any]]) -> None:
    """Load road polylines before these routes are published as live vehicles."""
    async def prepare(route: dict[str, Any]) -> None:
        if gps_engine.has_route_geometry(route["id"]):
            return
        try:
            payload = await get_route_geometry(route["id"])
            gps_engine.set_route_geometry(route["id"], payload["coordinates"])
        except Exception:
            # A route without a validated road geometry is omitted from live GPS results.
            gps_engine.remove_route_geometry(route["id"])

    await asyncio.gather(*(prepare(route) for route in routes))


async def gps_simulation_loop() -> None:
    while True:
        await asyncio.sleep(1.5)
        gps_engine.step()
        if manager.active:
            await manager.broadcast_frame()


@asynccontextmanager
async def lifespan(_: FastAPI):
    task = asyncio.create_task(gps_simulation_loop())
    try:
        yield
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="BUS BEACON Transit API",
    description="Real-time simulated Kolkata bus GPS and smart destination alert backend.",
    version="1.0.0",
    lifespan=lifespan,
)

DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
]
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv("BUS_BEACON_CORS_ORIGINS", ",".join(DEFAULT_CORS_ORIGINS)).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


@app.get("/api/health")
def health_check() -> dict[str, Any]:
    return {
        "status": "ok",
        "gpsMode": gps_engine.mode,
        "paused": gps_engine.paused,
        "tick": gps_engine.tick,
        "activeConnections": len(manager.active),
    }


@app.get("/api/stops")
def list_stops() -> dict[str, Any]:
    return {"stops": KOLKATA_STOPS, "count": len(KOLKATA_STOPS)}


@app.get("/api/routes")
def list_routes() -> dict[str, Any]:
    return {"routes": KOLKATA_ROUTES, "count": len(KOLKATA_ROUTES)}


@app.get("/api/routes/{route_id}/geometry")
async def get_route_road_geometry(route_id: str) -> dict[str, Any]:
    geometry = await get_route_geometry(route_id)
    gps_engine.set_route_geometry(route_id, geometry["coordinates"])
    return geometry


def _normalise_station_text(value: str) -> str:
    import re
    return re.sub(r"[^a-z0-9]+", " ", value.casefold()).strip()


@app.get("/api/stations/search")
def search_stations(q: str = Query("", max_length=120)) -> dict[str, Any]:
    """Search the complete coordinate-backed station catalogue."""
    query = _normalise_station_text(q)
    if not query:
        return {"stations": [], "count": 0}
    tokens = query.split()
    results = []
    for stop in KOLKATA_STOPS:
        haystack = _normalise_station_text(" ".join((stop["name"], stop["shortName"], stop["area"], stop["id"])))
        if all(token in haystack for token in tokens):
            results.append(stop)
    return {"stations": results, "count": len(results)}


@app.get("/api/stations/{station_id}/routes")
def get_station_routes(station_id: str) -> dict[str, Any]:
    if station_id not in STOP_BY_ID:
        raise HTTPException(status_code=404, detail=f"Unknown station ID: '{station_id}'")
    routes = []
    seen: set[str] = set()
    for route in KOLKATA_ROUTES:
        if station_id in route.get("stopIds", []) and route.get("id") not in seen:
            routes.append(route)
            seen.add(route.get("id", ""))
    return {"stationId": station_id, "routes": routes, "count": len(routes)}


@app.get("/api/stations/{station_id}/buses")
async def get_station_buses(station_id: str) -> dict[str, Any]:
    if station_id not in STOP_BY_ID:
        raise HTTPException(status_code=404, detail=f"Unknown station ID: '{station_id}'")
    routes = [route for route in KOLKATA_ROUTES if station_id in route.get("stopIds", [])]
    await prepare_route_geometries(routes)
    buses = gps_engine.get_buses_for_station(station_id)
    return {"stationId": station_id, "gpsMode": gps_engine.mode, "paused": gps_engine.paused, "tick": gps_engine.tick, "buses": buses, "count": len(buses)}


@app.get("/api/journey/options")
async def get_journey_options(
    pickup_id: str = Query(...), destination_id: str = Query(...),
) -> dict[str, Any]:
    if pickup_id not in STOP_BY_ID or destination_id not in STOP_BY_ID:
        raise HTTPException(status_code=400, detail="Choose valid pickup and destination stations.")
    if pickup_id == destination_id:
        raise HTTPException(status_code=400, detail="Pickup and destination must be different.")
    routes = routes_for_journey(pickup_id, destination_id)
    await prepare_route_geometries(routes)
    options = []
    for route in routes:
        # Include every simulated vehicle assigned to this route, not just buses
        # already approaching the pickup. Distant buses still belong on the map;
        # the UI communicates their stationStatus/ETA without hiding their positions.
        buses = [
            bus for bus in gps_engine.get_buses_for_journey(pickup_id, destination_id)
            if bus["id"] == route["id"]
        ]
        options.append({**route, "buses": buses})
    return {
        "pickup": STOP_BY_ID[pickup_id], "destination": STOP_BY_ID[destination_id],
        "routes": options, "count": len(options),
    }


@app.get("/api/journey/segment")
async def get_journey_segment(
    route_id: str = Query(...), pickup_id: str = Query(...), destination_id: str = Query(...),
) -> dict[str, Any]:
    if pickup_id not in STOP_BY_ID or destination_id not in STOP_BY_ID or pickup_id == destination_id:
        raise HTTPException(status_code=400, detail="Choose two different valid stations.")
    route = next((item for item in KOLKATA_ROUTES if item["id"] == route_id), None)
    if route is None:
        raise HTTPException(status_code=404, detail=f"Unknown route ID: '{route_id}'")
    if pickup_id not in route.get("stopIds", []) or destination_id not in route.get("stopIds", []):
        raise HTTPException(status_code=404, detail="This route does not serve both selected stations.")
    await prepare_route_geometries([route])
    segment = gps_engine.get_route_segment(route_id, pickup_id, destination_id)
    if segment is None:
        raise HTTPException(status_code=502, detail="Road geometry for this journey is unavailable.")
    return segment


@app.get("/api/catalog/wbtc")
def list_wbtc_route_catalog() -> dict[str, Any]:
    """Return all routes published in the WBTC register, including not-yet-mapped routes."""
    return get_wbtc_catalog()


@app.get("/api/catalog/pdf-routes/status")
def pdf_route_catalog_status() -> dict[str, Any]:
    """Return import/geocoding status for the complete merged route catalogue."""
    return get_pdf_route_catalog_status()


@app.get("/api/catalog/complete")
def complete_route_catalog() -> dict[str, Any]:
    """Return every merged route with its coordinate-readiness status."""
    path = os.path.join(os.path.dirname(__file__), "data", "complete_route_catalog.json")
    try:
        import json
        with open(path, "r", encoding="utf-8") as catalog_file:
            return json.load(catalog_file)
    except (OSError, ValueError):
        raise HTTPException(status_code=503, detail="Complete route catalogue has not been built yet.")


@app.get("/api/catalog/private")
def list_private_route_catalog() -> dict[str, Any]:
    """Return the separate private-operator catalog; empty until sourced records are added."""
    return get_private_catalog()



@app.get("/api/catalog/stop-review")
def list_stop_review_queue() -> dict[str, Any]:
    """Return the draft stop-name review queue for WBTC register routes."""
    return get_stop_review_queue()


@app.get("/api/catalog/route-stop-sequences")
def list_route_stop_sequences() -> dict[str, Any]:
    """Return parsed, not-yet-verified stop sequences for WBTC register routes."""
    return get_route_stop_sequences()


@app.get("/api/buses")
async def get_available_buses(
    source: str = Query(..., description="Source stop ID"),
    destination: str = Query(..., description="Destination stop ID"),
) -> dict[str, Any]:
    if source not in STOP_BY_ID:
        raise HTTPException(status_code=400, detail=f"Invalid source stop ID: '{source}'")
    if destination not in STOP_BY_ID:
        raise HTTPException(
            status_code=400, detail=f"Invalid destination stop ID: '{destination}'"
        )
    if source == destination:
        raise HTTPException(
            status_code=400,
            detail="Source and destination stops must be different.",
        )

    await prepare_route_geometries(routes_for_journey(source, destination))
    buses = gps_engine.get_buses_for_journey(source, destination)
    return {
        "gpsMode": gps_engine.mode,
        "paused": gps_engine.paused,
        "tick": gps_engine.tick,
        "sourceId": source,
        "destinationId": destination,
        "buses": buses,
    }


@app.post("/api/simulation/pause")
async def pause_simulation() -> dict[str, Any]:
    gps_engine.pause()
    await manager.broadcast_frame()
    return {"paused": gps_engine.paused, "tick": gps_engine.tick, "gpsMode": gps_engine.mode}


@app.post("/api/simulation/resume")
async def resume_simulation() -> dict[str, Any]:
    gps_engine.resume()
    await manager.broadcast_frame()
    return {"paused": gps_engine.paused, "tick": gps_engine.tick, "gpsMode": gps_engine.mode}


@app.post("/api/simulation/reset")
async def reset_simulation() -> dict[str, Any]:
    gps_engine.reset()
    await manager.broadcast_frame()
    return {"paused": gps_engine.paused, "tick": gps_engine.tick, "gpsMode": gps_engine.mode}


@app.websocket("/ws/tracking")
async def websocket_tracking(
    websocket: WebSocket,
    source: str = Query(""),
    destination: str = Query(""),
) -> None:
    if source not in STOP_BY_ID or destination not in STOP_BY_ID or source == destination:
        await websocket.close(code=1008, reason="Invalid source or destination stop ID")
        return

    await prepare_route_geometries(routes_for_journey(source, destination))
    await manager.connect(websocket, source, destination)
    try:
        # Send immediate initial frame upon connect
        await websocket.send_json(build_gps_payload(source, destination))
        while True:
            msg = await websocket.receive_json()
            if isinstance(msg, dict) and msg.get("type") == "subscribe":
                new_src = str(msg.get("source", source))
                new_dst = str(msg.get("destination", destination))
                if (
                    new_src not in STOP_BY_ID
                    or new_dst not in STOP_BY_ID
                    or new_src == new_dst
                ):
                    await websocket.send_json({
                        "type": "error",
                        "detail": "Invalid source or destination stop ID.",
                    })
                    continue
                manager.update_subscription(websocket, new_src, new_dst)
                source, destination = new_src, new_dst
                await prepare_route_geometries(routes_for_journey(new_src, new_dst))
                await websocket.send_json(build_gps_payload(new_src, new_dst))
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)

# ---------------------------------------------------------------------------
# Role-based passenger, driver and administrator access
# ---------------------------------------------------------------------------
from fastapi import Header
from auth_store import (
    DEMO_MODE,
    authenticate,
    issue_token,
    user_from_token,
    public_user,
    init_auth_store,
    admin_overview,
    driver_trip,
    change_trip,
    set_driver_active,
    list_buses,
    list_all_buses,
    create_driver,
    log_action,get_or_create_google_passenger
)
from pydantic import BaseModel, Field

init_auth_store()


class LoginBody(BaseModel):
    username: str = Field(min_length=2, max_length=80)
    password: str = Field(min_length=1, max_length=200)

class GoogleLoginBody(BaseModel):
    credential: str = Field(min_length=1)    


class DriverCreateBody(BaseModel):
    username: str = Field(min_length=3, max_length=80)
    password: str = Field(min_length=10, max_length=200)
    display_name: str = Field(min_length=2, max_length=120)
    bus_id: str


def current_user(authorization: str | None) -> dict[str, Any]:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Authentication required.")
    user = user_from_token(authorization.split(" ", 1)[1].strip())
    if not user:
        raise HTTPException(status_code=401, detail="Session is invalid or expired.")
    return user


def require_role(authorization: str | None, *roles: str) -> dict[str, Any]:
    user = current_user(authorization)
    if user["role"] not in roles:
        raise HTTPException(status_code=403, detail="You do not have permission to access this resource.")
    return user


@app.post("/api/auth/login")
def auth_login(body: LoginBody) -> dict[str, Any]:
    user = authenticate(body.username, body.password)
    if not user:
        raise HTTPException(status_code=401, detail="Incorrect username or password, or account disabled.")
    return {"access_token": issue_token(user), "token_type": "bearer", "user": public_user(user)}


@app.post("/api/auth/google")
def google_login(body: GoogleLoginBody) -> dict[str, Any]:

    if not GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=503,
            detail="Google login is not configured."
        )

    # Verify the token issued by Google.
    try:
        google_user = id_token.verify_oauth2_token(
            body.credential,
            google_requests.Request(),
            GOOGLE_CLIENT_ID
        )
    except ValueError:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired Google credential."
        )
    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Unable to verify Google login right now."
        )

    # Only accept verified Google email addresses.
    if google_user.get("email_verified") is not True:
        raise HTTPException(
            status_code=401,
            detail="Your Google email must be verified."
        )

    google_sub = google_user.get("sub")
    email = google_user.get("email")
    display_name = google_user.get("name") or email.split("@")[0]

    if not google_sub or not email:
        raise HTTPException(
            status_code=401,
            detail="Google account information is incomplete."
        )

    # Create or retrieve a passenger account.
    try:
        user = get_or_create_google_passenger(
            google_sub=google_sub,
            email=email,
            display_name=display_name
        )
    except ValueError as error:
        raise HTTPException(
            status_code=403,
            detail=str(error)
        )

    # Issue Bus Beacon's existing session token.
    return {
        "access_token": issue_token(user),
        "token_type": "bearer",
        "user": public_user(user)
    }

@app.get("/api/auth/me")
def auth_me(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    return {"user": public_user(current_user(authorization))}


@app.get("/api/auth/demo-accounts")
def demo_accounts() -> dict[str, Any]:
    if not DEMO_MODE:
        raise HTTPException(status_code=404, detail="Demo accounts are disabled.")
    drivers = []
    for item in admin_overview().get("driversList", []):
        number = str(item["bus_number"])
        slug = "".join(character for character in number.lower() if character.isalnum())
        username = item["username"]
        account = {"role": "driver", "username": username, "busNumber": number}
        # Only expose credentials for the explicitly seeded demo fleet accounts.
        if username == f"driver_{slug}":
            account["password"] = f"Driver@{slug.upper()}123"
        drivers.append(account)
    return {"passenger": {"username": "passenger_demo", "password": "Passenger@123"}, "admin": {"username": "admin_demo", "password": "Admin@123"}, "drivers": drivers}

@app.get("/api/driver/me")
def driver_me(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    user = require_role(authorization, "driver")
    route = next((r for r in KOLKATA_ROUTES if r["id"] == user.get("bus_id")), None)
    return {"user": public_user(user), "bus": route, "trip": driver_trip(user), "gpsMode": gps_engine.mode}


@app.get("/api/driver/trip")
def get_driver_trip(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    user = require_role(authorization, "driver")
    return {"trip": driver_trip(user)}


@app.post("/api/driver/trip/{action}")
def driver_trip_action(action: str, authorization: str | None = Header(default=None)) -> dict[str, Any]:
    user = require_role(authorization, "driver")
    if action not in {"start", "pause", "resume", "end"}:
        raise HTTPException(status_code=404, detail="Unknown trip action.")
    try:
        trip = change_trip(user, action)
        return {"trip": trip}
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.get("/api/admin/dashboard")
def admin_dashboard(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    require_role(authorization, "admin")
    summary = admin_overview()
    wbtc_catalog = get_wbtc_catalog()
    ready_routes = len(KOLKATA_ROUTES)
    summary.update({
        "buses": len(KOLKATA_ROUTES),
        "routes": wbtc_catalog.get("registerEntryCount", len(wbtc_catalog.get("routes", []))),
        "wbtcRegisterRoutes": wbtc_catalog.get("registerEntryCount", len(wbtc_catalog.get("routes", []))),
        "journeyReadyRoutes": ready_routes,
        "pendingReviewRoutes": max(0, len(wbtc_catalog.get("routes", [])) - ready_routes),
        "stations": len(KOLKATA_STOPS),
        "fleet": list_buses(),
    })
    return summary


@app.get("/api/admin/buses")
def admin_buses(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    require_role(authorization, "admin")
    buses = list_all_buses()
    return {"buses": buses, "count": len(buses)}


async def prepare_admin_fleet_geometries() -> None:
    """Warm the complete fleet in the background without holding up the admin map."""
    semaphore = asyncio.Semaphore(4)

    async def prepare(route: dict[str, Any]) -> None:
        route_id = route["id"]
        if gps_engine.has_route_geometry(route_id):
            return
        last_failure = _admin_fleet_geometry_failures.get(route_id)
        if last_failure is not None and time.monotonic() - last_failure < 300:
            return
        async with semaphore:
            try:
                payload = await get_route_geometry(route_id)
                gps_engine.set_route_geometry(route_id, payload["coordinates"])
                _admin_fleet_geometry_failures.pop(route_id, None)
            except Exception:
                # Keep the route in the catalogue, but do not invent a bus position.
                gps_engine.remove_route_geometry(route_id)
                _admin_fleet_geometry_failures[route_id] = time.monotonic()

    await asyncio.gather(*(prepare(route) for route in KOLKATA_ROUTES))


@app.get("/api/admin/fleet/positions")
async def admin_fleet_positions(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    """Admin-only fleet overview; positions are simulated unless verified telemetry exists."""
    global _admin_fleet_prepare_task
    require_role(authorization, "admin")
    if _admin_fleet_prepare_task is None or _admin_fleet_prepare_task.done():
        _admin_fleet_prepare_task = asyncio.create_task(prepare_admin_fleet_geometries())
    buses = gps_engine.get_all_fleet_positions()
    return {
        "gpsMode": gps_engine.mode,
        "paused": gps_engine.paused,
        "tick": gps_engine.tick,
        "buses": buses,
        "routes": KOLKATA_ROUTES,
        "stops": KOLKATA_STOPS,
        "count": len(buses),
        "catalogueRouteCount": len(KOLKATA_ROUTES),
        "preparing": not _admin_fleet_prepare_task.done(),
    }


@app.get("/api/admin/drivers")
def admin_drivers(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    require_role(authorization, "admin")
    return {"drivers": admin_overview()["driversList"]}


@app.post("/api/admin/drivers")
def admin_create_driver(body: DriverCreateBody, authorization: str | None = Header(default=None)) -> dict[str, Any]:
    admin = require_role(authorization, "admin")
    route = next((r for r in KOLKATA_ROUTES if r["id"] == body.bus_id), None)
    if not route:
        raise HTTPException(status_code=404, detail="Choose a bus from the existing fleet.")
    try:
        driver = create_driver(body.username, body.password, body.display_name, body.bus_id, str(route.get("busNumber") or body.bus_id))
    except Exception as exc:
        raise HTTPException(status_code=409, detail="Username already exists or this bus already has an assigned driver.") from exc
    log_action(admin["id"], "driver_created", "driver", str(driver["id"]))
    return {"driver": driver}


@app.post("/api/admin/drivers/{driver_id}/active")
def admin_toggle_driver(driver_id: int, active: bool = Query(...), authorization: str | None = Header(default=None)) -> dict[str, Any]:
    admin = require_role(authorization, "admin")
    if not set_driver_active(driver_id, active):
        raise HTTPException(status_code=404, detail="Driver account not found.")
    log_action(admin["id"], "driver_activated" if active else "driver_disabled", "driver", str(driver_id))
    return {"success": True, "active": active}


@app.get("/api/admin/routes")
def admin_routes(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    require_role(authorization, "admin")
    return {"routes": KOLKATA_ROUTES, "count": len(KOLKATA_ROUTES)}


@app.get("/api/admin/stations")
def admin_stations(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    require_role(authorization, "admin")
    return {"stations": KOLKATA_STOPS, "count": len(KOLKATA_STOPS)}


@app.get("/api/admin/passengers")
def admin_passengers(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    require_role(authorization, "admin")
    from auth_store import list_passengers
    passengers = list_passengers()
    return {"passengers": passengers, "count": len(passengers)}


class PasswordResetBody(BaseModel):
    password: str = Field(min_length=10, max_length=200)


@app.post("/api/admin/users/{user_id}/reset-password")
def admin_reset_password(user_id: int, body: PasswordResetBody, authorization: str | None = Header(default=None)) -> dict[str, Any]:
    admin = require_role(authorization, "admin")
    from auth_store import reset_user_password
    if not reset_user_password(user_id, body.password):
        raise HTTPException(status_code=404, detail="Passenger or driver account not found.")
    log_action(admin["id"], "password_reset", "user", str(user_id))
    return {"success": True}
    
DIST_DIR: Path | None = None
for _candidate in (
    Path(__file__).resolve().parent.parent / "dist",
    Path.cwd() / "dist",
):
    if _candidate.exists():
        DIST_DIR = _candidate
        break

if DIST_DIR is not None:
    _assets_dir = DIST_DIR / "assets"
    if _assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=_assets_dir), name="assets")

    @app.get("/{full_path:path}")
    async def serve_react_app(full_path: str):
        # Never swallow /api or /ws paths if a route wasn't matched
        if full_path.startswith(("api/", "ws/")):
            raise HTTPException(status_code=404, detail="Not Found")
        if full_path:
            target = (DIST_DIR / full_path).resolve()
            # Prevent path traversal outside DIST_DIR
            if DIST_DIR.resolve() in target.parents and target.is_file():
                return FileResponse(target)
        index_file = DIST_DIR / "index.html"
        if index_file.is_file():
            return FileResponse(index_file)
        raise HTTPException(status_code=404, detail="Frontend build not found.")
