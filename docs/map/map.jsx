// Map page entry point, loaded by docs/map.html.
//
// Files in this folder:
//   map.jsx            page layout and state: airports, waypoints, form prefill
//   FlightMap.jsx      Leaflet map, curved route line, fit-to-route
//   RouteLayer.jsx     route markers and line
//   AirportsLayer.jsx  nearby airports shown when zoomed in
//   WaypointForm.jsx   add a waypoint/checkpoint by coordinates into a chosen leg
//   WaypointList.jsx   route list with drag-to-reorder and remove
//   route.js           route data helpers: storage, validation, coordinate conversion
//   map.css            styles for this page
// Shared with other pages (one level up): api.js, Sidebar.jsx, styles.css.
import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "leaflet/dist/leaflet.css";
import "../styles.css";
import "./map.css";
import { getAirport } from "../api.js";
import Sidebar from "../Sidebar.jsx";
import FlightMap from "./FlightMap.jsx";
import WaypointForm from "./WaypointForm.jsx";
import WaypointList from "./WaypointList.jsx";
import {
  airportPoint,
  createPoint,
  coordinateText,
  insertPoint,
  movePointTo,
  nearestLegIndex,
  nextPointName,
  readSavedFlight,
  readWaypoints,
  removePoint,
  routeLegs,
  saveWaypoints,
} from "./route.js";

// Fetch an airport's coordinates; `code` may be empty.
function useAirport(code) {
  const [result, setResult] = useState({ state: code ? "loading" : "missing" });

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    getAirport(code)
      .then((airport) => { if (!cancelled) setResult({ state: "ok", airport }); })
      .catch((error) => {
        if (cancelled) return;
        const message = error.status === 404 ? `${code} is not a known airport.` : error.message;
        setResult({ state: "error", message });
      });
    return () => { cancelled = true; };
  }, [code]);

  return result;
}

function MapPage() {
  const [savedFlight] = useState(readSavedFlight);
  const [waypoints, setWaypoints] = useState(readWaypoints);
  const [prefill, setPrefill] = useState(null);
  const origin = useAirport(savedFlight.origin || "");
  const destination = useAirport(savedFlight.destination || "");

  const missingRoute = origin.state === "missing" || destination.state === "missing";
  const errors = [origin, destination].filter((result) => result.state === "error");
  const loading = [origin, destination].some((result) => result.state === "loading");

  const originPoint = useMemo(
    () => (origin.state === "ok" ? airportPoint(origin.airport, "origin") : null),
    [origin],
  );
  const destinationPoint = useMemo(
    () => (destination.state === "ok" ? airportPoint(destination.airport, "destination") : null),
    [destination],
  );

  // The full flight plan in order. Wait for both airport lookups so the map is
  // framed once, not once per airport.
  const points = useMemo(
    () => (loading ? [] : [originPoint, ...waypoints, destinationPoint].filter(Boolean)),
    [loading, originPoint, destinationPoint, waypoints],
  );

  function updateWaypoints(next) {
    setWaypoints(next);
    saveWaypoints(next);
  }

  return (
    <div className="app-shell">
      <Sidebar active="map.html" />
      <main className="map-page">
        <header className="map-header">
          <div>
            <p className="form-eyebrow">FLIGHT PLAN</p>
            <h1 className="map-title">
              {savedFlight.origin || "----"} <span aria-hidden="true">→</span>
              <span className="visually-hidden"> to </span> {savedFlight.destination || "----"}
            </h1>
          </div>
          {loading && <p className="map-status" role="status">Loading airports…</p>}
        </header>

        {missingRoute && (
          <p className="map-notice" role="alert">
            No route yet. <a href="index.html">Enter an origin and destination</a> on the home page to see it on the map.
          </p>
        )}
        {errors.map((result) => (
          <p key={result.message} className="map-notice map-notice-error" role="alert">{result.message}</p>
        ))}

        <div className="map-body">
          <FlightMap
            points={points}
            pendingPoint={prefill?.fromMap ? { lat: prefill.latValue, lon: prefill.lonValue } : null}
            onPickAirport={(airport) => setPrefill({
              key: Date.now(),
              source: airport.icao,
              name: airport.icao,
              lat: coordinateText(airport.latitude),
              lon: coordinateText(airport.longitude),
            })}
            onMapClick={({ lat, lon }) => setPrefill({
              key: Date.now(),
              source: "the map",
              fromMap: true,
              latValue: lat,
              lonValue: lon,
              name: "",
              lat: coordinateText(lat),
              lon: coordinateText(lon),
              // Clicking the map is mostly for checkpoints along a leg, so start there.
              kind: "checkpoint",
              // Leg indexes only line up when both airports are on the map.
              legIndex: points.length === waypoints.length + 2 ? nearestLegIndex(points, { lat, lon }) : null,
            })}
          />
          <aside className="map-panel" aria-label="Flight plan editor">
            <WaypointForm
              prefill={prefill}
              legs={routeLegs(savedFlight.origin, waypoints, savedFlight.destination)}
              nameFor={(kind) => nextPointName(waypoints, kind)}
              onAdd={(values, kind, legIndex) => {
                updateWaypoints(insertPoint(waypoints, legIndex, createPoint(values, waypoints, kind)));
                setPrefill(null); // removes the "New point" marker
              }}
            />
            <WaypointList
              origin={{ code: savedFlight.origin, point: originPoint }}
              destination={{ code: savedFlight.destination, point: destinationPoint }}
              waypoints={waypoints}
              onReorder={(from, to) => updateWaypoints(movePointTo(waypoints, from, to))}
              onRemove={(id) => updateWaypoints(removePoint(waypoints, id))}
            />
          </aside>
        </div>
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<MapPage />);
