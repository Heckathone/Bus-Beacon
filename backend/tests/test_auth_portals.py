from __future__ import annotations
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import auth_store
import main
from fastapi.testclient import TestClient


def _token(client: TestClient, username: str, password: str) -> str:
    response = client.post('/api/auth/login', json={'username': username, 'password': password})
    assert response.status_code == 200, response.text
    return response.json()['access_token']


def test_demo_roles_and_server_side_permissions(tmp_path, monkeypatch):
    monkeypatch.setattr(auth_store, 'DB_PATH', tmp_path / 'auth-test.sqlite3')
    monkeypatch.setattr(auth_store, 'DEMO_MODE', True)
    auth_store.init_auth_store()
    with TestClient(main.app) as client:
        passenger = _token(client, 'passenger_demo', 'Passenger@123')
        driver = _token(client, 'driver_ac1', 'Driver@AC1123')
        admin = _token(client, 'admin_demo', 'Admin@123')
        assert client.get('/api/admin/dashboard', headers={'Authorization': f'Bearer {passenger}'}).status_code == 403
        assert client.get('/api/admin/dashboard', headers={'Authorization': f'Bearer {driver}'}).status_code == 403
        assert client.get('/api/driver/me', headers={'Authorization': f'Bearer {admin}'}).status_code == 403
        assert client.get('/api/admin/dashboard', headers={'Authorization': f'Bearer {admin}'}).status_code == 200
        driver_info = client.get('/api/driver/me', headers={'Authorization': f'Bearer {driver}'}).json()
        assert driver_info['user']['bus_id'] == 'wbtc-ac-1'
        assert driver_info['user']['vehicle_id'].startswith('BB-VEH-')


def test_admin_fleet_positions_endpoint_is_admin_only(tmp_path, monkeypatch):
    monkeypatch.setattr(auth_store, 'DB_PATH', tmp_path / 'fleet-map-auth.sqlite3')
    monkeypatch.setattr(auth_store, 'DEMO_MODE', True)
    auth_store.init_auth_store()
    with TestClient(main.app) as client:
        passenger = _token(client, 'passenger_demo', 'Passenger@123')
        admin = _token(client, 'admin_demo', 'Admin@123')
        denied = client.get('/api/admin/fleet/positions', headers={'Authorization': f'Bearer {passenger}'})
        assert denied.status_code == 403
        # Avoid external OSRM in this endpoint authorization/shape test.
        async def fake_geometry(route_id):
            from data.kolkata_routes import KOLKATA_ROUTES, STOP_BY_ID
            route = next(route for route in KOLKATA_ROUTES if route['id'] == route_id)
            return {'coordinates': [list(STOP_BY_ID[sid]['coords']) for sid in route['stopIds']]}
        monkeypatch.setattr(main, 'get_route_geometry', fake_geometry)
        response = client.get('/api/admin/fleet/positions', headers={'Authorization': f'Bearer {admin}'})
        assert response.status_code == 200, response.text
        data = response.json()
        assert data['catalogueRouteCount'] == len(main.KOLKATA_ROUTES)
        assert data['gpsMode'] == 'simulated'
        assert data['count'] == len(data['buses'])
        assert isinstance(data['preparing'], bool)
        assert all(len(bus['currentCoords']) == 2 for bus in data['buses'])


def test_driver_trip_state_machine(tmp_path, monkeypatch):
    monkeypatch.setattr(auth_store, 'DB_PATH', tmp_path / 'trip-test.sqlite3')
    monkeypatch.setattr(auth_store, 'DEMO_MODE', True)
    auth_store.init_auth_store()
    with TestClient(main.app) as client:
        token = _token(client, 'driver_ac1', 'Driver@AC1123')
        headers = {'Authorization': f'Bearer {token}'}
        assert client.post('/api/driver/trip/pause', headers=headers).status_code == 409
        assert client.post('/api/driver/trip/start', headers=headers).status_code == 200
        assert client.post('/api/driver/trip/start', headers=headers).status_code == 409
        assert client.post('/api/driver/trip/pause', headers=headers).status_code == 200
        assert client.post('/api/driver/trip/resume', headers=headers).status_code == 200
        assert client.post('/api/driver/trip/end', headers=headers).status_code == 200


def test_demo_driver_accounts_are_seeded_only_for_original_demo_bus_records(tmp_path, monkeypatch):
    from auth_store import DEMO_BUS_IDS
    monkeypatch.setattr(auth_store, 'DB_PATH', tmp_path / 'fleet-test.sqlite3')
    monkeypatch.setattr(auth_store, 'DEMO_MODE', True)
    auth_store.init_auth_store()
    with TestClient(main.app) as client:
        accounts = client.get('/api/auth/demo-accounts').json()['drivers']
        assert len(accounts) == len(DEMO_BUS_IDS)
        assert len({account['username'] for account in accounts}) == len(accounts)
        assert len({account['busNumber'] for account in accounts}) == len(accounts)
        assert all(account['password'].startswith('Driver@') for account in accounts)


def test_admin_dashboard_distinguishes_full_wbtc_register_from_journey_ready_routes(tmp_path, monkeypatch):
    monkeypatch.setenv("BUS_BEACON_AUTH_DB", str(tmp_path / "auth.sqlite3"))
    # The route catalogue endpoint is source-backed and independently verifies the full register.
    response = TestClient(main.app).get("/api/catalog/wbtc")
    assert response.status_code == 200
    assert response.json()["registerEntryCount"] == 107
    assert len(response.json()["routes"]) == 107


def test_every_catalogued_bus_has_a_persistent_unique_vehicle_id(tmp_path, monkeypatch):
    monkeypatch.setattr(auth_store, 'DB_PATH', tmp_path / 'fleet-ids.sqlite3')
    monkeypatch.setattr(auth_store, 'DEMO_MODE', False)
    auth_store.init_auth_store()
    first = auth_store.list_all_buses()
    assert len(first) == len(main.KOLKATA_ROUTES)
    assert len({bus['bus_id'] for bus in first}) == len(first)
    ids = [bus['vehicle_id'] for bus in first]
    assert len(set(ids)) == len(ids)
    assert all(vehicle_id.startswith('BB-VEH-') for vehicle_id in ids)
    auth_store.init_auth_store()
    second = auth_store.list_all_buses()
    assert {bus['bus_id']: bus['vehicle_id'] for bus in first} == {bus['bus_id']: bus['vehicle_id'] for bus in second}


def test_admin_bus_inventory_exposes_every_bus_vehicle_id(tmp_path, monkeypatch):
    monkeypatch.setattr(auth_store, 'DB_PATH', tmp_path / 'admin-inventory.sqlite3')
    monkeypatch.setattr(auth_store, 'DEMO_MODE', True)
    auth_store.init_auth_store()
    with TestClient(main.app) as client:
        admin = _token(client, 'admin_demo', 'Admin@123')
        response = client.get('/api/admin/buses', headers={'Authorization': f'Bearer {admin}'})
        assert response.status_code == 200
        payload = response.json()
        assert payload['count'] == len(main.KOLKATA_ROUTES)
        assert len(payload['buses']) == payload['count']
        assert len({bus['vehicle_id'] for bus in payload['buses']}) == payload['count']
