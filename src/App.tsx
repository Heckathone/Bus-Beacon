import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BellRing, X, BusFront, BookOpen, Star, GitBranch, Bell, Search, Settings, MapPin, Clock3, Navigation, MoreHorizontal, Activity, ChevronRight, CircleUserRound } from 'lucide-react';
import {
  KOLKATA_STOPS,
  STOP_BY_ID,
  findBusesForJourney,
} from './data/kolkataTransit';
import {
  createTrackingSocket,
  fetchStops,
  type BackendConnectionStatus,
} from './services/transitApi';
import type { BusStop, MatchedBus, TransitNotification } from './types/transit';
import { LiveMapSection } from './components/LiveMapSection';
import { NotificationPanel } from './components/NotificationPanel';
import { StopDetailsCard } from './components/StopDetailsCard';
import { busMatchesQuery, matchingStopsOnBus } from './utils/busSearch';

const INITIAL_NOTIFICATIONS: TransitNotification[] = [
  {
    id: 'notif-1',
    title: 'Kolkata Route Dataset Loaded',
    message:
      'The existing map-ready route dataset is available. Current operating status has not been verified.',
    timestamp: 'Just now',
    type: 'system',
    read: false,
  },
  {
    id: 'notif-2',
    title: 'Simulated GPS Telemetry',
    message:
      'Live bus positions on the map are simulated along OSM-verified Kolkata stop coordinates.',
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
  const sourceId = 'howrah-station';
  const destinationId = 'jadavpur';
  const [tick, setTick] = useState<number>(0);
  const [isSimPaused, setIsSimPaused] = useState<boolean>(false);
  const [selectedBusId, setSelectedBusId] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<string>('map-section');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);

  // Backend WebSocket state
  const [connectionStatus, setConnectionStatus] =
    useState<BackendConnectionStatus>('connecting');
  const [backendBuses, setBackendBuses] = useState<MatchedBus[] | null>(null);
  const [backendFrameFresh, setBackendFrameFresh] = useState(false);
  const socketRef = useRef<ReturnType<typeof createTrackingSocket> | null>(
    null
  );

  // Smart Destination Alert state (single-fire per journey)
  const alertArmed = true;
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
          setBackendFrameFresh(true);
          setIsSimPaused(frame.paused);
          setTick(frame.tick);
          evaluateAlertOnBuses(frame.buses, frame.sourceId, frame.destinationId);
        },
        onStatusChange: (status) => {
          // Keep the last backend frame when the socket drops. Mark it stale until
          // the newly connected socket actually delivers another GPS frame.
          setConnectionStatus(status);
          setBackendFrameFresh(false);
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

  // If the backend has ever supplied a frame, retain it during reconnects.
  // The connection badge communicates that it is stale; local simulation is
  // used only before the first backend frame has arrived.
  const matchedBuses = backendBuses ?? localMatchedBuses;
  const showingStaleBackendFrame = backendBuses !== null && !backendFrameFresh;
  const hasCurrentBackendFrame = backendBuses !== null && backendFrameFresh && connectionStatus === 'connected';

  const selectedBus = useMemo(
    () =>
      matchedBuses.find((b) => b.id === selectedBusId) ??
      matchedBuses[0] ??
      null,
    [matchedBuses, selectedBusId]
  );


  const stopById = useMemo(
    () => Object.fromEntries(stops.map((s) => [s.id, s])),
    [stops]
  );

  const selectedStop = selectedStopId
    ? (stopById[selectedStopId] ?? STOP_BY_ID[selectedStopId] ?? null)
    : null;

  // Enter in the search box jumps to the first matching bus (and its matching stop, if any).
  const handleSearchSubmit = () => {
    const query = searchQuery.trim();
    if (!query) return;
    const bus = matchedBuses.find((b) => busMatchesQuery(b, query));
    if (!bus) return;
    setSelectedBusId(bus.id);
    setSelectedStopId(matchingStopsOnBus(bus, query)[0]?.id ?? null);
    handleNavigate('map-section');
  };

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


  return (
    <div className="beacon-app">
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <main id="main-content" className="beacon-shell">
        <section className="map-pane" aria-label="Bus Beacon map">
          <div className="map-brand-row">
            <a className="brand-mark" href="#main-content">Bus Beacon</a>
            <nav className="map-nav" aria-label="Main navigation">
              {[
                { id: 'map-section', label: 'Bus map', Icon: BusFront },
                { id: 'routes-section', label: 'Routes', Icon: BookOpen },
                { id: 'favourites-section', label: 'Favourites', Icon: Star },
                { id: 'activity-section', label: 'Activity', Icon: GitBranch },
                { id: 'notifications-section', label: 'Notifications', Icon: Bell },
              ].map(({ id, label, Icon }) => (
                <button key={id} type="button" className={`map-nav-button ${activeSection === id ? 'active' : ''}`} title={label} aria-label={label} onClick={() => id === 'notifications-section' ? setNotificationsOpen(true) : handleNavigate(id)}>
                  <Icon size={19} strokeWidth={1.8} />
                </button>
              ))}
            </nav>
          </div>
          <div className="map-heading">
            <div>
              <h1>Nearby buses</h1>
              <p>Simulated GPS positions · Kolkata</p>
            </div>
            <span className={`connection-pill ${hasCurrentBackendFrame ? 'is-connected' : ''}`} role="status">
              <span />
              {hasCurrentBackendFrame
                ? 'Connected · simulated GPS'
                : showingStaleBackendFrame
                  ? connectionStatus === 'reconnecting'
                    ? 'Reconnecting · last update shown'
                    : 'Waiting for update · last frame shown'
                  : connectionStatus === 'connected'
                    ? 'Connected · waiting for GPS frame'
                    : connectionStatus === 'connecting' || connectionStatus === 'reconnecting'
                      ? 'Connecting · local simulation'
                      : 'Using local simulation'}
            </span>
          </div>
          <div className="map-canvas-wrap">
            <LiveMapSection selectedBus={selectedBus} sourceStop={sourceStop} destinationStop={destinationStop} buses={matchedBuses} onSelectBus={setSelectedBusId} searchQuery={searchQuery} selectedStopId={selectedStopId} onSelectStop={setSelectedStopId} />
          </div>
          {selectedBus && (
            <div className="map-bus-callout">
              <div className="callout-top"><strong>BUS {selectedBus.busNumber}</strong><span className="status-chip"><i />Simulated</span></div>
              <p>{selectedBus.name}</p>
              <div className="callout-stats"><span><small>Arrives</small><b>{selectedBus.etaToSourceMinutes} min</b></span><span><small>Next stop</small><b><MapPin size={14} />{selectedBus.nextStop.shortName}</b></span><span><small>To destination</small><b>{selectedBus.stopsBetween.length} stops</b></span></div>
            </div>
          )}
          <div className="map-distance"><Navigation size={15} /> City network</div>
        </section>

        <aside className="info-pane">
          <header className="info-header">
            <label className="search-box"><Search size={18} /><input aria-label="Search routes or stops" placeholder="Search routes or stops" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') handleSearchSubmit(); }} /></label>
            <button className="icon-action notification-action" type="button" aria-label={`Notifications, ${unreadCount} unread`} onClick={() => setNotificationsOpen(true)}><Bell size={20} />{unreadCount > 0 && <span className="notification-count">{unreadCount}</span>}</button>
            <button className="profile-button" type="button" aria-label="Profile"><CircleUserRound size={25} /></button>
          </header>

          <section className="selected-route-card" id="routes-section">
            <div className="route-title-row"><div><h2>{selectedBus?.name ?? 'City network'}</h2><span className="route-badge">BUS {selectedBus?.busNumber ?? 'NETWORK'}</span></div><button className="icon-action more-action" aria-label="More bus options" type="button" onClick={() => setSelectedBusId(null)}><MoreHorizontal size={21} /></button></div>
            <div className="bus-visual" aria-label="Selected bus"><div className="bus-visual-glow" /><BusFront size={142} strokeWidth={1.1} /><span className="bus-visual-label">{selectedBus?.busNumber ?? 'BUS'}</span></div>
          </section>

          <section className="arrival-card" aria-label="Next arrival">
            <div className="arrival-heading"><span>Next arrival</span><strong>{selectedBus ? `${selectedBus.etaToSourceMinutes} min` : '—'}</strong></div>
            <div className="arrival-track"><span className="track-start" /><span className="track-bus"><BusFront size={18} /></span><span className="track-end" /></div>
            <div className="arrival-labels"><span>{sourceStop.shortName}</span><span>{selectedBus?.nextStop.shortName ?? destinationStop.shortName}</span></div>
          </section>

          {selectedStop && (
            <StopDetailsCard
              stop={selectedStop}
              buses={matchedBuses}
              sourceStopId={sourceStop.id}
              destinationStopId={destinationStop.id}
              selectedBusId={selectedBus?.id ?? null}
              onSelectBus={(busId) => { setSelectedBusId(busId); handleNavigate('map-section'); }}
              onClose={() => setSelectedStopId(null)}
            />
          )}

          <section className="nearby-section" id="favourites-section">
            <div className="section-heading"><div><h3>Nearby buses</h3><p>Sorted by soonest arrival</p></div><span className="result-count">{matchedBuses.length} found</span></div>
            <div className="nearby-list">
              {matchedBuses.filter((bus) => busMatchesQuery(bus, searchQuery)).slice(0, 5).map((bus) => (
                <button type="button" className={`nearby-item ${selectedBus?.id === bus.id ? 'selected' : ''}`} key={bus.id} onClick={() => { setSelectedBusId(bus.id); handleNavigate('map-section'); }}>
                  <span className="nearby-bus-icon"><BusFront size={19} /></span><span className="nearby-copy"><strong>BUS {bus.busNumber}</strong><small>{bus.name}</small></span><span className="nearby-eta"><strong>{bus.etaToSourceMinutes} min</strong><small><i />Simulated</small></span><ChevronRight size={16} className="nearby-chevron" />
                </button>
              ))}
              {matchedBuses.length === 0 && <div className="empty-buses"><BusFront size={25} /><strong>No buses nearby right now.</strong><span>Try viewing all available routes.</span><button type="button" onClick={() => setSearchQuery('')}>View all buses</button></div>}
            </div>
          </section>

          <section className="service-row"><div className="service-icon"><Activity size={17} /></div><div><strong>Service status</strong><span>Simulated service data</span></div><span className="service-dot" /></section>

          <section className="recent-section" id="activity-section">
            <div className="section-heading"><h3>Recent activity</h3><button type="button" className="text-action" onClick={() => setNotificationsOpen(true)}>View all</button></div>
            <div className="activity-timeline">
              {notifications.slice(0, 2).map((item) => <div className="activity-item" key={item.id}><span className="activity-marker"><Clock3 size={13} /></span><div><strong>{item.title}</strong><p>{item.message}</p><small>{item.timestamp}</small></div></div>)}
            </div>
          </section>
          <footer className="panel-footer"><span>Bus Beacon</span><span>Transit data may be simulated</span><button type="button" aria-label="Settings" onClick={() => handleNavigate('settings-section')}><Settings size={16} /></button></footer>
        </aside>
      </main>

      <AnimatePresence>
        {alertBannerVisible && (
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 18 }} role="alert" className="destination-alert">
            <div className="alert-symbol"><BellRing size={20} /></div><div className="alert-copy"><strong>Your destination is approaching</strong><span>{selectedBus ? `Bus ${selectedBus.busNumber} · Next: ${destinationStop.name}` : `Approaching ${destinationStop.name}`}</span></div><button type="button" onClick={() => setAlertBannerVisible(false)} aria-label="Dismiss alert"><X size={17} /></button>
          </motion.div>
        )}
      </AnimatePresence>
      <NotificationPanel isOpen={notificationsOpen} onClose={() => setNotificationsOpen(false)} notifications={notifications} onMarkAllRead={() => setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))} onClearAll={() => setNotifications([])} />
    </div>
  );
}

export default App;
