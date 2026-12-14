import React from 'react';
import { BusFront, MapPin, X } from 'lucide-react';
import type { BusStop, MatchedBus } from '../types/transit';
import './stop-card.css';

interface StopDetailsCardProps {
  stop: BusStop;
  buses: MatchedBus[];
  sourceStopId: string;
  destinationStopId: string;
  selectedBusId: string | null;
  onSelectBus: (busId: string) => void;
  onClose: () => void;
}

interface Service {
  bus: MatchedBus;
  /** Stops from the bus's current position to this stop; <= 0 means passed. */
  stopsAway: number;
}

const AT_STOP_TOLERANCE = 0.05;

function describe(stopsAway: number): string {
  if (Math.abs(stopsAway) <= AT_STOP_TOLERANCE) return 'At this stop';
  if (stopsAway < 0) return 'Already passed';
  const n = Math.ceil(stopsAway);
  return `${n} stop${n === 1 ? '' : 's'} away`;
}

/**
 * Right-panel details for the stop picked on the map. It only reports what the
 * position data supports (which buses serve the stop, and how far along their
 * route they are); it does not invent arrival times.
 */
export const StopDetailsCard: React.FC<StopDetailsCardProps> = ({
  stop,
  buses,
  sourceStopId,
  destinationStopId,
  selectedBusId,
  onSelectBus,
  onClose,
}) => {
  const services: Service[] = buses
    .map((bus) => {
      const index = bus.stopIds.indexOf(stop.id);
      return index < 0 ? null : { bus, stopsAway: index - bus.currentStopFloatIndex };
    })
    .filter((s): s is Service => s !== null)
    // Buses still to come first (nearest first), then buses that have passed.
    .sort((a, b) => {
      const aPassed = a.stopsAway < -AT_STOP_TOLERANCE;
      const bPassed = b.stopsAway < -AT_STOP_TOLERANCE;
      if (aPassed !== bPassed) return aPassed ? 1 : -1;
      return Math.abs(a.stopsAway) - Math.abs(b.stopsAway);
    });

  const role =
    stop.id === sourceStopId
      ? 'Boarding point'
      : stop.id === destinationStopId
        ? 'Destination'
        : 'Bus stop';

  return (
    <section className="stop-card" aria-label={`Selected stop: ${stop.name}`}>
      <div className="stop-card-head">
        <span className="stop-card-pin"><MapPin size={17} /></span>
        <div className="stop-card-title">
          <strong>{stop.name}</strong>
          <small>{role} · {stop.area}</small>
        </div>
        <button type="button" className="stop-card-close" aria-label="Clear selected stop" onClick={onClose}>
          <X size={16} />
        </button>
      </div>

      {services.length === 0 ? (
        <p className="stop-card-empty">None of the buses on this journey serve this stop.</p>
      ) : (
        <ul className="stop-card-list">
          {services.slice(0, 5).map(({ bus, stopsAway }) => (
            <li key={bus.id}>
              <button
                type="button"
                className={bus.id === selectedBusId ? 'selected' : ''}
                onClick={() => onSelectBus(bus.id)}
              >
                <span className="stop-card-bus"><BusFront size={15} /></span>
                <span className="stop-card-copy">
                  <strong>BUS {bus.busNumber}</strong>
                  <small>{bus.name}</small>
                </span>
                <span className="stop-card-status">{describe(stopsAway)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
