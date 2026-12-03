import math
from datetime import date

from pygeomag import GeoMag

# Temperature Conversion Functions 

# Fahrenheit --> Celsius Conversion
def fahrenheit_to_celsius(fahrenheit):
    return (fahrenheit - 32) * 5/9

# Celsius --> Fahrenheit Conversion
def celsius_to_fahrenheit(celsius):
    return (celsius * 9/5) + 32
#-----------------------------------------------

# Speed Conversion Functions

KNOTS_TO_MPH = 1.15078
KNOTS_TO_KMH = 1.852
KNOTS_TO_MPS = 0.514444
MPH_TO_KMH = 1.60934
MPH_TO_MPS = 0.44704
KMH_TO_MPS = 0.277778

# Knots --> Miles per Hour Conversion
def knots_to_mph(knots):
    return knots * KNOTS_TO_MPH

# Miles per Hour --> Knots Conversion
def mph_to_knots(mph):
    return mph / KNOTS_TO_MPH

# Knots --> Kilometers per Hour Conversion
def knots_to_kmh(knots):
    return knots * KNOTS_TO_KMH

# Kilometers per Hour --> Knots Conversion
def kmh_to_knots(kmh):
    return kmh / KNOTS_TO_KMH

# Knots --> Meters per Second Conversion
def knots_to_mps(knots):
    return knots * KNOTS_TO_MPS

# Meters per Second --> Knots Conversion
def mps_to_knots(mps):
    return mps / KNOTS_TO_MPS

# Miles per Hour --> Kilometers per Hour Conversion
def mph_to_kmh(mph):
    return mph * MPH_TO_KMH

# Kilometers per Hour --> Miles per Hour Conversion
def kmh_to_mph(kmh):
    return kmh / MPH_TO_KMH

# Miles per Hour --> Meters per Second Conversion
def mph_to_mps(mph):
    return mph * MPH_TO_MPS

# Meters per Second --> Miles per Hour Conversion
def mps_to_mph(mps):
    return mps / MPH_TO_MPS

# Kilometers per Hour --> Meters per Second Conversion
def kmh_to_mps(kmh):
    return kmh * KMH_TO_MPS

# Meters per Second --> Kilometers per Hour Conversion
def mps_to_kmh(mps):
    return mps / KMH_TO_MPS
#-----------------------------------------------

# Distance Calculation Functions

EARTH_RADIUS_NM = 3440.065  # Earth's mean radius in nautical miles

# Great-circle distance between two lat/lon points, in nautical miles
def distance_nm(point1, point2):
    lat1, lon1 = point1
    lat2, lon2 = point2

    lat1_rad = math.radians(lat1)
    lat2_rad = math.radians(lat2)
    delta_lat = math.radians(lat2 - lat1)
    delta_lon = math.radians(lon2 - lon1)

    a = (math.sin(delta_lat / 2) ** 2
         + math.cos(lat1_rad) * math.cos(lat2_rad) * math.sin(delta_lon / 2) ** 2)
    
    # Guard against rounding pushing a above 1 (in case of antipodal points)
    a = min(1.0, a)
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

    return EARTH_RADIUS_NM * c

# Total route distance across an ordered list of (lat, lon) points
# e.g. [origin, waypoint_1, waypoint_2, ..., destination]
def route_distance_nm(points):
    total = 0
    for i in range(len(points) - 1):
        total += distance_nm(points[i], points[i + 1])
    return total

# Point a given fraction (0-1) of the way along the great circle from point1 to point2
# Uses spherical interpolation: blend the two points as 3D unit vectors, then convert back to lat/lon
def intermediate_point(point1, point2, fraction):
    lat1, lon1 = map(math.radians, point1)
    lat2, lon2 = map(math.radians, point2)

    # Angular distance between the points (radians)
    d = distance_nm(point1, point2) / EARTH_RADIUS_NM
    if d == 0:
        return tuple(point1)
    # Antipodal points have infinitely many shortest paths, so there is no single answer
    if math.isclose(math.sin(d), 0, abs_tol=1e-9):
        raise ValueError("Points are antipodal: there is no single great-circle path between them.")

    a = math.sin((1 - fraction) * d) / math.sin(d)
    b = math.sin(fraction * d) / math.sin(d)

    x = a * math.cos(lat1) * math.cos(lon1) + b * math.cos(lat2) * math.cos(lon2)
    y = a * math.cos(lat1) * math.sin(lon1) + b * math.cos(lat2) * math.sin(lon2)
    z = a * math.sin(lat1) + b * math.sin(lat2)

    lat = math.atan2(z, math.hypot(x, y))
    lon = math.atan2(y, x)
    return math.degrees(lat), math.degrees(lon)

