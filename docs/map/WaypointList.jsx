import React, { useEffect, useRef, useState } from "react";
import { formatCoordinates } from "./route.js";

// Pixels the pointer must move before a press becomes a drag.
const DRAG_THRESHOLD = 4;

// The flight plan in order: origin, waypoints and checkpoints, destination.
// Waypoints and checkpoints can be dragged into a new order (or moved with
// Alt+Up / Alt+Down when focused) and removed with ✕. Origin and destination stay put.
//
// origin / destination: { code, point } where point may be missing while loading
//                       or if the airport is unknown
// onReorder:            (fromIndex, toIndex) -> void
// onRemove:             (id) -> void
export default function WaypointList({ origin, destination, waypoints, onReorder, onRemove }) {
  const rows = useRef(new Map()); // point id -> <li>
  const [drag, setDrag] = useState(null);
  const [focusId, setFocusId] = useState(null);

  // Keep keyboard focus on a row after moving it with the keyboard.
  useEffect(() => {
    if (focusId) rows.current.get(focusId)?.focus();
  }, [focusId, waypoints]);

  function onPointerDown(event, index) {
    // Primary button only, and never start a drag from the remove button.
    if (event.button !== 0 || event.target.closest("button")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({
      from: index,
      to: index,
      startY: event.clientY,
      offset: 0,
      moved: false,
      // Row positions at the start; used to work out where the row would land.
      rects: waypoints.map((point) => rows.current.get(point.id).getBoundingClientRect()),
    });
  }

  function onPointerMove(event) {
    if (!drag) return;
    const offset = event.clientY - drag.startY;
    if (!drag.moved && Math.abs(offset) < DRAG_THRESHOLD) return;

    // The dragged row lands after every other row whose middle is above its own middle.
    const dragged = drag.rects[drag.from];
    const middle = dragged.top + dragged.height / 2 + offset;
    const to = drag.rects.filter((rect, i) => i !== drag.from && rect.top + rect.height / 2 < middle).length;
    setDrag({ ...drag, offset, to, moved: true });
  }

  function onPointerUp() {
    if (drag?.moved && drag.to !== drag.from) onReorder(drag.from, drag.to);
    setDrag(null);
  }

  function onKeyDown(event, index, id) {
    if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
    event.preventDefault();
    const to = index + (event.key === "ArrowUp" ? -1 : 1);
    if (to < 0 || to >= waypoints.length) return;
    onReorder(index, to);
    setFocusId(id);
  }

  // How far each row is shifted while another row is dragged past it.
  function rowTransform(index) {
    if (!drag?.moved) return undefined;
    if (index === drag.from) return `translateY(${drag.offset}px)`;
    const gap = drag.rects[drag.from].height;
    if (drag.from < drag.to && index > drag.from && index <= drag.to) return `translateY(${-gap}px)`;
    if (drag.from > drag.to && index >= drag.to && index < drag.from) return `translateY(${gap}px)`;
    return undefined;
  }

  return (
    <section className="route-list" aria-labelledby="route-list-title">
      <h2 id="route-list-title" className="panel-title">Route</h2>
      {waypoints.length > 1 && (
        <p id="route-list-hint" className="panel-hint route-list-hint">
          Drag points to reorder them, or focus one and press Alt+↑ / Alt+↓.
        </p>
      )}
      <ol className={`route-list-items${drag?.moved ? " route-list-dragging" : ""}`}>
        <AirportRow label="Origin" airport={origin} />
        {waypoints.map((point, index) => {
          const isDragged = drag?.moved && drag.from === index;
          return (
            <li
              key={point.id}
              ref={(element) => {
                if (element) rows.current.set(point.id, element);
                else rows.current.delete(point.id);
              }}
              className={`route-row route-row-${point.kind} route-row-draggable${isDragged ? " route-row-dragged" : ""}`}
              style={{ transform: rowTransform(index) }}
              tabIndex={0}
              aria-label={`${point.name}, ${point.kind}, ${index + 1} of ${waypoints.length}`}
              aria-describedby={waypoints.length > 1 ? "route-list-hint" : undefined}
              onPointerDown={(event) => onPointerDown(event, index)}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => setDrag(null)}
              onKeyDown={(event) => onKeyDown(event, index, point.id)}
              onBlur={() => setFocusId(null)}
            >
              <span className={`route-row-dot route-row-dot-${point.kind}`} aria-hidden="true" />
              <span className="route-row-text">
                <strong>
                  {point.name}
                  {point.kind === "checkpoint" && <> <span className="route-row-role">Checkpoint</span></>}
                </strong>
                <small>{formatCoordinates(point)}</small>
              </span>
              <span className="route-row-grip" aria-hidden="true">⠿</span>
              <button
                type="button"
                className="icon-button icon-button-danger"
                onClick={() => onRemove(point.id)}
                aria-label={`Remove ${point.name}`}
                title="Remove"
              >✕</button>
            </li>
          );
        })}
        {waypoints.length === 0 && (
          <li className="route-row route-row-empty">No waypoints or checkpoints yet. Add one above.</li>
        )}
        <AirportRow label="Destination" airport={destination} />
      </ol>
    </section>
  );
}

function AirportRow({ label, airport }) {
  return (
    <li className="route-row route-row-airport">
      <span className="route-row-dot route-row-dot-airport" aria-hidden="true" />
      <span className="route-row-text">
        <strong>{airport.code || "----"} <span className="route-row-role">{label}</span></strong>
        <small>{airport.point ? formatCoordinates(airport.point) : "Location unavailable"}</small>
      </span>
    </li>
  );
}
