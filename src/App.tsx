import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BellRing, X, BusFront, BookOpen, Star, GitBranch, Bell, Search, Settings, MapPin, Clock3, Navigation, MoreHorizontal, Activity, ChevronRight, CircleUserRound, ArrowLeftRight } from 'lucide-react';
import {
  KOLKATA_STOPS,
  STOP_BY_ID,
} from './data/kolkataTransit';
import {
  createTrackingSocket,
  fetchStops,
  fetchRoutesForStation,
  fetchBusesForStation,
  fetchJourneyOptions,
  fetchJourneySegment,
  type BackendConnectionStatus,
} from './services/transitApi';
import type { BusRoute, BusStop, JourneyOptionsResponse, JourneySegmentResponse, MatchedBus, TransitNotification } from './types/transit';
import { LiveMapSection } from './components/LiveMapSection';
import { AccessPortal } from './components/AccessPortal';
import { NotificationPanel } from './components/NotificationPanel';
import { StopDetailsCard } from './components/StopDetailsCard';
import { busMatchesQuery, matchingStopsOnBus } from './utils/busSearch';

function normalizeStationText(value: string): string {
  return value.toLocaleLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

function stationStatusLabel(status?: MatchedBus['stationStatus']): string {
  return ({
    APPROACHING: 'Approaching', ARRIVING: 'Arriving', AT_STATION: 'At station',
    JUST_DEPARTED: 'Just departed', PASSED: 'Passed', NOT_REACHABLE: 'Not reachable',
  } as const)[status ?? 'NOT_REACHABLE'];
}

function etaLabel(minutes?: number | null, status?: MatchedBus['stationStatus']): string {
  if (status === 'AT_STATION') return 'At stop';
  if (status === 'JUST_DEPARTED') return 'Departed';
  if (minutes == null) return status === 'PASSED' ? 'Passed' : '—';
  if (minutes < 1) return 'Under 1 min';
  return `~${Math.round(minutes)} min`;
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const tokens = normalizeStationText(query).split(' ').filter(Boolean);
  if (!tokens.length) return <>{text}</>;
  const escaped = tokens.map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(`(${escaped.join('|')})`, 'ig');
  return <>{text.split(pattern).map((part, index) => tokens.includes(normalizeStationText(part)) ? <mark key={`${part}-${index}`}>{part}</mark> : part)}</>;
}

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
  const [portalActive, setPortalActive] = useState(true);
  const [portalUser, setPortalUser] = useState<{ username: string; role: string } | null>(null);
  const [stops, setStops] = useState<BusStop[]>(KOLKATA_STOPS);
  const sourceId = 'howrah-station';
  const destinationId = 'jadavpur';
  const [selectedBusId, setSelectedBusId] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<string>('map-section');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);
  const [stationRoutes, setStationRoutes] = useState<BusRoute[]>([]);
  const [stationBuses, setStationBuses] = useState<MatchedBus[]>([]);
  const [stationLoading, setStationLoading] = useState(false);
  const [stationError, setStationError] = useState<string | null>(null);
  const [activeSuggestion, setActiveSuggestion] = useState(0);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [pickupId, setPickupId] = useState<string | null>(null);
  const [pickupQuery, setPickupQuery] = useState('');
  const [pickupOpen, setPickupOpen] = useState(false);
  const [pickupActiveSuggestion, setPickupActiveSuggestion] = useState(0);
  const [journeyOptions, setJourneyOptions] = useState<JourneyOptionsResponse | null>(null);
  const [journeyLoading, setJourneyLoading] = useState(false);
  const [journeyError, setJourneyError] = useState<string | null>(null);
  const [journeyRouteId, setJourneyRouteId] = useState<string | null>(null);
  const [journeySegment, setJourneySegment] = useState<JourneySegmentResponse | null>(null);
  const [journeySegmentLoading, setJourneySegmentLoading] = useState(false);
  const [gpsFrameNumber, setGpsFrameNumber] = useState(0);

  // Backend WebSocket state
  const [connectionStatus, setConnectionStatus] =
    useState<BackendConnectionStatus>('connecting');
  const [backendBuses, setBackendBuses] = useState<MatchedBus[] | null>(null);
  const [backendFrameFresh, setBackendFrameFresh] = useState(false);
  const socketRef = useRef<ReturnType<typeof createTrackingSocket> | null>(
    null
  );
  const selectedStationIdRef = useRef<string | null>(null);
  useEffect(() => { selectedStationIdRef.current = selectedStationId; }, [selectedStationId]);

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
          setGpsFrameNumber(frame.tick);
          setBackendFrameFresh(true);
          evaluateAlertOnBuses(frame.buses, frame.sourceId, frame.destinationId);
          const stationId = selectedStationIdRef.current;
          if (stationId) {
            void fetchBusesForStation(stationId).then((buses) => {
              if (selectedStationIdRef.current === stationId) setStationBuses(buses);
            }).catch(() => {
              // Keep the last good station frame visible if a refresh fails.
            });
          }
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

  // Display only backend-owned positions. During reconnects the last backend
  // frame remains visible; the browser does not generate competing GPS state.
  const journeyMode = Boolean(selectedStationId && pickupId);
  const journeyBuses = journeyOptions?.routes.flatMap((route) => route.buses) ?? [];
  const matchedBuses = backendBuses ?? [];
  const activeBuses = journeyMode ? journeyBuses : selectedStationId ? stationBuses : matchedBuses;
  const showingStaleBackendFrame = backendBuses !== null && !backendFrameFresh;
  const hasCurrentBackendFrame = backendBuses !== null && backendFrameFresh && connectionStatus === 'connected';

  const selectedBus = useMemo(
    () => activeBuses.find((b) => b.id === selectedBusId) ?? activeBuses[0] ?? null,
    [activeBuses, selectedBusId]
  );


  const stopById = useMemo(
    () => Object.fromEntries(stops.map((s) => [s.id, s])),
    [stops]
  );

  const selectedStop = selectedStopId
    ? (stopById[selectedStopId] ?? STOP_BY_ID[selectedStopId] ?? null)
    : null;

  const stationSuggestions = useMemo(() => {
    const query = normalizeStationText(searchQuery);
    if (!query || selectedStationId) return [];
    const tokens = query.split(' ').filter(Boolean);
    return stops.filter((stop) => {
      const haystack = normalizeStationText(`${stop.name} ${stop.shortName} ${stop.area} ${stop.id}`);
      return tokens.every((token) => haystack.includes(token));
    }).slice(0, 8);
  }, [searchQuery, stops, selectedStationId]);

  const pickupCandidates = useMemo(() => {
    if (!selectedStationId) return [];
    const allowedIds = new Set(stationRoutes.flatMap((route) => route.stopIds));
    const query = normalizeStationText(pickupQuery);
    if (!query) return [];
    return stops.filter((stop) => stop.id !== selectedStationId && allowedIds.has(stop.id) && normalizeStationText(`${stop.name} ${stop.shortName} ${stop.area} ${stop.id}`).includes(query)).slice(0, 7);
  }, [pickupQuery, selectedStationId, stationRoutes, stops]);

  useEffect(() => {
    if (!selectedStationId || !pickupId) { setJourneyOptions(null); setJourneyRouteId(null); setJourneySegment(null); return; }
    let cancelled = false;
    setJourneyLoading(true);
    setJourneyError(null);
    fetchJourneyOptions(pickupId, selectedStationId).then((data) => {
      if (cancelled) return;
      setJourneyOptions(data);
      setJourneyRouteId((current) => current && data.routes.some((route) => route.id === current) ? current : data.routes.find((route) => route.buses.length)?.id ?? data.routes[0]?.id ?? null);
      const nextBus = data.routes.flatMap((route) => route.buses)[0];
      if (nextBus) setSelectedBusId((current) => current && data.routes.some((route) => route.buses.some((bus) => bus.id === current)) ? current : nextBus.id);
    }).catch((error) => { if (!cancelled) { setJourneyOptions(null); setJourneyError(error instanceof Error ? error.message : 'Unable to calculate this journey.'); } }).finally(() => { if (!cancelled) setJourneyLoading(false); });
    return () => { cancelled = true; };
  }, [selectedStationId, pickupId, gpsFrameNumber]);

  useEffect(() => {
    if (!journeyMode || !journeyRouteId || !pickupId || !selectedStationId) { setJourneySegment(null); return; }
    let cancelled = false;
    setJourneySegment(null);
    setJourneySegmentLoading(true);
    fetchJourneySegment(journeyRouteId, pickupId, selectedStationId).then((data) => { if (!cancelled) setJourneySegment(data); }).catch((error) => { if (!cancelled) { setJourneySegment(null); setJourneyError(error instanceof Error ? error.message : 'Unable to load the road route.'); } }).finally(() => { if (!cancelled) setJourneySegmentLoading(false); });
    return () => { cancelled = true; };
  }, [journeyMode, journeyRouteId, pickupId, selectedStationId]);

  const selectStation = async (station: BusStop) => {
    setSearchQuery(station.name);
    setSuggestionsOpen(false);
    setActiveSuggestion(0);
    setSelectedStationId(station.id);
    setJourneySegment(null);
    setSelectedStopId(station.id);
    setSelectedBusId(null);
    setStationRoutes([]);
    setStationBuses([]);
    setStationError(null);
    setStationLoading(true);
    handleNavigate('map-section');
    try {
      const [routes, buses] = await Promise.all([
        fetchRoutesForStation(station.id),
        fetchBusesForStation(station.id),
      ]);
      setStationRoutes(routes);
      setStationBuses(buses);
    } catch (error) {
      setStationError(error instanceof Error ? error.message : 'Unable to load station services.');
    } finally {
      setStationLoading(false);
    }
  };

  const selectPickup = (station: BusStop) => {
    setPickupId(station.id);
    setJourneySegment(null);
    setPickupQuery(station.name);
    setPickupOpen(false);
    setPickupActiveSuggestion(0);
    setSelectedBusId(null);
    setSelectedStopId(station.id);
  };

  const clearPickup = () => {
    setPickupId(null);
    setPickupQuery('');
    setJourneyOptions(null);
    setJourneySegment(null);
    setJourneyRouteId(null);
    setJourneyError(null);
  };

  const swapStations = () => {
    const currentPickup = pickupId ? (stopById[pickupId] ?? STOP_BY_ID[pickupId]) : null;
    const currentDestination = selectedStationId ? (stopById[selectedStationId] ?? STOP_BY_ID[selectedStationId]) : null;
    if (!currentPickup || !currentDestination) return;
    setPickupId(currentDestination.id);
    setPickupQuery(currentDestination.name);
    void selectStation(currentPickup);
  };

  // Enter selects the highlighted station suggestion; legacy bus search remains available when no station matches.
  const handleSearchSubmit = () => {
    const suggestion = stationSuggestions[activeSuggestion] ?? stationSuggestions[0];
    if (suggestion) {
      void selectStation(suggestion);
      return;
    }
    const query = searchQuery.trim();
    if (!query) return;
    const bus = matchedBuses.find((b) => busMatchesQuery(b, query));
    if (!bus) return;
    setSelectedStationId(null);
    setSelectedBusId(bus.id);
    setSelectedStopId(matchingStopsOnBus(bus, query)[0]?.id ?? null);
    handleNavigate('map-section');
  };

  const focusedStation = selectedStationId ? (stopById[selectedStationId] ?? STOP_BY_ID[selectedStationId] ?? null) : null;
  const sourceStop = (journeyMode && pickupId ? (stopById[pickupId] ?? STOP_BY_ID[pickupId]) : null) ?? focusedStation ?? stopById[sourceId] ?? STOP_BY_ID[sourceId] ?? stops[0] ?? KOLKATA_STOPS[0];
  const destinationStop = (selectedStationId ? focusedStation : null) ?? selectedBus?.destinationStop ?? stopById[destinationId] ?? STOP_BY_ID[destinationId] ?? stops[1] ?? KOLKATA_STOPS[1];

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


  if (portalActive) return <AccessPortal onPassengerContinue={(user) => { setPortalUser(user); setPortalActive(false); }} />;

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
                      ? 'Connecting to GPS feed'
                      : 'GPS feed offline · retrying'}
            </span>
          </div>
          <div className="map-canvas-wrap">
            <LiveMapSection selectedBus={selectedBus} sourceStop={sourceStop} destinationStop={destinationStop} buses={activeBuses} onSelectBus={(busId) => { setSelectedBusId(busId); if (journeyMode) setJourneyRouteId(busId); }} searchQuery={searchQuery} selectedStopId={selectedStopId} onSelectStop={setSelectedStopId} focusStop={focusedStation} journeyMode={journeyMode} journeySegment={journeySegment} journeySegmentLoading={journeySegmentLoading} />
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
            <div className="station-search-wrap">
              <label className="search-box"><Search size={18} /><input aria-label="Search stations" role="combobox" aria-autocomplete="list" aria-expanded={suggestionsOpen && stationSuggestions.length > 0} aria-controls="station-suggestions" aria-activedescendant={stationSuggestions[activeSuggestion] ? `station-option-${stationSuggestions[activeSuggestion].id}` : undefined} placeholder="Search a station or area" value={searchQuery} onFocus={() => setSuggestionsOpen(true)} onBlur={() => window.setTimeout(() => setSuggestionsOpen(false), 120)} onChange={(e) => { setSearchQuery(e.target.value); setSelectedStationId(null); setSelectedStopId(null); setStationRoutes([]); setStationBuses([]); setStationError(null); setActiveSuggestion(0); setSuggestionsOpen(true); }} onKeyDown={(e) => { if (e.key === 'ArrowDown' && stationSuggestions.length) { e.preventDefault(); setActiveSuggestion((v) => Math.min(v + 1, stationSuggestions.length - 1)); } else if (e.key === 'ArrowUp' && stationSuggestions.length) { e.preventDefault(); setActiveSuggestion((v) => Math.max(0, v - 1)); } else if (e.key === 'Escape') { setSuggestionsOpen(false); } else if (e.key === 'Enter') { e.preventDefault(); handleSearchSubmit(); } }} /></label>
              {suggestionsOpen && searchQuery.trim() && !selectedStationId && <div className="station-suggestions" id="station-suggestions" role="listbox">
                {stationSuggestions.length ? stationSuggestions.map((station, index) => <button type="button" role="option" aria-selected={index === activeSuggestion} id={`station-option-${station.id}`} key={station.id} className={index === activeSuggestion ? 'active' : ''} onMouseEnter={() => setActiveSuggestion(index)} onMouseDown={(event) => event.preventDefault()} onClick={() => void selectStation(station)}><MapPin size={15} /><span><strong><HighlightMatch text={station.name} query={searchQuery} /></strong><small>{station.area}</small></span></button>) : <div className="station-suggestion-empty">No matching stations found</div>}
              </div>}
            </div>
            <button className="icon-action notification-action" type="button" aria-label={`Notifications, ${unreadCount} unread`} onClick={() => setNotificationsOpen(true)}><Bell size={20} />{unreadCount > 0 && <span className="notification-count">{unreadCount}</span>}</button>
            <button className="profile-button" type="button" aria-label={`Profile: ${portalUser?.username ?? 'Passenger'}; sign out`} title={`${portalUser?.username ?? 'Passenger'} · Sign out`} onClick={() => setPortalActive(true)}><CircleUserRound size={25} /></button>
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

          <section className="journey-planner" aria-label="Journey planner">
            <div className="journey-planner-heading"><div><h3>Journey planner</h3><p>{selectedStationId ? 'Choose where you will board' : 'Select a destination above to begin'}</p></div>{pickupId && <button type="button" className="text-action" onClick={clearPickup}>Clear pickup</button>}</div>
            <div className="journey-station-row"><span className="journey-station-dot pickup-dot" /><div className="journey-pickup-wrap"><label className="journey-field-label" htmlFor="pickup-station">Pickup station</label><input id="pickup-station" role="combobox" aria-autocomplete="list" aria-expanded={pickupOpen && pickupCandidates.length > 0} placeholder={selectedStationId ? 'Search a boarding station' : 'Choose destination first'} value={pickupQuery} disabled={!selectedStationId} onFocus={() => setPickupOpen(true)} onBlur={() => window.setTimeout(() => setPickupOpen(false), 120)} onChange={(event) => { setPickupQuery(event.target.value); setPickupId(null); setPickupActiveSuggestion(0); setPickupOpen(true); }} onKeyDown={(event) => { if (event.key === 'ArrowDown' && pickupCandidates.length) { event.preventDefault(); setPickupActiveSuggestion((value) => Math.min(value + 1, pickupCandidates.length - 1)); } else if (event.key === 'ArrowUp' && pickupCandidates.length) { event.preventDefault(); setPickupActiveSuggestion((value) => Math.max(0, value - 1)); } else if (event.key === 'Enter' && pickupCandidates.length) { event.preventDefault(); selectPickup(pickupCandidates[pickupActiveSuggestion] ?? pickupCandidates[0]); } else if (event.key === 'Escape') setPickupOpen(false); }} />{pickupOpen && pickupQuery.trim() && !pickupId && <div className="station-suggestions pickup-suggestions" role="listbox">{pickupCandidates.length ? pickupCandidates.map((station, index) => <button type="button" role="option" aria-selected={index === pickupActiveSuggestion} key={station.id} className={index === pickupActiveSuggestion ? 'active' : ''} onMouseEnter={() => setPickupActiveSuggestion(index)} onMouseDown={(event) => event.preventDefault()} onClick={() => selectPickup(station)}><MapPin size={15} /><span><strong>{station.name}</strong><small>{station.area}</small></span></button>) : <div className="station-suggestion-empty">No boarding stations on routes serving this destination</div>}</div>}</div></div>
            <div className="journey-station-row"><span className="journey-station-dot destination-dot" /><div><span className="journey-field-label">Destination</span><strong className="journey-destination-name">{focusedStation?.name ?? 'Not selected'}</strong></div>{pickupId && selectedStationId && <button type="button" className="journey-swap" aria-label="Swap pickup and destination" title="Swap stations" onClick={swapStations}><ArrowLeftRight size={16} /></button>}</div>
            {!selectedStationId && <div className="journey-state">Search for and select your destination above.</div>}
            {selectedStationId && !pickupId && <div className="journey-state">Pick a boarding station to see only buses and roads for that journey.</div>}
            {journeyLoading && <div className="journey-state">Finding routes and buses…</div>}
            {journeyError && <div className="journey-state error">{journeyError}</div>}
            {journeyMode && journeyOptions && <>
              {journeyOptions.routes.length === 0 && !journeyLoading && <div className="journey-state">No direct route serves both selected stations in this direction.</div>}
              {journeyOptions.routes.map((route) => <div className={`journey-option ${journeyRouteId === route.id ? 'selected' : ''}`} key={route.id}>
                <button type="button" className="journey-route-select" aria-label={`Track route ${route.busNumber} on map`} onClick={() => { setJourneyRouteId(route.id); setSelectedBusId(route.buses[0]?.id ?? null); handleNavigate('map-section'); }}><span className="station-route-number">{route.busNumber}</span><span><strong>{route.name}</strong><small>{sourceStop.shortName} → {destinationStop.shortName}</small></span><span className="journey-route-track">Track route <Navigation size={13} /></span></button>
                {journeyRouteId === route.id && journeySegment && <><div className="journey-segment-meta"><span>{(journeySegment.distanceMeters / 1000).toFixed(1)} km</span><span>~{journeySegment.estimatedDurationMinutes} min</span><span>{journeySegment.intermediateStops.length} stops</span></div>{journeySegment.intermediateStops.length > 0 && <div className="journey-stop-names">Via {journeySegment.intermediateStops.map((stop) => stop.shortName).join(' · ')}</div>}</>}
                {route.buses.map((bus) => <button type="button" className={`journey-bus-option ${selectedBus?.id === bus.id ? 'selected' : ''}`} key={bus.id} onClick={() => { setJourneyRouteId(route.id); setSelectedBusId(bus.id); handleNavigate('map-section'); }}><BusFront size={15} /><span><strong>Bus {bus.busNumber}</strong><small>{stationStatusLabel(bus.stationStatus)} · {bus.directionOfTravel}</small></span><b>{etaLabel(bus.etaToStationMinutes, bus.stationStatus)}</b></button>)}
                {!route.buses.length && <div className="journey-state">No simulated vehicle is currently assigned to this route. You can still select the route above to view its road path on the map.</div>}
              </div>)}
            </>}
          </section>

          {selectedStop && (
            <StopDetailsCard
              stop={selectedStop}
              buses={activeBuses}
              sourceStopId={sourceStop.id}
              destinationStopId={destinationStop.id}
              selectedBusId={selectedBus?.id ?? null}
              onSelectBus={(busId) => { setSelectedBusId(busId); handleNavigate('map-section'); }}
              onClose={() => setSelectedStopId(null)}
            />
          )}

          {selectedStationId && !journeyMode && <section className="station-routes-panel" aria-live="polite">
            <div className="section-heading"><div><h3>Routes at {focusedStation?.shortName ?? 'station'}</h3><p>{stationLoading ? 'Finding every mapped route…' : `${stationRoutes.length} routes serve this station`}</p></div><button type="button" className="text-action" onClick={() => { setSelectedStationId(null); setSelectedStopId(null); setStationRoutes([]); setStationBuses([]); setSearchQuery(''); clearPickup(); }}>Clear</button></div>
            {stationLoading && <div className="station-state">Loading routes and simulated bus positions…</div>}
            {stationError && <div className="station-state error">{stationError}</div>}
            {!stationLoading && !stationError && stationRoutes.length === 0 && <div className="station-state">No mapped routes currently list this station.</div>}
            <div className="station-route-list">{stationRoutes.map((route) => {
              const bus = stationBuses.find((item) => item.id === route.id);
              return <button type="button" key={route.id} className={`station-route-item ${selectedBus?.id === route.id ? 'selected' : ''}`} onClick={() => { if (bus) { setSelectedBusId(bus.id); handleNavigate('map-section'); } }} disabled={!bus}>
                <span className="station-route-number">{route.busNumber}</span><span className="station-route-copy"><strong>{route.name}</strong><small>{bus?.directionOfTravel ?? `${route.originTerminal ?? route.stopIds[0]} → ${route.destinationTerminal ?? route.stopIds[route.stopIds.length - 1]}`}</small>{bus && <motion.small key={bus.stationStatus} initial={{ opacity: 0.55 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>{stationStatusLabel(bus.stationStatus)} · {etaLabel(bus.etaToStationMinutes, bus.stationStatus)} · {bus.currentSpeedKph?.toFixed(0) ?? '—'} km/h</motion.small>}</span><span className="station-route-meta">{bus ? 'Track bus' : 'No vehicle'}</span>
              </button>;
            })}</div>
          </section>}

          <section className="nearby-section" id="favourites-section">
            <div className="section-heading"><div><h3>Nearby buses</h3><p>Sorted by soonest arrival</p></div><span className="result-count">{activeBuses.length} found</span></div>
            <div className="nearby-list">
              {activeBuses.filter((bus) => selectedStationId || busMatchesQuery(bus, searchQuery)).slice(0, 5).map((bus) => (
                <button type="button" className={`nearby-item ${selectedBus?.id === bus.id ? 'selected' : ''}`} key={bus.id} onClick={() => { setSelectedBusId(bus.id); handleNavigate('map-section'); }}>
                  <span className="nearby-bus-icon"><BusFront size={19} /></span><span className="nearby-copy"><strong>BUS {bus.busNumber}</strong><small>{bus.name}</small>{selectedStationId && <motion.small key={bus.stationStatus} initial={{ opacity: 0.55 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>{stationStatusLabel(bus.stationStatus)} · {bus.currentSpeedKph?.toFixed(0) ?? '—'} km/h · {bus.directionOfTravel}</motion.small>}</span><span className="nearby-eta"><strong>{selectedStationId ? etaLabel(bus.etaToStationMinutes, bus.stationStatus) : `${bus.etaToSourceMinutes} min`}</strong><small><i />{selectedStationId ? (bus.lastGpsUpdate ? new Date(bus.lastGpsUpdate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'GPS pending') : 'Live GPS'}</small></span><ChevronRight size={16} className="nearby-chevron" />
                </button>
              ))}
              {activeBuses.length === 0 && !stationLoading && <div className="empty-buses"><BusFront size={25} /><strong>No buses nearby right now.</strong><span>Try viewing all available routes.</span><button type="button" onClick={() => setSearchQuery('')}>View all buses</button></div>}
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
