import pytest

from src.airports import AirportNotFoundError, airports_in_bounds, get_airport, get_airport_coordinates


# Valid lookups
def test_icao_lookup():
    # KJFK identifies John F. Kennedy International Airport.
    lat, lon = get_airport_coordinates("KJFK")
    assert lat == pytest.approx(40.6398, abs=0.01)
    assert lon == pytest.approx(-73.7789, abs=0.01)


@pytest.mark.parametrize("code", ["JFK", "LAX", "ORD"])
def test_three_letter_codes_are_rejected(code):
    with pytest.raises(AirportNotFoundError, match="Unknown airport code"):
        get_airport_coordinates(code)


def test_western_hemisphere_longitude_is_negative():
    # KLAX is in the western hemisphere, so longitude must keep its sign.
    lat, lon = get_airport_coordinates("KLAX")
    assert lat > 0
    assert lon < 0


def test_southern_hemisphere_latitude_is_negative():
    # Sydney (YSSY) is in the southern hemisphere.
    lat, lon = get_airport_coordinates("YSSY")
    assert lat < 0
    assert lon > 0


def test_returns_floats():
    lat, lon = get_airport_coordinates("KJFK")
    assert isinstance(lat, float)
    assert isinstance(lon, float)


def test_ICAO_code_with_digits():
    # Some ICAO codes contain digits (e.g. small US airfields).
    lat, lon = get_airport_coordinates("00AA")
    assert lat == pytest.approx(38.704, abs=0.01)


# Input normalization
@pytest.mark.parametrize("code", ["kjfk", "KjFk", "  KJFK  ", "KJFK\n"])
def test_case_and_whitespace_are_ignored(code):
    assert get_airport_coordinates(code) == get_airport_coordinates("KJFK")


# Errors
@pytest.mark.parametrize(
    "code",
    [
        "ZZZZ",  # right length, but not a real airport
        "ZZZ",  # unknown three-letter code
        "JF",  # too short
        "KJFKX",  # too long
        "K JFK",  # space in the middle
        "0000",  # digits only
        "é",  # non-ASCII character
        "US-0001",  # punctuation
    ],
)
def test_unknown_code_raises_clear_error(code):
    with pytest.raises(AirportNotFoundError, match="Unknown airport code"):
        get_airport_coordinates(code)


@pytest.mark.parametrize("bad", ["", "   ", None, 123, ["KJFK"]])
def test_invalid_input_raises_clear_error(bad):
    # Empty, blank, or non-string input is rejected before any lookup.
    with pytest.raises(AirportNotFoundError, match="Invalid airport code"):
        get_airport_coordinates(bad)


def test_error_message_includes_the_bad_code():
    with pytest.raises(AirportNotFoundError, match="ZZZZ"):
        get_airport_coordinates("ZZZZ")


def test_error_is_a_value_error():
    # Callers can catch ValueError without importing our custom error.
    with pytest.raises(ValueError):
        get_airport_coordinates("ZZZZ")


# Airports inside a lat/lon box (nearby airports on the map)
# A box around Norman, OK, holding KOUN, KOKC and many private strips.
NORMAN_BOX = (34.5, 35.5, -97.8, -97.0)


def test_bounds_returns_airports_inside_the_box():
    airports, total = airports_in_bounds(*NORMAN_BOX, limit=500)
    codes = {airport["icao"] for airport in airports}
    assert {"KOUN", "KOKC", "KPVJ"} <= codes
    assert total == len(airports)
    for airport in airports:
        assert 34.5 <= airport["lat"] <= 35.5
        assert -97.8 <= airport["lon"] <= -97.0
        assert set(airport) == {"icao", "name", "lat", "lon"}


def test_bounds_limit_keeps_significant_airports_first():
    airports, total = airports_in_bounds(*NORMAN_BOX, limit=3)
    assert len(airports) == 3
    assert total > 3
    # Airports with an IATA code (e.g. KOKC) outrank private strips with digit codes.
    assert "KOKC" in {airport["icao"] for airport in airports}
    assert all(airport["icao"].isalpha() for airport in airports)


def test_bounds_order_is_stable():
    assert airports_in_bounds(*NORMAN_BOX, limit=20) == airports_in_bounds(*NORMAN_BOX, limit=20)


def test_bounds_across_the_antimeridian():
    # Fiji's Nadi (NFFN, 177.4 E) and Samoa's Faleolo (NSFA, 172.0 W) sit on either side of 180.
    airports, _ = airports_in_bounds(-20, -10, 170, -170, limit=500)
    codes = {airport["icao"] for airport in airports}
    assert {"NFFN", "NSFA"} <= codes
    assert all(airport["lon"] >= 170 or airport["lon"] <= -170 for airport in airports)


def test_bounds_empty_box():
    # Middle of the South Pacific.
    assert airports_in_bounds(-45, -44, -130, -129) == ([], 0)


def test_bounds_rejects_inverted_latitudes():
    with pytest.raises(ValueError):
        airports_in_bounds(35.5, 34.5, -97.8, -97.0)


def test_bounds_rejects_bad_limit():
    with pytest.raises(ValueError):
        airports_in_bounds(*NORMAN_BOX, limit=0)


def test_get_airport_includes_name_and_elevation():
    airport = get_airport("koun")
    assert airport["icao"] == "KOUN"
    assert airport["name"]
    assert airport["elevation_ft"] == pytest.approx(1181.7)
    assert (airport["lat"], airport["lon"]) == get_airport_coordinates("KOUN")