# Points along the great-circle (shortest) path of every leg in an ordered route,
# at most segment_nm apart. Used to draw the curved route on a map.
# Every route point appears in the result exactly as given.
def great_circle_path(points, segment_nm=10):
    if segment_nm <= 0:
        raise ValueError("segment_nm must be greater than 0.")
    if not points:
        return []

    path = [tuple(points[0])]
    for start, end in zip(points, points[1:]):
        steps = max(1, math.ceil(distance_nm(start, end) / segment_nm))
        for step in range(1, steps):
            path.append(intermediate_point(start, end, step / steps))
        path.append(tuple(end))
    return path

# KEEPING DECOUPLED FROM not-yet-built origin/waypoint/destination objects
# once they exist, just extract (lat, lon) from each and pass them in.
#-----------------------------------------------

# Direction Calculation Functions

# True North Bearing
# Initial great-circle bearing from point1 to point2, in degrees (0-360, true north)
def bearing_deg(point1, point2):
    lat1, lon1 = point1
    lat2, lon2 = point2

    lat1_rad = math.radians(lat1)
    lat2_rad = math.radians(lat2)
    delta_lon = math.radians(lon2 - lon1)

    x = math.sin(delta_lon) * math.cos(lat2_rad)
    y = (math.cos(lat1_rad) * math.sin(lat2_rad)
         - math.sin(lat1_rad) * math.cos(lat2_rad) * math.cos(delta_lon))

    bearing = math.degrees(math.atan2(x, y))
    return (bearing + 360) % 360

# Bearing for each leg across an ordered list of (lat, lon) points
# e.g. [origin, waypoint_1, waypoint_2, ..., destination]
def route_bearings_deg(points):
    bearings = []
    for i in range(len(points) - 1):
        bearings.append(bearing_deg(points[i], points[i + 1]))
    return bearings

#-----------------------------------------------

# Time of Flight Functions

# time = distance / speed
# distance is in nautical miles and ground speed is in knots so the result is in hours
def time_of_flight_hours(distance_nm, ground_speed_kt):
    if ground_speed_kt <= 0:
        raise ValueError("Ground speed must be greater than 0")
    if distance_nm < 0:
        raise ValueError("Distance cannot be negative")
    return distance_nm / ground_speed_kt

# nav logs use minutes per leg
def time_of_flight_minutes(distance_nm, ground_speed_kt):
    return time_of_flight_hours(distance_nm, ground_speed_kt) * 60

# total time for a route, one distance and one ground speed per leg
# ground speed is per leg since wind/course changes between waypoints
def route_time_of_flight_hours(leg_distances_nm, leg_ground_speeds_kt):
    if len(leg_distances_nm) != len(leg_ground_speeds_kt):
        raise ValueError("Need one ground speed for each leg")
    total = 0
    for i in range(len(leg_distances_nm)):
        total += time_of_flight_hours(leg_distances_nm[i], leg_ground_speeds_kt[i])
    return total

#-----------------------------------------------

# Climb and Descent Functions

# time to climb = altitude to gain / rate of climb
# rate of climb drops as you get higher so use the average of the bottom and the top
# altitudes are density altitudes in feet and the result is in minutes
def time_to_climb_minutes(start_altitude_ft, cruise_altitude_ft):
    if cruise_altitude_ft <= start_altitude_ft:
        raise ValueError("Cruise altitude must be higher than the starting altitude")
    start_rate = calculate_rate_of_climb(start_altitude_ft)
    cruise_rate = calculate_rate_of_climb(cruise_altitude_ft)
    average_rate = (start_rate + cruise_rate) / 2
    return (cruise_altitude_ft - start_altitude_ft) / average_rate

