import React from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeftRight,
  Compass,
  MapPin,
  Navigation,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { BusStop } from '../types/transit';

interface HeroSectionProps {
  stops: BusStop[];
  sourceId: string;
  destinationId: string;
  onSourceChange: (id: string) => void;
  onDestinationChange: (id: string) => void;
  onSwap: () => void;
  onFindBus: () => void;
  onQuickPreset: (srcId: string, dstId: string) => void;
  resultCount: number;
}

const PRESET_CORRIDORS = [
  { label: 'Howrah → Jadavpur (8B)', src: 'howrah-station', dst: 'jadavpur' },
  { label: 'Esplanade → SDF / Sector V', src: 'esplanade', dst: 'sdf' },
  { label: 'Howrah → Airport Gate 1', src: 'howrah-station', dst: 'airport-gate-1' },
  { label: 'Parnasree → Esplanade', src: 'parnasree', dst: 'esplanade' },
];

export const HeroSection: React.FC<HeroSectionProps> = ({
  stops,
  sourceId,
  destinationId,
  onSourceChange,
  onDestinationChange,
  onSwap,
  onFindBus,
  onQuickPreset,
  resultCount,
}) => {
  const isSameStop = sourceId === destinationId;

  return (
    <section
      id="hero"
      className="relative overflow-hidden border-b border-cyan-500/10 pt-12 pb-16 sm:pt-16 sm:pb-20"
    >
      {/* Ambient Cinematic Glows */}
      <div className="pointer-events-none absolute -top-32 left-1/2 h-[420px] w-[780px] -translate-x-1/2 rounded-full bg-gradient-to-r from-blue-600/20 via-cyan-500/15 to-indigo-600/20 blur-[120px]" />
      <div className="pointer-events-none absolute right-0 bottom-0 h-72 w-72 rounded-full bg-cyan-500/10 blur-[100px]" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="mb-5 inline-flex items-center gap-2 rounded-full border border-cyan-400/25 bg-cyan-500/10 px-3.5 py-1.5 text-xs font-medium text-cyan-300 backdrop-blur-md"
          >
            <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
            Kolkata Smart Transit Network • Simulated Live Tracking
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08 }}
            className="font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl"
          >
            Your Bus. Your Journey.{' '}
            <span className="bg-gradient-to-r from-cyan-300 via-sky-400 to-blue-500 bg-clip-text text-transparent">
              Your Time.
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.16 }}
            className="mt-4 text-base leading-relaxed text-slate-300 sm:text-lg"
          >
            Real-time simulated bus telemetry across Kolkata’s busiest
            corridors — from Howrah and Esplanade to Salt Lake Sector V,
            Gariahat, and the Airport.
          </motion.p>
        </div>

        {/* Journey Planner Card */}
        <motion.div
          id="planner"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.24 }}
          className="glass-panel mx-auto mt-10 max-w-5xl rounded-2xl p-5 sm:p-7"
        >
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
                <Compass className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-white sm:text-lg">
                  Plan Your Kolkata Journey
                </h2>
                <p className="text-xs text-slate-400">
                  Select boarding & destination stops to view matching buses
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-full border border-slate-700/70 bg-slate-900/70 px-3 py-1 text-xs text-slate-300">
              <Zap className="h-3.5 w-3.5 text-cyan-400" />
              <span>
                <strong className="text-white">{resultCount}</strong>{' '}
                {resultCount === 1 ? 'bus' : 'buses'} active on corridor
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 items-end gap-3.5 md:grid-cols-[1fr_auto_1fr_auto]">
            {/* Source Selector */}
            <div>
              <label
                htmlFor="source-stop"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Source Stop
              </label>
              <div className="relative">
                <MapPin className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-emerald-400" />
                <select
                  id="source-stop"
                  value={sourceId}
                  onChange={(e) => onSourceChange(e.target.value)}
                  aria-invalid={isSameStop}
                  aria-describedby={isSameStop ? 'same-stop-error' : undefined}
                  className="min-h-[48px] w-full appearance-none rounded-xl border border-slate-700/80 bg-[#071124]/90 py-3.5 pr-9 pl-10 text-sm font-medium text-white transition-all hover:border-slate-600 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 focus:outline-none"
                >
                  {stops.map((stop) => (
                    <option key={stop.id} value={stop.id}>
                      {stop.name} — {stop.area}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Swap Button */}
            <div className="flex justify-center md:pb-1">
              <button
                type="button"
                onClick={onSwap}
                title="Swap source and destination"
                aria-label="Swap source and destination"
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900/80 text-cyan-400 transition-all hover:rotate-180 hover:border-cyan-400/60 hover:bg-cyan-500/15"
              >
                <ArrowLeftRight className="h-4 w-4" />
              </button>
            </div>

            {/* Destination Selector */}
            <div>
              <label
                htmlFor="destination-stop"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400"
              >
                <span className="h-2 w-2 rounded-full bg-cyan-400" />
                Destination Stop
              </label>
              <div className="relative">
                <Navigation className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-cyan-400" />
                <select
                  id="destination-stop"
                  value={destinationId}
                  onChange={(e) => onDestinationChange(e.target.value)}
                  aria-invalid={isSameStop}
                  aria-describedby={isSameStop ? 'same-stop-error' : undefined}
                  className="min-h-[48px] w-full appearance-none rounded-xl border border-slate-700/80 bg-[#071124]/90 py-3.5 pr-9 pl-10 text-sm font-medium text-white transition-all hover:border-slate-600 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 focus:outline-none"
                >
                  {stops.map((stop) => (
                    <option key={stop.id} value={stop.id}>
                      {stop.name} — {stop.area}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Find My Bus CTA */}
            <button
              type="button"
              onClick={onFindBus}
              disabled={isSameStop}
              className="group flex h-[50px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-cyan-500 to-sky-400 px-6 font-display text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/25 transition-all hover:scale-[1.02] hover:shadow-cyan-400/40 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Search className="h-4 w-4 transition-transform group-hover:scale-110" />
              Find My Bus
            </button>
          </div>

          {isSameStop && (
            <p
              id="same-stop-error"
              role="alert"
              className="mt-3 text-xs font-medium text-amber-300"
            >
              Source and destination stops are identical — choose a different
              destination to search routes.
            </p>
          )}

          {/* Quick Corridor Presets */}
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-4">
            <span className="text-xs font-medium text-slate-400">
              Popular corridors:
            </span>
            {PRESET_CORRIDORS.map((preset) => {
              const active =
                sourceId === preset.src && destinationId === preset.dst;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => onQuickPreset(preset.src, preset.dst)}
                  aria-pressed={active}
                  className={`min-h-[36px] rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                    active
                      ? 'border border-cyan-400/50 bg-cyan-500/15 text-cyan-300'
                      : 'border border-slate-700/70 bg-slate-900/60 text-slate-300 hover:border-cyan-500/40 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </motion.div>
      </div>
    </section>
  );
};
