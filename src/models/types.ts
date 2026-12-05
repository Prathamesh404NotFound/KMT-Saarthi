export type LanguageCode = 'en' | 'mr' | 'hi';

export type VerificationStatus = 'verified' | 'unverified' | 'demo';

export type DataSourceType =
  | 'official-kmt'
  | 'authorised-vendor'
  | 'authorised-driver-device'
  | 'demo-simulator'
  | 'admin-manual'
  | 'csv-import'
  | 'json-import';

export interface DataProvenance {
  sourceName: string;
  sourceType: DataSourceType;
  importedAt: string;
  lastVerifiedAt: string | null;
  verificationStatus: VerificationStatus;
  referenceUrl?: string;
  internalNotes?: string;
}

export type OperatingStatus = 'active' | 'suspended' | 'partial' | 'archived';

export type ServiceDayType = 'weekday' | 'weekend' | 'holiday' | 'daily';

export type TrackingState = 'live' | 'delayed' | 'stale' | 'unavailable' | 'demo';

export type AlertSeverity = 'information' | 'minor' | 'major' | 'critical';

export type AlertStatus = 'draft' | 'scheduled' | 'active' | 'resolved' | 'expired';

export interface Bus {
  id: string;
  vehicleNumber: string;
  displayName: string;
  routeIds: string[];
  active: boolean;
  trackingEnabled: boolean;
  capacity?: number;
  dataSource: DataProvenance;
  createdAt: string;
  updatedAt: string;
}

