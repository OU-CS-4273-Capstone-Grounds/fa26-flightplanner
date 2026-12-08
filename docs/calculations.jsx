import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { ApiError, calculate, getAirport, getMetar } from "./api.js";
import Sidebar from "./Sidebar.jsx";
import "./styles.css";
import "./calculations.css";

// The home page (src.jsx) saves the flight to localStorage under "fa26-flight":
// { origin, destination, altitude, powerSetting, usableFuel } plus, from the map
// page, waypoints: [{ name, lat, lon, ... }] between origin and destination.
function readSavedFlight() {
  try {
    const flight = JSON.parse(localStorage.getItem("fa26-flight") || "{}");
    return flight && typeof flight === "object" ? flight : {};
  } catch {
    return {};
  }
}

const HPA_TO_INHG = 0.02953;
const STANDARD_ALTIMETER_INHG = 29.92;
const LAPSE_RATE_C_PER_1000_FT = 2;

// The standard-atmosphere temperature at an altitude (15 °C at sea level, -2 °C per 1,000 ft).
const standardTemperatureC = (altitudeFt) => 15 - (altitudeFt / 1000) * LAPSE_RATE_C_PER_1000_FT;
// Density altitude where the Cherokee climb chart reaches 0 ft/min.
const CLIMB_CEILING_DA_FT = 16500;
// The app does not collect the aircraft's compass deviation card, so deviation is taken as 0°.
const NO_DEVIATION_CARD = [{ magnetic_heading_deg: 0, correction_deg: 0 }];

const round = (value, digits = 0) => Number(value.toFixed(digits));

// A METAR, or null when the airport has no weather station or the service is down.
async function metarOrNull(icao) {
  try {
    return await getMetar(icao);
  } catch {
    return null;
  }
}

// Altimeter setting and temperature at an airport: from its METAR when there is one,
// otherwise the standard atmosphere at the field elevation.
function surfaceConditions(airport, metar) {
  const altimeter = typeof metar?.altimeter_hpa === "number" ? round(metar.altimeter_hpa * HPA_TO_INHG, 2) : null;
  const temperature = typeof metar?.temp_c === "number" ? metar.temp_c : null;
  // The API only accepts altimeter settings from 28.00 to 31.00 inHg.
  if (altimeter !== null && altimeter >= 28 && altimeter <= 31 && temperature !== null) {
    return { altimeterInHg: altimeter, temperatureC: temperature, fromMetar: true };
  }
  return {
    altimeterInHg: STANDARD_ALTIMETER_INHG,
    temperatureC: round(standardTemperatureC(airport.elevation_ft), 1),
    fromMetar: false,
  };
}

// Surface wind from a METAR, or null when calm, variable or missing.
function surfaceWind(metar) {
  const direction = metar?.wind_dir_deg;
  const speed = metar?.wind_speed_kt;
  if (typeof direction !== "number" || typeof speed !== "number") return null;
  return { directionDeg: direction % 360, speedKt: speed };
}

const densityAltitude = (elevationFt, conditions) =>
  calculate("density-altitude", {
    field_elevation_ft: elevationFt,
    altimeter_inhg: conditions.altimeterInHg,
    temperature_c: conditions.temperatureC,
  }).then((r) => r.density_altitude_ft);

