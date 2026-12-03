import React, { useEffect, useState } from "react";
import { MAX_NAME_LENGTH, validateWaypointInput } from "./route.js";

const EMPTY = { name: "", lat: "", lon: "" };
const KINDS = [
  { value: "waypoint", label: "Waypoint" },
  { value: "checkpoint", label: "Checkpoint" },
];

// Add a waypoint or checkpoint by typing its coordinates in decimal degrees, and
// choose which leg of the route it goes into (splitting that leg in two).
//
// legs:       [{ index, label }] from routeLegs()
// nameFor:    kind -> default name shown as the placeholder (e.g. "WP2", "CP1")
// onAdd:      ({ name, lat, lon }, kind, legIndex) -> void
// prefill:    optional { key, source, name, lat, lon } (strings) to fill the fields,
//             e.g. from a map click or a clicked airport; a new key fills them again.
//             May also set the type (kind) and leg (legIndex).
export default function WaypointForm({ legs, nameFor, onAdd, prefill }) {
  const [fields, setFields] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [kind, setKind] = useState("waypoint");
  // null means "the last leg", so new points go just before the destination.
  const [chosenLeg, setChosenLeg] = useState(null);

  useEffect(() => {
    if (!prefill) return;
    setFields({ name: prefill.name, lat: prefill.lat, lon: prefill.lon });
    setErrors({});
    if (prefill.kind) setKind(prefill.kind);
    if (prefill.legIndex != null) setChosenLeg(prefill.legIndex);
  }, [prefill]);

  const lastLeg = legs.length - 1;
  const legIndex = chosenLeg == null || chosenLeg > lastLeg ? lastLeg : chosenLeg;

  function update(field, value) {
    setFields((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function submit(event) {
    event.preventDefault();
    const result = validateWaypointInput(fields);
    setErrors(result.errors);
    if (!result.values) return;
    onAdd(result.values, kind, legIndex);
    setFields(EMPTY);
    // The new point splits the leg; keep working on its second half so several
    // checkpoints can be added along one leg in order.
    if (chosenLeg != null) setChosenLeg(legIndex + 1);
  }

  return (
    <form className="waypoint-form" onSubmit={submit} noValidate>
      <h2 className="panel-title">Add point</h2>
      {prefill && fields.lat === prefill.lat && fields.lon === prefill.lon && (
        <p className="panel-hint panel-hint-filled" role="status">
          Filled from {prefill.source}. Check the type and leg, then add it.
        </p>
      )}

      <fieldset className="kind-toggle">
        <legend className="panel-label">Type</legend>
        {KINDS.map((option) => (
          <label key={option.value} className={`kind-option${kind === option.value ? " kind-option-selected" : ""}`}>
            <input
              type="radio"
              name="point-kind"
              value={option.value}
              checked={kind === option.value}
              onChange={() => setKind(option.value)}
            />
            <span className={`route-row-dot route-row-dot-${option.value}`} aria-hidden="true" />
            {option.label}
          </label>
        ))}
      </fieldset>

      <label className="panel-field">
        <span className="panel-label">Insert into</span>
        <select
          className="panel-input"
          value={legIndex}
          onChange={(event) => setChosenLeg(Number(event.target.value))}
        >
          {legs.map((leg) => (
            <option key={leg.index} value={leg.index}>{leg.label}</option>
          ))}
        </select>
      </label>

      <Field label="Name (optional)" error={errors.name}>
        <input
          className="panel-input"
          value={fields.name}
          onChange={(event) => update("name", event.target.value)}
          maxLength={MAX_NAME_LENGTH}
          placeholder={`e.g. ${nameFor(kind)}`}
          autoComplete="off"
        />
      </Field>
      <div className="waypoint-form-coords">
        <Field label="Latitude" error={errors.lat}>
          <input
            className="panel-input"
            value={fields.lat}
            onChange={(event) => update("lat", event.target.value)}
            inputMode="decimal"
            placeholder="e.g. 34.1234"
            autoComplete="off"
          />
        </Field>
        <Field label="Longitude" error={errors.lon}>
          <input
            className="panel-input"
            value={fields.lon}
            onChange={(event) => update("lon", event.target.value)}
            inputMode="decimal"
            placeholder="e.g. -97.1234"
            autoComplete="off"
          />
        </Field>
      </div>
      <p className="panel-hint">
        Decimal degrees. South latitudes and west longitudes are negative.
        Tip: click the map to fill these in.
      </p>
      <button className="panel-button" type="submit">
        Add {kind === "checkpoint" ? "checkpoint" : "waypoint"}
      </button>
    </form>
  );
}

function Field({ label, error, children }) {
  const child = React.cloneElement(children, { "aria-invalid": error ? true : undefined });
  return (
    <label className="panel-field">
      <span className="panel-label">{label}</span>
      {child}
      {error && <span className="panel-error" role="alert">{error}</span>}
    </label>
  );
}
