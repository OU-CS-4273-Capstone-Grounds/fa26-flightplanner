import React, { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { getAirport } from "./api.js";
import Sidebar from "./Sidebar.jsx";
import SkyScene from "./SkyScene.jsx";
import "./styles.css";

function readSavedFlight() {
  try {
    const flight = JSON.parse(localStorage.getItem("fa26-flight") || "{}");
    return flight && typeof flight === "object" ? flight : {};
  } catch {
    return {};
  }
}

// A route code must be confirmed by the airport API before page navigation.
function useAirportLookup(code, inputRef) {
  const [lookup, setLookup] = useState({ state: "idle" });

  useEffect(() => {
    if (code.length !== 4) {
      setLookup({ state: "idle" });
      return;
    }
    let cancelled = false;
    setLookup({ state: "loading" });
    getAirport(code)
      .then((airport) => { if (!cancelled) setLookup({ state: "ok", airport }); })
      .catch((error) => {
        if (cancelled) return;
        const notFound = error.status === 404;
        setLookup({ state: "error", notFound, message: notFound ? `${code} is not a known airport` : error.message });
      });
    return () => { cancelled = true; };
  }, [code]);

  useEffect(() => {
    let message = "";
    if (code.length === 4 && lookup.state === "loading") {
      message = "Checking this airport code. Please wait.";
    } else if (lookup.state === "error") {
      message = lookup.message;
    } else if (lookup.state === "ok" && lookup.airport?.icao !== code) {
      message = "This airport code has not been verified yet.";
    }
    inputRef.current?.setCustomValidity(message);
  }, [code, lookup, inputRef]);

  return lookup;
}

function AirportStatus({ lookup }) {
  if (lookup.state === "idle") return null;
  const text = {
    loading: "Checking airport…",
    ok: lookup.airport && `✓ ${lookup.airport.icao} found`,
    error: lookup.message,
  }[lookup.state];
  return <span className={`field-status field-status-${lookup.state}`} role="status">{text}</span>;
}

function RouteForm({ onAirportsVerified, onNavigationBlocked }) {
  const [savedFlight] = useState(readSavedFlight);
  const [origin, setOrigin] = useState(savedFlight.origin || "");
  const [destination, setDestination] = useState(savedFlight.destination || "");
  const [altitude, setAltitude] = useState(savedFlight.altitude == null ? "" : String(savedFlight.altitude));
  const [powerSetting, setPowerSetting] = useState(savedFlight.powerSetting == null ? "" : String(savedFlight.powerSetting));
  const [usableFuel, setUsableFuel] = useState(savedFlight.usableFuel == null ? "" : String(savedFlight.usableFuel));
  const originInput = useRef(null);
  const destinationInput = useRef(null);
  const originLookup = useAirportLookup(origin, originInput);
  const destinationLookup = useAirportLookup(destination, destinationInput);
  const allowedPowerSettings = ["50", "55", "60", "65", "70", "75"];
  const airportsVerified =
    origin.length === 4 &&
    destination.length === 4 &&
    originLookup.state === "ok" && originLookup.airport?.icao === origin &&
    destinationLookup.state === "ok" && destinationLookup.airport?.icao === destination;

  useEffect(() => {
    onAirportsVerified(airportsVerified);
  }, [airportsVerified, onAirportsVerified]);

  function saveField(field, value) {
    const flight = {
      // Keep fields owned by other pages, e.g. the map page's waypoints.
      ...readSavedFlight(),
      origin,
      destination,
      altitude: altitude === "" ? "" : Number(altitude),
      powerSetting: powerSetting === "" ? "" : Number(powerSetting),
      usableFuel: usableFuel === "" ? "" : Number(usableFuel),
    };
    const numericFields = ["altitude", "powerSetting", "usableFuel"];
    flight[field] = numericFields.includes(field) && value !== "" ? Number(value) : value;
    localStorage.setItem("fa26-flight", JSON.stringify(flight));
  }

  return (
    <section className="flight-form-card" aria-labelledby="flight-form-title">
      <header className="flight-form-heading">
        <AirplaneMark />
        <div>
          <p className="form-eyebrow">FLIGHT DETAILS</p>
          <h2 id="flight-form-title">Plan your flight</h2>
          <p className="form-intro">Enter your route details below to get started.</p>
        </div>
      </header>
      <form id="flight-form">
        <div className="form-grid">
          <label className="field">
            <span className="field-label">Origin Airport</span>
            <input className="route-input" name="origin" ref={originInput} value={origin} onChange={(event) => { const value = event.target.value.toUpperCase().replace(/[^A-Z]/g, ""); setOrigin(value); saveField("origin", value); }} placeholder="e.g. KOUN" maxLength={4} pattern="[A-Z]{4}" title="Enter a 4-letter ICAO code" autoComplete="off" required />
            <AirportStatus lookup={originLookup} />
          </label>
          <label className="field">
            <span className="field-label">Destination Airport</span>
            <input className="route-input" name="destination" ref={destinationInput} value={destination} onChange={(event) => { const value = event.target.value.toUpperCase().replace(/[^A-Z]/g, ""); setDestination(value); saveField("destination", value); }} placeholder="e.g. KDAL" maxLength={4} pattern="[A-Z]{4}" title="Enter a 4-letter ICAO code" autoComplete="off" required />
            <AirportStatus lookup={destinationLookup} />
          </label>
          <label className="field">
            <span className="field-label">Cruise Elevation (ft)</span>
            <input className="route-input" name="altitude" type="text" inputMode="numeric" maxLength={5} pattern="(?:[0-5]?[0-9]{1,4}|60000)" title="Enter a number from 0 to 60,000 feet" value={altitude} onChange={(event) => { const value = event.target.value.replace(/\D/g, "").slice(0, 5); setAltitude(value); saveField("altitude", value); }} onBlur={(event) => { const value = event.target.value.replace(/^0+(?=\d)/, ""); setAltitude(value); saveField("altitude", value); }} placeholder="e.g. 10000" required />
          </label>
          <label className="field">
            <span className="field-label">Power Setting (%)</span>
            <input className="route-input" name="powerSetting" type="text" inputMode="numeric" maxLength={2} pattern="(?:50|55|60|65|70|75)" title="Choose 50, 55, 60, 65, 70, or 75 percent" value={powerSetting} onChange={(event) => { const value = event.target.value.replace(/\D/g, "").slice(0, 2); setPowerSetting(value); saveField("powerSetting", value); event.target.setCustomValidity(""); }} onBlur={(event) => { if (event.target.value && !allowedPowerSettings.includes(event.target.value)) event.target.setCustomValidity("Choose 50, 55, 60, 65, 70, or 75 percent."); else event.target.setCustomValidity(""); }} placeholder="e.g. 65" required />
          </label>
          <label className="field">
            <span className="field-label">Usable Fuel (gallons)</span>
            <input className="route-input" name="usableFuel" type="text" inputMode="decimal" pattern="(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)" title="Enter 0 or more gallons" value={usableFuel} onChange={(event) => { const raw = event.target.value; if (raw.includes("-")) return; const cleaned = raw.replace(/[^0-9.]/g, ""); const [whole, ...fractions] = cleaned.split("."); const value = fractions.length ? `${whole}.${fractions.join("")}` : whole; setUsableFuel(value); saveField("usableFuel", value); }} onBlur={(event) => { let value = event.target.value.replace(/^0+(?=\d)/, ""); if (value.startsWith(".")) value = `0${value}`; setUsableFuel(value); saveField("usableFuel", value); }} placeholder="e.g. 50" required />
          </label>
        </div>
        <a className="calculate-button" href="calculations.html" onClick={(event) => {
          const form = event.currentTarget.closest("form");
          if (!airportsVerified) {
            event.preventDefault();
            onNavigationBlocked();
            originInput.current?.reportValidity();
            if (originInput.current?.validity.valid) destinationInput.current?.reportValidity();
            return;
          }
          if (!form.reportValidity()) event.preventDefault();
        }}>
          <span>Calculate Flight</span>
        </a>
      </form>
    </section>
  );
}

function AirplaneMark() {
  return (
    <svg className="heading-plane" viewBox="0 0 340 220" aria-hidden="true">
      <path d="M28 55 C20 51 13 55 17 64 L34 101 C39 112 47 117 61 120 L111 131 L76 172 C70 179 76 185 85 184 L104 183 L191 128 L246 128 C270 128 294 120 300 113 C305 106 289 95 276 88 C266 82 252 80 238 80 L151 80 L81 31 C73 25 63 25 55 27 L51 30 L86 80 L60 80 Z" />
      <path d="M201 128 L232 128" />
      <g>
        <rect x="105" y="91" width="9" height="18" rx="4.5" /><rect x="128" y="91" width="9" height="18" rx="4.5" />
        <rect x="151" y="91" width="9" height="18" rx="4.5" /><rect x="174" y="91" width="9" height="18" rx="4.5" />
        <rect x="197" y="91" width="9" height="18" rx="4.5" /><rect x="220" y="91" width="9" height="18" rx="4.5" />
        <rect x="243" y="91" width="9" height="18" rx="4.5" />
      </g>
    </svg>
  );
}

function HomePage() {
  const [airportsVerified, setAirportsVerified] = useState(false);
  const [navigationNotice, setNavigationNotice] = useState("");
  const blockedNavigationMessage = "Verify both airport codes with the airport lookup before opening another page.";
  const handleAirportsVerified = useCallback((verified) => {
    setAirportsVerified(verified);
    if (verified) setNavigationNotice("");
  }, []);

  return (
    <div className="app-shell">
      <Sidebar
        navigationAllowed={airportsVerified}
        onBlockedNavigation={() => setNavigationNotice(blockedNavigationMessage)}
        blockedNotice={navigationNotice}
      />
      <main className="flight-planner-home">
      <SkyScene />
      <h1 id="page-title" className="page-title">fa26-Flightplanner</h1>
      <p className="page-subtitle">Group D - CS4273 F26 Capstone Design Project</p>
      <RouteForm
        onAirportsVerified={handleAirportsVerified}
        onNavigationBlocked={() => setNavigationNotice(blockedNavigationMessage)}
      />
    </main>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<HomePage />);