async function planFlight(flight) {
  const [origin, destination] = await Promise.all([getAirport(flight.origin), getAirport(flight.destination)]);
  const [originMetar, destinationMetar] = await Promise.all([metarOrNull(origin.icao), metarOrNull(destination.icao)]);

  const originConditions = surfaceConditions(origin, originMetar);
  const destinationConditions = surfaceConditions(destination, destinationMetar);
  // Cruise temperature is estimated from the departure temperature with the standard lapse rate.
  const cruiseConditions = {
    altimeterInHg: originConditions.altimeterInHg,
    temperatureC: round(
      originConditions.temperatureC - ((flight.altitude - origin.elevation_ft) / 1000) * LAPSE_RATE_C_PER_1000_FT,
      1,
    ),
  };

  const waypoints = Array.isArray(flight.waypoints)
    ? flight.waypoints.filter((p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lon))
    : [];
  const points = [
    { latitude: origin.latitude, longitude: origin.longitude },
    ...waypoints.map((p) => ({ latitude: p.lat, longitude: p.lon })),
    { latitude: destination.latitude, longitude: destination.longitude },
  ];
  const legNames = [origin.icao, ...waypoints.map((p, i) => p.name || `WP${i + 1}`), destination.icao];

  const [route, pressureAltitude, originDA, destinationDA, cruiseDA] = await Promise.all([
    calculate("route", { points }),
    calculate("pressure-altitude", {
      field_elevation_ft: origin.elevation_ft,
      altimeter_inhg: originConditions.altimeterInHg,
    }).then((r) => r.pressure_altitude_ft),
    densityAltitude(origin.elevation_ft, originConditions),
    densityAltitude(destination.elevation_ft, destinationConditions),
    densityAltitude(flight.altitude, cruiseConditions),
  ]);

  const [rateOfClimb, takeoff, landing, tas, rpm, endurance] = await Promise.all([
    calculate("rate-of-climb", { density_altitude_ft: originDA }),
    calculate("takeoff-distance", { density_altitude_ft: originDA }),
    calculate("landing-distance", { density_altitude_ft: destinationDA }),
    calculate("true-airspeed", { density_altitude_ft: cruiseDA, power_percent: flight.powerSetting }),
    // The RPM chart starts at sea level, so a negative density altitude reads as 0 ft.
    calculate("engine-rpm", { power_setting: flight.powerSetting, density_altitude: Math.max(0, cruiseDA) }),
    calculate("total-air-time", { power_setting: flight.powerSetting, usable_fuel_gallons: flight.usableFuel }),
  ]);

  // Wind-correct each leg with the departure surface wind (calm when there is none), then
  // convert true heading to magnetic and compass heading (TC -> TH -> MH -> CH) using the
  // magnetic variation at the start of the leg.
  const wind = surfaceWind(originMetar);
  const windInput = {
    wind_direction_deg: wind ? wind.directionDeg : 0,
    wind_speed_kt: wind ? wind.speedKt : 0,
  };
  const trueAirspeed = tas.true_airspeed_kt;
  const legs = await Promise.all(
    route.legs.map(async (leg, i) => {
      const trueCourse = leg.true_course_deg % 360;
      const start = points[i];
      const { variation_deg: variation } = await calculate("magnetic-variation", {
        latitude: start.latitude,
        longitude: start.longitude,
      });
      const [triangle, headings] = await Promise.all([
        calculate("wind-triangle", { true_course_deg: trueCourse, true_airspeed_kt: trueAirspeed, ...windInput }),
        calculate("compass-heading", {
          true_course_deg: trueCourse,
          true_airspeed_kt: trueAirspeed,
          ...windInput,
          variation_deg: variation,
          deviation_card: NO_DEVIATION_CARD,
        }),
      ]);
      return {
        from: legNames[i],
        to: legNames[i + 1],
        ...leg,
        variationDeg: variation,
        magneticCourseDeg: trueCourse - variation,
        trueHeadingDeg: headings.true_heading_deg,
        magneticHeadingDeg: headings.magnetic_heading_deg,
        compassHeadingDeg: headings.compass_heading_deg,
        groundSpeedKt: triangle.ground_speed_kt,
      };
    }),
  );

  const firstLeg = legs[0];
  const lastLeg = legs[legs.length - 1];
  const [timeOfFlight, climb, descent] = await Promise.all([
    calculate("time-of-flight", {
      legs: legs.map((leg) => ({ distance_nm: leg.distance_nm, ground_speed_kt: leg.groundSpeedKt })),
    }),
    // The climb is flown on the first leg; there is none when cruise is no higher (in density
    // altitude) than the departure field, and the chart's climb rate reaches 0 at 16,500 ft.
    cruiseDA > originDA && cruiseDA < CLIMB_CEILING_DA_FT
      ? calculate("climb", {
          start_density_altitude_ft: originDA,
          cruise_density_altitude_ft: cruiseDA,
          ground_speed_kt: firstLeg.groundSpeedKt,
        })
      : null,
    // The descent is flown on the last leg at the standard 500 ft/min.
    flight.altitude > destination.elevation_ft
      ? calculate("top-of-descent", {
          cruise_altitude_ft: flight.altitude,
          destination_altitude_ft: destination.elevation_ft,
          ground_speed_kt: lastLeg.groundSpeedKt,
        })
      : null,
  ]);

  return {
    origin,
    destination,
    originConditions,
    destinationConditions,
    cruiseConditions,
    wind,
    legs,
    totalDistanceNm: route.total_distance_nm,
    pressureAltitudeFt: pressureAltitude,
    originDensityAltitudeFt: originDA,
    destinationDensityAltitudeFt: destinationDA,
    cruiseDensityAltitudeFt: cruiseDA,
    rateOfClimbFpm: rateOfClimb.rate_of_climb_fpm,
    climb: climb && { timeMin: climb.time_to_climb_min, distanceNm: climb.distance_to_climb_nm },
    climbBlocked: !climb && cruiseDA >= CLIMB_CEILING_DA_FT,
    topOfDescentNm: descent?.top_of_descent_nm ?? null,
    takeoff,
    landing,
    trueAirspeedKt: trueAirspeed,
    engineRpm: rpm.rpm,
    enduranceMin: endurance.total_air_time_minutes,
    timeEnRouteMin: timeOfFlight.total_minutes,
    legMinutes: timeOfFlight.leg_minutes,
  };
}

