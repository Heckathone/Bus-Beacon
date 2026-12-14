import React from 'react';
import { Bus, Compass, MapPin, Radio, ShieldCheck } from 'lucide-react';

interface FooterProps {
  onNavigate: (sectionId: string) => void;
}

const CURRENT_YEAR = new Date().getFullYear();

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  return (
    <footer className="mt-16 border-t border-cyan-500/15 bg-[#040812]/90">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          {/* Brand & Mission */}
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-400 text-slate-950">
                <Bus className="h-5 w-5" />
              </div>
              <span className="font-display text-lg font-extrabold tracking-tight text-white">
                BUS <span className="text-cyan-400">BEACON</span>
              </span>
            </div>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-400">
              Next-generation urban transit intelligence built for Kolkata
              commuters. Simulated ETAs, corridor mapping, and smart
              destination alerts.
            </p>
          </div>

          {/* Product Navigation */}
          <div>
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-300">
              Product Modules
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-400">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('planner')}
                  className="inline-flex items-center gap-2 transition-colors hover:text-cyan-300"
                >
                  <Compass className="h-3.5 w-3.5 text-cyan-400" />
                  Journey Planner
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('results')}
                  className="inline-flex items-center gap-2 transition-colors hover:text-cyan-300"
                >
                  <Bus className="h-3.5 w-3.5 text-cyan-400" />
                  Simulated Bus Arrivals
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('map-section')}
                  className="inline-flex items-center gap-2 transition-colors hover:text-cyan-300"
                >
                  <MapPin className="h-3.5 w-3.5 text-cyan-400" />
                  Kolkata Corridor Map
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('progress-section')}
                  className="inline-flex items-center gap-2 transition-colors hover:text-cyan-300"
                >
                  <Radio className="h-3.5 w-3.5 text-cyan-400" />
                  Timeline & Smart Alerts
                </button>
              </li>
            </ul>
          </div>

          {/* Simulation & Telemetry Disclaimer */}
          <div className="rounded-2xl border border-slate-800/90 bg-slate-900/50 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-400">
              <ShieldCheck className="h-4 w-4" />
              Hackathon Prototype Notice
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              All bus positions, ETAs, occupancy metrics, and GPS alerts
              displayed in BUS BEACON are{' '}
              <strong className="text-slate-200">
                simulated tracking data
              </strong>{' '}
              modeled on realistic Kolkata WBTC/CSTC transit corridors for
              demonstration purposes.
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800/80 pt-6 text-xs text-slate-500">
          <p>© {CURRENT_YEAR} BUS BEACON • Smart Urban Transit</p>
          <p className="font-mono">
            Map tiles © OpenStreetMap contributors & CARTO
          </p>
        </div>
      </div>
    </footer>
  );
};
