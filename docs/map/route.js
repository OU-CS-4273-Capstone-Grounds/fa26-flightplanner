// Flight plan route helpers shared by the map page.
//
// A route is an ordered list of points:
//   { id, kind: "airport" | "waypoint" | "checkpoint", name, lat, lon }
// Origin and destination are airports; waypoints and checkpoints sit between them
// and are saved in localStorage under fa26-flight.waypoints.

const STORAGE_KEY = "fa26-flight";
const INTERMEDIATE_KINDS = ["waypoint", "checkpoint"];
export const MAX_NAME_LENGTH = 20;

export function readSavedFlight() {
  try {
    const flight = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return flight && typeof flight === "object" ? flight : {};
  } catch {
    return {};
  }
}

// Turn an /api/v1/airports/{icao} response into a route point.
export function airportPoint(airport, role) {
  return {
    id: `${role}-${airport.icao}`,
    kind: "airport",
    name: airport.icao,
    lat: airport.latitude,
    lon: airport.longitude,
  };
}

// Coordinates ------------------------------------------------------------------

export const isLatitude = (value) => Number.isFinite(value) && value >= -90 && value <= 90;
export const isLongitude = (value) => Number.isFinite(value) && value >= -180 && value <= 180;

// Parse decimal degrees typed by the user, e.g. "35.2456" or "-97.4721".
// Returns null when the text is not a plain number.
export function parseDegrees(text) {
  const trimmed = String(text).trim();
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(trimmed)) return null;
  return Number(trimmed);
}

// Check the add-waypoint form. Returns { errors } keyed by field, plus the parsed
// values when there are no errors.
export function validateWaypointInput({ name, lat, lon }) {
  const errors = {};
  const latitude = parseDegrees(lat);
  const longitude = parseDegrees(lon);

  if (name.trim().length > MAX_NAME_LENGTH) errors.name = `Use ${MAX_NAME_LENGTH} characters or fewer.`;
  if (lat.trim() === "") errors.lat = "Enter a latitude.";
  else if (!isLatitude(latitude)) errors.lat = "Latitude must be a number from -90 to 90.";
  if (lon.trim() === "") errors.lon = "Enter a longitude.";
  else if (!isLongitude(longitude)) errors.lon = "Longitude must be a number from -180 to 180.";

  return Object.keys(errors).length
    ? { errors }
    : { errors, values: { name: name.trim(), lat: latitude, lon: longitude } };
}

// Waypoints ----------------------------------------------------------------------

