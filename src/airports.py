# Looks up airport coordinates by code using the airportsdata package.
# Package docs: https://pypi.org/project/airportsdata/

import airportsdata

_AIRPORTS_BY_ICAO = airportsdata.load("ICAO")

class AirportNotFoundError(ValueError):
    # Raised when an airport code is invalid or unknown.
    pass


def get_airport(code):
    # Return {"icao", "name", "lat", "lon", "elevation_ft"} for an ICAO airport code (e.g. "KJFK").
    # Raises AirportNotFoundError if the code is not a string, is empty, or is not a known airport.
    if not isinstance(code, str) or not code.strip():
        raise AirportNotFoundError(
            f"Invalid airport code {code!r}: expected an ICAO airport code."
        )
    key = code.strip().upper()
    airport = _AIRPORTS_BY_ICAO.get(key)
    if airport is None:
        raise AirportNotFoundError(f"Unknown airport code {code!r}: no matching airport found.")
    return {
        "icao": airport["icao"],
        "name": airport["name"],
        "lat": airport["lat"],
        "lon": airport["lon"],
        "elevation_ft": airport["elevation"],
    }


def get_airport_coordinates(code):
    # Return (latitude, longitude) for an ICAO airport code; raises like get_airport.
    airport = get_airport(code)
    return airport["lat"], airport["lon"]


def _importance(airport):
    # Lower sorts first: airports with an IATA code (usually larger), then all-letter
    # ICAO codes (e.g. KPVJ), then the rest (mostly private strips such as OK02).
    if airport["iata"]:
        return 0
    if airport["icao"].isalpha():
        return 1
    return 2


def _longitude_in_range(lon, min_lon, max_lon):
    if min_lon <= max_lon:
        return min_lon <= lon <= max_lon
    # The box crosses the antimeridian (180 degrees), e.g. 170 to -170.
    return lon >= min_lon or lon <= max_lon


def airports_in_bounds(min_lat, max_lat, min_lon, max_lon, limit=200):
    # Airports inside a latitude/longitude box, for showing nearby airports on a map.
    # Returns (airports, total): at most `limit` airports, most significant first, each
    # {"icao", "name", "lat", "lon"}, and how many airports the box holds in all.
    # min_lon greater than max_lon means the box crosses the antimeridian.
    if min_lat > max_lat:
        raise ValueError("min_lat must not be greater than max_lat.")
    if limit < 1:
        raise ValueError("limit must be at least 1.")

    matches = [
        airport for airport in _AIRPORTS_BY_ICAO.values()
        if min_lat <= airport["lat"] <= max_lat
        and _longitude_in_range(airport["lon"], min_lon, max_lon)
    ]
    matches.sort(key=lambda airport: (_importance(airport), airport["icao"]))
    airports = [
        {"icao": a["icao"], "name": a["name"], "lat": a["lat"], "lon": a["lon"]}
        for a in matches[:limit]
    ]
    return airports, len(matches)
