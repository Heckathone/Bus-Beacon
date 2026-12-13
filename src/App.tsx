import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BellRing, X } from 'lucide-react';
import {
  KOLKATA_STOPS,
  STOP_BY_ID,
  findBusesForJourney,
} from './data/kolkataTransit';
import {
  controlSimulation,
  createTrackingSocket,
  fetchStops,
  type BackendConnectionStatus,
} from './services/transitApi';
import type { BusStop, MatchedBus, TransitNotification } from './types/transit';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { BusResults } from './components/BusResults';
import { LiveMapSection } from './components/LiveMapSection';
import { JourneyProgress } from './components/JourneyProgress';
import { SmartDestinationAlert } from './components/SmartDestinationAlert';
import { NotificationPanel } from './components/NotificationPanel';
import { Footer } from './components/Footer';
import { RouteDataReview } from './components/RouteDataReview';

const INITIAL_NOTIFICATIONS: TransitNotification[] = [
  {
    id: 'notif-1',
    title: 'WBTC Route Register Loaded',
    message:
      'Existing application routes (AC-1, AC-2, AC-4, AC-5, AC-12, AC-12D, AC-39, AC-40, E-1, E-4, S-2, AC-30) retained.',
    timestamp: 'Just now',
    type: 'system',
    read: false,
  },
  {
    id: 'notif-2',
    title: 'Simulated GPS Telemetry',
    message:
      'Map positions are simulated between configured stop coordinates; they are not live vehicle GPS or road-following trajectories.',
    timestamp: '1 min ago',
    type: 'route',
    read: false,
  },
  {
    id: 'notif-3',
    title: 'Smart Beacon Armed',
    message:
      'Destination proximity alert is ready. Watching ordered stop sequence.',
    timestamp: '5 mins ago',
    type: 'system',
    read: true,
  },
];

