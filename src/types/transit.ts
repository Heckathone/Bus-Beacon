export type OccupancyLevel = 'Low' | 'Moderate' | 'High';

export type BusCategory = string;

export interface BusStop {
  id: string;
  name: string;
  shortName: string;
  area: string;
  coords: [number, number]; // [lat, lng]
  coordsVerified?: boolean;
  coordSource?: string;
}

export interface BusRoute {
  id: string;
  busNumber: string;
  name: string;
  category: BusCategory;
  operator: string;
  originTerminal?: string;
  destinationTerminal?: string;
  direction?: string;
  depot?: string;
  operatingStatus?: string;
  liveStatusVerified?: boolean;
  sourceUrl?: string;
  secondarySourceUrl?: string;
  verificationStatus?: 'verified_in_wbtc_register' | 'requires_verification';
  verifiedDate?: string;
  fareInr: number | null;
  stopIds: string[];
  /** Full stop sequence published by WBTC; may include stops not yet geocoded in the map registry. */
  officialStopSequence?: string[];
  routeDataNote?: string;
  /** Simulated progress along the route from 0 to 1 */
  initialProgress: number;
  /** Speed in progress-units per tick */
  speedPerTick: number;
  occupancy: OccupancyLevel | null;
  occupancyPercent: number | null;
  /** Base ETA in minutes to reach the first matching stop */
  baseEtaMinutes: number;
  nextHeadwayMinutes: number;
  vehicleReg: string | null;
}

export interface JourneyRouteOption extends BusRoute { buses: MatchedBus[] }
export interface JourneyOptionsResponse { pickup: BusStop; destination: BusStop; routes: JourneyRouteOption[]; count: number }
export interface JourneySegmentResponse {
  routeId: string; pickupStop: BusStop; destinationStop: BusStop; stopIds: string[]; stops: BusStop[];
  intermediateStops: BusStop[]; coordinates: [number, number][]; distanceMeters: number;
  estimatedDurationMinutes: number; geometrySource: string; geometryType: string;
}

export interface MatchedBus extends BusRoute {
  sourceStop: BusStop;
  destinationStop: BusStop;
  /** Immediately preceding stop before destination in the ordered route sequence */
  precedingStop: BusStop | null;
  precedingStopIndex: number;
  destinationIndex: number;
  stopsBetween: BusStop[];
  etaToSourceMinutes: number;
  tripDurationMinutes: number;
  isDirect: boolean;
  /** Index of the bus's current simulated position along stopIds */
  currentStopFloatIndex: number;
  currentStop: BusStop;
  previousStop: BusStop | null;
  currentCoords: [number, number];
  nextStop: BusStop;
  /** 0-100 progress from sourceStop to destinationStop */
  journeyProgressPercent: number;
  hasDepartedPrecedingStop: boolean;
  hasReachedDestination: boolean;
  gpsMode?: string;
  stationStatus?: 'APPROACHING' | 'ARRIVING' | 'AT_STATION' | 'JUST_DEPARTED' | 'PASSED' | 'NOT_REACHABLE';
  etaToStationMinutes?: number | null;
  departureEtaSeconds?: number | null;
  distanceToStationMeters?: number | null;
  currentSpeedKph?: number;
  directionOfTravel?: string;
  headingDegrees?: number;
  movementState?: string;
  lastGpsUpdate?: string;
}

export interface WbtcCatalogResponse {
  datasetVersion: number;
  operator: string;
  sourceUrl: string;
  sourceTitle: string;
  registerEntryCount: number;
  pdfUpdateSummary?: {
    sourceFile: string;
    pdfRouteCount: number;
    matchedRegisterRouteCount: number;
    newRouteVariantCount: number;
    unchangedRegisterRouteCount: number;
  };
  pdfRouteVariants?: Array<{ routeNumber: string; origin: string; destination: string; stopSequence: string[]; stopCount: number; sourceFile: string; updateStatus: string }>;
  routes: Array<{
    registerEntry: number;
    routeNumber: string;
    origin: string;
    destination: string;
    source: { url: string; pageNumber: number };
    recordStatus: string;
    operatingStatus: string;
    stopGeocodingStatus: string;
    roadGeometryStatus: string;
    notes: string[];
    publishedStoppagesTranscription: string;
    transcriptionNote: string;
    routeActivationStatus: string;
    pdfRouteUpdate?: { routeNumber: string; origin: string; destination: string; stopSequence: string[]; stopCount: number; sourceFile: string; updateStatus: string };
  }>;
}

export interface PrivateCatalogResponse {
  datasetVersion: number;
  operatorType: string;
  routes: unknown[];
  note: string;
}

export interface StopReviewResponse {
  uniquePublishedStopLabels: number;
  summary: {
    matched_existing_stop_exact_alias: number;
    needs_manual_match_review: number;
    needs_new_stop_verification: number;
  };
  stops: Array<{
    stopKey: string;
    normalizedLabel: string;
    occurrenceCount: number;
    matchStatus: string;
    routeReferences: Array<{ routeNumber: string }>;
    labelVariants: Array<{ label: string; occurrences: number }>;
    candidateExistingStops: Array<{ name: string; similarity: number }>;
  }>;
}

export interface RouteStopSequencesResponse {
  routeCount?: number;
  registerRouteCount?: number;
  pdfSourceRouteCount?: number;
  reviewSummary: { canonicalSequenceCount: number; pdfUpdateRouteCount?: number; pdfAddedRouteVariantCount?: number; unchangedRegisterRouteCount?: number };
  routes: Array<{
    routeNumber: string;
    origin: string;
    destination: string;
    source?: { pageNumber?: number; file?: string; pageCount?: number };
    publishedStoppagesTranscription: string;
    endpointOverlapReview?: { handling: string };
    directionReview?: { status: string };
    canonicalSequenceReviewStatus?: string;
    reviewFlags: string[];
    canonicalStopSequence: Array<{
      sequence: number;
      stopKey: string;
      label: string;
      matchStatus: string;
      segmentationReviewStatus: string;
    }>;
  }>;
}

export interface TransitNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  type: 'alert' | 'arrival' | 'route' | 'system';
  read: boolean;
}
