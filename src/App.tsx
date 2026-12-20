import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { useJourneySearch } from './hooks/useJourneySearch';
import { AnimatePresence, motion } from 'framer-motion';
import { flushSync } from 'react-dom';
import yellowCoachImage from './assets/yellow-coach.png';
import { BellRing, X, BusFront, BookOpen, Star, Bell, Search, Settings, MapPin, Navigation, MoreHorizontal, ChevronRight, CircleUserRound, ArrowLeftRight, LogOut, ChevronDown, ShieldCheck, Volume2, VolumeX, Sun, Moon, RefreshCw } from 'lucide-react';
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
