# 🚌 Bus Bunching Detector & Transit Reliability Dashboard

A real-time and historical analytics platform designed to detect, track, and visualize **bus bunching events** across Israeli public transit networks. It integrates real-time telemetry coordinates and GTFS timetables using the **Hasadna Open Bus Stride API**, and evaluates transit service quality based on the transit industry standard **TCRP Report 100 (Part 4) Service Reliability Guidelines**.

---

## 📖 Theoretical Background: Defining Bus Bunching

### 1. The Physics of Bus Bunching
Bus bunching (also known as *bus spacing* or *platooning*) is a common transit irregularity where two or more buses scheduled to run at regular intervals along the same route arrive at a station at the same time. 

Transit systems are inherently unstable:
- If a bus is delayed slightly (due to traffic or passenger boarding), the headway gap between it and the preceding bus increases.
- Because of the larger gap, more passengers gather at the next stop, further delaying the bus.
- Conversely, the trailing bus runs with a shorter gap, encounters fewer passengers, and catches up to the leading bus.

Once the headway approaches zero, the buses "bunch" and travel together as a platoon, leaving massive service gaps behind them.

### 2. TCRP Report 100 (Part 4) Performance Metrics

This application implements two core equations defined by the **Transit Capacity and Quality of Service Manual (TCRP Report 100)** to grade route regularity:

#### A. Headway Deviation Ratio ($R_h$)
To classify individual bunching events, we monitor the ratio of actual headway between consecutive vehicles to their scheduled headway:

$$R_h = \frac{h_{\text{actual}}}{h_{\text{scheduled}}}$$

- **Critically Bunched**: Headway Ratio $R_h \le 0.50$ (i.e., the trailing bus is closer than half of its scheduled headway to the lead bus) or the actual headway is less than **120 seconds**.
- **Severity Classification**:
  - **Moderate**: $0.35 < R_h \le 0.50$
  - **Severe**: $0.25 < R_h \le 0.35$
  - **Critical**: $R_h \le 0.25$ or Actual Headway $\le 120$ seconds.

#### B. Coefficient of Variation ($c_{vh}$)
To assess the overall service reliability of a line ref during a query time window, we compute the coefficient of variation ($c_{vh}$) of the actual headways:

$$c_{vh} = \frac{\sigma_h}{\mu_h}$$

Where $\sigma_h$ is the standard deviation of actual headways, and $\mu_h$ is the mean headway. TCRP Report 100 assigns a **Level of Service (LOS)** grade based on the resulting score:

| Coefficient of Variation ($c_{vh}$) | Level of Service (LOS) | Description |
| :--- | :---: | :--- |
| $\le 0.21$ | **LOS A** | Very regular service (little headway variation) |
| $0.21 < c_{vh} \le 0.39$ | **LOS B** | Regular service (moderate headway variation) |
| $0.39 < c_{vh} \le 0.52$ | **LOS C** | Noticeable headway variation (some bunching begins) |
| $0.52 < c_{vh} \le 0.73$ | **LOS D** | Substantial headway irregularity |
| $0.73 < c_{vh} \le 1.00$ | **LOS E** | Severe headway variation (heavy bunching) |
| $> 1.00$ | **LOS F** | Systemic bus bunching (irregular, unreliable transit) |

---

## 🖥️ Dashboard Architecture & Visual Interface

The application aggregates telemetry data into a unified, single-page operations control board containing four main widgets:

### 1. TCRP 100 Level of Service Dashboard
Displays key reliability KPIs, including the overall LOS Grade, actual vs. scheduled headway means, total vehicle minutes lost to bunching, and GPS data density/coverage details.

![LOS Dashboard & Map](docs/images/dashboard_top.png)

### 2. Live Route Map & Hotspot Layers
A Leaflet-powered GIS mapping interface containing:
- **Raw Telemetry Coordinates**: Live traces of all active rides.
- **Pulsing Hotspots**: Circular badges next to warning signs representing the number of bunching incidents recorded at each stop. Hovering or clicking a station reveals detailed arrival intervals.

### 3. Physics Time-Space Trajectory Diagram
A coordinate timeline plotting **Time (X-Axis)** against **Distance from departure terminal in Kilometers (Y-Axis)**.
- Steeper slope angles represent faster travel speeds.
- Intersecting lines mark spatial points where actual headways collapsed.
- Red warning circles mark detected incidents. **Clicking a circle pins a floating speech bubble overlay** displaying detailed metrics.

![Timeline & Incident Log](docs/images/dashboard_bottom.png)

### 4. Spacious & Prettified Incident Log
An interactive database listing every single bunching event. It features:
- Hebrew station names matching GTFS stop sequences.
- Search filters to scan for specific stop codes or names.
- Dropdown filters to isolate severities (e.g., Critical, Severe).
- A **CSV Exporter** that compiles and downloads the log into spreadsheet format.

---

## ⚙️ Installation & Local Setup

You can run this application locally either in developer mode or containerized via Docker.

### Prerequisites
- **Node.js** (v18.0.0 or higher)
- **NPM** (v9.0.0 or higher)
- **Docker Desktop** (optional, for containerization)

### Option A: Local Developer Run

1. **Clone & Navigate**:
   ```bash
   cd bunching-detector
   ```

2. **Install Dependencies**:
   ```bash
   npm install
   ```

3. **Start Vite Server**:
   ```bash
   npm run dev
   ```
   The Vite local server will start on port `3000`. Open **[http://localhost:3000](http://localhost:3000)** in your browser.

### Option B: Running in Docker (Containerized Build)

The project includes a multi-stage `Dockerfile` that compiles the React TypeScript source and serves the static production bundles using lightweight Nginx servers.

1. **Build Image**:
   ```bash
   docker build -t bus-bunching-detector .
   ```

2. **Run Container**:
   ```bash
   docker run -d -p 3000:80 --name bus-bunching-detector bus-bunching-detector
   ```
   Access the production bundle at **[http://localhost:3000](http://localhost:3000)**.
