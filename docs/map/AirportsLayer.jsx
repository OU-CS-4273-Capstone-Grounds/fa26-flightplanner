import React, { useCallback, useEffect, useRef, useState } from "react";
import L from "leaflet";
import { CircleMarker, Pane, Popup, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { getAirportsInBounds } from "../api.js";
import { formatCoordinates, toBoundsQuery } from "./route.js";

// Below this zoom the view holds too many airports to be useful.
export const MIN_AIRPORT_ZOOM = 8;
const LIMIT = 200;
const DEBOUNCE_MS = 250;

const AIRPORT_STYLE = { color: "#fff", weight: 1.5, fillColor: "#6b7f93", fillOpacity: 0.9 };

// Airports in the visible area, loaded from the backend as the map moves.
// Clicking one opens a popup that can copy its coordinates into the add-point form.
//
// hiddenCodes: ICAO codes already drawn as route markers (origin, destination)
// onPick:      ({ icao, name, latitude, longitude }) -> void
export default function AirportsLayer({ hiddenCodes, onPick }) {
  const map = useMap();
  const [enabled, setEnabled] = useState(true);
  const [selected, setSelected] = useState(null);
  const [zoom, setZoom] = useState(() => map.getZoom());
  const [result, setResult] = useState({ state: "idle", airports: [], total: 0, truncated: false });
  const latestRequest = useRef(0);
  const timer = useRef(null);

  const load = useCallback(() => {
    clearTimeout(timer.current);
    const requestId = ++latestRequest.current;
    if (!enabled || map.getZoom() < MIN_AIRPORT_ZOOM) {
      setResult({ state: "idle", airports: [], total: 0, truncated: false });
      return;
    }
    // Wait for the map to settle so dragging does not send a request per frame.
    timer.current = setTimeout(() => {
      setResult((current) => ({ ...current, state: "loading" }));
      getAirportsInBounds(toBoundsQuery(map.getBounds()), LIMIT)
        .then((response) => {
          if (requestId !== latestRequest.current) return;
          setResult({ state: "ok", airports: response.airports, total: response.total, truncated: response.truncated });
        })
        .catch(() => {
          if (requestId !== latestRequest.current) return;
          setResult({ state: "error", airports: [], total: 0, truncated: false });
        });
    }, DEBOUNCE_MS);
  }, [enabled, map]);

  useMapEvents({
    moveend: () => {
      setZoom(map.getZoom());
      load();
    },
  });

  useEffect(() => {
    load();
    return () => clearTimeout(timer.current);
  }, [load]);

  const visible = result.airports.filter((airport) => !hiddenCodes.includes(airport.icao));

  return (
    <>
      {/* Below the overlay pane (z-index 400) so the route line stays on top. */}
      <Pane name="airports" style={{ zIndex: 390 }}>
        {visible.map((airport) => (
          <CircleMarker
            key={airport.icao}
            center={[airport.latitude, airport.longitude]}
            radius={5}
            pathOptions={AIRPORT_STYLE}
            pane="airports"
            bubblingMouseEvents={false} // a click here is not also a map click
            eventHandlers={{ click: () => setSelected(airport) }}
          >
            <Tooltip direction="top" offset={[0, -4]}>{airport.icao}</Tooltip>
          </CircleMarker>
        ))}
      </Pane>
      {/* One popup for the selected airport, kept apart from the markers: opening it
          can pan the map and reload the list, which may drop the clicked airport. */}
      {selected && (
        <Popup
          position={[selected.latitude, selected.longitude]}
          offset={[0, -2]}
          eventHandlers={{ remove: () => setSelected(null) }}
        >
          <div className="airport-popup">
            <strong>{selected.icao}</strong>
            <span>{selected.name}</span>
            <small>{formatCoordinates({ lat: selected.latitude, lon: selected.longitude })}</small>
            <button
              type="button"
              className="panel-button"
              onClick={() => {
                onPick(selected);
                setSelected(null);
              }}
            >
              Use in add-point form
            </button>
          </div>
        </Popup>
      )}
      <AirportsStatus enabled={enabled} onToggle={setEnabled} zoom={zoom} result={result} shown={visible.length} />
    </>
  );
}

// Small box over the map: an on/off switch plus what the layer is doing.
function AirportsStatus({ enabled, onToggle, zoom, result, shown }) {
  const box = useRef(null);

  // Keep clicks and scrolls on the box from moving the map underneath.
  useEffect(() => {
    if (!box.current) return;
    L.DomEvent.disableClickPropagation(box.current);
    L.DomEvent.disableScrollPropagation(box.current);
  }, []);

  let message = null;
  if (enabled) {
    if (zoom < MIN_AIRPORT_ZOOM) message = "Zoom in to see airports";
    else if (result.state === "loading") message = "Loading airports…";
    else if (result.state === "error") message = "Couldn't load airports";
    else if (result.truncated) message = `Showing ${shown} of ${result.total}. Zoom in for more`;
    else if (result.state === "ok") message = `${shown} airport${shown === 1 ? "" : "s"} in view`;
  }

  return (
    <div className="airports-status" ref={box}>
      <label>
        <input type="checkbox" checked={enabled} onChange={(event) => onToggle(event.target.checked)} />
        Nearby airports
      </label>
      {message && <small role="status">{message}</small>}
    </div>
  );
}
