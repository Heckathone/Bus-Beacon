import React from 'react';
import { motion } from 'framer-motion';
import { Check, Clock, MapPin, Navigation } from 'lucide-react';
import { STOP_BY_ID } from '../data/kolkataTransit';
import type { BusStop, MatchedBus } from '../types/transit';

interface JourneyProgressProps {
  selectedBus: MatchedBus | null;
  sourceStop: BusStop;
  destinationStop: BusStop;
}

export const JourneyProgress: React.FC<JourneyProgressProps> = ({
  selectedBus,
  sourceStop,
  destinationStop,
}) => {
  if (!selectedBus) {
    return (
      <div className="glass-panel flex h-full flex-col justify-center rounded-2xl p-6 text-center">
        <Navigation className="mx-auto mb-3 h-8 w-8 text-slate-500" />
        <h3 className="font-display text-lg font-bold text-white">
          Journey Progress Timeline
        </h3>
        <p className="mt-1.5 text-sm text-slate-400">
          Select a bus route above to view simulated stop-by-stop progression from{' '}
          {sourceStop.shortName} to {destinationStop.shortName}.
        </p>
      </div>
    );
  }

  const stops = selectedBus.stopIds.map((id) => STOP_BY_ID[id]).filter(Boolean);
  const currentFloat = selectedBus.currentStopFloatIndex;

  return (
    <div className="glass-panel rounded-2xl p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-400">
            <Clock className="h-3.5 w-3.5" />
            Live Stop Progression (Simulated GPS)
          </div>
          <h3 className="mt-1 font-display text-xl font-bold text-white">
            Route {selectedBus.busNumber} Timeline
          </h3>
        </div>
        <span className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 font-mono text-xs text-cyan-300">
          {selectedBus.journeyProgressPercent}% Complete
        </span>
      </div>

      {/* Visual Journey Progress Indicator */}
      <div className="mb-5 rounded-xl border border-slate-800/90 bg-slate-900/60 p-4">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-medium text-slate-300">
            {sourceStop.shortName} → {destinationStop.shortName}
          </span>
          <span className="font-mono text-cyan-300">
            {selectedBus.hasReachedDestination
              ? 'Arrived at Destination'
              : `${selectedBus.journeyProgressPercent}%`}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-blue-500"
            initial={false}
            animate={{ width: `${selectedBus.journeyProgressPercent}%` }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
          />
        </div>

        {/* Previous, Current, and Destination Stop Readout */}
        <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-800 bg-[#060E1E]/80 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Previous Stop
            </p>
            <p className="mt-0.5 truncate text-xs font-bold text-slate-200">
              {selectedBus.previousStop?.shortName ?? 'Route Origin'}
            </p>
          </div>
          <div className="rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
              Current Stop
            </p>
            <p className="mt-0.5 truncate text-xs font-bold text-white">
              {selectedBus.currentStop.shortName}
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#060E1E]/80 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Destination
            </p>
            <p className="mt-0.5 truncate text-xs font-bold text-cyan-300">
              {destinationStop.shortName}
            </p>
          </div>
        </div>
      </div>

      <div className="relative space-y-0">
        {stops.map((stop, idx) => {
          const isPassed = idx < Math.floor(currentFloat);
          const isCurrentSegment = idx === Math.floor(currentFloat);
          const isSource = stop.id === sourceStop.id;
          const isDest = stop.id === destinationStop.id;
          const isPreceding = selectedBus.precedingStop?.id === stop.id;
          const isLast = idx === stops.length - 1;

          const stopsAway = Math.max(0, idx - Math.floor(currentFloat));
          const etaMins = stopsAway * 4;

          return (
            <div key={stop.id} className="relative flex gap-4 pb-5 last:pb-0">
              {/* Vertical connector line */}
              {!isLast && (
                <div
                  className={`absolute top-6 left-[13px] h-[calc(100%-16px)] w-0.5 ${
                    isPassed
                      ? 'bg-gradient-to-b from-cyan-400 to-cyan-500/50'
                      : 'bg-slate-800'
                  }`}
                />
              )}

              {/* Node dot */}
              <div className="relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center">
                {isCurrentSegment ? (
                  <span className="relative flex h-7 w-7 items-center justify-center rounded-full bg-cyan-500/20 ring-2 ring-cyan-400">
                    <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-cyan-300 shadow-[0_0_10px_#22d3ee]" />
                  </span>
                ) : isPassed ? (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-400/50">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                ) : isDest ? (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-500/25 text-cyan-300 ring-2 ring-cyan-400">
                    <MapPin className="h-3.5 w-3.5" />
                  </span>
                ) : (
                  <span className="h-3 w-3 rounded-full border-2 border-slate-600 bg-[#071124]" />
                )}
              </div>

              {/* Stop details */}
              <motion.div
                initial={false}
                animate={{ opacity: isPassed ? 0.65 : 1 }}
                className={`flex flex-1 flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 transition-colors ${
                  isCurrentSegment
                    ? 'border border-cyan-400/35 bg-cyan-500/10'
                    : isSource || isDest
                    ? 'border border-slate-700/70 bg-slate-900/70'
                    : 'hover:bg-white/[0.02]'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-sm font-semibold ${
                        isCurrentSegment || isDest
                          ? 'text-white'
                          : 'text-slate-200'
                      }`}
                    >
                      {stop.name}
                    </span>

                    {isSource && (
                      <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                        Board
                      </span>
                    )}
                    {isDest && (
                      <span className="rounded-md bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                        Destination
                      </span>
                    )}
                    {isPreceding && (
                      <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        Alert Trigger Stop
                      </span>
                    )}
                    {isCurrentSegment && (
                      <span className="rounded-md bg-blue-500/25 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                        Bus Approaching
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">{stop.area}</p>
                </div>

                <div className="text-right font-mono text-xs">
                  {isPassed ? (
                    <span className="text-slate-500">Departed</span>
                  ) : isCurrentSegment ? (
                    <span className="font-semibold text-cyan-300">Current</span>
                  ) : (
                    <span className="text-slate-300">+{etaMins} min</span>
                  )}
                </div>
              </motion.div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
