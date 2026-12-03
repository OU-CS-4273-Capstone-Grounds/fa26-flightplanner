import React from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

function readFlightInputs() {
  try {
    const value = JSON.parse(localStorage.getItem("fa26-flight") || "{}");
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

function displayNumber(value, suffix = "") {
  if (value === "" || value == null || !Number.isFinite(Number(value))) return "—";
  return `${Number(value).toLocaleString()}${suffix}`;
}

function FormulaCard({ title, children }) {
  return (
    <article className="formula-card">
      <h3>{title}</h3>
      {children}
    </article>
  );
}

function Equation({ children }) {
  return <p className="equation">{children}</p>;
}

function TeachPage() {
  const flight = readFlightInputs();

  return (
    <main className="teach-page">
      <header className="teach-topbar">
        <a className="teach-back" href="index.html" aria-label="Back to home">← Back</a>
        <div>
          <p className="teach-brand">FA26 FLIGHTPLANNER</p>
          <h1>Flight calculations</h1>
        </div>
      </header>

      <section className="teach-intro" aria-labelledby="walkthrough-title">
        <h2 id="walkthrough-title">Calculation walkthrough</h2>
        <p>Follow the inputs and formulas used to build this flight plan.</p>
      </section>

      <section className="flight-input-summary" aria-label="Saved flight inputs">
        <div className="flight-input-route">
          <span className="summary-eyebrow">FLIGHT INPUTS</span>
          <p className="summary-route-value">{flight.origin || "—"} to {flight.destination || "—"}</p>
        </div>
        <div>
          <span className="summary-value-label">CRUISE ALTITUDE</span>
          <p className="summary-value">{displayNumber(flight.altitude, " ft")}</p>
        </div>
        <div>
          <span className="summary-value-label">POWER SETTING</span>
          <p className="summary-value">{displayNumber(flight.powerSetting, "%")}</p>
        </div>
        <div>
          <span className="summary-value-label">USABLE FUEL</span>
          <p className="summary-value">{displayNumber(flight.usableFuel, " gal")}</p>
        </div>
      </section>

      <section aria-labelledby="calculations-title">
        <div className="teach-section-heading">
          <h2 id="calculations-title">Route and flight calculations</h2>
          <p>Related inputs are named within each card so you can see what each calculation depends on.</p>
        </div>

        <div className="formula-grid">
          <FormulaCard title="Route distance and bearing">
            <p className="formula-label">DISTANCE · HAVERSINE</p>
            <p>φ = latitude; λ = longitude (radians)</p>
            <p>Δφ = φ₂ − φ₁; Δλ = λ₂ − λ₁</p>
            <Equation>a = sin²(Δφ / 2) + cos φ₁ cos φ₂ · sin²(Δλ / 2)</Equation>
            <Equation>d = 2R · atan2(√a, √(1 − a))</Equation>
            <hr className="formula-divider" />
            <p className="formula-label">INITIAL BEARING</p>
            <Equation>y = sin Δλ · cos φ₂</Equation>
            <Equation>x = cos φ₁ sin φ₂ − sin φ₁ cos φ₂ cos Δλ</Equation>
            <Equation>β = atan2(y, x); initial bearing (0–360°)</Equation>
          </FormulaCard>

          <FormulaCard title="Pressure and density altitude">
            <p>Field elevation in ft; altimeter in inHg; OAT from weather (°C).</p>
            <Equation>PA (ft) = field (ft) + [29.92 − altimeter (inHg)] × 1,000</Equation>
            <Equation>ISA (°C) = 15 − 2 × [PA (ft) / 1,000 ft]</Equation>
            <Equation>DA (ft) = PA + 120 ft/°C × [OAT − ISA]</Equation>
            <p>29.92 inHg is standard; 2°C/1,000 ft lapse; 120 ft/°C.</p>
          </FormulaCard>

          <FormulaCard title="Wind correction and ground speed">
            <p>Needs true course, wind direction / speed, and TAS.</p>
            <Equation>WCA (°) = inverse sine [(wind speed × sin θ) ÷ TAS]</Equation>
            <Equation>True heading = true course + WCA; normalize 0–360°</Equation>
            <Equation>GS = TAS × cos(WCA) − wind speed × cos θ</Equation>
            <p>θ = wind direction − true course; trig angles in radians.</p>
          </FormulaCard>

          <FormulaCard title="Magnetic and compass heading">
            <p>WMM gives magnetic variation; east is positive (degrees).</p>
            <Equation>Magnetic heading = true heading − variation</Equation>
            <Equation>Compass heading = magnetic heading + deviation</Equation>
            <p>Deviation correction is read from the aircraft card.</p>
          </FormulaCard>

          <FormulaCard title="Time of flight">
            <p>Distance from route; ground speed from wind correction.</p>
            <Equation>Time (hours) = distance (NM) ÷ ground speed (kt)</Equation>
            <Equation>Time (minutes) = hours × 60</Equation>
            <p>For multiple legs, calculate each leg and sum.</p>
          </FormulaCard>

          <FormulaCard title="Climb and top of descent">
            <p>Altitude changes in ft; climb/descent rates in ft/min.</p>
            <Equation>Avg ROC = (start ROC + cruise ROC) ÷ 2</Equation>
            <Equation>Climb time (min) = altitude change ÷ avg ROC</Equation>
            <Equation>Climb distance (NM) = GS × climb time ÷ 60</Equation>
            <Equation>Descent time (min) = altitude change ÷ descent rate</Equation>
            <Equation>TOD distance (NM) = GS × descent time ÷ 60</Equation>
          </FormulaCard>
        </div>
      </section>

      <section className="formula-key" aria-labelledby="formula-key-title">
        <h2 id="formula-key-title">Formula key</h2>
        <div className="formula-key-columns">
          <p>PA = pressure altitude · DA = density altitude<br />OAT = outside air temperature · ISA = International Standard Atmosphere<br />TAS = true airspeed · WCA = wind correction angle<br />GS = ground speed · ROC = rate of climb</p>
          <p>TOD = top of descent · WMM = World Magnetic Model<br />GPH = gallons per hour · NM = nautical mile(s)<br />kt = knots · MPH = miles per hour<br />inHg = inches of mercury · R = Earth radius (NM)</p>
        </div>
      </section>

      <section className="charts-callout" aria-label="Performance charts">
        <span className="charts-symbol" aria-hidden="true">
          <svg viewBox="0 0 48 48" focusable="false">
            <path d="M7 38V10h34v28M13 31l8-8 7 5 8-12" />
          </svg>
        </span>
        <div className="charts-copy">
          <h2>Aircraft performance charts are on a separate page</h2>
          <p>Rate of climb, true airspeed, takeoff and landing distance, engine RPM, and total air time.</p>
          <p>The chart page can show the source chart and highlight the value for your flight conditions.</p>
        </div>
        <a className="charts-button" href="charts.html">Open Charts <span aria-hidden="true">→</span></a>
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<TeachPage />);