# distance covered during the climb
# ground speed is in knots and time is in minutes so divide by 60 to get nautical miles
def distance_to_climb_nm(time_to_climb_min, ground_speed_kt):
    if ground_speed_kt <= 0:
        raise ValueError("Ground speed must be greater than 0")
    return ground_speed_kt * time_to_climb_min / 60

# how many nautical miles before the destination to start the descent
# 500 feet per minute is the normal descent rate
def top_of_descent_nm(cruise_altitude_ft, destination_altitude_ft, ground_speed_kt, descent_rate_fpm=500):
    if cruise_altitude_ft <= destination_altitude_ft:
        raise ValueError("Cruise altitude must be higher than the destination altitude")
    if ground_speed_kt <= 0:
        raise ValueError("Ground speed must be greater than 0")
    if descent_rate_fpm <= 0:
        raise ValueError("Descent rate must be greater than 0")
    time_to_descend_min = (cruise_altitude_ft - destination_altitude_ft) / descent_rate_fpm
    return ground_speed_kt * time_to_descend_min / 60

#-----------------------------------------------

def calculate_pressure_altitude(altimeter_setting, field_elevation_in_ft):
    """
    Calculate the pressure altitude.

    Parameters:
    altimeter_setting (float): The current altimeter setting in inches of mercury (inHg).
    field_elevation_in_ft (float): The elevation of the airfield in feet.

    Returns:
    float: The pressure altitude in feet.
    """
    if altimeter_setting < 28.00 or altimeter_setting > 31.00:
        raise ValueError("Altimeter setting out of range (28.00-31.00 inHg)")

    return field_elevation_in_ft + (29.92 - altimeter_setting) * 1000

def calculate_density_altitude(temperature_in_c, field_elevation_in_ft, altimeter_setting):
    """
    Calculate the density altitude.

    Parameters:
    temperature_in_c (float): The outside air temperature in degrees Celsius.
    field_elevation_in_ft (float): The elevation of the airfield in feet.
    altimeter_setting (float): The current altimeter setting in inches of mercury (inHg).
    
    Returns:
    float: The density altitude in feet.
    """ 

    sea_base_line = 15
    lapse_rate = 2

    pressure_altitude = calculate_pressure_altitude(altimeter_setting, field_elevation_in_ft)
    ISA_temperature = sea_base_line - (pressure_altitude / 1000) * lapse_rate
    
    return pressure_altitude + (120 * (temperature_in_c - ISA_temperature))

def calculate_rate_of_climb(density_altitude):
    """
    Calculate the rate of climb based on the density altitude from the piper cherokee chart.

    Parameters:
    density_altitude (float): The density altitude in feet.

    Returns:
    float: The rate of climb in feet per minute.
    """
    slope = 25
    y_intercept = 16500
    
    return (y_intercept-density_altitude)/slope

def calculate_true_air_speed(density_altitude, power_setting):
    """
    Calculate the true air speed based on the density altitude and power setting.

    Parameters:
    density_altitude (float): The density altitude in feet.
    power_setting (float): The power setting as a percentage.

    Returns:
    float: The calculated true air speed in knots.
    """
    if power_setting < 50 or power_setting > 75:
        raise Exception("Power setting out of range (50-75)")
    
    y_intercept = 45.653
    mph_per_density_altitude = 0.0008722
    mph_per_percent_power = 1.0430 

    return mph_to_knots(y_intercept + mph_per_density_altitude * density_altitude + mph_per_percent_power * power_setting)

def calculate_landing_distance(density_altitude):
    """
    Calculate the landing distance based on the density altitude and the type of landing.

    Parameters:
    density_altitude (float): The density altitude in feet.

    Returns:
    ground_roll (float): The calculated ground roll distance in feet.
    over_50_feet_obstacle (float): The calculated distance to clear a 50-feet obstacle in feet.
    """

    y_intercept_ground_roll = 37500
    slope_ground_roll = 70
    y_intercept_over_50_feet_obstacle = 43000
    slope_over_50_feet_obstacle = 40

    ground_roll = (density_altitude/slope_ground_roll) + (y_intercept_ground_roll/slope_ground_roll)
    over_50_feet_obstacle = (density_altitude/slope_over_50_feet_obstacle) + (y_intercept_over_50_feet_obstacle/slope_over_50_feet_obstacle)

    return ground_roll, over_50_feet_obstacle