function newId(kind) {
  return `${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const NAME_PREFIX = { waypoint: "WP", checkpoint: "CP" };

// First unused default name for a kind: WP1, WP2, ... or CP1, CP2, ...
export function nextPointName(points, kind = "waypoint") {
  const prefix = NAME_PREFIX[kind];
  const used = new Set(points.map((point) => point.name));
  let number = 1;
  while (used.has(`${prefix}${number}`)) number += 1;
  return `${prefix}${number}`;
}

export function createPoint({ name, lat, lon }, existing, kind = "waypoint") {
  return { id: newId(kind), kind, name: name || nextPointName(existing, kind), lat, lon };
}

// Legs of the full route (origin, intermediate points, destination), labelled for
// a picker, e.g. "Leg 2: WP1 → KDAL". Inserting into leg i puts the new point at
// index i of the intermediate points list, between that leg's two ends.
export function routeLegs(originName, intermediatePoints, destinationName) {
  const names = [originName || "Origin", ...intermediatePoints.map((point) => point.name), destinationName || "Destination"];
  return names.slice(0, -1).map((from, index) => ({
    index,
    label: `Leg ${index + 1}: ${from} → ${names[index + 1]}`,
  }));
}

// Index of the leg of a full route (origin, intermediate points, destination) that
// passes closest to `point`, e.g. the leg a clicked checkpoint most likely splits.
// Uses a flat-map approximation: good enough to pick a leg, not for navigation.
export function nearestLegIndex(routePoints, point) {
  if (routePoints.length < 2) return null;
  const scale = Math.cos((point.lat * Math.PI) / 180);
  // Project to a flat x/y around the point, taking the short way around 180°.
  const project = (p) => {
    const lon = p.lon + 360 * Math.round((point.lon - p.lon) / 360);
    return [(lon - point.lon) * scale, p.lat - point.lat];
  };
  const distanceToSegment = ([ax, ay], [bx, by]) => {
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSquared)) : 0;
    return Math.hypot(ax + t * dx, ay + t * dy);
  };

  let best = 0;
  let bestDistance = Infinity;
  for (let i = 0; i < routePoints.length - 1; i += 1) {
    const distance = distanceToSegment(project(routePoints[i]), project(routePoints[i + 1]));
    if (distance < bestDistance) {
      best = i;
      bestDistance = distance;
    }
  }
  return best;
}

// Round a coordinate for a form field, trimming float noise: 34.698055999 -> "34.698056".
export function coordinateText(value) {
  return String(Number(value.toFixed(6)));
}

export function insertPoint(points, index, point) {
  const at = Math.max(0, Math.min(index, points.length));
  return [...points.slice(0, at), point, ...points.slice(at)];
}

export function removePoint(points, id) {
  return points.filter((point) => point.id !== id);
}

// Move the point at index `from` so it ends up at index `to` (e.g. after a drag).
// Out-of-range indexes do nothing.
export function movePointTo(points, from, to) {
  if (from === to || from < 0 || to < 0 || from >= points.length || to >= points.length) return points;
  const next = [...points];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

function isStoredPoint(point) {
  return (
    point && typeof point === "object" &&
    typeof point.id === "string" &&
    typeof point.name === "string" &&
    INTERMEDIATE_KINDS.includes(point.kind) &&
    isLatitude(point.lat) && isLongitude(point.lon)
  );
}

// Saved waypoints and checkpoints, in route order. Anything malformed is dropped.
export function readWaypoints() {
  const saved = readSavedFlight().waypoints;
  return Array.isArray(saved) ? saved.filter(isStoredPoint) : [];
}

// Save waypoints without touching the other flight fields from the home form.
export function saveWaypoints(points) {
  const flight = readSavedFlight();
  flight.waypoints = points.map(({ id, kind, name, lat, lon }) => ({ id, kind, name, lat, lon }));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(flight));
}

// Map conversions ----------------------------------------------------------------

// Leaflet takes [lat, lng] pairs. Convert in this one place.
export function toLatLng(point) {
  return [point.lat, point.lon];
}

// The backend takes { latitude, longitude } objects.
export function toApiPoint(point) {
  return { latitude: point.lat, longitude: point.lon };
}

// Turn a /great-circle-path response into Leaflet [lat, lng] pairs.
// Longitudes are unwrapped so a route crossing 180° keeps going (e.g. 179 → 181)
// instead of Leaflet drawing a line back across the whole map.
export function pathToLatLngs(path) {
  const latLngs = [];
  for (const { latitude, longitude } of path) {
    let lng = longitude;
    const previous = latLngs[latLngs.length - 1];
    if (previous) {
      while (lng - previous[1] > 180) lng -= 360;
      while (lng - previous[1] < -180) lng += 360;
    }
    latLngs.push([latitude, lng]);
  }
  return latLngs;
}

// Wrap any longitude into [-180, 180).
const wrapLongitude = (lng) => ((((lng + 180) % 360) + 360) % 360) - 180;

// Turn the visible map area (a Leaflet LatLngBounds) into the /airports box query.
// When the view crosses 180°, min_lon ends up greater than max_lon, which the
// backend treats as wrapping around.
export function toBoundsQuery(bounds) {
  const clampLat = (lat) => Math.max(-90, Math.min(90, lat));
  let west = bounds.getWest();
  let east = bounds.getEast();
  if (east - west >= 360) {
    west = -180;
    east = 180;
  } else {
    west = wrapLongitude(west);
    east = wrapLongitude(east);
  }
  return {
    min_lat: clampLat(bounds.getSouth()),
    max_lat: clampLat(bounds.getNorth()),
    min_lon: west,
    max_lon: east,
  };
}

export function formatCoordinates(point) {
  return `${point.lat.toFixed(4)}, ${point.lon.toFixed(4)}`;
}
