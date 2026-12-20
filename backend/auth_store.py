"""Small SQLite-backed authentication store for Bus Beacon portals.

Demo users are seeded only when BUS_BEACON_DEMO_MODE is enabled (default in local
 development). Set BUS_BEACON_DEMO_MODE=false and BUS_BEACON_SECRET in production.
"""
from __future__ import annotations
import base64, hashlib, hmac, json, os, secrets, sqlite3, time, re
from contextlib import contextmanager
from pathlib import Path
from typing import Any

from data.kolkata_routes import KOLKATA_ROUTES

# These are the original demo fleet bus records. They are deliberately not
# expanded to every newly catalogued route.
DEMO_BUS_IDS = {
    "wbtc-ac-1", "wbtc-ac-2", "wbtc-ac-4", "wbtc-ac-5", "wbtc-ac-12",
    "wbtc-ac-12d", "wbtc-ac-39", "wbtc-ac-40", "wbtc-e-1", "wbtc-e-4",
    "wbtc-s-2", "wbtc-ac-30",
}

DB_PATH = Path(os.getenv("BUS_BEACON_AUTH_DB", str(Path(__file__).with_name("bus_beacon_auth.sqlite3"))))
IS_PRODUCTION = os.getenv("BUS_BEACON_ENV", "development").lower() == "production"
DEMO_MODE = os.getenv("BUS_BEACON_DEMO_MODE", "false" if IS_PRODUCTION else "true").lower() in {"1", "true", "yes"}
SECRET = os.getenv("BUS_BEACON_SECRET", "local-demo-secret-change-before-deployment")
if IS_PRODUCTION and SECRET == "local-demo-secret-change-before-deployment":
    raise RuntimeError("BUS_BEACON_SECRET must be set to a strong random value in production.")


@contextmanager
def _db():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _hash_password(password: str, salt: bytes | None = None) -> str:
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 310_000)
    return base64.urlsafe_b64encode(salt + digest).decode()


def _verify_password(password: str, encoded: str) -> bool:
    try:
        raw = base64.urlsafe_b64decode(encoded.encode())
        return hmac.compare_digest(_hash_password(password, raw[:16]), encoded)
    except Exception:
        return False


