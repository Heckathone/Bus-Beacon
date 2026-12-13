import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BellRing,
  CheckCircle2,
  MapPin,
  Pause,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { BusStop, MatchedBus } from '../types/transit';

interface SmartDestinationAlertProps {
  destinationStop: BusStop;
  selectedBus: MatchedBus | null;
  alertArmed: boolean;
  onToggleArm: () => void;
  alertTriggered: boolean;
  hasTriggeredOnce: boolean;
  onDismissTriggered: () => void;
  isSimPaused: boolean;
  onTogglePause: () => void;
  onResetSimulation: () => void;
}

export const SmartDestinationAlert: React.FC<SmartDestinationAlertProps> = ({
  destinationStop,
  selectedBus,
  alertArmed,
  onToggleArm,
  alertTriggered,
  hasTriggeredOnce,
  onDismissTriggered,
  isSimPaused,
  onTogglePause,
  onResetSimulation,
}) => {
  const precedingStop = selectedBus?.precedingStop ?? null;

  return (
    <div className="glass-panel flex h-full flex-col justify-between rounded-2xl p-5 sm:p-6">
      <div>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-400">
              <Sparkles className="h-3.5 w-3.5" />
              Smart Alighting Assistant
            </div>
            <h3 className="mt-1 font-display text-xl font-bold text-white">
              Smart Destination Alert
            </h3>
          </div>

          <button
            type="button"
            onClick={onToggleArm}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-300 ${
              alertArmed
                ? 'border-cyan-400 bg-cyan-500/30'
                : 'border-slate-700 bg-slate-800'
            }`}
            aria-label="Toggle Smart Destination Alert"
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full transition-transform duration-300 ${
                alertArmed
                  ? 'translate-x-6 bg-cyan-300 shadow-[0_0_10px_#22d3ee]'
                  : 'translate-x-1 bg-slate-400'
              }`}
            />
          </button>
        </div>

        <p className="text-sm leading-relaxed text-slate-300">
          Monitors the ordered route sequence and alerts you once per journey
          as soon as your bus departs the stop immediately preceding{' '}
          <strong className="text-cyan-300">{destinationStop.name}</strong>.
        </p>

        {/* Preceding Stop -> Destination Sequence Card */}
        <div className="mt-4 space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/75 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300">
                <Radio className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Immediately Preceding Stop (Trigger)
                </p>
                <p className="text-sm font-bold text-white">
                  {precedingStop ? precedingStop.name : 'Origin Stop'}
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                hasTriggeredOnce
                  ? 'bg-cyan-500/20 text-cyan-300'
                  : alertArmed
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {hasTriggeredOnce
                ? 'Alert Sent'
                : alertArmed
                ? 'Armed'
                : 'Standby'}
            </span>
          </div>

          <div className="border-t border-slate-800/80 pt-2.5 flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
              <MapPin className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Target Destination Stop
              </p>
              <p className="text-sm font-bold text-cyan-300">
                {destinationStop.name}
              </p>
            </div>
          </div>
        </div>

        {/* Simulated GPS Playback Controls */}
        <div className="mt-4 rounded-xl border border-slate-800/90 bg-slate-900/55 p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Simulated GPS Controls
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                isSimPaused
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-emerald-500/15 text-emerald-300'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isSimPaused ? 'bg-amber-400' : 'animate-pulse bg-emerald-400'
                }`}
              />
              {isSimPaused ? 'Paused' : 'Live Sim'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onTogglePause}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3.5 py-2.5 text-xs font-semibold text-cyan-300 transition-all hover:bg-cyan-500/25"
            >
              {isSimPaused ? (
                <>
                  <Play className="h-3.5 w-3.5" />
                  Resume GPS
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  Pause GPS
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onResetSimulation}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700/80 bg-slate-800/70 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition-all hover:border-cyan-400/40 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5 text-cyan-400" />
              Reset Journey
            </button>
          </div>
        </div>
      </div>

      {/* Prominent Triggered Alert Banner */}
      <div className="mt-5 space-y-3">
        <AnimatePresence>
          {alertTriggered && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -8 }}
              className="rounded-xl border border-cyan-400/70 bg-gradient-to-r from-blue-600/35 via-cyan-500/25 to-sky-500/20 p-4 shadow-lg shadow-cyan-500/25"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-400 text-slate-950">
                    <BellRing className="h-4 w-4 animate-bounce" />
                  </div>
                  <div>
                    <h4 className="font-display text-sm font-bold text-white">
                      Your destination is approaching. Get ready to deboard!
                    </h4>
                    <p className="mt-1 text-xs text-cyan-100">
                      {selectedBus && precedingStop
                        ? `Bus ${selectedBus.busNumber} departed ${precedingStop.shortName}. Next stop: ${destinationStop.name}.`
                        : `Approaching ${destinationStop.name}.`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onDismissTriggered}
                  className="rounded-lg bg-slate-950/60 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-slate-950"
                >
                  Got it
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex items-center justify-between pt-1 text-xs text-slate-400">
          <span className="flex items-center gap-1.5">
            {alertArmed ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                {hasTriggeredOnce
                  ? 'Alert delivered (1x per journey)'
                  : 'Watching ordered stop sequence'}
              </>
            ) : (
              <>
                <ShieldAlert className="h-3.5 w-3.5 text-slate-500" />
                Alert disarmed
              </>
            )}
          </span>
          <span className="font-mono text-[11px] text-slate-500">
            Simulated GPS
          </span>
        </div>
      </div>
    </div>
  );
};