def calculate_takeoff_distance(density_altitude):
    """
    Calculate the takeoff distance based on the density altitude and the type of takeoff.

    Parameters:
    density_altitude (float): The density altitude in feet.

    Returns:
    float or str: The calculated takeoff distance in feet, or an error message if both or neither options are selected.
    """
    slope_ground_run = 14
    y_intercept_ground_run = 11000
    slope_over_50_feet_obstacle = 6
    y_intercept_over_50_feet_obstacle = 10000

    ground_run = (density_altitude/slope_ground_run) + (y_intercept_ground_run/slope_ground_run)
    over_50_feet_obstacle =(density_altitude/slope_over_50_feet_obstacle) + (y_intercept_over_50_feet_obstacle/slope_over_50_feet_obstacle)

    return ground_run, over_50_feet_obstacle


""" Wind Triangle Functions
    (Match METAR/TAF data from weather.py)
    - wind_direction: direction the wind is blowing FROM, degrees true
    - true_airspeed and wind_speed: knots
"""

# Validate wind triangle inputs (shared by every public wind function)
def _validate_wind_inputs(true_airspeed, wind_speed):
    if true_airspeed <= 0:
        raise ValueError(f"True airspeed must be greater than 0 (got {true_airspeed} kt)")
    if wind_speed < 0:
        raise ValueError("Wind speed cannot be negative")
        raise ValueError(f"Wind speed cannot be negative (got {wind_speed} kt)")

def wind_angle_rad(true_course, wind_direction):
    return math.radians(wind_direction - true_course)

# Wind Correction Angle (WCA) Calculation:
## formula: WCA = arcsin((wind_speed * sin(wind_angle)) / true_airspeed)
# Positive = wind from the right, Negative = wind from the left
def wind_correction_angle(true_course, true_airspeed, wind_direction, wind_speed):
    _validate_wind_inputs(true_airspeed, wind_speed)
    wind_angle = wind_angle_rad(true_course, wind_direction)
                                 
    crosswind = wind_speed * math.sin(wind_angle)
    
    if abs(crosswind) > true_airspeed:
        raise ValueError(
            f"Crosswind component ({abs(crosswind):.1f} kt) exceeds "
            f"true airspeed ({true_airspeed:.1f} kt), course cannot be held"
        )
    
    return math.degrees(math.asin(crosswind / true_airspeed))
    
    # True Heading Calculation (true north): 
def true_heading(true_course, true_airspeed, wind_direction, wind_speed):
    wca = wind_correction_angle(true_course, true_airspeed, wind_direction, wind_speed)
    return (true_course + wca) % 360
    
    # Ground Speed Calculation (knots, along true course):
def ground_speed(true_course, true_airspeed, wind_direction, wind_speed):
    wca = wind_correction_angle(true_course, true_airspeed, wind_direction, wind_speed)
    
    wind_angle = wind_angle_rad(true_course, wind_direction)
    
    speed = true_airspeed * math.cos(math.radians(wca)) - wind_speed * math.cos(wind_angle)
    
    # Headwind is at least as strong as the airspeed, no progress along course
    if speed <= 0:
        raise ValueError("Headwind is at least as strong as the airspeed, no progress along course")
    return speed
    

""" Magnetic Variation and Compass Deviation Functions
    TC --(WCA)--> TH --(variation)--> MH --(deviation)--> CH
    - variation: degrees, East positive / West negative (World Magnetic Model convention)
      "East is least, West is best": MH = TH - variation
    - deviation_card: {magnetic_heading: correction} read off the aircraft's compass card,
      correction = "steer" - "for", so CH = MH + correction
"""

# Real compass cards rarely exceed a few degrees, anything larger is likely bad data
MAX_DEVIATION_DEG = 15

# Validate magnetic variation (shared by every public variation function)
def _validate_variation(variation):
    if not -180 < variation <= 180:
        raise ValueError(f"Magnetic variation must be in (-180, 180] degrees (got {variation})")

# Validate a deviation card before interpolating it
def _validate_deviation_card(deviation_card):
    if not deviation_card:
        raise ValueError("Deviation card cannot be empty")
    for heading, correction in deviation_card.items():
        if not 0 <= heading < 360:
            raise ValueError(f"Deviation card heading must be in [0, 360) (got {heading})")
        if abs(correction) > MAX_DEVIATION_DEG:
            raise ValueError(
                f"Deviation correction ({correction} deg at {heading}) exceeds "
                f"{MAX_DEVIATION_DEG} deg, check the compass card"
            )

