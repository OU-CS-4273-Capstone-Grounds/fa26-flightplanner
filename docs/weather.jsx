import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { getMetar } from "./api.js";
import "./weather.css";

// The home page (src.jsx) saves the route to localStorage under "fa26-flight"
// as the user types, e.g. { origin: "KOUN", destination: "KDAL", ... }.
function getSavedFlight() {
  try {
    const flight = JSON.parse(localStorage.getItem("fa26-flight") || "{}");
    return flight && typeof flight === "object" ? flight : {};
  } catch {
    return {};
  }
}

const isIcao = (code) => typeof code === "string" && /^[A-Z0-9]{4}$/.test(code);

// Fetch the METAR for one airport from the backend (GET /api/v1/weather/metar/{icao}).
function useMetar(icao) {
  const [result, setResult] = useState({ state: "loading" });

  useEffect(() => {
    if (!isIcao(icao)) {
      setResult({ state: "missing" });
      return;
    }
    let cancelled = false;
    setResult({ state: "loading" });
    getMetar(icao)
      .then((metar) => { if (!cancelled) setResult({ state: "ok", metar }); })
      .catch((error) => { if (!cancelled) setResult({ state: "error", message: error.message }); });
    return () => { cancelled = true; };
  }, [icao]);

  return result;
}

// AviationWeather.gov reports the altimeter in hPa; pilots read it in inHg.
const HPA_TO_INHG = 0.0295300;

// Values are passed through as reported, so some are strings ("VRB", "10+") or null.
function show(value, unit = "") {
  if (value === null || value === undefined || value === "") return "—";
  return `${value}${unit}`;
}

function formatWind(direction) {
  if (direction === "VRB") return "Variable";
  return show(direction, "°");
}

function formatAltimeter(hpa) {
  return typeof hpa === "number" ? `${(hpa * HPA_TO_INHG).toFixed(2)} inHg` : "—";
}

function Conditions({ metar }) {
  return (
    <>
      <div className="condition-group">
        <p><strong>Temperature:</strong> {show(metar.temp_c, "°C")}</p>
        <p><strong>Dew Point:</strong> {show(metar.dewpoint_c, "°C")}</p>
      </div>
      <div className="condition-group">
        <p><strong>Wind:</strong> {formatWind(metar.wind_dir_deg)}</p>
        <p><strong>Wind Speed:</strong> {show(metar.wind_speed_kt, " kt")}</p>
        <p><strong>Wind Gust:</strong> {metar.wind_gust_kt ? `${metar.wind_gust_kt} kt` : "None"}</p>
      </div>
      <div className="condition-group">
        <p><strong>Visibility:</strong> {show(metar.visibility_sm, " SM")}</p>
        <p><strong>Altimeter:</strong> {formatAltimeter(metar.altimeter_hpa)}</p>
      </div>
      <div className="condition-group">
        <p><strong>Flight Category:</strong> {show(metar.flight_category)}</p>
      </div>
      {metar.raw_text && <p className="raw-metar">{metar.raw_text}</p>}
    </>
  );
}

function WeatherCard({ label, airportCode }) {
  const result = useMetar(airportCode);

  let body;
  if (result.state === "missing") {
    body = <p className="weather-status">No {label.toLowerCase()} airport saved. Enter one on the home page.</p>;
  } else if (result.state === "loading") {
    body = <p className="weather-status">Loading weather…</p>;
  } else if (result.state === "error") {
    body = <p className="weather-status weather-error">{result.message}</p>;
  } else {
    body = <Conditions metar={result.metar} />;
  }

  return (
    <section className="weather-column" aria-label={`${label} weather`}>
      <header className="airport-heading">
        <div><strong><u>{label}:</u></strong> {airportCode || "—"}</div>
        <div>{result.state === "ok" ? show(result.metar.name) : " "}</div>
      </header>
      <div className="conditions-card" aria-live="polite">
        <h2><u>Current Conditions</u></h2>
        {body}
      </div>
    </section>
  );
}

function WeatherPage() {
  const [saved] = useState(getSavedFlight);
  return (
    <main className="weather-page">
      <div className="weather-panel">
        <div className="weather-grid">
          <WeatherCard label="Origin" airportCode={saved.origin} />
          <WeatherCard label="Destination" airportCode={saved.destination} />
        </div>
      </div>
      <a className="back-button" href="index.html">Back</a>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<WeatherPage />);
