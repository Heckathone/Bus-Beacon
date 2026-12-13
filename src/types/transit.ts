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
}

export interface TransitNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  type: 'alert' | 'arrival' | 'route' | 'system';
  read: boolean;
}


export type CatalogMatchStatus =
  | 'matched_existing_stop_exact_alias'
  | 'needs_manual_match_review'
  | 'needs_new_stop_verification';

export interface WbtcCatalogRoute {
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
}

export interface WbtcCatalogResponse {
  datasetVersion: string;
  operator: string;
  sourceUrl: string;
  sourceTitle: string;
  registerEntryCount: number;
  routes: WbtcCatalogRoute[];
  transcriptionStatus: string;
}

export interface PrivateCatalogResponse {
  datasetVersion: string;
  operatorType: string;
  routes: Array<Record<string, unknown>>;
  note: string;
}

export interface StopReviewRecord {
  stopKey: string;
  normalizedLabel: string;
  labelVariants: Array<{ label: string; occurrences: number }>;
  occurrenceCount: number;
  routeReferences: Array<{ routeNumber: string; registerEntry: number; sequence: number }>;
  matchStatus: CatalogMatchStatus;
  matchedExistingStopId: string | null;
  candidateExistingStops: Array<{ stopId: string; name: string; similarity: number }>;
  coordinateStatus: string;
  segmentationReviewStatus: string;
  reviewNote: string;
}

export interface StopReviewResponse {
  datasetVersion: string;
  sourceUrl: string;
  existingStopRegistryCount: number;
  uniquePublishedStopLabels: number;
  totalStopOccurrencesIncludingEndpoints: number;
  matchingPolicy: string;
  summary: Record<CatalogMatchStatus, number>;
  segmentationSummary: {
    clear_delimiter_candidates_pending_visual_qa: number;
    slash_compounds_requiring_manual_review: number;
    long_labels_over_70_characters: number;
    consecutive_duplicate_pairs_retained: number;
  };
  stops: StopReviewRecord[];
}

export interface CanonicalStopRecord {
  sequence: number;
  label: string;
  normalizedLabel: string;
  stopKey: string;
  segmentType: string;
  delimiterBefore?: string | null;
  segmentationReviewStatus: string;
  matchStatus: CatalogMatchStatus;
  matchedExistingStopId: string | null;
}

export interface RouteStopSequenceRecord {
  registerEntry: number;
  routeNumber: string;
  origin: string;
  destination: string;
  source: { url: string; pageNumber: number };
  publishedStoppagesTranscription: string;
  stopSequence: CanonicalStopRecord[];
  canonicalStopSequence: CanonicalStopRecord[];
  canonicalSequenceSource: string;
  endpointOverlapReview: {
    hasOverlap: boolean;
    handling: string;
    [key: string]: unknown;
  };
  directionReview: {
    status: string;
    [key: string]: unknown;
  };
  reviewFlags: string[];
  canonicalSequenceReviewStatus: string;
  sequenceReviewStatus: string;
}

export interface RouteStopSequencesResponse {
  datasetVersion: string;
  sourceUrl: string;
  note: string;
  routes: RouteStopSequenceRecord[];
  reviewSummary: {
    routeCount: number;
    canonicalSequenceCount: number;
    endpointOverlapRoutes: number;
    endpointOverlapOccurrences: number;
    slashCompoundRoutes: number;
    slashCompoundLabels: number;
    directionConflictRoutes: number;
    routesPendingVisualPdfQa: number;
  };
}
