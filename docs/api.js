// Shared client for the Flight Planner backend (src/api.py).
//
// In development (`npm run dev`) VITE_API_URL is unset, so requests go to the
// same origin and the Vite dev server proxies /api and /health to the backend
// on localhost:8000 (see vite.config.js). For the GitHub Pages build, set
// VITE_API_URL to the Render URL, e.g. https://<service>.onrender.com.
const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, options);
  } catch {
    throw new ApiError("Cannot reach the flight planner server.", 0);
  }

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    // The backend reports errors as {"detail": [{"msg": "..."}]}.
    const message = body?.detail?.[0]?.msg || response.statusText || "Request failed";
    throw new ApiError(message, response.status);
  }
  return body;
}

export function apiGet(path) {
  return request(path);
}

export function apiPost(path, data) {
  return request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

// Endpoint helpers -------------------------------------------------------------

export const checkHealth = () => apiGet("/health");

export const getAirport = (icao) =>
  apiGet(`/api/v1/airports/${encodeURIComponent(icao)}`);

export const calculate = (name, data) =>
  apiPost(`/api/v1/calculations/${name}`, data);

export const getMetar = (icao) =>
  apiGet(`/api/v1/weather/metar/${encodeURIComponent(icao)}`);

// box: { min_lat, max_lat, min_lon, max_lon }; min_lon > max_lon crosses 180°.
export const getAirportsInBounds = (box, limit = 200) => {
  const query = new URLSearchParams({ ...box, limit });
  return apiGet(`/api/v1/airports?${query}`);
};

// points: [{ latitude, longitude }, ...] in route order.
export const getGreatCirclePath = (points, segmentNm = 10) =>
  calculate("great-circle-path", { points, segment_nm: segmentNm });
