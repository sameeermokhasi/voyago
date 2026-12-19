<div align="center">

# 🚖 VOYAGO
### Next-Gen Full-Stack Mobility & Autonomous Experiential Travel Ecosystem

> **Legacy ride aggregators burn billions on single-mode urban transit with 3x surge multipliers and driver churn.**  
> **Voyago converges intra-city micro-commutes, AI-orchestrated multi-day vacation packages, and intercity corridors into a unified, high-margin mobility infrastructure.**

<br/>

[![FastAPI](https://img.shields.io/badge/FastAPI-005571?style=for-the-badge&logo=fastapi)](https://fastapi.tiangolo.com/)
[![React 18](https://img.shields.io/badge/React_18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://reactjs.org/)
[![Vite 5](https://img.shields.io/badge/Vite_5-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=three.dot.js&logoColor=white)](https://threejs.org/)
[![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Python 3.11+](https://img.shields.io/badge/Python_3.11+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL_16-316192?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![SQLite](https://img.shields.io/badge/SQLite-07405E?style=for-the-badge&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![WebSocket](https://img.shields.io/badge/WebSocket-Full_Duplex-010101?style=for-the-badge&logo=socketdotio&logoColor=white)](#-real-time-websocket-pipeline)
[![Leaflet](https://img.shields.io/badge/Leaflet-199900?style=for-the-badge&logo=Leaflet&logoColor=white)](https://leafletjs.com/)
[![LangChain](https://img.shields.io/badge/LangChain-AI_Agent-1C3C3C?style=for-the-badge&logo=chainlink&logoColor=white)](#-autonomous-ai-concierge-voyo-agent)
[![Docker](https://img.shields.io/badge/Docker-Containerized-2496ED?style=for-the-badge&logo=docker&logoColor=white)](#-quickstart--execution-guide)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](LICENSE)

<br/>

[Executive Summary](#-the-business-case-voyago-vs-legacy-platforms) • [High-Level Design (HLD)](#-high-level-design-hld) • [Low-Level Design (LLD)](#-low-level-design-lld) • [Entity-Relationship Diagram](#-entity-relationship-er-diagram) • [Core Portals](#-portal-ecosystem) • [API Matrix](#-api-endpoints-matrix) • [Quickstart Commands](#-quickstart--execution-guide) • [Authors](#-authors--connect)

</div>

---

## 📑 Table of Contents
1. [⚡ The Business Case: Voyago vs. Legacy Platforms](#-the-business-case-voyago-vs-legacy-platforms)
2. [🏗️ High-Level Design (HLD)](#-high-level-design-hld)
   - [System Context & End-to-End Architecture](#system-context--end-to-end-architecture)
   - [Real-Time WebSocket & Safety Event Pipeline](#real-time-websocket--safety-event-pipeline)
   - [Autonomous AI Concierge: VOYO Agent Engine](#autonomous-ai-concierge-voyo-agent-engine)
3. [🧩 Low-Level Design (LLD)](#-low-level-design-lld)
   - [Backend Core Architecture & Class Diagram](#backend-core-architecture--class-diagram)
   - [Frontend Component Hierarchy & State Store](#frontend-component-hierarchy--state-store)
   - [Dynamic Fare, Surge, & OSRM Routing Algorithm](#dynamic-fare-surge--osrm-routing-algorithm)
4. [🗄️ Entity-Relationship (ER) Diagram](#-entity-relationship-er-diagram)
5. [🌟 Portal Ecosystem & Feature Matrix](#-portal-ecosystem)
   - [1. Rider Portal](#1--rider-portal-5000--5173)
   - [2. Driver Cockpit & Safety Monitor](#2--driver-cockpit--6001)
   - [3. Vacation & Intercity Planner](#3--vacation--intercity-planner)
   - [4. Admin Mission Control](#4--admin-mission-control--7001)
   - [5. 3D Interactive Spatial Agent (VOYO)](#5--3d-interactive-spatial-agent-voyo)
6. [📡 API Endpoints Matrix](#-api-endpoints-matrix)
7. [🚀 Quickstart & Execution Guide](#-quickstart--execution-guide)
   - [Option A: Docker Compose (Zero Config)](#option-a-docker-compose-all-in-one)
   - [Option B: Local Bare-Metal Development](#option-b-local-bare-metal-development)
   - [Multi-Portal Simultaneous Mode](#multi-portal-mode-dev-ports)
   - [Default Test Credentials](#-default-test-credentials)
8. [📂 Directory Tree](#-repository-structure)
9. [👥 Authors & Connect](#-authors--connect)

---

## ⚡ The Business Case: Voyago vs. Legacy Platforms

Conventional aggregators (Uber, Ola, Lyft) are constrained by single-mode revenue vulnerability, excessive middle-tier cloud latency, and disconnected vacation logistics. Voyago converges intra-city micro-commutes, multi-day vacation packages, and intercity corridors into a unified high-margin engine.

| Strategic Metric | 🛑 Legacy Platforms (Uber / Ola) | 🚀 Voyago Ecosystem |
| :--- | :--- | :--- |
| **Revenue Streams** | Point-to-point urban rides only | **Triple-funnel:** Urban Rides + Curated Vacation Packages + Intercity Corridors |
| **Driver Retention** | High churn due to platform-side gouging (25-30%) | **Transparent Ledger:** Instant wallet payouts, transparent fare breakdown, zero hidden deductions |
| **Safety Intelligence** | Post-incident reactive escalation | **Live Edge Computer Vision:** Active Drowsiness & Distraction Alert Broadcasts via WebSockets |
| **Vacation Logistics** | Manual booking across 3-4 fragmented apps | **Autonomous AI Engine (VOYO):** Live weather, affordable dining radar, and day-by-day itineraries |
| **Interactive UX** | Static 2D mobile forms | **Spatial Web:** Procedural 3D robot agent, holographic globe mapping, and live GPS interpolation |
| **Customer LTV** | Low loyalty, price-sensitive hopping | Integrated Digital Wallet, Tiered Loyalty Program (Bronze / Silver / Gold), and Stays Bundling |

---

## 🏗️ High-Level Design (HLD)

### System Context & End-to-End Architecture

Voyago operates on a decoupled client-server architecture powered by an asynchronous **FastAPI** gateway, an event-driven **WebSocket** hub for sub-millisecond location broadcasting, and three specialized client instances.

```mermaid
flowchart TD
    subgraph Clients["Client Layer (React 18 + Vite 5 + TailwindCSS)"]
        RiderClient["Rider Portal (:5000 / :5173)\n- Booking & Maps\n- Vacation Packages\n- 3D VOYO Concierge"]
        DriverClient["Driver Cockpit (:6001)\n- Job Broadcast Pool\n- Computer Vision Safety\n- GPS Simulation Engine"]
        AdminClient["Admin Mission Control (:7001)\n- Platform Metrics & GMV\n- Fleet & User Verification\n- Live Ride Audits"]
    end

    subgraph Gateway["API & Communication Gateway (FastAPI + Uvicorn)"]
        CORS["CORS & Request Logging Middleware"]
        AuthGuard["JWT Stateless Auth Guard (OAuth2 Bearer)"]
        WSManager["In-Memory WebSocket Hub (/ws/{token})"]
        RESTEngines["FastAPI Modular Sub-Routers"]
    end

    subgraph External["External Services & Intelligence"]
        OSRM["OSRM Project Routing Engine\n(Route Geometry & ETA)"]
        OpenMeteo["Open-Meteo Geocoding & Weather API\n(Live 7-Day Atmospheric Sync)"]
        LangChainAgent["LangChain Autonomous Travel Agent\n(VOYO Concierge)"]
        GoogleMaps["OpenStreetMap / Leaflet Geospatial Tiles"]
    end

    subgraph Storage["Persistence & Storage Layer"]
        DB[(PostgreSQL 16 / SQLite3 Engine)]
        SQLAlchemy["SQLAlchemy 2.0 ORM Engine"]
    end

    Clients <-->|HTTP REST JSON| CORS
    Clients <-->|Persistent Full-Duplex WSS| WSManager
    CORS --> AuthGuard --> RESTEngines
    RESTEngines <--> SQLAlchemy <--> DB
    WSManager <--> SQLAlchemy
    RESTEngines <--> OSRM
    RESTEngines <--> OpenMeteo
    RESTEngines <--> LangChainAgent
    Clients <--> GoogleMaps
```

---

### Real-Time WebSocket & Safety Event Pipeline

Voyago relies on full-duplex WebSocket connections (`/ws/{token}`) authenticated via JWT. Messages are distributed through an in-memory dispatch manager that handles immediate ride broadcasting, acceptance cascades, active trip simulation, and live computer vision driver safety warnings.

```mermaid
sequenceDiagram
    autonumber
    actor Rider as 🧑 Rider (:5000)
    participant WS as ⚡ WebSocket Manager (:8000)
    actor Driver as 🚗 Driver (:6001)
    actor Admin as 👑 Admin (:7001)

    Note over Rider,Driver: Phase 1: Ride Request & Immediate Dispatch
    Rider->>WS: POST /api/rides/ (Pickup, Dropoff, Vehicle Tier)
    WS-->>Driver: Broadcast: new_ride_request (Fare, Distance, Pickup Lat/Lng)
    Driver->>WS: PUT /api/rides/{id} (status: "accepted")
    WS-->>Rider: Broadcast: ride_accepted (Driver Profile, Plate, Vehicle)
    WS-->>Driver: Broadcast: ride_taken (Purges notification from other drivers)

    Note over Driver,Rider: Phase 2: Live Trip Simulation & GPS Interpolation
    Driver->>WS: PUT /api/rides/{id} (status: "in_progress")
    loop GPS Route Interpolation (1% every 2s)
        Driver->>WS: POST /api/users/driver/location (Current Lat, Current Lng)
        WS-->>Rider: Broadcast: driver_location_update (Live Map Marker Update)
    end

    Note over Driver,Admin: Phase 3: Edge Computer Vision Safety Monitoring
    Note over Driver: WebCam Stream detects Drowsiness / Distraction
    Driver->>WS: WSS Send: SAFETY_ALERT (Type: DROWSINESS, Level: CRITICAL)
    WS-->>Rider: ⚠️ Safety Warning: Driver Fatigue Detected
    WS-->>Admin: 🚨 Incident Flag: Driver ID & Active Trip Flagged

    Note over Driver,Rider: Phase 4: Trip Completion & Settlement
    Driver->>WS: PUT /api/rides/{id} (status: "completed")
    WS-->>Rider: Ride Completed Modal (Fare Debit & Rating Prompt)
    Rider->>WS: POST /api/rides/{id}/rate (Rating: 5 Stars, Feedback)
```

---

### Autonomous AI Concierge: VOYO Agent Engine

Voyago features **VOYO**, a custom LangChain-driven autonomous travel concierge. Given a destination city, budget, and trip duration, VOYO executes a multi-step investigation pipeline across external APIs to generate publication-grade travel dossiers.

```mermaid
flowchart LR
    UserQuery["User Input\n(City, Budget, Duration, Vibe)"] --> AgentCore["VOYO Autonomous Agent Core\n(travel_buddy_agent.py)"]
    
    subgraph Tools["Agent Tool Orchestration"]
        direction TB
        T1["Tool 1: Weather Forecaster\n(Live Open-Meteo 7-Day Forecast + Packing Advice)"]
        T2["Tool 2: Dining Radar\n(Top 3 Affordable Local Restaurants matching Budget)"]
        T3["Tool 3: Local Events Radar\n(Cultural Happenings & Live Festivals this Week)"]
        T4["Tool 4: Markdown Synthesizer\n(Structured Travel Dossier Builder)"]
    end

    AgentCore --> T1
    AgentCore --> T2
    AgentCore --> T3
    T1 & T2 & T3 --> T4
    T4 --> OutputDossier["Interactive Travel Dossier\n- Daily Weather Badges\n- Restaurant Menus & Price-tier\n- Event Timings & Venue\n- Direct 1-Click Vacation Booking"]
```

---

## 🧩 Low-Level Design (LLD)

### Backend Core Architecture & Class Diagram

The backend follows clean layered architecture principles:
1. **Presentation / Routing Layer:** FastAPI Routers (`auth`, `rides`, `vacation`, `users`, `admin`, `messages`, `travel_buddy`).
2. **Business / Service Layer:** Fare calculating algorithms, WebSocket connection manager, AI visualizer, and LangChain travel agents.
3. **Data Access / Persistence Layer:** SQLAlchemy Declarative Models with strict relational constraints and indexing.

```mermaid
classDiagram
    direction TB

    class UserRole {
        <<enumeration>>
        RIDER
        DRIVER
        ADMIN
    }

    class RideStatus {
        <<enumeration>>
        PENDING
        ACCEPTED
        IN_PROGRESS
        COMPLETED
        CANCELLED
    }

    class VehicleType {
        <<enumeration>>
        ECONOMY
        SUV
        LUXURY
        PREMIUM
    }

    class User {
        +int id
        +string name
        +string email
        +string phone
        +string password
        +UserRole role
        +float wallet_balance
        +boolean is_active
        +boolean is_verified
        +datetime created_at
        +rides_as_rider : List~Ride~
        +rides_as_driver : List~Ride~
        +driver_profile : DriverProfile
        +vacations : List~Vacation~
        +loyalty_points : LoyaltyPoints
        +transactions : List~Transaction~
        +saved_cards : List~SavedCard~
    }

    class DriverProfile {
        +int id
        +int user_id
        +string license_number
        +string aadhar_card_number
        +VehicleType vehicle_type
        +string vehicle_model
        +string vehicle_plate
        +string vehicle_color
        +string city
        +float rating
        +int total_rides
        +boolean is_available
        +float current_lat
        +float current_lng
    }

    class Ride {
        +int id
        +int rider_id
        +int driver_id
        +int vacation_id
        +string pickup_address
        +float pickup_lat
        +float pickup_lng
        +string destination_address
        +float destination_lat
        +float destination_lng
        +RideStatus status
        +VehicleType vehicle_type
        +float distance_km
        +int duration_minutes
        +float estimated_fare
        +float final_fare
        +int rating
        +string feedback
        +datetime scheduled_time
    }

    class Vacation {
        +int id
        +int user_id
        +int driver_id
        +string destination
        +string hotel_name
        +string hotel_address
        +datetime start_date
        +datetime end_date
        +float total_price
        +boolean ride_included
        +boolean hotel_included
        +boolean is_fixed_package
        +VehicleType vehicle_type
        +string status
        +string booking_reference
        +text schedule
        +text flight_details
        +text activities
        +rides : List~Ride~
        +completed_rides_count() int
        +has_active_ride() bool
    }

    class ConnectionManager {
        +Dict active_connections
        +connect(websocket, user_id)
        +disconnect(websocket, user_id)
        +send_personal_message(message, user_id)
        +broadcast(message)
    }

    class TravelBuddyAgent {
        +get_weather_forecast(city)
        +get_affordable_restaurants(city, budget)
        +get_local_events(city)
        +execute(city, budget, days, currency)
    }

    User "1" <--> "1" DriverProfile : has
    User "1" <--> "0..*" Ride : requests_as_rider
    User "1" <--> "0..*" Ride : accepts_as_driver
    User "1" <--> "0..*" Vacation : books
    Vacation "1" <--> "0..*" Ride : schedules
    ConnectionManager ..> User : manages_sockets_for
    TravelBuddyAgent ..> Vacation : assists_with_itinerary
```

---

### Frontend Component Hierarchy & State Store

The frontend client is built with **React 18** and **Vite**, featuring atomic component composition, persistent state handling via **Zustand**, and **React-Three-Fiber** spatial rendering.

```mermaid
flowchart TD
    App["App.jsx (Router & Global Notification Provider)"]
    
    subgraph StateStore["State Management (Zustand)"]
        AuthStore["authStore.js\n- token, user, role\n- login(), logout(), updateUser()\n- initFromStorage()"]
        WSService["websocket.js\n- connect(), disconnect()\n- event listeners map\n- auto-reconnect"]
    end

    subgraph Pages["Primary Page Controllers"]
        Landing["Landing.jsx (Hero, 3D Canvas, Testimonials)"]
        RiderDashboard["RiderDashboard.jsx (Booking, Map, History)"]
        DriverDashboard["DriverDashboard.jsx (Live Cockpit, Safety Cam)"]
        AdminDashboard["AdminDashboard.jsx (Analytics, Fleet Verification)"]
        VacationBooking["VacationBooking.jsx (Packages & AI Planner)"]
        WalletPage["Wallet.jsx (Ledger, Balance, Card Management)"]
    end

    subgraph SpatialUI["Spatial & 3D Components"]
        Voyago3D["Voyago3DStage.jsx (Three.js Stage)"]
        VoyoAgent["voyo-agent-3d.jsx (Procedural Character Rig)"]
        HoloMap["holographic-map.jsx (Interactive 3D Arc Globe)"]
    end

    subgraph MapComponents["Geospatial & Map Widgets"]
        LeafletMap["MapWithRoute.jsx (Leaflet + OpenStreetMap)"]
        DriverMap["DriverRouteMap.jsx (Live Turn-by-Turn GPS)"]
    end

    App --> StateStore
    App --> Pages
    VacationBooking --> Voyago3D --> VoyoAgent
    VacationBooking --> HoloMap
    RiderDashboard --> LeafletMap
    DriverDashboard --> DriverMap
```

---

### Dynamic Fare, Surge, & OSRM Routing Algorithm

Fares are determined algorithmically taking into account vehicle base fees, distance, estimated travel duration, and peak-hour surge multipliers:

$$\text{Estimated Fare} = \left( \text{Base Fare} + (\text{Distance}_{km} \times \text{Per-Km Rate}) + (\text{Duration}_{min} \times \text{Per-Min Rate}) \right) \times \text{Surge Multiplier}$$

* **Tier Multipliers:**
  * 🚙 **Economy:** Base ₹50 | ₹12/km | ₹1.5/min
  * 🚘 **SUV:** Base ₹80 | ₹18/km | ₹2.5/min
  * 🏎️ **Luxury / Premium:** Base ₹150 | ₹28/km | ₹4.0/min
* **Surge Algorithm:** Calculated dynamically from active driver density vs. pending trip pool ratio within a 15km geohash.

---

## 🗄️ Entity-Relationship (ER) Diagram

Voyago utilizes a strictly relational, normalized relational database schema compatible with both **PostgreSQL 16** and **SQLite3**.

```mermaid
erDiagram
    USERS ||--o| DRIVER_PROFILES : "has profile"
    USERS ||--o{ RIDES : "requests (rider)"
    USERS ||--o{ RIDES : "accepts (driver)"
    USERS ||--o{ VACATIONS : "reserves"
    USERS ||--o| LOYALTY_POINTS : "accumulates"
    USERS ||--o{ TRANSACTIONS : "executes"
    USERS ||--o{ SAVED_CARDS : "vaults"
    USERS ||--o{ MESSAGES : "sends"
    USERS ||--o{ MESSAGES : "receives"
    USERS ||--o{ INTERCITY_RIDES : "books"

    VACATIONS ||--o{ RIDES : "orchestrates"
    CITIES ||--o{ INTERCITY_RIDES : "origin_city"
    CITIES ||--o{ INTERCITY_RIDES : "destination_city"
    RIDES ||--o{ MESSAGES : "associates_chat"

    USERS {
        int id PK
        string name
        string email UK
        string phone
        string password
        enum role
        float wallet_balance
        string address
        boolean is_active
        boolean is_verified
        string profile_picture
        string otp_code
        datetime otp_expiry
        datetime created_at
        datetime updated_at
    }

    DRIVER_PROFILES {
        int id PK
        int user_id FK
        string license_number UK
        string aadhar_card_number UK
        enum vehicle_type
        string vehicle_model
        string vehicle_plate
        string vehicle_color
        string city
        float rating
        int total_rides
        boolean is_available
        float current_lat
        float current_lng
        datetime created_at
    }

    RIDES {
        int id PK
        int rider_id FK
        int driver_id FK
        int vacation_id FK
        string pickup_address
        float pickup_lat
        float pickup_lng
        string destination_address
        float destination_lat
        float destination_lng
        enum status
        enum vehicle_type
        float distance_km
        int duration_minutes
        float estimated_fare
        float final_fare
        int rating
        text feedback
        datetime scheduled_time
        datetime started_at
        datetime completed_at
        datetime created_at
    }

    VACATIONS {
        int id PK
        int user_id FK
        int driver_id FK
        string destination
        string hotel_name
        string hotel_address
        datetime start_date
        datetime end_date
        float total_price
        boolean ride_included
        boolean hotel_included
        boolean is_fixed_package
        enum vehicle_type
        int passengers
        string status
        string booking_reference UK
        text schedule
        text flight_details
        text activities
        text meal_preferences
        datetime created_at
    }

    CITIES {
        int id PK
        string name UK
        string state
        string country
        float lat
        float lng
        boolean is_active
    }

    INTERCITY_RIDES {
        int id PK
        int rider_id FK
        int driver_id FK
        int origin_city_id FK
        int destination_city_id FK
        string pickup_address
        string dropoff_address
        datetime scheduled_date
        enum status
        enum vehicle_type
        float distance_km
        float estimated_duration_hours
        float price
        int passengers
        datetime created_at
    }

    LOYALTY_POINTS {
        int id PK
        int user_id FK
        int total_points
        string tier
        datetime created_at
        datetime updated_at
    }

    TRANSACTIONS {
        int id PK
        int user_id FK
        float amount
        string type
        string description
        datetime created_at
    }

    SAVED_CARDS {
        int id PK
        int user_id FK
        string last4
        string brand
        string expiry_month
        string expiry_year
        string holder_name
        datetime created_at
    }

    MESSAGES {
        int id PK
        int sender_id FK
        int receiver_id FK
        int ride_id FK
        text content
        boolean is_read
        datetime created_at
    }
```

---

## 🌟 Portal Ecosystem

### 1. 🚗 Rider Portal (`:5000` / `:5173`)
* **Dynamic Point-to-Point Booking:** Leaflet maps with live OSRM route plotting, real-time vehicle dispatch, and live ETA countdowns.
* **Fleet Selection:** Economy, SUV, Luxury, and Premium tiers with dynamic pricing transparency.
* **In-Ride Live Chat & Driver Communication:** Full-duplex messaging with your assigned driver during an active trip.
* **Integrated Wallet & Card Vault:** Seamless cashless checkout, instant refunds, transaction ledger, and loyalty point redemptions.

### 2. 🛡️ Driver Cockpit (`:6001`)
* **Real-Time Job Broadcast Pool:** Instant audio-visual alerts when a nearby ride is booked with fare, distance, and destination preview.
* **Edge Computer Vision Safety Monitor:** WebCam integration running continuous simulated facial posture tracking (`DROWSINESS` & `DISTRACTION`). Broadcasts real-time safety warnings across WebSockets directly to the rider and admin.
* **Turn-by-Turn GPS Simulation Engine:** High-fidelity simulation mode automatically interpolating coordinates along the plotted route (1% trip completion every 2s).
* **Live Earnings Dashboard:** Real-time ledger tracking daily revenue, completed trips, customer star ratings, and wallet withdrawals.

### 3. 🏖️ Vacation & Intercity Planner
* **Autonomous AI Travel Concierge (VOYO):** 3D interactive agent researching multi-day weather forecasts, affordable restaurants, and local events to build downloadable Markdown dossiers.
* **City-to-City Intercity Corridors:** Scheduled highway journeys connecting major transport hubs with guaranteed flat-rate pricing.
* **Curated Fixed Packages:** Ready-to-book multi-day trips to Goa, Manali, Kerala, Kashmir, and Chikmagalur with hotel and private cab pre-bundled.

### 4. 📊 Admin Mission Control (`:7001`)
* **Executive Metrics:** Live Gross Merchandise Value (GMV), ride completion rates, active fleet counts, and user distribution.
* **Fleet Verification & Governance:** One-click driver approval, license/Aadhar verification, role promotion, and suspension toggles.
* **Live Incident Audit Trails:** System-wide audit log of all active rides, completed transactions, and driver safety alerts.

### 5. 🤖 3D Interactive Spatial Agent (VOYO)
* **Procedural Three.js Rig:** Custom low-poly robotic concierge with procedural breathing, eye blinking, and state transitions (`idle`, `thinking`, `success`).
* **Holographic Arc Globe:** 3D animated bezier curves projecting travel corridors and real-time destination data tokens.

---

## 📡 API Endpoints Matrix

### 🔐 Authentication (`/api/auth`)
| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Register a new Rider account | ❌ Public |
| `POST` | `/api/auth/driver/register` | Onboard Driver with vehicle & license profile | ❌ Public |
| `POST` | `/api/auth/login` | Authenticate credentials & generate JWT token | ❌ Public |
| `POST` | `/api/auth/send-email-otp` | Trigger 6-digit email verification OTP | ❌ Public |
| `POST` | `/api/auth/verify-email-otp` | Validate submitted OTP code | ❌ Public |

### 🚖 Rides Engine (`/api/rides`)
| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/rides/` | Query pending rides filtered by vehicle type & city | 🔒 Driver |
| `POST` | `/api/rides/` | Create a new ride request and trigger driver broadcast | 🔒 Rider |
| `GET` | `/api/rides/{id}` | Fetch full trip details and driver coordinates | 🔒 User |
| `PUT` | `/api/rides/{id}` | Transition ride status (`accepted` ➔ `in_progress` ➔ `completed`) | 🔒 Driver |
| `POST` | `/api/rides/{id}/rate` | Submit 1-5 star driver rating and review | 🔒 Rider |
| `GET` | `/api/rides/history` | Retrieve user historical rides | 🔒 User |

### 🏖️ Vacation & Travel Concierge (`/api/vacation`, `/api/scheduler`, `/api/travel-buddy`)
| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/vacation/` | List all vacation bookings | 🔒 User |
| `POST` | `/api/vacation/` | Book a bundled vacation package with dedicated cab | 🔒 Rider |
| `PUT` | `/api/vacation/{id}/confirm` | Driver accepts vacation assignment | 🔒 Driver |
| `PUT` | `/api/vacation/{id}/complete` | Complete and settle vacation itinerary | 🔒 Driver |
| `POST` | `/api/scheduler/generate-schedule` | Generate customized day-by-day travel schedule | 🔒 User |
| `GET` | `/api/scheduler/fixed-packages` | Fetch curated vacation packages (Goa, Manali, etc.) | ❌ Public |
| `POST` | `/api/travel-buddy/generate` | Trigger VOYO autonomous travel research agent | ❌ Public |
| `GET` | `/api/travel-buddy/health` | Check VOYO agent tool status & availability | ❌ Public |

### 👤 Users, Fleet & Wallet (`/api/users`)
| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/users/me` | Fetch authenticated user profile & balance | 🔒 User |
| `PUT` | `/api/users/me` | Update personal profile details | 🔒 User |
| `POST` | `/api/users/driver/location` | Ingest driver GPS coordinates (`lat`, `lng`) | 🔒 Driver |
| `PUT` | `/api/users/toggle-availability` | Toggle driver Online/Offline status | 🔒 Driver |
| `GET` | `/api/users/transactions` | Query wallet ledger and credit/debit records | 🔒 User |
| `POST` | `/api/users/wallet/add` | Credit funds to digital wallet | 🔒 User |

### 💬 Messaging (`/api/messages`)
| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/messages/{ride_id}` | Fetch chat message history for an active ride | 🔒 User |
| `POST` | `/api/messages/` | Send in-ride direct chat message | 🔒 User |

### 🛡️ Administration (`/api/admin`)
| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/stats` | Platform KPIs (Total rides, GMV, driver count) | 🔒 Admin |
| `GET` | `/api/admin/users` | Complete user registry with role filters | 🔒 Admin |
| `PUT` | `/api/admin/users/{id}` | Toggle user activation or elevate roles | 🔒 Admin |
| `GET` | `/api/admin/rides` | Comprehensive audit trail of all rides | 🔒 Admin |

---

## 🚀 Quickstart & Execution Guide

### Option A: Docker Compose (All-in-One)

The fastest way to spin up the entire production-grade stack (PostgreSQL 16 + FastAPI + React):

```powershell
# Clone the repository
git clone https://github.com/sameeermokhasi/voyago.git
cd voyago

# Launch all containerized services
docker compose up --build
```
* **Frontend:** `http://localhost:80`
* **FastAPI Backend:** `http://localhost:8000`
* **Swagger Documentation:** `http://localhost:8000/docs`

---

### Option B: Local Bare-Metal Development

#### Terminal 1 — Backend (FastAPI + SQLite/Postgres)
```powershell
cd backend

# Create and activate virtual environment
python -m venv venv
.\venv\Scripts\activate   # Windows PowerShell
# source venv/bin/activate # Linux / macOS

# Install Python dependencies
pip install -r requirements.txt

# Seed initial test data (Users, Drivers, Packages)
python seed_database.py

# Start FastAPI server with live reload
python main.py
```
> 📍 Backend runs at **`http://localhost:8000`**

#### Terminal 2 — Frontend (React 18 + Vite 5)
```powershell
cd frontend

# Install Node dependencies
npm install

# Start Vite dev server
npm run dev
```
> 📍 Frontend runs at **`http://localhost:5173`**

---

### Multi-Portal Mode (Dev Ports)

Simulate simultaneous rider booking and driver acceptance across separate dedicated browser windows:

```powershell
cd frontend

# Run individual portals in separate terminals:
npm run dev:rider   # Port 5000 (Rider UI)
npm run dev:driver  # Port 6001 (Driver Dashboard)
npm run dev:admin   # Port 7001 (Admin Dashboard)
```

---

### 🔑 Default Test Credentials

If you ran `python seed_database.py`, use these pre-configured accounts:

| Role | Email | Password | Dedicated Portal |
| :--- | :--- | :--- | :--- |
| **👑 Admin** | `admin@voyago.com` | `admin123` | `http://localhost:7001` or `/admin` |
| **🚗 Driver (SUV)** | `driver1@test.com` | `test123` | `http://localhost:6001` or `/driver` |
| **🚗 Driver (Economy)** | `driver2@test.com` | `test123` | `http://localhost:6001` or `/driver` |
| **🧑 Rider** | `rider1@test.com` | `rider123` | `http://localhost:5000` or `/` |

---

## 📂 Repository Structure

```
Voyago/
├── backend/
│   ├── app/
│   │   ├── routers/                    # Modular endpoint controllers
│   │   │   ├── admin.py                # Admin metrics & user governance
│   │   │   ├── auth.py                 # JWT authentication & OTP verification
│   │   │   ├── intercity.py            # Long-distance corridor dispatch
│   │   │   ├── messages.py             # Driver-rider in-ride live chat
│   │   │   ├── rides.py                # Ride lifecycle, dispatch & rating
│   │   │   ├── travel_buddy.py         # VOYO autonomous concierge router
│   │   │   ├── travel_stream.py        # Streaming visualizer endpoint
│   │   │   ├── users.py                # User profiles, driver location & wallet
│   │   │   ├── vacation.py             # Vacation booking & driver assignment
│   │   │   └── vacation_scheduler.py   # Vacation itinerary generator
│   │   ├── services/
│   │   │   ├── ai_visualizer.py        # Cinematic travel visual script engine
│   │   │   └── travel_buddy_agent.py   # LangChain autonomous agent & tools
│   │   ├── auth.py                     # Bcrypt hashing & OAuth2 JWT tokens
│   │   ├── config.py                   # Environment configuration loader
│   │   ├── constants.py                # City coordinates & fixed pricing tiers
│   │   ├── database.py                 # SQLAlchemy engine & session factory
│   │   ├── models.py                   # Relational ORM database models
│   │   ├── schemas.py                  # Pydantic v2 validation models
│   │   ├── utils.py                    # Haversine distance & fare math
│   │   └── websocket.py                # Full-duplex WebSocket connection manager
│   ├── Dockerfile                      # Backend container configuration
│   ├── main.py                         # ASGI FastAPI application entrypoint
│   ├── requirements.txt                # Python dependencies
│   └── seed_database.py                # Database seeder with sample accounts
│
├── frontend/
│   ├── src/
│   │   ├── components/                 # Reusable UI widgets & modals
│   │   │   ├── AIChatbot.jsx           # AI assistant widget
│   │   │   ├── holographic-map.jsx     # 3D interactive bezier globe (Three.js)
│   │   │   ├── voyo-agent-3d.jsx       # 3D procedural robotic character rig
│   │   │   ├── Voyago3DStage.jsx       # Three.js canvas & lighting stage
│   │   │   ├── TravelBuddyAgent.jsx    # Concierge controller wrapper
│   │   │   ├── travel-planner.jsx      # Multi-step autonomous research UI
│   │   │   ├── travel-dossier.jsx      # Publication-grade travel dossier
│   │   │   ├── MapWithRoute.jsx        # Leaflet interactive route plotting
│   │   │   └── DriverRouteMap.jsx      # Real-time driver navigation map
│   │   ├── pages/                      # Primary page views
│   │   │   ├── Landing.jsx             # Marketing landing page
│   │   │   ├── RiderDashboard.jsx      # Rider dispatch & live tracking
│   │   │   ├── DriverDashboard.jsx     # Driver cockpit & WebCam safety monitor
│   │   │   ├── AdminDashboard.jsx      # Administrative analytics & fleet control
│   │   │   ├── VacationBooking.jsx     # Curated getaways & packages
│   │   │   ├── IntercityRides.jsx      # Intercity highway booking
│   │   │   └── Wallet.jsx              # Digital wallet ledger & card vault
│   │   ├── services/                   # Axios HTTP & WebSocket clients
│   │   └── store/                      # Zustand persistent global state
│   ├── Dockerfile                      # Frontend production container (Nginx)
│   ├── package.json                    # Node dependencies & Vite scripts
│   ├── vite.config.js                  # Standard Vite configuration
│   ├── vite.config.rider.js            # Port 5000 config
│   ├── vite.config.driver.js           # Port 6001 config
│   └── vite.config.admin.js            # Port 7001 config
│
├── docker-compose.yml                  # Postgres + Backend + Frontend stack
├── README.md                           # Comprehensive documentation (You are here)
└── voyago.db                           # Local SQLite database instance
```

---

## 👥 Authors & Connect

<table align="center" width="100%">
  <tr>
    <td align="left" width="50%">
      <h3>👨‍💻 Sameer Mokhasi</h3>
      <p><b>Computer Science & AI Engineer | Full-Stack Systems Builder</b></p>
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
  <sub>Built with ❤️ and engineered to outperform monolithic legacy cab platforms. Star ⭐ this repository if you find it inspiring!</sub>
</div>
