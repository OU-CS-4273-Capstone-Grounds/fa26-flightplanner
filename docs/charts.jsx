import React from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

// Keep all chart scans directly in docs/charts. Vite bundles matching images
// automatically when they are added to this folder.
const chartImages = import.meta.glob("./charts/*.png", {
  eager: true,
  import: "default",
  query: "?url",
});

function readFlightInputs() {
  try {
    const flight = JSON.parse(localStorage.getItem("fa26-flight") || "{}");
    return flight && typeof flight === "object" ? flight : {};
  } catch {
    return {};
  }
}

function displayNumber(value, suffix = "") {
  if (value === "" || value == null || !Number.isFinite(Number(value))) return "—";
  return `${Number(value).toLocaleString()}${suffix}`;
}

const charts = [
  {
    id: "rate-of-climb",
    title: "Rate of climb",
    subtitle: "DENSITY ALTITUDE vs RATE OF CLIMB",
    image: "./charts/Rate_Of_Climb.png",
    steps: [
      "Find density altitude on the left axis.",
      "Move horizontally to the plotted line.",
      "Read climb rate (ft/min) on the bottom axis.",
    ],
    note: "Use ROC to find climb time and distance.",
  },
  {
    id: "true-airspeed",
    title: "True airspeed",
    subtitle: "DENSITY ALTITUDE vs TRUE AIRSPEED",
    image: "./charts/True_Air_Speed.png",
    steps: [
      "Find density altitude on the left axis.",
      "Follow across to your power-setting curve.",
      "Read true airspeed on the bottom axis (MPH).",
    ],
    note: "Convert MPH to knots when formulas need kt.",
  },
  {
    id: "power-rpm-fuel-flow",
    title: "Power: RPM + fuel flow",
    subtitle: "ONE CHART SUPPORTS BOTH CALCULATIONS",
    image: "./charts/RPM_And_GPH.png",
    steps: [
      "Choose the curve for your power setting.",
      "At your density altitude, read RPM below.",
      "Use that curve's label to find fuel flow (GPH).",
    ],
    note: "Total air time = usable fuel (gal) ÷ GPH.",
  },
  {
    id: "takeoff-distance",
    title: "Takeoff distance",
    subtitle: "DENSITY ALTITUDE vs TAKEOFF DISTANCE",
    image: "./charts/Take_Off_Distance.png",
    steps: [
      "Find density altitude on the left axis.",
      "Choose ground run or 50-ft obstacle curve.",
      "Read the required distance in feet below.",
    ],
    note: "Compare the curve with runway available.",
  },
  {
    id: "landing-distance",
    title: "Landing distance",
    subtitle: "DENSITY ALTITUDE vs LANDING DISTANCE",
    image: "./charts/Landing_Distance.png",
    steps: [
      "Find density altitude on the left axis.",
      "Choose ground roll or 50-ft obstacle curve.",
      "Read the required landing distance in feet.",
    ],
    note: "Use the curve that matches the landing condition.",
  },
];

function ChartCard({ chart }) {
  const image = chartImages[chart.image];

  return (
    <article className="performance-chart-card" aria-labelledby={`${chart.id}-title`}>
      <div className={`chart-image-frame${image ? " has-chart-image" : ""}`}>
        {image ? (
          <a href={image} target="_blank" rel="noreferrer" aria-label={`Open ${chart.title} chart image at full size`}>
            <img src={image} alt={`${chart.title} performance chart`} />
          </a>
        ) : (
          <div className="chart-placeholder">
            <span className="chart-placeholder-icon" aria-hidden="true">▧</span>
            <strong>Chart image goes here</strong>
            <span>Add the scan to</span>
            <code>docs/charts/{chart.image.split("/").at(-1)}</code>
          </div>
        )}
      </div>
      <div className="performance-chart-copy">
        <h2 id={`${chart.id}-title`}>{chart.title}</h2>
        <p className="chart-subtitle">{chart.subtitle}</p>
        <ol className="chart-steps">
          {chart.steps.map((step) => <li key={step}>{step}</li>)}
        </ol>
        <p className="chart-note">{chart.note}</p>
      </div>
    </article>
  );
}

function ChartConnections() {
  return (
    <section className="chart-connections" aria-labelledby="chart-connections-title">
      <h2 id="chart-connections-title">How chart values feed calculations</h2>
      <dl>
        <div><dt>Rate of climb</dt><dd>Use ROC in climb time and distance calculations.</dd></div>
        <div><dt>True airspeed</dt><dd>Combine TAS with wind to find heading and ground speed.</dd></div>
        <div><dt>Power / RPM chart</dt><dd>Read RPM and fuel flow from the same power curve.</dd></div>
        <div><dt>Takeoff and landing</dt><dd>Use the matching distance curve to plan runway needs.</dd></div>
      </dl>
      <p className="chart-connection-note">Density altitude depends on pressure altitude and outside air temperature.</p>
    </section>
  );
}

function ChartsPage() {
  const flight = readFlightInputs();

  return (
    <main className="teach-page charts-page">
      <header className="teach-topbar">
        <a className="teach-back" href="teach.html" aria-label="Back to calculation walkthrough">← Back</a>
        <div>
          <p className="teach-brand">FA26 FLIGHTPLANNER</p>
          <h1>Performance charts</h1>
        </div>
      </header>

      <section className="charts-intro" aria-labelledby="charts-page-title">
        <h2 id="charts-page-title">Charts and how to read them</h2>
        <p>The PA-28-140 charts together, with a guide for using each one.</p>
      </section>

      <section className="charts-flight-summary" aria-label="Current flight inputs">
        <div className="chart-summary-route">
          <span>CURRENT FLIGHT</span>
          <strong>{flight.origin || "—"} to {flight.destination || "—"}</strong>
        </div>
        <p><strong>Density altitude:</strong> {flight.densityAltitude == null ? "from weather calculation" : displayNumber(flight.densityAltitude, " ft")}</p>
        <p><strong>Power:</strong> {displayNumber(flight.powerSetting, "%")}</p>
        <p><strong>Usable fuel:</strong> {displayNumber(flight.usableFuel, " gal")}</p>
      </section>

      <section className="performance-chart-grid" aria-label="Aircraft performance charts">
        {charts.map((chart) => <ChartCard chart={chart} key={chart.id} />)}
        <ChartConnections />
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<ChartsPage />);