export interface Stop {
  id: string;
  name: string;
  nameMr: string;
  nameHi: string;
  aliases?: string[];
  latitude: number;
  longitude: number;
  address?: string;
  servedRouteIds: string[];
  active: boolean;
  dataSource: DataProvenance;
  verificationStatus: VerificationStatus;
  lastVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Route {
  id: string;
  routeNumber: string;
  name: string;
  nameMr: string;
  nameHi: string;
  directionLabel?: string;
  originStopId: string;
  destinationStopId: string;
  orderedStopIds: string[];
  estimatedDurationMinutes: number;
  serviceDays: ServiceDayType[];
  operatingStatus: OperatingStatus;
  dataSource: DataProvenance;
  verificationStatus: VerificationStatus;
  lastVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduleEntry {
  id: string;
  routeId: string;
  stopId: string;
  tripId: string;
  /** Local Indian time (IST, Asia/Kolkata) formatted strictly as HH:mm (24h). Never UTC. */
  departureTime: string;
  /** Local Indian time (IST, Asia/Kolkata) formatted strictly as HH:mm (24h). Never UTC. */
  arrivalTime?: string;
  serviceDayType: ServiceDayType;
  effectiveFrom: string;
  effectiveUntil: string;
  active: boolean;
  dataSource: DataProvenance;
  lastVerifiedAt: string | null;
}

export interface BusPosition {
  busId: string;
  latitude: number;
  longitude: number;
  bearing?: number;
  speedKmh?: number;
  /** ISO 8601 UTC timestamp reported by tracking source */
  timestamp: string;
  /** ISO 8601 UTC timestamp when received by app */
  receivedAt: string;
  source: 'official-kmt' | 'authorised-vendor' | 'authorised-driver-device' | 'demo-simulator';
  trackingMode: TrackingState;
  accuracyMeters?: number;
  routeId?: string;
  nextStopId?: string;
}

export interface ServiceAlert {
  id: string;
  title: string;
  titleMr: string;
  titleHi: string;
  description: string;
  descriptionMr: string;
  descriptionHi: string;
  severity: AlertSeverity;
  affectedRouteIds: string[];
  affectedStopIds: string[];
  startAt: string;
  endAt: string;
  status: AlertStatus;
  publishedAt: string;
  updatedAt: string;
  source: DataProvenance;
  publishedBy: string;
}

export interface JourneyLeg {
  routeId: string;
  routeNumber: string;
  routeName: string;
  routeNameMr: string;
  routeNameHi: string;
  boardStopId: string;
  alightStopId: string;
  intermediateStopIds: string[];
  departureTime: string | null;
  arrivalTime: string | null;
  estimatedDurationMinutes: number;
  scheduleAvailable: boolean;
  dataSource: VerificationStatus;
}

export interface JourneyOption {
  id: string;
  originStopId: string;
  destinationStopId: string;
  legs: JourneyLeg[];
  transferCount: number;
  transferStopId: string | null;
  transferWaitMinutes: number | null;
  totalEstimatedMinutes: number;
  departureTime: string | null;
  arrivalTime: string | null;
  hasSchedules: boolean;
  verificationStatus: VerificationStatus;
  notes: string[];
}

export type ImportEntityType = 'stops' | 'routes' | 'buses' | 'schedules' | 'alerts';

export type ImportStrategy = 'add_only' | 'update_only' | 'upsert' | 'replace';

export type DuplicateHandling = 'skip' | 'update' | 'only_new';

export type RecordValidationStatus = 'VALID' | 'WARNING' | 'ERROR' | 'DUPLICATE' | 'SKIPPED';

export type DataOperationType = 'import' | 'export' | 'backup' | 'restore';

export type DataOperationStatus =
  | 'pending'
  | 'validating'
  | 'processing'
  | 'completed'
  | 'completed_with_errors'
  | 'failed'
  | 'cancelled';

export interface ImportRecord {
  id: string;
  fileName: string;
  importType: ImportEntityType | 'multi' | 'backup';
  importedAt: string;
  completedAt?: string;
  importedCount: number;
  createdCount?: number;
  updatedCount?: number;
  skippedCount?: number;
  rejectedCount: number;
  warningCount?: number;
  importingAdmin: string;
  verificationStatus: VerificationStatus;
  sourceDescription?: string;
  strategy?: ImportStrategy;
  status?: DataOperationStatus;
  fileFormat?: 'csv' | 'json';
}

export interface DataOperationRecord {
  id: string;
  operationType: DataOperationType;
  datasets: ImportEntityType[];
  fileName: string;
  fileFormat: 'csv' | 'json';
  adminEmail: string;
  startedAt: string;
  completedAt: string;
  status: DataOperationStatus;
  processedCount: number;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  failedCount: number;
  warningCount: number;
  strategy?: ImportStrategy;
  summary: string;
}

export interface BackupMetadata {
  application: 'KMT Saarthi';
  backupType: 'full' | 'partial';
  schemaVersion: '1.0';
  formatVersion: 1;
  exportedAt: string;
  exportedBy?: string;
  recordCounts: Record<ImportEntityType, number>;
  checksum: string;
}

export interface FullApplicationBackup {
  metadata: BackupMetadata;
  datasets: {
    stops: Stop[];
    routes: Route[];
    buses: Bus[];
    schedules: ScheduleEntry[];
    alerts: ServiceAlert[];
  };
}

export interface AuditLogEntry {
  id: string;
  adminEmail: string;
  actionType: string;
  entityType: 'bus' | 'route' | 'stop' | 'schedule' | 'alert' | 'import' | 'export' | 'backup' | 'restore' | 'settings' | 'auth';
  entityId: string;
  timestamp: string;
  summary: string;
}

export interface FreshnessThresholds {
  freshSeconds: number;
  delayedSeconds: number;
}

export interface AppSettings {
  demoModeEnabled: boolean;
  freshnessThresholds: FreshnessThresholds;
  mapProvider: 'openstreetmap' | 'carto-light';
  defaultVerificationStatus: VerificationStatus;
  announcement: string;
  defaultLanguage: LanguageCode;
  transferBufferMinutes: number;
}

export interface TransitSnapshot {
  routes: Route[];
  stops: Stop[];
  schedules: ScheduleEntry[];
  buses: Bus[];
  alerts: ServiceAlert[];
  settings: AppSettings;
  lastUpdatedAt: string;
  dataMode: 'demo' | 'production';
}

export interface ProviderStatus {
  providerName: string;
  mode: 'demo' | 'official' | 'unavailable';
  connected: boolean;
  configured: boolean;
  lastHeartbeatAt: string | null;
  message: string;
}
