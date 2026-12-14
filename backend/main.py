from __future__ import annotations

import asyncio
import os
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from data.kolkata_routes import KOLKATA_ROUTES, KOLKATA_STOPS, STOP_BY_ID
from data.route_catalog import (
    get_private_catalog,
    get_route_stop_sequences,
    get_stop_review_queue,
    get_wbtc_catalog,
)
from gps_engine import SimulatedGpsEngine

gps_engine = SimulatedGpsEngine()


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


@app.get("/api/catalog/wbtc")
def list_wbtc_route_catalog() -> dict[str, Any]:
    """Return all routes published in the WBTC register, including not-yet-mapped routes."""
    return get_wbtc_catalog()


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
def get_available_buses(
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
    source: str = Query("howrah"),
    destination: str = Query("jadavpur"),
) -> None:
    if source not in STOP_BY_ID or destination not in STOP_BY_ID or source == destination:
        await websocket.close(code=1008, reason="Invalid source or destination stop ID")
        return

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
                await websocket.send_json(build_gps_payload(new_src, new_dst))
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)
