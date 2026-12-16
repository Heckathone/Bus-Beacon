# 🚌 Bus Beacon
### Live Kolkata Transit Intelligence

**Navigate Kolkata's bus network with greater clarity.**

Bus Beacon is a smart, map-first public transportation platform designed to make bus discovery, route exploration and journey tracking easier. It brings commuters, drivers and transit administrators together through an interactive city network dashboard, station-aware search and simulated real-time bus telemetry.

<p align="center">
  <a href="https://bus-beacon-esjz.onrender.com/">
    <img src="https://img.shields.io/badge/🚀_LIVE_DEMO-Visit_Bus_Beacon-F6C945?style=for-the-badge&labelColor=111318" alt="Live Demo"/>
  </a>
  <a href="https://github.com/Heckathone/Bus-Beacon">
    <img src="https://img.shields.io/badge/GitHub-Repository-181717?style=for-the-badge&logo=github" alt="GitHub Repository"/>
  </a>
</p>

<p align="center">
  <b>🌐 Live Application:</b>
  <a href="https://bus-beacon-esjz.onrender.com/">bus-beacon-esjz.onrender.com</a>
</p>

---

## ✨ Overview

Finding the right bus in a large city can be confusing. Passengers need to know which routes serve their stations, which buses can reach their pickup point and how their journey progresses.

Bus Beacon aims to simplify this experience through a unified transit intelligence dashboard.

The platform currently focuses on Kolkata's bus network and combines route catalogues, coordinate-backed stops, road-based route geometry and simulated GPS movement to demonstrate an integrated public transit experience.

## 🚦 Key Features

### 🧍 Passenger Experience
- **Smart Station Search:** Search for stations with suggested matching stops.
- **Station-Aware Discovery:** Discover routes and buses serving a selected station.
- **Journey Planner:** Select pickup and destination stations to find suitable route options.
- **Interactive Route Maps:** Visualize journeys using road-based route geometry.
- **Bus Tracking:** Follow simulated bus positions and arrival progression.
- **Route Information:** Explore intermediate stops, estimated journey duration and available buses.
- **Live Updates:** Receive continuously refreshed simulated vehicle information.

### 🚍 Driver Dashboard
- Driver-specific access and dashboard.
- View assigned bus information.
- Manage trip states through start, pause, resume and end controls.
- Track route progression through the simulated GPS system.
- Keep driver trip records connected to assigned vehicles.

### 🛡️ Admin Dashboard
- Centralized fleet and route oversight.
- Monitor buses across the city network.
- Explore route and station information.
- Access fleet-related operational information.

### 🗺️ Interactive City Map
- Dark minimalist vector map.
- Maptoolkit vector basemap integration.
- Road-based route visualization using OSRM geometry.
- Interactive bus markers and route highlighting.
- Station-aware map exploration.
- Dynamic simulated bus movement.

---

## 🖥️ Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Styling | CSS, Tailwind CSS |
| Mapping | MapLibre, Leaflet, Maptoolkit |
| Backend | Python, FastAPI |
| API Communication | REST APIs, WebSockets |
| Database | SQLite |
| GPS Simulation | Python-based simulation engine |
| Route Geometry | OSRM |
| Data | Kolkata bus routes and station catalogue |
| Deployment | Render |
| Version Control | Git, GitHub |

---

## 🏗️ Architecture

Bus Beacon follows a frontend-backend architecture.

```text
                 BUS BEACON
                      |
          +-----------+-----------+
          |                       |
      FRONTEND                 BACKEND
          |                       |
    React + TypeScript         FastAPI
          |                       |
    Interactive Dashboard     REST APIs
          |                   WebSockets
    MapLibre / Leaflet             |
          |              +---------+---------+
          |              |         |         |
     City Map       Route Data  GPS Engine  SQLite
          |              |         |
          +--------------+---------+
                         |
                  Transit Dashboard
```

### Project Structure

```text
Bus-Beacon/
│
├── backend/
│   ├── main.py
│   ├── route_geometry.py
│   ├── requirements.txt
│   └── ...
│
├── data/
│   ├── geometry/
│   └── ...
│
├── public/
│
├── scripts/
│
├── src/
│   ├── components/
│   ├── modules/
│   ├── ...
│   └── ...
│
├── tests/
│
├── .env.example
├── package.json
├── vite.config.ts
└── README.md
```

---

## ⚙️ Getting Started

Want to run Bus Beacon locally? Follow these instructions.

### Prerequisites

Install the following:

- Node.js 22 or newer
- npm
- Python 3.10 or newer
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/Heckathone/Bus-Beacon.git

cd Bus-Beacon
```

### 2. Set Up the Backend

Open a terminal:

```powershell
cd backend

py -3 -m venv .venv

.\.venv\Scripts\Activate.ps1

python -m pip install --upgrade pip