def init_auth_store() -> None:
    with _db() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('passenger','driver','admin')),
          display_name TEXT NOT NULL, is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS fleet_buses (
          bus_id TEXT PRIMARY KEY, vehicle_id TEXT UNIQUE NOT NULL,
          bus_number TEXT NOT NULL, route_name TEXT NOT NULL DEFAULT '',
          operator TEXT NOT NULL DEFAULT '', vehicle_reg TEXT
        );
        CREATE TABLE IF NOT EXISTS drivers (
          user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
          bus_id TEXT UNIQUE NOT NULL, bus_number TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS trips (
          id INTEGER PRIMARY KEY AUTOINCREMENT, driver_user_id INTEGER NOT NULL REFERENCES users(id),
          bus_id TEXT NOT NULL, route_id TEXT NOT NULL, status TEXT NOT NULL,
          started_at TEXT, ended_at TEXT, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS activity_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, action TEXT NOT NULL,
          entity_type TEXT, entity_id TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_trips_status ON trips(status);
        """)
                # Add Google authentication fields to existing users.
        columns = {
            row["name"]
            for row in db.execute("PRAGMA table_info(users)")
        }

        if "google_sub" not in columns:
            db.execute(
                "ALTER TABLE users ADD COLUMN google_sub TEXT"
            )

        if "email" not in columns:
            db.execute(
                "ALTER TABLE users ADD COLUMN email TEXT"
            )

        db.execute("""
            CREATE UNIQUE INDEX IF NOT EXISTS
            idx_users_google_sub
            ON users(google_sub)
            WHERE google_sub IS NOT NULL
        """)
        # Every catalogue vehicle receives a persistent, unique fleet ID. Existing IDs
        # are never rewritten when the catalogue changes or the application restarts.
        existing = {row["bus_id"] for row in db.execute("SELECT bus_id FROM fleet_buses")}
        max_suffix = 0
        for row in db.execute("SELECT vehicle_id FROM fleet_buses"):
            match = re.fullmatch(r"BB-VEH-(\d+)", str(row["vehicle_id"]))
            if match:
                max_suffix = max(max_suffix, int(match.group(1)))
        for route in KOLKATA_ROUTES:
            bus_id = str(route["id"])
            number = str(route.get("busNumber") or bus_id)
            if bus_id in existing:
                db.execute("UPDATE fleet_buses SET bus_number=?,route_name=?,operator=?,vehicle_reg=? WHERE bus_id=?",
                           (number, str(route.get("name") or ""), str(route.get("operator") or ""), route.get("vehicleReg"), bus_id))
                continue
            max_suffix += 1
            db.execute("INSERT INTO fleet_buses(bus_id,vehicle_id,bus_number,route_name,operator,vehicle_reg) VALUES(?,?,?,?,?,?)",
                       (bus_id, f"BB-VEH-{max_suffix:06d}", number, str(route.get("name") or ""), str(route.get("operator") or ""), route.get("vehicleReg")))

        if DEMO_MODE:
            _seed_user(db, "passenger_demo", "Passenger@123", "passenger", "Demo Passenger")
            _seed_user(db, "admin_demo", "Admin@123", "admin", "Demo Administrator")
            for route in KOLKATA_ROUTES:
                if route["id"] not in DEMO_BUS_IDS:
                    continue
                bus_id = str(route["id"])
                number = str(route.get("busNumber") or bus_id)
                slug = re.sub(r"[^a-z0-9]", "", number.lower()) or re.sub(r"[^a-z0-9]", "", bus_id.lower())
                username = f"driver_{slug}"
                _seed_user(db, username, f"Driver@{slug.upper()}123", "driver", f"Driver · {number}")
                user = db.execute("SELECT id FROM users WHERE username=?", (username,)).fetchone()
                db.execute("INSERT OR IGNORE INTO drivers(user_id,bus_id,bus_number) VALUES(?,?,?)", (user["id"], bus_id, number))


def _seed_user(db: sqlite3.Connection, username: str, password: str, role: str, name: str) -> None:
    db.execute("INSERT OR IGNORE INTO users(username,password_hash,role,display_name) VALUES(?,?,?,?)",
               (username, _hash_password(password), role, name))


def authenticate(username: str, password: str) -> dict[str, Any] | None:
    with _db() as db:
        row = db.execute("SELECT * FROM users WHERE username=?", (username.strip().lower(),)).fetchone()
        if not row or not row["is_active"] or not _verify_password(password, row["password_hash"]):
            return None
        user = dict(row)
        if user["role"] == "driver":
            driver = db.execute("SELECT d.bus_id,d.bus_number,f.vehicle_id FROM drivers d LEFT JOIN fleet_buses f ON f.bus_id=d.bus_id WHERE d.user_id=?", (user["id"],)).fetchone()
            user.update(dict(driver) if driver else {})
        return user


def issue_token(user: dict[str, Any]) -> str:
    payload = {"sub": user["id"], "role": user["role"], "exp": int(time.time()) + 60 * 60 * 12}
    body = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode()).decode().rstrip("=")
    signature = hmac.new(SECRET.encode(), body.encode(), hashlib.sha256).hexdigest()
    return f"{body}.{signature}"


def user_from_token(token: str) -> dict[str, Any] | None:
    try:
        body, signature = token.split(".", 1)
        expected = hmac.new(SECRET.encode(), body.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(signature, expected): return None
        payload = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
        if payload["exp"] < time.time(): return None
        with _db() as db:
            row = db.execute("SELECT * FROM users WHERE id=? AND is_active=1", (payload["sub"],)).fetchone()
            if not row or row["role"] != payload["role"]: return None
            user = dict(row)
            if user["role"] == "driver":
                driver = db.execute("SELECT d.bus_id,d.bus_number,f.vehicle_id FROM drivers d LEFT JOIN fleet_buses f ON f.bus_id=d.bus_id WHERE d.user_id=?", (user["id"],)).fetchone()
                user.update(dict(driver) if driver else {})
            return user
    except Exception:
        return None


def public_user(user: dict[str, Any]) -> dict[str, Any]:
    return {key: user[key] for key in ("id", "username", "role", "display_name", "bus_id", "bus_number", "vehicle_id") if key in user}


def log_action(user_id: int, action: str, entity_type: str = "", entity_id: str = "") -> None:
    with _db() as db:
        db.execute("INSERT INTO activity_logs(user_id,action,entity_type,entity_id) VALUES(?,?,?,?)", (user_id, action, entity_type, entity_id))


def admin_overview() -> dict[str, Any]:
    with _db() as db:
        counts = {row["role"]: row["n"] for row in db.execute("SELECT role,COUNT(*) n FROM users WHERE is_active=1 GROUP BY role")}
        trips = {row["status"]: row["n"] for row in db.execute("SELECT status,COUNT(*) n FROM trips GROUP BY status")}
        drivers = [dict(row) for row in db.execute("SELECT u.id,u.username,u.display_name,u.is_active,d.bus_id,d.bus_number,f.vehicle_id FROM users u JOIN drivers d ON d.user_id=u.id LEFT JOIN fleet_buses f ON f.bus_id=d.bus_id ORDER BY d.bus_number")]
        logs = [dict(row) for row in db.execute("SELECT l.id,l.action,l.entity_type,l.entity_id,l.created_at,u.username FROM activity_logs l LEFT JOIN users u ON u.id=l.user_id ORDER BY l.id DESC LIMIT 30")]
    return {"passengers": counts.get("passenger", 0), "drivers": counts.get("driver", 0), "admins": counts.get("admin", 0), "activeTrips": trips.get("in_progress", 0), "pausedTrips": trips.get("paused", 0), "driversList": drivers, "activity": logs}


def driver_trip(user: dict[str, Any]) -> dict[str, Any] | None:
    with _db() as db:
        row = db.execute("SELECT * FROM trips WHERE driver_user_id=? AND status IN ('in_progress','paused') ORDER BY id DESC LIMIT 1", (user["id"],)).fetchone()
        return dict(row) if row else None


def change_trip(user: dict[str, Any], action: str) -> dict[str, Any]:
    allowed = {"start": (None, "in_progress"), "pause": ("in_progress", "paused"), "resume": ("paused", "in_progress"), "end": (("in_progress", "paused"), "completed")}
    with _db() as db:
        row = db.execute("SELECT * FROM trips WHERE driver_user_id=? AND status IN ('in_progress','paused') ORDER BY id DESC LIMIT 1", (user["id"],)).fetchone()
        expected, new_status = allowed[action]
        if action == "start":
            if row: raise ValueError("This bus already has an active trip.")
            cursor = db.execute("INSERT INTO trips(driver_user_id,bus_id,route_id,status,started_at) VALUES(?,?,?,'in_progress',CURRENT_TIMESTAMP)", (user["id"], user["bus_id"], user["bus_id"]))
            trip_id = cursor.lastrowid
        else:
            if not row or (row["status"] not in expected if isinstance(expected, tuple) else row["status"] != expected):
                raise ValueError(f"Cannot {action} a trip in its current state.")
            trip_id = row["id"]
            db.execute("UPDATE trips SET status=?,ended_at=CASE WHEN ?='completed' THEN CURRENT_TIMESTAMP ELSE ended_at END,updated_at=CURRENT_TIMESTAMP WHERE id=?", (new_status,new_status,trip_id))
        result = db.execute("SELECT * FROM trips WHERE id=?", (trip_id,)).fetchone()
        db.execute("INSERT INTO activity_logs(user_id,action,entity_type,entity_id) VALUES(?,?,?,?)", (user["id"], f"trip_{action}", "trip", str(trip_id)))
        return dict(result)


def set_driver_active(driver_id: int, active: bool) -> bool:
    with _db() as db:
        cursor = db.execute("UPDATE users SET is_active=? WHERE id=? AND role='driver'", (1 if active else 0, driver_id))
        return cursor.rowcount > 0


def list_buses() -> list[dict[str, Any]]:
    with _db() as db:
        return [dict(row) for row in db.execute("SELECT u.id,d.bus_id,d.bus_number,f.vehicle_id,u.username driver_username,u.display_name driver_name,u.is_active FROM drivers d JOIN users u ON u.id=d.user_id LEFT JOIN fleet_buses f ON f.bus_id=d.bus_id ORDER BY d.bus_number")]


def list_all_buses() -> list[dict[str, Any]]:
    """Return every catalogued bus, whether or not a driver account is assigned."""
    with _db() as db:
        return [dict(row) for row in db.execute(
            "SELECT f.bus_id,f.vehicle_id,f.bus_number,f.route_name,f.operator,f.vehicle_reg, "
            "u.id driver_user_id,u.username driver_username,u.display_name driver_name,u.is_active "
            "FROM fleet_buses f LEFT JOIN drivers d ON d.bus_id=f.bus_id "
            "LEFT JOIN users u ON u.id=d.user_id ORDER BY f.bus_number,f.bus_id"
        )]


def create_driver(username: str, password: str, display_name: str, bus_id: str, bus_number: str) -> dict[str, Any]:
    with _db() as db:
        if db.execute("SELECT 1 FROM drivers WHERE bus_id=?", (bus_id,)).fetchone(): raise ValueError("This bus already has a driver account.")
        cur = db.execute("INSERT INTO users(username,password_hash,role,display_name) VALUES(?,?, 'driver',?)", (username.lower(), _hash_password(password), display_name))
        db.execute("INSERT INTO drivers(user_id,bus_id,bus_number) VALUES(?,?,?)", (cur.lastrowid,bus_id,bus_number))
        return {"id":cur.lastrowid,"username":username,"display_name":display_name,"bus_id":bus_id,"bus_number":bus_number}


def list_passengers() -> list[dict[str, Any]]:
    with _db() as db:
        return [dict(row) for row in db.execute("SELECT id,username,display_name,is_active,created_at FROM users WHERE role='passenger' ORDER BY id DESC")]


def reset_user_password(user_id: int, password: str) -> bool:
    with _db() as db:
        cursor = db.execute("UPDATE users SET password_hash=? WHERE id=? AND role IN ('driver','passenger')", (_hash_password(password), user_id))
        return cursor.rowcount > 0



def get_or_create_google_passenger(
    google_sub: str,
    email: str,
    display_name: str
) -> dict[str, Any]:

    with _db() as db:

        # Check whether this Google account already exists.
        user = db.execute(
            "SELECT * FROM users WHERE google_sub = ?",
            (google_sub,)
        ).fetchone()

        if user:

            if not user["is_active"]:
                raise ValueError("This Bus Beacon account is disabled.")

            if user["role"] != "passenger":
                raise ValueError(
                    "This Google account is not registered as a passenger."
                )

            db.execute("""
                UPDATE users
                SET email = ?, display_name = ?
                WHERE id = ?
            """, (email, display_name, user["id"]))

            updated_user = db.execute(
                "SELECT * FROM users WHERE id = ?",
                (user["id"],)
            ).fetchone()

            return dict(updated_user)

        # Generate a unique Bus Beacon username.
        username = f"google_{google_sub}"

        # Generate an unusable random password.
        random_password = secrets.token_urlsafe(48)

        password_hash = _hash_password(random_password)

        db.execute("""
            INSERT INTO users (
                username,
                password_hash,
                role,
                display_name,
                google_sub,
                email
            )
            VALUES (?, ?, 'passenger', ?, ?, ?)
        """, (
            username,
            password_hash,
            display_name,
            google_sub,
            email
        ))

        new_user = db.execute(
            "SELECT * FROM users WHERE google_sub = ?",
            (google_sub,)
        ).fetchone()

        return dict(new_user)