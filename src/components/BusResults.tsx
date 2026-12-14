import React from 'react';
import { motion } from 'framer-motion';
import {
  Clock,
  IndianRupee,
  Radio,
  Route,
  Users,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type { MatchedBus, OccupancyLevel } from '../types/transit';

interface BusResultsProps {
  buses: MatchedBus[];
  selectedBusId: string | null;
  onSelectBus: (busId: string) => void;
  sourceName: string;
  destinationName: string;
  onQuickPreset: (srcId: string, dstId: string) => void;
}

const OCCUPANCY_STYLES: Record<
  OccupancyLevel,
  { badge: string; bar: string; label: string }
> = {
  Low: {
    badge: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    bar: 'bg-emerald-400',
    label: 'Seats Available',
  },
  Moderate: {
    badge: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
    bar: 'bg-amber-400',
    label: 'Filling Fast',
  },
  High: {
    badge: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
    bar: 'bg-rose-400',
    label: 'Standing Room',
  },
};

export const BusResults: React.FC<BusResultsProps> = ({
  buses,
  selectedBusId,
  onSelectBus,
  sourceName,
  destinationName,
  onQuickPreset,
}) => {
  return (
    <section id="results" className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-400">
            <Radio className="h-3.5 w-3.5 animate-pulse" />
            Simulated Live Arrivals
          </div>
          <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
            Available Buses
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Showing direct corridors from{' '}
            <span className="font-medium text-slate-200">{sourceName}</span> to{' '}
            <span className="font-medium text-slate-200">
              {destinationName}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2 text-xs text-slate-400">
          Click any bus to track on map & view stop timeline
        </div>
      </div>

      {buses.length === 0 ? (
        <div className="glass-card rounded-2xl p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h3 className="font-display text-lg font-bold text-white">
            No Direct Bus Found on This Exact Pair
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-400">
            In this Kolkata demo network, try one of our connected corridors
            such as Howrah → Jadavpur 8B, Esplanade → Sector V, or Airport →
            Gariahat.
          </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onQuickPreset('howrah-station', 'jadavpur')}
              className="rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-300 transition-colors hover:bg-cyan-500/25"
            >
              Load Howrah → Jadavpur (8B)
            </button>
            <button
              type="button"
              onClick={() => onQuickPreset('esplanade', 'sdf')}
              className="rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-cyan-400/40"
            >
              Load Esplanade → SDF / Sector V
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {buses.map((bus, index) => {
            const isSelected = bus.id === selectedBusId;

            return (
              <motion.button
                key={bus.id}
                type="button"
                onClick={() => onSelectBus(bus.id)}
                aria-pressed={isSelected}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: index * 0.06 }}
                className={`group relative flex flex-col justify-between rounded-2xl p-5 text-left transition-all duration-300 ${
                  isSelected
                    ? 'glass-card-active'
                    : 'glass-card hover:border-cyan-400/35 hover:bg-slate-900/80'
                }`}
              >
                {/* Top row: Bus number & ETA */}
                <div className="flex w-full items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-12 min-w-14 items-center justify-center rounded-xl px-2.5 font-display text-base font-extrabold tracking-tight ${
                        isSelected
                          ? 'bg-gradient-to-br from-blue-500 to-cyan-400 text-slate-950 shadow-lg shadow-cyan-500/30'
                          : 'border border-cyan-400/25 bg-cyan-500/10 text-cyan-300'
                      }`}
                    >
                      {bus.busNumber}
                    </div>
                    <div>
                      <span className="inline-block rounded-md bg-slate-800/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                        {bus.category}
                      </span>
                      <h3 className="mt-1 font-display text-sm font-bold text-white line-clamp-1">
                        {bus.name}
                      </h3>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="flex items-center justify-end gap-1 font-display text-xl font-extrabold text-cyan-300">
                      {bus.etaToSourceMinutes}
                      <span className="text-xs font-semibold text-slate-400">
                        min
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">Est. arrival</p>
                  </div>
                </div>

                {/* Middle: Route summary */}
                <div className="my-4 space-y-2 border-y border-slate-800/80 py-3">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <Route className="h-3.5 w-3.5 text-cyan-400" />
                      {bus.stopsBetween.length} stops on trip
                    </span>
                    <span className="flex items-center gap-1 text-slate-400">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />~
                      {bus.tripDurationMinutes} min ride
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>
                      Next stop:{' '}
                      <strong className="text-slate-200">
                        {bus.nextStop.shortName}
                      </strong>
                    </span>
                    <span className="flex items-center font-mono text-slate-200">
                      {bus.fareInr !== null ? (
                        <>
                          <IndianRupee className="h-3 w-3 text-cyan-400" />
                          {bus.fareInr}
                        </>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          WBTC Official
                        </span>
                      )}
                    </span>
                  </div>
                </div>

                {/* Bottom: Occupancy */}
                <div className="w-full">
                  {bus.occupancy && bus.occupancyPercent !== null ? (
                    <>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 text-slate-300">
                          <Users className="h-3.5 w-3.5 text-cyan-400" />
                          Occupancy:{' '}
                          <strong className="text-white">
                            {bus.occupancyPercent}%
                          </strong>
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            OCCUPANCY_STYLES[bus.occupancy].badge
                          }`}
                        >
                          {bus.occupancy} •{' '}
                          {OCCUPANCY_STYLES[bus.occupancy].label}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            OCCUPANCY_STYLES[bus.occupancy].bar
                          }`}
                          style={{ width: `${bus.occupancyPercent}%` }}
                        />
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 text-slate-400">
                        <Users className="h-3.5 w-3.5 text-slate-500" />
                        Occupancy
                      </span>
                      <span className="rounded-full border border-slate-700/80 bg-slate-900/70 px-2.5 py-0.5 text-[10px] font-medium text-slate-400">
                        Unverified (No Live Feed)
                      </span>
                    </div>
                  )}

                  {isSelected && (
                    <div className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Tracking on map & timeline · simulated GPS
                    </div>
                  )}
                </div>
              </motion.button>
            );
          })}
        </div>
      )}
    </section>
  );
};
