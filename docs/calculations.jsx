import React from "react";
import { createRoot } from "react-dom/client";
import "./calculations.css";

// Sample numbers from UI Mockup 1 until this page is hooked up to the API
const results = {
  distanceNm: 82.4,
  bearingDeg: 237.6,
  pressureAltitudeFt: 1150,
  densityAltitudeFt: 2340,
  rateOfClimbFpm: 735,
  trueAirspeedKt: 118,
  takeoffGroundRunFt: 1020,
  takeoffOver50Ft: 1780,
  landingGroundRollFt: 850,
  landingOver50Ft: 1520,
};

const withCommas = (value) => value.toLocaleString("en-US");

function ResultGroup({ title, items }) {
  return (
    <section className="result-group">
      <h2>{title}</h2>
      {items.map(([label, value]) => (
        <p key={label}>
          <strong>{label}</strong>: {value}
        </p>
      ))}
    </section>
  );
}

function CalculationsPage() {
  return (
    <main className="calculations-page">
      <div className="calculations-panel">
        <ResultGroup
          title="ROUTE"
          items={[
            ["Distance", `${results.distanceNm} NM`],
            ["Bearing", `${results.bearingDeg}°`],
          ]}
        />
        <ResultGroup
          title="ALTITUDE & PERFORMANCE"
          items={[
            ["Pressure Altitude", `${withCommas(results.pressureAltitudeFt)} ft`],
            ["Density Altitude", `${withCommas(results.densityAltitudeFt)} ft`],
            ["Rate of Climb", `${withCommas(results.rateOfClimbFpm)} ft/min`],
            ["True Airspeed", `${results.trueAirspeedKt} kt`],
          ]}
        />
        <ResultGroup
          title="TAKEOFF DISTANCE"
          items={[
            ["Ground Run", `${withCommas(results.takeoffGroundRunFt)} ft`],
            ["Over 50 ft Obstacle", `${withCommas(results.takeoffOver50Ft)} ft`],
          ]}
        />
        <ResultGroup
          title="LANDING DISTANCE"
          items={[
            ["Ground Roll", `${withCommas(results.landingGroundRollFt)} ft`],
            ["Over 50 ft Obstacle", `${withCommas(results.landingOver50Ft)} ft`],
          ]}
        />
      </div>
      <a className="back-button" href="index.html">Back</a>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<CalculationsPage />);
