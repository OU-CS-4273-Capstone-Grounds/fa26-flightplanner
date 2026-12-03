import React, { useEffect, useState } from "react";
import L from "leaflet";
import { MapContainer, Marker, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { getGreatCirclePath } from "../api.js";
import AirportsLayer from "./AirportsLayer.jsx";
import RouteLayer from "./RouteLayer.jsx";
import { pathToLatLngs, toApiPoint, toLatLng } from "./route.js";

const US_CENTER = [39.5, -98.35];

// Ask the backend for the great-circle (shortest) path through the route points.
// Until it answers, or if it fails, fall back to straight lines between the points.
function useGreatCirclePath(points) {
  const [path, setPath] = useState(null);

  useEffect(() => {
    setPath(null);
    if (points.length < 2) return;
    let cancelled = false;
    getGreatCirclePath(points.map(toApiPoint))
      .then((response) => { if (!cancelled) setPath(pathToLatLngs(response.path)); })
      .catch(() => {}); // keep the straight-line fallback
    return () => { cancelled = true; };
  }, [points]);

  return path || points.map(toLatLng);
}

// MapContainer only reads center/zoom on first render, so move the view here.
// Fits the drawn path, since a long great circle bows outside its endpoints.
function FitRoute({ points, line }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 1) {
      map.setView(toLatLng(points[0]), 10, { animate: false });
    } else if (line.length > 1) {
      map.fitBounds(line, {
        // Extra room at the top for the airport labels above each marker.
        paddingTopLeft: [48, 80],
        paddingBottomRight: [48, 48],
        animate: false,
      });
    }
  }, [map, points, line]);
  return null;
}

const PENDING_ICON = L.divIcon({ className: "route-marker route-marker-pending", iconSize: [16, 16] });

// Report clicks on empty map (not on markers) as { lat, lon }, wrapped into
// -180..180 in case the click landed on a repeated copy of the world.
function MapClicks({ onClick }) {
  const map = useMapEvents({
    click: (event) => {
      // Skip clicks from popups. Leaflet usually filters these itself, but a popup
      // button that closes its popup (e.g. "Use in add-point form") is removed from
      // the page before Leaflet checks, so Leaflet sees an ordinary map click.
      const target = event.originalEvent?.target;
      if (!(target instanceof Node) || !map.getContainer().contains(target) || target.closest?.(".leaflet-popup")) {
        return;
      }
      const { lat, lng } = event.latlng.wrap();
      onClick({ lat, lon: lng });
    },
  });
  return null;
}

// onPickAirport: called with an airport clicked in the nearby-airports layer.
// onMapClick:    called with { lat, lon } when the user clicks the map itself.
// pendingPoint:  optional { lat, lon } picked on the map but not added yet.
export default function FlightMap({ points, onPickAirport, onMapClick, pendingPoint }) {
  const routeCodes = points.filter((point) => point.kind === "airport").map((point) => point.name);
  const line = useGreatCirclePath(points);
  return (
    <MapContainer className="flight-map" center={US_CENTER} zoom={4} scrollWheelZoom worldCopyJump>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      <AirportsLayer hiddenCodes={routeCodes} onPick={onPickAirport} />
      <RouteLayer points={points} line={line} />
      <FitRoute points={points} line={line} />
      <MapClicks onClick={onMapClick} />
      {pendingPoint && (
        <Marker position={[pendingPoint.lat, pendingPoint.lon]} icon={PENDING_ICON} interactive={false}>
          <Tooltip direction="top" offset={[0, -10]} permanent>New point</Tooltip>
        </Marker>
      )}
    </MapContainer>
  );
}
