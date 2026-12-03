import React from "react";
import L from "leaflet";
import { Marker, Polyline, Tooltip } from "react-leaflet";
import { toLatLng } from "./route.js";

// divIcons are styled in map.css. They avoid Leaflet's default PNG marker
// icons, whose image paths break when bundled with Vite.
const ICONS = {
  airport: L.divIcon({ className: "route-marker route-marker-airport", iconSize: [18, 18] }),
  waypoint: L.divIcon({ className: "route-marker route-marker-waypoint", iconSize: [14, 14] }),
  checkpoint: L.divIcon({ className: "route-marker route-marker-checkpoint", iconSize: [12, 12] }),
};

// react-leaflet 4 applies pathOptions with setStyle, which ignores `className`,
// so the line is styled here rather than in CSS.
const ROUTE_LINE = { color: "#244b7b", weight: 4, opacity: 0.9, lineCap: "round" };

// Markers for every route point, plus the route line: [lat, lng] pairs that
// follow the great circle between points (see FlightMap.jsx).
export default function RouteLayer({ points, line }) {
  return (
    <>
      {line.length > 1 && <Polyline positions={line} pathOptions={ROUTE_LINE} />}
      {points.map((point) => (
        <Marker key={point.id} position={toLatLng(point)} icon={ICONS[point.kind]}>
          <Tooltip direction="top" offset={[0, -10]} permanent={point.kind === "airport"}>
            <strong>{point.name}</strong>
            <br />
            {point.lat.toFixed(4)}, {point.lon.toFixed(4)}
          </Tooltip>
        </Marker>
      ))}
    </>
  );
}