# World Magnetic Model, coefficients ship with pygeomag (loaded once, no network calls)
_GEO_MAG = GeoMag()
FEET_TO_KM = 0.0003048

# Magnetic Variation Calculation (World Magnetic Model):
# Variation at a (lat, lon) point on a given date, East positive / West negative
# Raises ValueError for dates outside the bundled model's 5-year lifespan
def magnetic_variation(point, on_date=None, altitude_ft=0):
    lat, lon = point
    on_date = on_date or date.today()
    decimal_year = on_date.year + (on_date.timetuple().tm_yday - 1) / 365.25
    return _GEO_MAG.calculate(glat=lat, glon=lon, alt=altitude_ft * FEET_TO_KM, time=decimal_year).d

# Magnetic Course Calculation (course line converted to magnetic north):
def magnetic_course(true_course, variation):
    _validate_variation(variation)
    return (true_course - variation) % 360

# Magnetic Heading Calculation (wind corrected heading converted to magnetic north):
def magnetic_heading(true_course, true_airspeed, wind_direction, wind_speed, variation):
    heading = true_heading(true_course, true_airspeed, wind_direction, wind_speed)
    return magnetic_course(heading, variation)

# Compass Deviation Calculation:
# Linearly interpolates the card between its two nearest headings, wrapping past 360
def compass_deviation(magnetic_heading_deg, deviation_card):
    _validate_deviation_card(deviation_card)
    points = sorted(deviation_card.items())
    # Repeat the first entry one full turn later so headings past the last entry wrap to it
    # (this also makes a single entry card apply the same correction on every heading)
    points.append((points[0][0] + 360, points[0][1]))

    heading = magnetic_heading_deg % 360
    if heading < points[0][0]:
        heading += 360

    for (h1, d1), (h2, d2) in zip(points, points[1:]):
        if h1 <= heading <= h2:
            return d1 + (d2 - d1) * (heading - h1) / (h2 - h1)

# Compass Heading Calculation (heading to steer by the aircraft's magnetic compass):
def compass_heading(true_course, true_airspeed, wind_direction, wind_speed, variation, deviation_card):
    heading = magnetic_heading(true_course, true_airspeed, wind_direction, wind_speed, variation)
    return (heading + compass_deviation(heading, deviation_card)) % 360

def total_air_time(power_setting, usable_fuel_gallons):
    """Calculate total air time in minutes based on power setting and usable fuel.
    
    Parameters:
        power_setting (int): Power setting as a percentage (50-75).
        usable_fuel_gallons (float): Usable fuel in gallons (non negative).

    Returns:
        float: Total air time in minutes.
    """

    if power_setting < 50 or power_setting > 75:
        raise Exception("Power setting out of range (50-75)")

    if usable_fuel_gallons <= 0:
        raise Exception("Usable fuel must be greater than zero")
    
    gph_by_setting = {
    50: 5.6,
    55: 6.2,
    60: 6.7,
    65: 7.3,
    70: 7.9,
    75: 8.4,
    }

    gph = gph_by_setting[power_setting]
    return 60 * (usable_fuel_gallons / gph)

def EngineRPMCalculation(power_setting, density_altitude):
    """
    Calculate engine RPM based on power setting and density altitude.
    
    Parameters:
        power_setting (int): Power setting as a percentage (50-75).
        density_altitude (float): Density altitude in feet.

    Returns:
        float: Engine RPM.
    """

    if power_setting < 50 or power_setting > 75:
            raise Exception("Power setting out of range (50-75)")

    slope_by_setting = {
    50: 60,
    55: 50,
    60: 40,
    65: 40,
    70: 40,
    75: 33.33,
    }

    x_intercept_by_setting = {
    50: 2070,
    55: 2130,
    60: 2190,
    65: 2250,
    70: 2310,
    75: 2380,
    }

    slope = slope_by_setting[power_setting]
    x_intercept = x_intercept_by_setting[power_setting]
    return x_intercept + (density_altitude/slope)
