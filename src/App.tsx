import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { useJourneySearch } from './hooks/useJourneySearch';
import { AnimatePresence, motion } from 'framer-motion';
import { flushSync } from 'react-dom';
import yellowCoachImage from './assets/yellow-coach.png';
import { BellRing, X, BusFront, BookOpen, Star, Bell, Search, Settings, MapPin, Navigation, MoreHorizontal, ChevronRight, CircleUserRound, ArrowLeftRight, LogOut, ChevronDown, ShieldCheck, Volume2, VolumeX, Sun, Moon, WifiOff, Signal, RefreshCw } from 'lucide-react';
import {
  KOLKATA_STOPS,
  STOP_BY_ID,
} from './data/kolkataTransit';
import {
  createTrackingSocket,
  fetchStops,
  fetchRoutesForStation,
  fetchBusesForStation,
  fetchJourneySegment,
  type BackendConnectionStatus,
} from './services/transitApi';
import type { BusRoute, BusStop, JourneySegmentResponse, MatchedBus, TransitNotification } from './types/transit';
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
      'Vehicle positions are simulated along approximate road geometry. They are not verified WBTC live GPS.',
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
  const [portalUser, setPortalUser] = useState<{ id: number; username: string; role: string; display_name: string } | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try { return localStorage.getItem('busbeacon_theme') === 'dark' ? 'dark' : 'light'; } catch { return 'light'; }
  });
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const [stops, setStops] = useState<BusStop[]>(KOLKATA_STOPS);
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
  const [destinationQuery, setDestinationQuery] = useState('');
  const [destinationOpen, setDestinationOpen] = useState(false);
  const [destinationActiveSuggestion, setDestinationActiveSuggestion] = useState(0);
  const [journeyError, setJourneyError] = useState<string | null>(null);
  const [journeyRouteId, setJourneyRouteId] = useState<string | null>(null);
  const [journeySegment, setJourneySegment] = useState<JourneySegmentResponse | null>(null);
  const [journeySegmentLoading, setJourneySegmentLoading] = useState(false);
  const [gpsFrameNumber, setGpsFrameNumber] = useState(0);
  const { current: journeyOptions, shown: shownJourney, loading: journeyLoading, error: searchError, reset: resetJourney, retry: retryJourney } = useJourneySearch(pickupId, selectedStationId, gpsFrameNumber);
  const stationRequestRef = useRef(0);

  // Show the dedicated offline screen only when the browser reports no network.
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Backend WebSocket state
  const [connectionStatus, setConnectionStatus] =
    useState<BackendConnectionStatus>('offline');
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
  const [arrivalSoundEnabled, setArrivalSoundEnabled] = useState<boolean>(() => {
    try { return localStorage.getItem('busbeacon_arrival_sound') !== 'off'; } catch { return true; }
  });
  const audioContextRef = useRef<AudioContext | null>(null);

  // Refs for fresh values inside WebSocket / timer callbacks
  const alertArmedRef = useRef(alertArmed);
  const triggeredKeyRef = useRef(triggeredJourneyKey);
  const selectedBusIdRef = useRef(selectedBusId);

  useEffect(() => {
    alertArmedRef.current = alertArmed;
    triggeredKeyRef.current = triggeredJourneyKey;
    selectedBusIdRef.current = selectedBusId;
 }, [alertArmed, triggeredJourneyKey, selectedBusId]);

  // Notification Panel state
  const [notificationsOpen, setNotificationsOpen] = useState<boolean>(false);
  const [notifications, setNotifications] = useState<TransitNotification[]>(() => {
    try {
      const saved = localStorage.getItem('busbeacon_notifications');
      return saved ? JSON.parse(saved) as TransitNotification[] : INITIAL_NOTIFICATIONS;
    } catch { return INITIAL_NOTIFICATIONS; }
  });

  useEffect(() => {
    try { localStorage.setItem('busbeacon_notifications', JSON.stringify(notifications)); } catch { /* Storage may be unavailable; in-memory notifications still work. */ }
  }, [notifications]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) setProfileMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setProfileMenuOpen(false); };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('mousedown', onPointerDown); document.removeEventListener('keydown', onKeyDown); };
  }, [profileMenuOpen]);

  const playArrivalTone = useCallback(() => {
    if (!arrivalSoundEnabled || typeof window === 'undefined') return;
    try {
      const AudioContextClass = window.AudioContext;
      if (!AudioContextClass) return;
      const context = audioContextRef.current ?? new AudioContextClass();
      audioContextRef.current = context;
      if (context.state === 'suspended') void context.resume();
      const startAt = context.currentTime + 0.03;
      [880, 1174.66].forEach((frequency, index) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, startAt + index * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.12, startAt + index * 0.16 + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + index * 0.16 + 0.22);
        oscillator.connect(gain); gain.connect(context.destination);
        oscillator.start(startAt + index * 0.16);
        oscillator.stop(startAt + index * 0.16 + 0.24);
      });
    } catch { /* Audio is optional; visual and in-app alerts remain available. */ }
  }, [arrivalSoundEnabled]);

  const toggleArrivalSound = useCallback(() => {
    setArrivalSoundEnabled((enabled) => {
      const next = !enabled;
      try { localStorage.setItem('busbeacon_arrival_sound', next ? 'on' : 'off'); } catch { /* Keep in-memory preference. */ }
      if (next && typeof window !== 'undefined' && window.AudioContext) {
        try {
          const context = audioContextRef.current ?? new window.AudioContext();
          audioContextRef.current = context;
          if (context.state === 'suspended') void context.resume();
        } catch { /* Browser may not support audio. */ }
      }
      return next;
    });
  }, []);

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
        playArrivalTone();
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
    [pushNotification, playArrivalTone]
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
  
  // Connect to FastAPI WebSocket only when a complete journey is selected
  useEffect(() => {
    if (!pickupId || !selectedStationId) {
      setConnectionStatus('offline');
      setBackendFrameFresh(false);
      setBackendBuses(null);
      return;
    }

    const socket = createTrackingSocket(
      pickupId,
      selectedStationId,
      {
        onFrame: (frame) => {
          setBackendBuses(frame.buses);
          setGpsFrameNumber(frame.tick);
          setBackendFrameFresh(true);
          evaluateAlertOnBuses(frame.buses, frame.sourceId, frame.destinationId);
        },
        onStatusChange: (status) => {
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
  }, [pickupId, selectedStationId, evaluateAlertOnBuses]);


  // Display only backend-owned positions. During reconnects the last backend
  // frame remains visible; the browser does not generate competing GPS state.
  const journeyMode = Boolean(selectedStationId && pickupId);
  const matchedBuses = backendBuses ?? [];
  const activeBuses = journeyMode
    ? (journeyOptions?.routes.find((route) => route.id === journeyRouteId)?.buses ?? [])
    : selectedStationId ? stationBuses : matchedBuses;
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
    const allowedIds = selectedStationId ? new Set(stationRoutes.flatMap((route) => route.stopIds)) : null;
    const query = normalizeStationText(pickupQuery);
    if (!query) return [];
    return stops.filter((stop) => stop.id !== selectedStationId && (!allowedIds || allowedIds.has(stop.id)) && normalizeStationText(`${stop.name} ${stop.shortName} ${stop.area} ${stop.id}`).includes(query)).slice(0, 7);
  }, [pickupQuery, selectedStationId, stationRoutes, stops]);

  const destinationCandidates = useMemo(() => {
    const allowedIds = pickupId ? new Set(stationRoutes.flatMap((route) => route.stopIds)) : null;
    const query = normalizeStationText(destinationQuery);
    if (!query) return [];
    return stops.filter((stop) => stop.id !== pickupId && (!allowedIds || allowedIds.has(stop.id)) && normalizeStationText(`${stop.name} ${stop.shortName} ${stop.area} ${stop.id}`).includes(query)).slice(0, 7);
  }, [destinationQuery, pickupId, stationRoutes, stops]);

  // Keep the selected route and bus stable across refreshes.
  useEffect(() => {
    if (!journeyOptions) return;
    const { routes } = journeyOptions;
    setJourneyRouteId((id) => id && routes.some((r) => r.id === id) ? id : routes.find((r) => r.buses.length)?.id ?? routes[0]?.id ?? null);
    const buses = routes.flatMap((r) => r.buses);
    if (buses.length) setSelectedBusId((id) => id && buses.some((bus) => bus.id === id) ? id : buses[0].id);
  }, [journeyOptions]);

  const activeRouteId = journeyOptions?.routes.some((r) => r.id === journeyRouteId) ? journeyRouteId : null;
  useEffect(() => {
    setJourneySegment(null);
    setJourneyError(null);
    if (!activeRouteId || !pickupId || !selectedStationId) { setJourneySegmentLoading(false); return; }
    const controller = new AbortController();
    setJourneySegmentLoading(true);
    fetchJourneySegment(activeRouteId, pickupId, selectedStationId, controller.signal)
      .then((data) => { if (!controller.signal.aborted) { setJourneySegment(data); setJourneySegmentLoading(false); } })
      .catch((error) => { if (!controller.signal.aborted) { setJourneyError(error instanceof Error ? error.message : 'Unable to load the road route.'); setJourneySegmentLoading(false); } });
    return () => controller.abort();
  }, [activeRouteId, pickupId, selectedStationId]);

  const selectStation = async (station: BusStop) => {
    setSearchQuery(station.name);
    setSuggestionsOpen(false);
    setActiveSuggestion(0);
    setSelectedStationId(station.id);
    setDestinationQuery(station.name);
    setDestinationOpen(false);
    setJourneySegment(null);
    setSelectedStopId(station.id);
    setSelectedBusId(null);
    setStationRoutes([]);
    setStationBuses([]);
    setStationError(null);
    setStationLoading(true);
    handleNavigate('map-section');
    const request = ++stationRequestRef.current;
    try {
      const [routes, buses] = await Promise.all([
        fetchRoutesForStation(station.id),
        fetchBusesForStation(station.id),
      ]);
      if (request !== stationRequestRef.current) return;
      setStationRoutes(routes);
      setStationBuses(buses);
    } catch (error) {
      if (request !== stationRequestRef.current) return;
      setStationError(error instanceof Error ? error.message : 'Unable to load station services.');
    } finally {
      if (request === stationRequestRef.current) setStationLoading(false);
    }
  };

  const selectPickup = (station: BusStop) => {
    setPickupId(station.id);
    if (!selectedStationId) {
      setStationRoutes([]);
      fetchRoutesForStation(station.id).then(setStationRoutes).catch(() => setStationRoutes([]));
    }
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
    resetJourney();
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
    setDestinationQuery('');
    setSelectedBusId(bus.id);
    setSelectedStopId(matchingStopsOnBus(bus, query)[0]?.id ?? null);
    handleNavigate('map-section');
  };

const focusedStation = selectedStationId
  ? (stopById[selectedStationId] ?? STOP_BY_ID[selectedStationId] ?? null)
  : null;

const sourceStop = journeyMode && pickupId
  ? (stopById[pickupId] ?? STOP_BY_ID[pickupId] ?? null)
  : null;

const destinationStop = journeyMode && selectedStationId
  ? focusedStation
  : selectedBus?.destinationStop ?? null;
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



const toggleTheme = (event: ReactMouseEvent<HTMLButtonElement>) => {
  const nextTheme = theme === 'light' ? 'dark' : 'light';

  try {
    localStorage.setItem('busbeacon_theme', nextTheme);
  } catch {
    // Theme still works for this session.
  }

  const startViewTransition = (
    document as Document & {
      startViewTransition?: (callback: () => void) => { ready: Promise<void> };
    }
  ).startViewTransition;

  const applyTheme = () => setTheme(nextTheme);

  if (
    !startViewTransition ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    applyTheme();
    return;
  }

  const bounds = event.currentTarget.getBoundingClientRect();
  const x = bounds.left + bounds.width / 2;
  const y = bounds.top + bounds.height / 2;

  const endRadius =
    Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    ) + 24;

  const transition = startViewTransition.call(document, () => {
    flushSync(applyTheme);
  });

  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
         duration: 1000,
  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  pseudoElement: '::view-transition-new(root)',
        }
      );
    })
    .catch(() => {
      // The theme change still applies if the animation cannot run.
    });
};


  const handleSignOut = () => {
    if (!window.confirm('Sign out of Bus Beacon? Your account and saved data will not be deleted.')) return;
    sessionStorage.removeItem('busbeacon_token');
    setPortalUser(null);
    setProfileMenuOpen(false);
    setSelectedBusId(null);
    setSelectedStationId(null);
    setPickupId(null);
    setPickupQuery('');
    resetJourney();
    setJourneySegment(null);
    setPortalActive(true);
  };

  if (!isOnline) {
    return (
      <main className="network-error-page">
        <header className="network-error-header">
          <a className="network-error-brand" href="/" aria-label="Bus Beacon home">
            <span className="network-error-brand-icon"><BusFront size={34} strokeWidth={2.6} /></span>
            <span>Bus <strong>Beacon</strong></span>
          </a>
          <div className="network-error-status"><span /> Connection interrupted</div>
        </header>

        <section className="network-error-main" aria-labelledby="network-error-title">
          <div className="network-error-visual" aria-hidden="true">
            <div className="network-error-skyline skyline-one" />
            <div className="network-error-skyline skyline-two" />
            <div className="network-error-wifi"><WifiOff size={142} strokeWidth={1.7} /></div>
            <span className="network-error-cross">×</span>
            <div className="network-error-road-glow" />
            <div className="network-error-bus">
              <img src={yellowCoachImage} alt="" />
            </div>
            <span className="network-error-bus-label">BUS BEACON</span>
          </div>

          <div className="network-error-copy">
            <p className="network-error-eyebrow">CONNECTION LOST</p>
            <h1 id="network-error-title">404</h1>
            <h2>No Internet <span>Connection</span></h2>
            <p className="network-error-description">
              It looks like you’re offline. Please check your internet connection and try again.
            </p>
            <button
              type="button"
              className="network-error-retry"
              onClick={() => {
                if (navigator.onLine) window.location.reload();
              }}
            >
              <RefreshCw size={21} strokeWidth={2.7} />
              Try Again
            </button>
            <p className="network-error-waiting">Waiting for your connection</p>
          </div>
        </section>

        <section className="network-error-steps" aria-label="Connection troubleshooting">
          <div><WifiOff size={31} /><span>Check your<br />network connection</span></div>
          <div><Signal size={31} /><span>Make sure you have<br />internet access</span></div>
          <div><BusFront size={31} /><span>Then click “Try Again”</span></div>
        </section>

        <footer className="network-error-footer">
          <span>Bus Beacon</span><i /> <span>Delhi NCR’s Smart Bus Companion</span>
        </footer>
      </main>
    );
  }

  if (portalActive) return <AccessPortal theme={theme} onToggleTheme={toggleTheme} onPassengerContinue={(user) => { setPortalUser(user); setPortalActive(false); }} />;

  return (
    <div className="beacon-app" data-theme={theme}>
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
            <LiveMapSection selectedBus={selectedBus} sourceStop={sourceStop} destinationStop={destinationStop} buses={activeBuses} onSelectBus={(busId) => { setSelectedBusId(busId); if (journeyMode) { const owningRoute = journeyOptions?.routes.find((route) => route.buses.some((bus) => bus.id === busId)); if (owningRoute) setJourneyRouteId(owningRoute.id); } }} searchQuery={searchQuery} selectedStopId={selectedStopId} onSelectStop={setSelectedStopId} focusStop={focusedStation} journeyMode={journeyMode} journeySegment={journeySegment} journeySegmentLoading={journeySegmentLoading} />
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
            <button className="theme-toggle" type="button" onClick={toggleTheme} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`} aria-pressed={theme === 'dark'} title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}>{theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}</button>
            <div className="profile-menu-wrap" ref={profileMenuRef}>
              <button className="profile-button" type="button" aria-haspopup="menu" aria-expanded={profileMenuOpen} aria-label="Open account menu" title="Account menu" onClick={() => setProfileMenuOpen((open) => !open)}><CircleUserRound size={23} /><ChevronDown size={13} /></button>
              {profileMenuOpen && <div className="profile-dropdown" role="menu" aria-label="Account menu">
                <div className="profile-dropdown-user"><span className="profile-avatar"><CircleUserRound size={21}/></span><span className="profile-user-copy"><strong>{portalUser?.display_name ?? portalUser?.username ?? 'Passenger'}</strong><small><CircleUserRound size={12}/>{portalUser?.username ?? 'Signed-in account'}</small><em><ShieldCheck size={12}/>{portalUser?.role ?? 'passenger'}</em></span></div>
                <div className="profile-dropdown-divider"/>
                <button type="button" role="menuitem" className="profile-signout" onClick={handleSignOut}><LogOut size={16}/>Sign out</button>
              </div>}
            </div>
          </header>

          <section className="selected-route-card" id="routes-section">
            <div className="route-title-row"><div><h2>{selectedBus?.name ?? 'City network'}</h2><span className="route-badge">BUS {selectedBus?.busNumber ?? 'NETWORK'}</span></div><button className="icon-action more-action" aria-label="More bus options" type="button" onClick={() => setSelectedBusId(null)}><MoreHorizontal size={21} /></button></div>
            <div className="bus-visual" aria-label="Selected bus"><div className="bus-visual-glow" /><img className="bus-visual-coach" src={yellowCoachImage} alt="Yellow coach bus" /></div>
          </section>

          <section className="arrival-card" aria-label="Next arrival">
            <div className="arrival-heading"><span>Next arrival</span><div className="arrival-heading-actions"><button type="button" className={`arrival-sound-toggle ${arrivalSoundEnabled ? 'is-enabled' : ''}`} onClick={toggleArrivalSound} aria-label={arrivalSoundEnabled ? 'Mute arrival sound' : 'Enable arrival sound'} aria-pressed={arrivalSoundEnabled} title={arrivalSoundEnabled ? 'Arrival sound on' : 'Arrival sound off'}>{arrivalSoundEnabled ? <Volume2 size={15}/> : <VolumeX size={15}/>}</button><strong>{selectedBus ? `${selectedBus.etaToSourceMinutes} min` : '—'}</strong></div></div>
            <div
              className={`arrival-track${selectedBus && Number.isFinite(selectedBus.journeyProgressPercent) ? ' has-progress' : ''}`}
              role="progressbar"
              aria-label="Selected bus journey progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={selectedBus && Number.isFinite(selectedBus.journeyProgressPercent)
                ? Math.max(0, Math.min(100, selectedBus.journeyProgressPercent))
                : undefined}
            >
              <div className="arrival-progress-rail" aria-hidden="true">
                {selectedBus && Number.isFinite(selectedBus.journeyProgressPercent) && (
                  <span
                    className="arrival-progress-completed"
                    style={{ width: `${Math.max(0, Math.min(100, selectedBus.journeyProgressPercent))}%` }}
                  />
                )}
                <span className="track-start" />
                {selectedBus && Number.isFinite(selectedBus.journeyProgressPercent) && (
                  <span
                    className="track-bus"
                    style={{ left: `${Math.max(0, Math.min(100, selectedBus.journeyProgressPercent))}%` }}
                  >
                    <BusFront size={22} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                )}
                <span className="track-end" />
              </div>
            </div>
            
          </section>
{sourceStop && destinationStop && (
  <div className="arrival-labels">
    <span>{sourceStop.shortName}</span>
    <span>{destinationStop.shortName}</span>
  </div>
)}

          <section className="journey-planner" aria-label="Journey planner">
            <div className="journey-planner-heading"><div><h3>Journey planner</h3><p>Choose either field first — you can set pickup or destination in any order.</p><p className="journey-searching" role="status">{journeyLoading ? 'Finding routes and buses…' : ''}</p></div><div className="journey-clear-actions">{pickupId && <button type="button" className="text-action" onClick={clearPickup}>Clear pickup</button>}{selectedStationId && <button type="button" className="text-action" onClick={() => { setSelectedStationId(null); setDestinationQuery(''); resetJourney(); setJourneySegment(null); setJourneyRouteId(null); if (pickupId) fetchRoutesForStation(pickupId).then(setStationRoutes).catch(() => setStationRoutes([])); }}>Clear destination</button>}</div></div>
            <div className="journey-station-row"><span className="journey-station-dot pickup-dot" /><div className="journey-pickup-wrap"><label className="journey-field-label" htmlFor="pickup-station">Pickup station</label><input id="pickup-station" role="combobox" aria-autocomplete="list" aria-expanded={pickupOpen && pickupCandidates.length > 0} placeholder="Search pickup station" value={pickupQuery} onFocus={() => setPickupOpen(true)} onBlur={() => window.setTimeout(() => setPickupOpen(false), 120)} onChange={(event) => { setPickupQuery(event.target.value); setPickupId(null); setPickupActiveSuggestion(0); setPickupOpen(true); setJourneySegment(null); }} onKeyDown={(event) => { if (event.key === 'ArrowDown' && pickupCandidates.length) { event.preventDefault(); setPickupActiveSuggestion((value) => Math.min(value + 1, pickupCandidates.length - 1)); } else if (event.key === 'ArrowUp' && pickupCandidates.length) { event.preventDefault(); setPickupActiveSuggestion((value) => Math.max(value - 1, 0)); } else if (event.key === 'Enter' && pickupCandidates.length) { event.preventDefault(); selectPickup(pickupCandidates[pickupActiveSuggestion] ?? pickupCandidates[0]); } else if (event.key === 'Escape') setPickupOpen(false); }} />{pickupOpen && pickupQuery.trim() && !pickupId && <div className="station-suggestions pickup-suggestions" role="listbox">{pickupCandidates.length ? pickupCandidates.map((station, index) => <button type="button" role="option" aria-selected={index === pickupActiveSuggestion} key={station.id} className={index === pickupActiveSuggestion ? 'active' : ''} onMouseEnter={() => setPickupActiveSuggestion(index)} onMouseDown={(event) => event.preventDefault()} onClick={() => selectPickup(station)}><MapPin size={15} /><span><strong>{station.name}</strong><small>{station.area}</small></span></button>) : <div className="station-suggestion-empty">No matching pickup stations found</div>}</div>}</div>{pickupId && <button type="button" className="journey-field-clear" aria-label="Clear pickup station" onClick={clearPickup}>×</button>}</div>
            <div className="journey-station-row"><span className="journey-station-dot destination-dot" /><div className="journey-pickup-wrap"><label className="journey-field-label" htmlFor="destination-station">Destination</label><input id="destination-station" role="combobox" aria-autocomplete="list" aria-expanded={destinationOpen && destinationCandidates.length > 0} placeholder="Search destination station" value={destinationQuery || focusedStation?.name || ''} onFocus={() => setDestinationOpen(true)} onBlur={() => window.setTimeout(() => setDestinationOpen(false), 120)} onChange={(event) => { setDestinationQuery(event.target.value); setSelectedStationId(null); if (pickupId) fetchRoutesForStation(pickupId).then(setStationRoutes).catch(() => setStationRoutes([])); setDestinationActiveSuggestion(0); setDestinationOpen(true); setJourneySegment(null); }} onKeyDown={(event) => { if (event.key === 'ArrowDown' && destinationCandidates.length) { event.preventDefault(); setDestinationActiveSuggestion((value) => Math.min(value + 1, destinationCandidates.length - 1)); } else if (event.key === 'ArrowUp' && destinationCandidates.length) { event.preventDefault(); setDestinationActiveSuggestion((value) => Math.max(value - 1, 0)); } else if (event.key === 'Enter' && destinationCandidates.length) { event.preventDefault(); void selectStation(destinationCandidates[destinationActiveSuggestion] ?? destinationCandidates[0]); } else if (event.key === 'Escape') setDestinationOpen(false); }} />{destinationOpen && destinationQuery.trim() && !selectedStationId && <div className="station-suggestions pickup-suggestions" role="listbox">{destinationCandidates.length ? destinationCandidates.map((station, index) => <button type="button" role="option" aria-selected={index === destinationActiveSuggestion} key={station.id} className={index === destinationActiveSuggestion ? 'active' : ''} onMouseEnter={() => setDestinationActiveSuggestion(index)} onMouseDown={(event) => event.preventDefault()} onClick={() => void selectStation(station)}><MapPin size={15} /><span><strong>{station.name}</strong><small>{station.area}</small></span></button>) : <div className="station-suggestion-empty">No matching destination stations found</div>}</div>}</div>{pickupId && selectedStationId && <button type="button" className="journey-swap" aria-label="Swap pickup and destination" title="Swap stations" onClick={swapStations}><ArrowLeftRight size={16} /></button>}{selectedStationId && <button type="button" className="journey-field-clear" aria-label="Clear destination station" onClick={() => { setSelectedStationId(null); setDestinationQuery(''); resetJourney(); setJourneySegment(null); setJourneyRouteId(null); if (pickupId) fetchRoutesForStation(pickupId).then(setStationRoutes).catch(() => setStationRoutes([])); }}>×</button>}</div>
            {!selectedStationId && !pickupId && <div className="journey-state">Search for and select a pickup point or destination to start.</div>}
            {selectedStationId && !pickupId && <div className="journey-state">Now choose a pickup point to find available routes.</div>}
            {pickupId && !selectedStationId && <div className="journey-state">Now choose a destination to find available routes.</div>}
            {searchError && <div className="journey-state error" role="alert">{searchError} <button type="button" onClick={retryJourney}>Retry</button></div>}
            {journeyError && <div className="journey-state error">{journeyError}</div>}
            {journeyLoading && (
              <div className="bb-skeleton-stack" role="status" aria-label="Loading journey options" aria-live="polite">
                <div className="bb-skeleton-caption"><span className="bb-skeleton bb-skeleton-caption-line" /> <span>Finding available routes</span></div>
                {[0, 1].map((item) => (
                  <div className="bb-skeleton-route" key={item} aria-hidden="true">
                    <span className="bb-skeleton bb-skeleton-route-number" />
                    <span className="bb-skeleton-route-copy"><i className="bb-skeleton bb-skeleton-line-wide" /><i className="bb-skeleton bb-skeleton-line-short" /></span>
                    <span className="bb-skeleton bb-skeleton-route-action" />
                    <i className="bb-skeleton bb-skeleton-bus-row" />
                  </div>
                ))}
              </div>
            )}
            {shownJourney && <fieldset className="journey-results" disabled={!journeyOptions}>
              {!journeyOptions && <div className="journey-state">Showing your previous search.</div>}
              {journeyOptions?.routes.length === 0 && <div className="journey-state">No direct route serves both selected stations in this direction.</div>}
              {shownJourney.routes.map((route) => <div className={`journey-option ${journeyRouteId === route.id ? 'selected' : ''}`} key={route.id}>
                <button type="button" className="journey-route-select" aria-label={`Track route ${route.busNumber} on map`} aria-pressed={journeyRouteId === route.id} onClick={() => { setJourneyRouteId(route.id); setSelectedBusId(route.buses[0]?.id ?? null); handleNavigate('map-section'); }}><span className="station-route-number">{route.busNumber}</span><span className="journey-route-copy"><strong>{route.name}</strong><small>{sourceStop?.shortName ?? 'Pickup'} → {destinationStop?.shortName ?? 'Destination'}</small></span><span className="journey-route-track"><Navigation size={13} /><span>Track route</span></span></button>
                {journeyRouteId === route.id && journeySegment && <><div className="journey-segment-meta"><span>{(journeySegment.distanceMeters / 1000).toFixed(1)} km</span><span>~{journeySegment.estimatedDurationMinutes} min</span><span>{journeySegment.intermediateStops.length} stops</span></div>{journeySegment.intermediateStops.length > 0 && <div className="journey-stop-names">Via {journeySegment.intermediateStops.map((stop) => stop.shortName).join(' · ')}</div>}</>}
                {route.buses.map((bus) => <button type="button" className={`journey-bus-option ${selectedBus?.id === bus.id ? 'selected' : ''}`} key={bus.id} onClick={() => { setJourneyRouteId(route.id); setSelectedBusId(bus.id); handleNavigate('map-section'); }}><BusFront size={15} /><span><strong>Bus {bus.busNumber}</strong><small>{stationStatusLabel(bus.stationStatus)} · {bus.directionOfTravel}</small></span><b>{etaLabel(bus.etaToStationMinutes, bus.stationStatus)}</b></button>)}
                {!route.buses.length && <div className="journey-state">No simulated vehicle is currently assigned to this route. You can still select the route above to view its road path on the map.</div>}
              </div>)}
            </fieldset>}
          </section>

         {selectedStop && sourceStop && destinationStop && (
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
            {stationLoading && (
              <div className="bb-skeleton-stack bb-station-skeletons" role="status" aria-label="Loading station routes" aria-live="polite">
                <span className="bb-skeleton-caption"><i className="bb-skeleton bb-skeleton-caption-line" /> <span>Loading station services</span></span>
                {[0, 1, 2].map((item) => (
                  <div className="bb-skeleton-station" key={item} aria-hidden="true">
                    <i className="bb-skeleton bb-skeleton-station-badge" />
                    <span className="bb-skeleton-route-copy"><i className="bb-skeleton bb-skeleton-line-wide" /><i className="bb-skeleton bb-skeleton-line-short" /></span>
                    <i className="bb-skeleton bb-skeleton-station-action" />
                  </div>
                ))}
              </div>
            )}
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

          <footer className="panel-footer"><span>Bus Beacon</span><span>Transit data may be simulated</span><button type="button" aria-label="Settings" onClick={() => handleNavigate('settings-section')}><Settings size={16} /></button></footer>
        </aside>
      </main>

      <AnimatePresence>
        {alertBannerVisible && (
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 18 }} role="alert" className="destination-alert">
            <div className="alert-symbol"><BellRing size={20} /></div><div className="alert-copy"><strong>Your destination is approaching</strong><span>{selectedBus
  ? `Bus ${selectedBus.busNumber} · Next: ${destinationStop?.name ?? 'your destination'}`
  : `Approaching ${destinationStop?.name ?? 'your destination'}`}</span></div><button type="button" onClick={() => setAlertBannerVisible(false)} aria-label="Dismiss alert"><X size={17} /></button>
          </motion.div>
        )}
      </AnimatePresence>
      <NotificationPanel isOpen={notificationsOpen} onClose={() => setNotificationsOpen(false)} notifications={notifications} onMarkRead={(id) => setNotifications((prev) => prev.map((item) => item.id === id ? { ...item, read: true } : item))} onMarkAllRead={() => setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))} onClearAll={() => { if (window.confirm('Clear all notifications? This cannot be undone.')) setNotifications([]); }} />
    </div>
  );
}

export default App;