// Which saved inputs are missing or unusable, as messages for the user.
function checkFlight(flight) {
  const problems = [];
  const icao = /^[A-Z0-9]{4}$/;
  if (!icao.test(flight.origin || "")) problems.push("an origin airport");
  if (!icao.test(flight.destination || "")) problems.push("a destination airport");
  if (!Number.isFinite(flight.altitude) || flight.altitude < 0) problems.push("a cruise altitude");
  if (![50, 55, 60, 65, 70, 75].includes(flight.powerSetting)) problems.push("a power setting (50–75%)");
  if (!Number.isFinite(flight.usableFuel) || flight.usableFuel <= 0) problems.push("usable fuel greater than 0");
  return problems;
}

// ["a", "b", "c"] → "a, b and c"
const listInWords = (items) =>
  items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : items[0];

const fmt = (value, digits = 0) =>
  value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const deg = (value) => `${fmt(((value % 360) + 360) % 360).padStart(3, "0")}°`;
const duration = (minutes) => {
  const total = Math.round(minutes);
  return `${Math.floor(total / 60)} h ${String(total % 60).padStart(2, "0")} min`;
};

// A titled card of label/value rows, styled like the map page's panels.
function ResultCard({ title, icon, items, className = "" }) {
  return (
    <section className={`calc-card ${className}`}>
      <h2 className="calc-card-title">
        <span className="calc-card-icon" aria-hidden="true">{icon}</span>
        {title}
      </h2>
      <dl className="calc-rows">
        {items.map(([label, value]) => (
          <div className="calc-row" key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// The headline numbers, shown as tiles above the cards.
function SummaryTiles({ tiles }) {
  return (
    <div className="calc-summary">
      {tiles.map(({ label, value, tone }) => (
        <div className={`calc-tile${tone ? ` calc-tile-${tone}` : ""}`} key={label}>
          <span className="calc-tile-label">{label}</span>
          <strong className="calc-tile-value">{value}</strong>
        </div>
      ))}
    </div>
  );
}

function conditionsNote(label, airport, conditions) {
  return conditions.fromMetar
    ? `${label} (${airport.icao}): current METAR, ${conditions.temperatureC}°C, ${conditions.altimeterInHg.toFixed(2)} inHg.`
    : `${label} (${airport.icao}): no current METAR, so the standard atmosphere is used (${conditions.temperatureC}°C, 29.92 inHg).`;
}

// Magnetic variation as pilots write it: 3.5° E or 4.0° W.
const variationText = (value) => `${fmt(Math.abs(value), 1)}° ${value >= 0 ? "E" : "W"}`;

function LegTable({ legs, legMinutes }) {
  return (
    <section className="calc-card calc-card-wide">
      <h2 className="calc-card-title">
        <span className="calc-card-icon" aria-hidden="true">📍</span>
        Legs
      </h2>
      <div className="leg-table-wrap">
        <table className="leg-table">
          <thead>
            <tr>
              <th scope="col">Leg</th>
              <th scope="col">Distance</th>
              <th scope="col">True Course</th>
              <th scope="col">Variation</th>
              <th scope="col">Mag. Course</th>
              <th scope="col">True Hdg</th>
              <th scope="col">Mag. Hdg</th>
              <th scope="col">Compass Hdg</th>
              <th scope="col">Ground Speed</th>
              <th scope="col">Time</th>
            </tr>
          </thead>
          <tbody>
            {legs.map((leg, i) => (
              <tr key={`${leg.from}-${leg.to}-${i}`}>
                <th scope="row">{leg.from} → {leg.to}</th>
                <td>{fmt(leg.distance_nm, 1)} NM</td>
                <td>{deg(leg.true_course_deg)}</td>
                <td>{variationText(leg.variationDeg)}</td>
                <td>{deg(leg.magneticCourseDeg)}</td>
                <td>{deg(leg.trueHeadingDeg)}</td>
                <td>{deg(leg.magneticHeadingDeg)}</td>
                <td>{deg(leg.compassHeadingDeg)}</td>
                <td>{fmt(leg.groundSpeedKt)} kt</td>
                <td>{fmt(legMinutes[i])} min</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function climbItems(plan) {
  const items = [[`Rate of Climb (${plan.origin.icao})`, `${fmt(plan.rateOfClimbFpm)} ft/min`]];
  if (plan.climb) {
    items.push(
      ["Time to Climb", `${fmt(plan.climb.timeMin)} min`],
      ["Top of Climb", `${fmt(plan.climb.distanceNm, 1)} NM after ${plan.origin.icao}`],
    );
  } else {
    items.push([
      "Climb",
      plan.climbBlocked ? "Above this aircraft's climb limit" : "None: cruise is not above the field",
    ]);
  }
  items.push([
    "Top of Descent",
    plan.topOfDescentNm === null
      ? `None: cruise is not above ${plan.destination.icao}`
      : `${fmt(plan.topOfDescentNm, 1)} NM before ${plan.destination.icao}`,
  ]);
  return items;
}

function Results({ plan }) {
  const fuelMarginMin = plan.enduranceMin - plan.timeEnRouteMin;
  const multiLeg = plan.legs.length > 1;
  const leg = plan.legs[0];
  return (
    <>
      <SummaryTiles
        tiles={[
          { label: "DISTANCE", value: `${fmt(plan.totalDistanceNm, 1)} NM` },
          { label: "TIME EN ROUTE", value: duration(plan.timeEnRouteMin) },
          { label: "TRUE AIRSPEED", value: `${fmt(plan.trueAirspeedKt)} kt` },
          {
            label: "ENDURANCE MARGIN",
            value: fuelMarginMin >= 0 ? duration(fuelMarginMin) : `−${duration(-fuelMarginMin)}`,
            tone: fuelMarginMin >= 0 ? "ok" : "warn",
          },
        ]}
      />
      <div className="calc-grid">
        <ResultCard
          title="Route"
          icon="🧭"
          items={[
            ["Route", plan.legs.map((l) => l.from).concat(plan.destination.icao).join(" → ")],
            ["Distance", `${fmt(plan.totalDistanceNm, 1)} NM`],
            ...(multiLeg ? [["Legs", `${plan.legs.length}, listed below`]] : [["True Course", deg(leg.true_course_deg)]]),
          ]}
        />
        <ResultCard
          title="Navigation"
          icon="🛩️"
          items={
            multiLeg
              ? [
                  [`Magnetic Variation (${plan.origin.icao})`, variationText(leg.variationDeg)],
                  ["Headings", "Per leg, listed below"],
                ]
              : [
                  ["Magnetic Variation", variationText(leg.variationDeg)],
                  ["Magnetic Course", deg(leg.magneticCourseDeg)],
                  ["True Heading", deg(leg.trueHeadingDeg)],
                  ["Magnetic Heading", deg(leg.magneticHeadingDeg)],
                  ["Compass Heading", deg(leg.compassHeadingDeg)],
                ]
          }
        />
        <ResultCard
          title="Cruise & Fuel"
          icon="⛽"
          items={[
            ["True Airspeed", `${fmt(plan.trueAirspeedKt)} kt`],
            ...(multiLeg ? [] : [["Ground Speed", `${fmt(leg.groundSpeedKt)} kt`]]),
            ["Time En Route", duration(plan.timeEnRouteMin)],
            ["Engine RPM", fmt(plan.engineRpm)],
            ["Fuel Endurance", duration(plan.enduranceMin)],
            ["Endurance Margin", fuelMarginMin >= 0 ? duration(fuelMarginMin) : `Short by ${duration(-fuelMarginMin)}`],
          ]}
        />
        <ResultCard title="Climb & Descent" icon="📈" items={climbItems(plan)} />
        <ResultCard
          title="Altitude"
          icon="🌡️"
          items={[
            [`Pressure Altitude (${plan.origin.icao})`, `${fmt(plan.pressureAltitudeFt)} ft`],
            [`Density Altitude (${plan.origin.icao})`, `${fmt(plan.originDensityAltitudeFt)} ft`],
            ["Density Altitude (cruise)", `${fmt(plan.cruiseDensityAltitudeFt)} ft`],
            [`Density Altitude (${plan.destination.icao})`, `${fmt(plan.destinationDensityAltitudeFt)} ft`],
          ]}
        />
        <ResultCard
          title="Takeoff & Landing"
          icon="🛬"
          items={[
            [`Takeoff Ground Run (${plan.origin.icao})`, `${fmt(plan.takeoff.ground_run_ft)} ft`],
            ["Takeoff over 50 ft Obstacle", `${fmt(plan.takeoff.over_50_ft_obstacle_ft)} ft`],
            [`Landing Ground Roll (${plan.destination.icao})`, `${fmt(plan.landing.ground_roll_ft)} ft`],
            ["Landing over 50 ft Obstacle", `${fmt(plan.landing.over_50_ft_obstacle_ft)} ft`],
          ]}
        />
        {multiLeg && <LegTable legs={plan.legs} legMinutes={plan.legMinutes} />}
      </div>
      <section className="calc-notes" aria-label="How these numbers were found">
        <h2 className="calc-card-title">Inputs used</h2>
        <ul>
          <li>{conditionsNote("Departure", plan.origin, plan.originConditions)}</li>
          <li>{conditionsNote("Arrival", plan.destination, plan.destinationConditions)}</li>
          <li>
            Cruise temperature is estimated at {plan.cruiseConditions.temperatureC}°C from the departure temperature
            and the standard lapse rate (2°C per 1,000 ft).
          </li>
          <li>
            {plan.wind
              ? `Ground speed and heading use the departure surface wind (${deg(plan.wind.directionDeg)} at ${plan.wind.speedKt} kt); winds aloft are not included.`
              : "No steady surface wind was reported at departure, so ground speed equals true airspeed."}
          </li>
          <li>
            Magnetic variation comes from the World Magnetic Model at the start of each leg. No compass deviation
            card has been entered, so deviation is taken as 0° and compass heading equals magnetic heading.
          </li>
          <li>
            Time to climb uses the average climb rate between the departure and cruise density altitudes; top of
            descent assumes a 500 ft/min descent.
          </li>
          <li>Performance figures come from the Piper Cherokee charts.</li>
        </ul>
      </section>
    </>
  );
}

function CalculationsPage() {
  const [flight] = useState(readSavedFlight);
  const problems = checkFlight(flight);
  const [result, setResult] = useState({ state: problems.length ? "missing" : "loading" });

  useEffect(() => {
    if (problems.length) return;
    let cancelled = false;
    planFlight(flight)
      .then((plan) => { if (!cancelled) setResult({ state: "ok", plan }); })
      .catch((error) => {
        if (cancelled) return;
        const message = error instanceof ApiError ? error.message : "Something went wrong while calculating.";
        setResult({ state: "error", message });
      });
    return () => { cancelled = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  let body = null;
  if (result.state === "missing") {
    body = (
      <p className="calc-notice" role="alert">
        Enter {listInWords(problems)} on the <a href="index.html">home page</a> to calculate this flight.
      </p>
    );
  } else if (result.state === "error") {
    body = (
      <p className="calc-notice calc-notice-error" role="alert">
        Could not calculate this flight: {result.message} <a href="index.html">Check the flight details</a> and try again.
      </p>
    );
  } else if (result.state === "ok") {
    body = <Results plan={result.plan} />;
  }

  return (
    <div className="app-shell">
      <Sidebar active="calculations.html" />
      <main className="calc-page">
        <header className="calc-header">
          <div>
            <p className="form-eyebrow">FLIGHT CALCULATIONS</p>
            <h1 className="calc-title">
              {flight.origin || "----"} <span aria-hidden="true">→</span>
              <span className="visually-hidden"> to </span> {flight.destination || "----"}
            </h1>
            {!problems.length && (
              <p className="calc-subtitle">
                Cruise {fmt(flight.altitude)} ft · {flight.powerSetting}% power · {fmt(flight.usableFuel, 1)} gal usable
              </p>
            )}
          </div>
          <div className="calc-header-actions">
            {result.state === "loading" && <p className="calc-status" role="status">Calculating…</p>}
            <a className="calc-edit" href="index.html">Edit flight</a>
          </div>
        </header>
        <div aria-live="polite">{body}</div>
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<CalculationsPage />);
