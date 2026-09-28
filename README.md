<div align="center">

# 🚖 VOYAGO
### Next-Gen Full-Stack Mobility & Experiential Travel Ecosystem
> **Uber and Ola really burn billions just to hit you with 3x surge and a driver who cancels anyway.**  
> **Voyago is built different — unified city rides, AI vacation planning, and killer unit economics that actually scale without crying for VC funding.**
<br/>

[![FastAPI](https://img.shields.io/badge/FastAPI-005571?style=for-the-badge&logo=fastapi)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React_18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://reactjs.org/)
[![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Python](https://img.shields.io/badge/Python_3.11+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![WebSocket](https://img.shields.io/badge/WebSocket-Full_Duplex-010101?style=for-the-badge&logo=socketdotio&logoColor=white)](#real-time-websocket-pipeline)
[![Leaflet](https://img.shields.io/badge/Leaflet-199900?style=for-the-badge&logo=Leaflet&logoColor=white)](https://leafletjs.com/)
[![Gemini AI](https://img.shields.io/badge/Google_Gemini-AI_Planner-8E75C2?style=for-the-badge&logo=google&logoColor=white)](#ai-powered-vacation-planner)
[![SQLite](https://img.shields.io/badge/SQLite-07405E?style=for-the-badge&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](LICENSE)

<br/>

[Live Demo](#quickstart-guide) • [Architecture](#system-architecture) • [Why Voyago Wins](#the-business-case-voyago-vs-legacy-platforms) • [Portals](#portal-ecosystem) • [API Docs](#api-endpoints-matrix) • [Authors](#authors--connect)

</div>

---

## ⚡ The Business Case: Voyago vs. Legacy Platforms

Traditional cab aggregators suffer from single-mode revenue vulnerability, exorbitant cloud overheads, and disconnected travel logistics. Voyago converges intra-city micro-commutes, multi-day vacation packages, and intercity corridors into a unified high-margin engine.

| Strategic Metric | 🛑 Legacy Platforms (Uber / Ola) | 🚀 Voyago Ecosystem |
| :--- | :--- | :--- |
| **Revenue Streams** | Point-to-point urban rides only | Triple-funnel: Urban Rides + Fixed Vacation Packages + Intercity Corridors |
| **Driver Retention** | High churn due to platform-side gouging | Transparent wallet payouts, instant driver settlement, fair tier incentives |
| **Safety Intelligence** | Post-incident reactive escalation | **Live Edge Computer Vision:** Active Drowsiness & Distraction Alert Broadcasts |
| **Vacation Logistics** | Manual booking across 3-4 disjoint apps | **Gemini AI Engine:** Automated day-by-day itineraries, stays & fleet dispatch |
| **Architecture Footprint** | Heavy multi-service bloat & latency | Lightweight async FastAPI backend + Full-Duplex WebSockets (~sub-50ms dispatch) |
| **Customer LTV** | Low loyalty, price-sensitive hopping | Integrated Wallet, Tiered Loyalty Points (Bronze/Silver/Gold) & Curated Stays |

---

## 🏗️ System Architecture

Voyago operates on a decoupled client-server architecture powered by an asynchronous **FastAPI** gateway, an event-driven **WebSocket** hub for sub-millisecond location broadcasting, and three specialized client instances.

```
                           +----------------------------------------+
                           |           🌐 BROWSER CLIENTS           |
                           |  Rider (:5173) | Driver (:6001) | Admin |
                           +-------------------+--------------------+
                                               |
                          HTTP 1.1 / JSON REST | Persistent WSS Events
                                               v
+------------------------------------------------------------------------------------------+
|                                🚀 FASTAPI BACKEND GATEWAY (:8000)                        |
|                                                                                          |
|   +-----------------------+   +-----------------------+   +--------------------------+   |
|   |   CORS Middleware     |-->|   Request Logger      |-->|  JWT Stateless Guard     |   |
|   +-----------------------+   +-----------------------+   +--------------------------+   |
|                                           |                                              |
|            +------------------------------+-----------------------------+                |
|            |                              |                             |                |
|            v                              v                             v                |
|   +------------------+          +-------------------+         +---------------------+    |
|   |  REST Endpoints  |          | WebSocket Manager |         |  AI & Route Engines |    |
|   |  - /api/auth     |          | - /ws/{token}     |         |  - OSRM Routing     |    |
|   |  - /api/rides    |          | - SAFETY_ALERT    |         |  - Google Maps      |    |
|   |  - /api/users    |          | - ride_accepted   |         |  - Google Gemini AI |    |
|   |  - /api/vacation |          | - ride_taken      |         |  - Fare & Surge Alg |    |
|   +------------------+          +-------------------+         +---------------------+    |
|            |                              |                             |                |
+------------|------------------------------|-----------------------------|----------------+
             |                              |                             |
             v                              v                             v
+------------------------------------------------------------------------------------------+
|                     🗄️ PERSISTENCE LAYER (SQLAlchemy ORM + SQLite / PostgreSQL)            |
|       [Users]  •  [DriverProfiles]  •  [Rides]  •  [Vacations]  •  [Transactions]        |
|                  [LoyaltyPoints]   •  [Messages]  •  [IntercityRides]                    |
+------------------------------------------------------------------------------------------+
```

---

## 🌟 Core Feature Matrix

### 1. 🚗 Rider Portal (`:5173` / `:5000`)
* **Instant Ride Booking:** Dynamic point-to-point dispatch with interactive Leaflet map overlays, live OSRM route plotting, and precise ETA calculations.
* **Smart Fare Calculation:** Transparent base-rate + distance/time metering + dynamic peak-hour surge multipliers.
* **Fleet Diversity:** Choose between Economy (4-seater), SUV (6-7 seater), and Luxury tiers with automatic fleet compatibility matching.
* **Vacation & Stays:** Explore curated holiday getaways (Goa, Manali, Kerala, Kashmir, etc.) with cab + hotel bundling.
* **In-App Messaging & Wallet:** Chat directly with your assigned driver; pay via digital wallet, saved credit cards, or cash.

### 2. 🛡️ Driver Cockpit (`:6001`)
* **One-Tap Availability Toggle:** Seamlessly switch between Online and Offline modes with automated dispatch pool assignment.
* **AI Driver Safety Monitor:** Live WebCam integration simulating real-time Computer Vision fatigue detection (`DROWSINESS` & `DISTRACTION`). Triggers instant visual warnings and platform-wide WebSocket safety alerts.
* **Real-Time Ride Broadcasts:** Instant card previews showing pickup coordinates, drop-off destination, distance in km, and earnings.
* **GPS Route Simulation:** Automatic milestone movement interpolation (1% every 2 seconds) during active trips for seamless demo execution.
* **Live Earnings Dashboard:** Real-time breakdown of daily revenue, trips completed, active ratings, and wallet ledger.

### 3. 🏖️ Vacation & Intercity Planner
* **Gemini-Powered AI Itineraries:** Generates day-by-day vacation itineraries, activities, and budget-conscious hotel recommendations on demand.
* **City-to-City Intercity Corridors:** Scheduled long-distance bookings across major transport hubs with fixed-rate transparency.
* **Custom & Fixed Packages:** Tailored options for solo backpackers, couples, or large family groups.

### 4. 📊 Admin Mission Control (`:7001`)
* **Comprehensive Analytics:** Total user metrics, driver verification statuses, cumulative platform gross merchandise value (GMV), and completed trips.
* **User & Fleet Management:** One-click driver approval, role elevation (`rider` ↔ `driver` ↔ `admin`), and account suspension.
* **Platform Audit Trails:** Live inspection of all rides, active vacation packages, and system-wide transactions.

---

## 🔌 Real-Time WebSocket Pipeline

Voyago relies on full-duplex WebSocket connections (`/ws/{token}`) authenticated via JWT. Messages are distributed through an in-memory dispatch manager:

```mermaid
sequenceDiagram
    autonumber
    actor Rider
    participant WebSocket as ⚡ WS Manager
    actor Driver
    actor Admin

    Rider->>WebSocket: POST /api/rides (Book Ride)
    WebSocket->>Driver: Event: new_ride_request (Fare, Pickup, Route)
    Driver->>WebSocket: PUT /api/rides/{id} (status: accepted)
    WebSocket-->>Rider: Event: ride_accepted (Driver Profile & Vehicle Plate)
    WebSocket-->>Driver: Event: ride_taken (Removes card for other drivers)
    
    Note over Driver: AI Safety Monitor detects Driver Fatigue
    Driver->>WebSocket: Event: SAFETY_ALERT (CRITICAL)
    WebSocket-->>Rider: ⚠️ Safety Warning: Driver Drowsiness Alert
    WebSocket-->>Admin: 🚨 Admin Alert: Flagged Ride ID
```

---

## 🛠️ Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend Framework** | React 18, Vite 5, React Router v6, Zustand (State Management) |
| **Styling & UI** | Tailwind CSS, Lucide React Icons, Canvas Confetti |
| **Maps & Geospatial** | Leaflet.js, React-Leaflet, OpenStreetMap, OSRM Project Routing API |
| **Backend API Gateway** | FastAPI (Python 3.11+), Uvicorn ASGI Server, Pydantic v2 |
| **Database & ORM** | SQLite3 (Zero-config local) / PostgreSQL compatible, SQLAlchemy ORM |
| **Real-Time Protocol** | Native WebSockets (`ws://` / `wss://`) with JWT token authentication |
| **Security & Auth** | OAuth2 Bearer, Passlib + Bcrypt password hashing, Stateless JWT Tokens |
| **AI Integration** | Google Gemini API (Dynamic Travel Planner & Itinerary Engine) |

---

## 📡 API Endpoints Matrix

<details>
<summary><b>🔍 Click to expand complete API Endpoints Reference</b></summary>

<br/>

### 🔐 Authentication (`/api/auth`)
* `POST /api/auth/register` — Instant Rider registration (auto-verified, no friction)
* `POST /api/auth/driver/register` — Driver onboarding with vehicle & license profiles
* `POST /api/auth/login` — OAuth2 token generation & role dispatch
* `POST /api/auth/send-email-otp` — Optional SMTP verification trigger
* `POST /api/auth/verify-email-otp` — Validates submitted 6-digit OTP

### 🚖 Rides Engine (`/api/rides`)
* `GET /api/rides/` — Query available rides filtered by driver vehicle type & city
* `POST /api/rides/` — Create new ride request & trigger driver broadcast
* `GET /api/rides/{id}` — Fetch detailed ride manifest
* `PUT /api/rides/{id}` — Update trip status (`accepted` ➔ `in_progress` ➔ `completed`)
* `POST /api/rides/{id}/rate` — Submit rider rating (1-5 stars) and driver review
* `GET /api/rides/history` — Query user historical rides

### 🏖️ Vacation & Travel Scheduler (`/api/vacation`, `/api/scheduler`)
* `GET /api/vacation/` — List all active and past vacation requests
* `POST /api/vacation/` — Book a comprehensive vacation package
* `PUT /api/vacation/{id}/confirm` — Driver accepts vacation package assignment
* `PUT /api/vacation/{id}/complete` — Settle and complete vacation trip
* `POST /api/scheduler/generate-schedule` — Query Gemini AI for tailored travel itinerary
* `GET /api/scheduler/fixed-packages` — Retrieve curated vacation packages

### 👤 Users & Fleet (`/api/users`)
* `GET /api/users/me` — Fetch authenticated profile & wallet balance
* `PUT /api/users/me` — Update personal contact and address details
* `POST /api/users/driver/location` — Ingest live GPS coordinates (`lat`, `lng`)
* `PUT /api/users/toggle-availability` — Toggle driver online/offline availability
* `GET /api/users/transactions` — Retrieve wallet credit/debit transaction history

### 🛡️ Administration (`/api/admin`)
* `GET /api/admin/stats` — Platform metrics (Total rides, revenue, active fleet)
* `GET /api/admin/users` — Full user registry inspection
* `PUT /api/admin/users/{id}` — Toggle active status or mutate user role
* `GET /api/admin/rides` — Complete audit log of all system rides

</details>

---

## 🚀 Quickstart Guide

### Prerequisites
* **Node.js** (v18.0 or higher)
* **Python** (v3.10 or v3.11 recommended)
* **Git**

### 1. Clone the Repository
```bash
git clone https://github.com/sameeermokhasi/voyago.git
cd voyago
```

### 2. Backend Setup
```bash
cd backend

# Create and activate virtual environment
python -m venv venv
# On Windows:
.\venv\Scripts\activate
# On Linux/macOS:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Seed initial test data (Optional but recommended)
python seed_database.py

# Launch FastAPI backend
python main.py
```
> 📍 Backend starts at **`http://localhost:8000`** (Swagger docs at **`http://localhost:8000/docs`**).

### 3. Frontend Setup
Open a new terminal window:
```bash
cd frontend

# Install Node dependencies
npm install

# Option A: Standard Dev Server
npm run dev

# Option B: Multi-Portal Mode (Simulate multi-user workflows)
npm run dev:rider   # Port 5000 (Rider UI)
npm run dev:driver  # Port 6001 (Driver Dashboard)
npm run dev:admin   # Port 7001 (Admin Dashboard)
```

---

## 🔑 Default Demo Accounts

If you seeded the database using `python seed_database.py`, use these credentials for immediate testing:

| Role | Email | Password | Recommended URL |
| :--- | :--- | :--- | :--- |
| **👑 Admin** | `admin@voyago.com` | `admin123` | `http://localhost:7001` or `/admin` |
| **🚗 Driver (SUV)** | `driver1@test.com` | `test123` | `http://localhost:6001` or `/driver` |
| **🚗 Driver (Economy)**| `driver2@test.com` | `test123` | `http://localhost:6001` or `/driver` |
| **🧑 Rider** | `rider1@test.com` | `rider123` | `http://localhost:5000` or `/` |

---

## 📂 Repository Directory Layout

```
Voyago/
├── backend/
│   ├── app/
│   │   ├── routers/            # Modular endpoint handlers
│   │   │   ├── auth.py         # Authentication & registration
│   │   │   ├── rides.py        # Urban ride dispatch & lifecycle
│   │   │   ├── users.py        # User profiles, wallet & location
│   │   │   ├── vacation.py     # Holiday booking & settlement
│   │   │   ├── vacation_scheduler.py # Gemini AI travel planning
│   │   │   ├── messages.py     # Driver-rider chat channels
│   │   │   └── admin.py        # System control & metrics
│   │   ├── models.py           # SQLAlchemy database schemas
│   │   ├── schemas.py          # Pydantic request/response validators
│   │   ├── database.py         # Database session & engine setup
│   │   ├── websocket.py        # Live connection manager
│   │   └── auth.py             # JWT & password hashing utilities
│   ├── main.py                 # ASGI application entrypoint
│   └── requirements.txt        # Python package dependencies
│
├── frontend/
│   ├── src/
│   │   ├── components/         # Reusable UI widgets & modals
│   │   │   ├── AIChatbot.jsx   # Gemini-powered assistant
│   │   │   ├── ChatWindow.jsx  # Real-time ride chat
│   │   │   └── Navbar.jsx      # Navigation header
│   │   ├── pages/              # Primary view controllers
│   │   │   ├── Landing.jsx     # Modern marketing landing page
│   │   │   ├── RiderDashboard.jsx  # Rider booking & live view
│   │   │   ├── DriverDashboard.jsx # Driver dispatch & AI safety monitor
│   │   │   ├── AdminDashboard.jsx  # Admin analytics & oversight
│   │   │   ├── VacationBooking.jsx # Vacation package explorer
│   │   │   └── Wallet.jsx      # Digital wallet ledger
│   │   ├── services/           # Axios REST & WebSocket connectors
│   │   └── store/              # Zustand global authentication state
│   ├── package.json
│   └── vite.config.js
│
├── README.md                   # You are here
└── voyago.db                   # Local SQLite database instance
```

---

## 👥 Authors & Connect

<table align="center" width="100%">
  <tr>
    <td align="left" width="50%">
      <h3>👨‍💻 Sameer Mokhasi</h3>
      <p><b>Computer Science & AI Engineer | Full-Stack Builder</b></p>
      <ul>
        <li>🐙 <b>GitHub:</b> <a href="https://github.com/sameeermokhasi">github.com/sameeermokhasi</a></li>
        <li>💼 <b>LinkedIn:</b> <a href="https://www.linkedin.com/in/sameermokhasi/">linkedin.com/in/sameermokhasi</a></li>
        <li>🌐 <b>Portfolio:</b> <a href="https://saamfolio.netlify.app/#">saamfolio.netlify.app</a></li>
        <li>✉️ <b>Email:</b> <a href="mailto:sameermokhasi022@gmail.com">sameermokhasi022@gmail.com</a></li>
      </ul>
    </td>
    <td align="left" width="50%">
      <h3>👩‍💻 Yashaswini S Mellikeri</h3>
      <p><b>Computer Science | AI/ML Engineer</b></p>
      <ul>
        <li>🐙 <b>GitHub:</b> <a href="https://github.com/Yashaswini2114sm">github.com/Yashaswini2114sm</a></li>
        <li>💼 <b>LinkedIn:</b> <a href="https://www.linkedin.com/in/yashaswinimellikeri/">linkedin.com/in/yashaswinimellikeri</a></li>
        <li>✉️ <b>Email:</b> <a href="mailto:yashaswinimellikeri@gmail.com">yashaswinimellikeri@gmail.com</a></li>
      </ul>
    </td>
  </tr>
</table>

---

<div align="center">
  <sub>Built with ❤️ and engineered to outperform monolithic legacy cab platforms. Star ⭐ this repo if you find it valuable!</sub>
</div>