export function App() {
  const [stops, setStops] = useState<BusStop[]>(KOLKATA_STOPS);
  const [sourceId, setSourceId] = useState<string>('howrah-station');
  const [destinationId, setDestinationId] = useState<string>('jadavpur');
  const [tick, setTick] = useState<number>(0);
  const [isSimPaused, setIsSimPaused] = useState<boolean>(false);
  const [selectedBusId, setSelectedBusId] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<string>('planner');

  // Backend WebSocket state
  const [connectionStatus, setConnectionStatus] =
    useState<BackendConnectionStatus>('connecting');
  const [backendBuses, setBackendBuses] = useState<MatchedBus[] | null>(null);
  const socketRef = useRef<ReturnType<typeof createTrackingSocket> | null>(
    null
  );

  // Smart Destination Alert state (single-fire per journey)
  const [alertArmed, setAlertArmed] = useState<boolean>(true);
  const [triggeredJourneyKey, setTriggeredJourneyKey] = useState<string | null>(
    null
  );
  const [alertBannerVisible, setAlertBannerVisible] = useState<boolean>(false);

  // Refs for fresh values inside WebSocket / timer callbacks
  const alertArmedRef = useRef(alertArmed);
  const triggeredKeyRef = useRef(triggeredJourneyKey);
  const selectedBusIdRef = useRef(selectedBusId);
  const sourceIdRef = useRef(sourceId);
  const destinationIdRef = useRef(destinationId);

  useEffect(() => {
    alertArmedRef.current = alertArmed;
    triggeredKeyRef.current = triggeredJourneyKey;
    selectedBusIdRef.current = selectedBusId;
    sourceIdRef.current = sourceId;
    destinationIdRef.current = destinationId;
  }, [alertArmed, triggeredJourneyKey, selectedBusId, sourceId, destinationId]);

  // Notification Panel state
  const [notificationsOpen, setNotificationsOpen] = useState<boolean>(false);
  const [notifications, setNotifications] = useState<TransitNotification[]>(
    INITIAL_NOTIFICATIONS
  );

  const pushNotification = useCallback(
    (
      title: string,
      message: string,
      type: TransitNotification['type']
    ) => {
      const newNotif: TransitNotification = {
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        message,
        timestamp: 'Just now',
        type,
        read: false,
      };
      setNotifications((prev) => [newNotif, ...prev]);
    },
    []
  );

  const evaluateAlertOnBuses = useCallback(
    (buses: MatchedBus[], src: string, dst: string) => {
      if (!alertArmedRef.current || buses.length === 0) return;
      const activeBus =
        buses.find((b) => b.id === selectedBusIdRef.current) ?? buses[0];
      if (!activeBus) return;

      const journeyKey = `${activeBus.id}:${src}:${dst}`;
      if (triggeredKeyRef.current === journeyKey) return;

      if (activeBus.hasDepartedPrecedingStop) {
        triggeredKeyRef.current = journeyKey;
        setTriggeredJourneyKey(journeyKey);
        setAlertBannerVisible(true);
        const prevName =
          activeBus.precedingStop?.shortName ?? 'previous stop';
        const destName = STOP_BY_ID[dst]?.shortName ?? dst;
        pushNotification(
          `Approaching ${destName}`,
          `Your destination is approaching. Get ready to deboard! (${activeBus.busNumber} departed ${prevName})`,
          'alert'
        );
      }
    },
    [pushNotification]
  );

  // Load stops from FastAPI REST API on mount (graceful fallback to local stops)
  useEffect(() => {
    fetchStops()
      .then((apiStops) => {
        if (apiStops.length > 0) setStops(apiStops);
      })
      .catch(() => {
        // Keep local KOLKATA_STOPS fallback if backend is not running
      });
  }, []);

  // Connect to FastAPI WebSocket for real-time simulated GPS updates
  useEffect(() => {
    const socket = createTrackingSocket(
      sourceIdRef.current,
      destinationIdRef.current,
      {
        onFrame: (frame) => {
          setBackendBuses(frame.buses);
          setIsSimPaused(frame.paused);
          setTick(frame.tick);
          evaluateAlertOnBuses(frame.buses, frame.sourceId, frame.destinationId);
        },
        onStatusChange: (status) => {
          setConnectionStatus(status);
          if (status === 'reconnecting' || status === 'offline') {
            setBackendBuses(null);
          }
        },
        onError: () => {
          // Handled via status badge & local fallback
        },
      }
    );
    socketRef.current = socket;
    return () => {
      socket.close();
      socketRef.current = null;
    };
  }, [evaluateAlertOnBuses]);

  // Update WebSocket subscription whenever source or destination changes
  useEffect(() => {
    socketRef.current?.updateSubscription(sourceId, destinationId);
  }, [sourceId, destinationId]);

  // Local fallback simulation timer ONLY when WebSocket backend is not connected
  useEffect(() => {
    if (connectionStatus === 'connected' || isSimPaused) return;
    const timer = window.setInterval(() => {
      setTick((prev) => {
        const nextTick = prev + 1;
        const nextBuses = findBusesForJourney(
          sourceIdRef.current,
          destinationIdRef.current,
          nextTick
        );
        evaluateAlertOnBuses(
          nextBuses,
          sourceIdRef.current,
          destinationIdRef.current
        );
        return nextTick;
      });
    }, 1500);
    return () => window.clearInterval(timer);
  }, [connectionStatus, isSimPaused, evaluateAlertOnBuses]);

  const localMatchedBuses = useMemo(
    () => findBusesForJourney(sourceId, destinationId, tick),
    [sourceId, destinationId, tick]
  );

  const matchedBuses =
    connectionStatus === 'connected' && backendBuses !== null
      ? backendBuses
      : localMatchedBuses;

  const selectedBus = useMemo(
    () =>
      matchedBuses.find((b) => b.id === selectedBusId) ??
      matchedBuses[0] ??
      null,
    [matchedBuses, selectedBusId]
  );

  const activeBusId = selectedBus?.id ?? null;
  const currentJourneyKey = activeBusId
    ? `${activeBusId}:${sourceId}:${destinationId}`
    : null;

  const hasTriggeredForCurrentJourney =
    currentJourneyKey !== null && triggeredJourneyKey === currentJourneyKey;

  const stopById = useMemo(
    () => Object.fromEntries(stops.map((s) => [s.id, s])),
    [stops]
  );

  const sourceStop = stopById[sourceId] ?? STOP_BY_ID[sourceId] ?? stops[0] ?? KOLKATA_STOPS[0];
  const destinationStop =
    stopById[destinationId] ?? STOP_BY_ID[destinationId] ?? stops[1] ?? KOLKATA_STOPS[1];

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const handleNavigate = (sectionId: string) => {
    setActiveSection(sectionId);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const resetJourneyState = () => {
    triggeredKeyRef.current = null;
    setTriggeredJourneyKey(null);
    setAlertBannerVisible(false);
    setTick(0);
  };

  const handleSwap = () => {
    setSourceId(destinationId);
    setDestinationId(sourceId);
    resetJourneyState();
  };

  const handleQuickPreset = (src: string, dst: string) => {
    setSourceId(src);
    setDestinationId(dst);
    resetJourneyState();
    pushNotification(
      'Corridor Updated',
      `Tracking buses from ${STOP_BY_ID[src]?.shortName} to ${STOP_BY_ID[dst]?.shortName}.`,
      'route'
    );
  };

  const handleFindBus = () => {
    if (matchedBuses.length > 0) {
      setSelectedBusId(matchedBuses[0].id);
      pushNotification(
        `${matchedBuses.length} ${
          matchedBuses.length === 1 ? 'Bus' : 'Buses'
        } Found`,
        `Fastest option: ${matchedBuses[0].busNumber} arriving in ${matchedBuses[0].etaToSourceMinutes} mins.`,
        'arrival'
      );
    }
    handleNavigate('results');
  };

  const handleTogglePause = async () => {
    const nextPaused = !isSimPaused;
    setIsSimPaused(nextPaused);
    if (connectionStatus === 'connected') {
      try {
        await controlSimulation(nextPaused ? 'pause' : 'resume');
      } catch {
        // Ignore if backend temporarily unreachable
      }
    }
  };

  const handleResetSimulation = async () => {
    resetJourneyState();
    setIsSimPaused(false);
    if (connectionStatus === 'connected') {
      try {
        await controlSimulation('reset');
      } catch {
        // Ignore if backend temporarily unreachable
      }
    }
    pushNotification(
      'GPS Simulation Reset',
      'Simulated bus position restarted from origin corridor.',
      'system'
    );
  };

  return (
    <div className="bg-grid-navy min-h-screen overflow-x-hidden bg-[#050B16] text-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-cyan-400 focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-slate-950"
      >
        Skip to main content
      </a>

      <Navbar
        unreadCount={unreadCount}
        onToggleNotifications={() => setNotificationsOpen((prev) => !prev)}
        onNavigate={handleNavigate}
        activeSection={activeSection}
        connectionStatus={connectionStatus}
      />

      <main id="main-content">
        <HeroSection
          stops={stops}
          sourceId={sourceId}
          destinationId={destinationId}
          onSourceChange={(id) => {
            setSourceId(id);
            resetJourneyState();
          }}
          onDestinationChange={(id) => {
            setDestinationId(id);
            resetJourneyState();
          }}
          onSwap={handleSwap}
          onFindBus={handleFindBus}
          onQuickPreset={handleQuickPreset}
          resultCount={matchedBuses.length}
        />

        <RouteDataReview />

        <BusResults
          buses={matchedBuses}
          selectedBusId={activeBusId}
          onSelectBus={(id) => {
            setSelectedBusId(id);
            triggeredKeyRef.current = null;
            setTriggeredJourneyKey(null);
            setAlertBannerVisible(false);
            const bus = matchedBuses.find((b) => b.id === id);
            if (bus) {
              pushNotification(
                `Tracking ${bus.busNumber}`,
                `Map & timeline locked onto ${bus.name} (${bus.vehicleReg}).`,
                'system'
              );
            }
          }}
          sourceName={sourceStop.shortName}
          destinationName={destinationStop.shortName}
          onQuickPreset={handleQuickPreset}
        />

        <LiveMapSection
          selectedBus={selectedBus}
          sourceStop={sourceStop}
          destinationStop={destinationStop}
        />

        {/* Progress Timeline & Smart Destination Alert */}
        <section
          id="progress-section"
          className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8"
        >
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <JourneyProgress
                selectedBus={selectedBus}
                sourceStop={sourceStop}
                destinationStop={destinationStop}
              />
            </div>
            <div className="lg:col-span-5">
              <SmartDestinationAlert
                destinationStop={destinationStop}
                selectedBus={selectedBus}
                alertArmed={alertArmed}
                onToggleArm={() => setAlertArmed((prev) => !prev)}
                alertTriggered={alertBannerVisible}
                hasTriggeredOnce={hasTriggeredForCurrentJourney}
                onDismissTriggered={() => setAlertBannerVisible(false)}
                isSimPaused={isSimPaused}
                onTogglePause={handleTogglePause}
                onResetSimulation={handleResetSimulation}
              />
            </div>
          </div>
        </section>
      </main>

      {/* Prominent In-App Floating Destination Alert */}
      <AnimatePresence>
        {alertBannerVisible && (
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.95 }}
            role="alert"
            className="fixed right-4 bottom-5 left-4 z-50 mx-auto max-w-lg rounded-2xl border border-cyan-400/70 bg-[#07152E]/95 p-4 shadow-[0_20px_60px_-10px_rgba(6,182,212,0.55)] backdrop-blur-2xl sm:right-6 sm:left-auto"
          >
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-cyan-400 text-slate-950 shadow-lg shadow-cyan-500/40">
                <BellRing className="h-5 w-5 animate-bounce" />
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                    Smart Destination Alert • Simulated GPS
                  </span>
                  <button
                    type="button"
                    onClick={() => setAlertBannerVisible(false)}
                    aria-label="Dismiss destination alert"
                    className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-1 font-display text-sm font-bold text-white">
                  Your destination is approaching. Get ready to deboard!
                </p>
                <p className="mt-1 text-xs text-slate-300">
                  {selectedBus
                    ? `Bus ${selectedBus.busNumber} departed ${
                        selectedBus.precedingStop?.shortName ?? 'previous stop'
                      } → Next: ${destinationStop.name}`
                    : `Approaching ${destinationStop.name}`}
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Footer onNavigate={handleNavigate} />

      <NotificationPanel
        isOpen={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        notifications={notifications}
        onMarkAllRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
        }
        onClearAll={() => setNotifications([])}
      />
    </div>
  );
}

export default App;