pip install -r requirements.txt
```

Start the backend:

```powershell
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Backend health check:

```text
http://127.0.0.1:8000/api/health
```

### 3. Set Up the Frontend

Open another terminal in the project root:

```powershell
npm ci
```

Create your environment file:

```powershell
Copy-Item .env.example .env
```

Start the development server:

```powershell
npm run dev
```

Open the local URL displayed in your terminal, normally:

```text
http://localhost:5173
```

---

## 🔧 Environment Configuration

The application supports environment-based configuration.

| Variable | Description |
|---|---|
| `VITE_API_BASE_URL` | FastAPI backend URL |
| `VITE_WS_BASE_URL` | Backend WebSocket URL |
| `VITE_MAPTOOLKIT_STYLE` | Map basemap style |
| `BUS_BEACON_CORS_ORIGINS` | Allowed frontend origins |
| `BUS_BEACON_DEMO_MODE` | Controls demo account seeding |
| `BUS_BEACON_SECRET` | Backend token-signing secret |
| `BUS_BEACON_AUTH_DB` | SQLite authentication database location |

Refer to `.env.example` for the available configuration.

**Security note:** Never commit production secrets, private credentials or authentication database files. Disable demo mode for public production deployments and configure a strong random backend secret.

---

## 🔌 API & Journey Planning

Bus Beacon uses backend endpoints to power station discovery, route search and journey visualization.

Some important endpoints include:

| Endpoint | Purpose |
|---|---|
| `GET /api/health` | Backend health check |
| `GET /api/catalog/complete` | Complete route catalogue |
| `GET /api/catalog/pdf-routes/status` | Route activation status |
| `GET /api/journey/options` | Pickup-to-destination route options |
| `GET /api/journey/segment` | Journey-specific road geometry |

### Journey Planning Flow

1. Search for a destination using Smart Station Search.
2. Select a pickup station from the available route information.
3. Request suitable route options.
4. Explore intermediate stops and journey information.
5. Select a bus to follow its simulated progress on the map.

The application uses direction-aware journey options and clips the selected journey to the corresponding section of the route geometry.

---

## 📡 GPS & Data Transparency

Bus Beacon currently uses **simulated GPS telemetry** rather than a verified live GPS feed from operating buses.

The simulation demonstrates:
- Vehicle movement along road-based route geometry.
- Gradual speed changes.
- Stop dwell behaviour.
- Station arrival and departure progression.
- Dynamic vehicle position updates.

### Current Limitations

- Vehicle positions are simulated, not transmitted by physical buses.
- OSRM road geometry is an approximation and is not a verified operator-provided bus route.
- The map-ready dataset does not establish the actual number of operating buses.
- Real-world fleet integration requires an appropriate GPS or GTFS-Realtime data provider.
- Production deployments require persistent database storage and appropriate secret management.

Our goal is to build a foundation that can eventually integrate verified transit and vehicle telemetry sources.

---

## 🧪 Development & Testing

Run frontend checks:

```bash
npm run build
npm run lint
```

Run backend compilation:

```bash
py -3 -m compileall backend
```

Run backend tests from the backend directory:

```bash
py -3 -m unittest test_route_geometry tests.test_catalog_api tests.test_gps_engine
```

Validate the route catalogue:

```bash
py -3 scripts/validate_route_catalog.py
```

---

## 🛣️ Roadmap

The project is an evolving transit platform. Areas for further development include:

- [ ] Integration with verified live bus GPS feeds.
- [ ] GTFS-Realtime support.
- [ ] More accurate operator-provided route geometries.
- [ ] Improved live arrival predictions.
- [ ] Expanded fleet management capabilities.
- [ ] Enhanced passenger journey recommendations.
- [ ] Performance and accessibility improvements.
- [ ] Production-ready monitoring and deployment infrastructure.

---

## 🎯 Project Vision

Our vision is to make public transportation easier to understand, navigate and manage.

Bus Beacon brings together passengers, drivers and administrators in one connected transit environment, with a focus on accessible design, meaningful transit information and a map-first experience.

**Move through Kolkata, with live clarity.**

---

## 🤝 Contributing

Contributions, suggestions and improvements are welcome!

1. Fork the repository.
2. Create a feature branch.
3. Implement your changes.
4. Test your implementation.
5. Submit a pull request.

For major changes, consider opening an issue first to discuss the proposed improvements.

---

## 📄 License

A license has not yet been specified for this repository. Please check the repository for licensing updates before redistributing or reusing the project.

---

<p align="center">
  <b>🚌 Bus Beacon</b><br/>
  Kolkata Transit Intelligence<br/><br/>
  <a href="https://bus-beacon-esjz.onrender.com/">Explore the Live Application</a> ·
  <a href="https://github.com/Heckathone/Bus-Beacon">View Source Code</a>
</p>
