import {z} from 'zod';
import type {
  BackupMetadata,
  Bus,
  DuplicateHandling,
  FullApplicationBackup,
  ImportEntityType,
  ImportStrategy,
  RecordValidationStatus,
  Route,
  ScheduleEntry,
  ServiceAlert,
  Stop,
  VerificationStatus,
} from '../models/types';
import {
  alertInputSchema,
  busInputSchema,
  routeInputSchema,
  scheduleInputSchema,
  stopInputSchema,
} from './validation';

export type {ImportEntityType, DuplicateHandling};

export const MAX_IMPORT_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMPORT_RECORDS = 2500;
export const DEFAULT_IMPORT_BATCH_SIZE = 100;

export interface EntityFieldDefinition {
  key: string;
  label: string;
  required: boolean;
  type: 'string' | 'number' | 'boolean' | 'array' | 'enum' | 'date';
  description: string;
  aliases: string[];
}

export const ENTITY_FIELD_DEFINITIONS: Record<ImportEntityType, EntityFieldDefinition[]> = {
  stops: [
    {key: 'id', label: 'Stop ID', required: true, type: 'string', description: 'Unique identifier (e.g. STOP-01)', aliases: ['stop_id', 'stopid', 'stop id', 'code']},
    {key: 'name', label: 'Stop Name (English)', required: true, type: 'string', description: 'Primary English stop name', aliases: ['stop_name', 'stopname', 'stop name', 'english_name', 'title']},
    {key: 'nameMr', label: 'Stop Name (Marathi)', required: true, type: 'string', description: 'Marathi Devanagari stop name', aliases: ['name_mr', 'marathi_name', 'stop_name_mr', 'marathi']},
    {key: 'nameHi', label: 'Stop Name (Hindi)', required: true, type: 'string', description: 'Hindi Devanagari stop name', aliases: ['name_hi', 'hindi_name', 'stop_name_hi', 'hindi']},
    {key: 'latitude', label: 'Latitude', required: true, type: 'number', description: 'Decimal latitude (-90 to 90)', aliases: ['lat', 'stop_lat', 'y']},
    {key: 'longitude', label: 'Longitude', required: true, type: 'number', description: 'Decimal longitude (-180 to 180)', aliases: ['lng', 'lon', 'long', 'stop_lon', 'x']},
    {key: 'address', label: 'Address / Landmark', required: false, type: 'string', description: 'Road or landmark description', aliases: ['location', 'landmark', 'street']},
    {key: 'aliases', label: 'Search Aliases', required: false, type: 'array', description: 'Pipe-separated alternate names', aliases: ['alternate_names', 'keywords']},
    {key: 'servedRouteIds', label: 'Served Route IDs', required: false, type: 'array', description: 'Pipe-separated route IDs', aliases: ['routes', 'served_routes']},
    {key: 'active', label: 'Active Status', required: false, type: 'boolean', description: 'true or false', aliases: ['is_active', 'enabled']},
    {key: 'verificationStatus', label: 'Verification Tag', required: false, type: 'enum', description: 'verified, unverified, or demo', aliases: ['verification', 'verification_status']},
  ],
  routes: [
    {key: 'id', label: 'Route ID', required: true, type: 'string', description: 'Unique identifier (e.g. ROUTE-01)', aliases: ['route_id', 'routeid', 'route id']},
    {key: 'routeNumber', label: 'Route Number', required: true, type: 'string', description: 'Public line code (e.g. R-12)', aliases: ['route_number', 'routenumber', 'route number', 'line_code', 'number']},
    {key: 'name', label: 'Route Name (English)', required: true, type: 'string', description: 'English corridor name', aliases: ['route_name', 'routename', 'route name', 'english_name']},
    {key: 'nameMr', label: 'Route Name (Marathi)', required: true, type: 'string', description: 'Marathi corridor name', aliases: ['name_mr', 'route_name_mr', 'marathi_name']},
    {key: 'nameHi', label: 'Route Name (Hindi)', required: true, type: 'string', description: 'Hindi corridor name', aliases: ['name_hi', 'route_name_hi', 'hindi_name']},
    {key: 'originStopId', label: 'Origin Stop ID', required: true, type: 'string', description: 'Starting stop ID', aliases: ['origin_stop_id', 'from_stop_id', 'start_stop', 'origin']},
    {key: 'destinationStopId', label: 'Destination Stop ID', required: true, type: 'string', description: 'Terminal stop ID', aliases: ['destination_stop_id', 'to_stop_id', 'end_stop', 'destination']},
    {key: 'orderedStopIds', label: 'Ordered Stop IDs', required: true, type: 'array', description: 'Pipe-separated sequence of stop IDs', aliases: ['ordered_stop_ids', 'stop_sequence', 'stops', 'stop_ids']},
    {key: 'estimatedDurationMinutes', label: 'Duration (Minutes)', required: true, type: 'number', description: 'End-to-end runtime in minutes', aliases: ['duration', 'duration_minutes', 'estimated_duration']},
    {key: 'serviceDays', label: 'Service Days', required: false, type: 'array', description: 'weekday, weekend, holiday, daily', aliases: ['service_days', 'days']},
    {key: 'directionLabel', label: 'Direction Label', required: false, type: 'string', description: 'Direction description', aliases: ['direction', 'direction_label']},
    {key: 'operatingStatus', label: 'Operating Status', required: false, type: 'enum', description: 'active, suspended, partial, archived', aliases: ['status', 'operating_status']},
    {key: 'verificationStatus', label: 'Verification Tag', required: false, type: 'enum', description: 'verified, unverified, or demo', aliases: ['verification', 'verification_status']},
  ],
  buses: [
    {key: 'id', label: 'Bus ID', required: true, type: 'string', description: 'Unique bus record ID', aliases: ['bus_id', 'busid', 'bus id']},
    {key: 'vehicleNumber', label: 'Vehicle Number', required: true, type: 'string', description: 'Registration or fleet number', aliases: ['vehicle_number', 'vehiclenumber', 'vehicle number', 'bus_number', 'bus number', 'registration', 'plate']},
    {key: 'displayName', label: 'Display Name', required: true, type: 'string', description: 'Passenger-facing vehicle label', aliases: ['display_name', 'displayname', 'display name', 'label', 'bus_name']},
    {key: 'routeIds', label: 'Assigned Route IDs', required: false, type: 'array', description: 'Pipe-separated route IDs', aliases: ['route_ids', 'routes', 'assigned_routes', 'route_id']},
    {key: 'active', label: 'Active Status', required: false, type: 'boolean', description: 'true or false', aliases: ['is_active', 'enabled']},
    {key: 'trackingEnabled', label: 'Tracking Enabled', required: false, type: 'boolean', description: 'true or false', aliases: ['tracking_enabled', 'gps_enabled', 'tracking']},
    {key: 'capacity', label: 'Passenger Capacity', required: false, type: 'number', description: 'Integer between 10 and 120', aliases: ['seating_capacity', 'seats']},
  ],
  schedules: [
    {key: 'id', label: 'Schedule Entry ID', required: true, type: 'string', description: 'Unique schedule entry ID', aliases: ['schedule_id', 'scheduleid', 'schedule id']},
    {key: 'routeId', label: 'Route ID', required: true, type: 'string', description: 'Referenced Route ID', aliases: ['route_id', 'routeid', 'route id']},
    {key: 'stopId', label: 'Stop ID', required: true, type: 'string', description: 'Referenced Stop ID', aliases: ['stop_id', 'stopid', 'stop id']},
    {key: 'tripId', label: 'Trip ID', required: true, type: 'string', description: 'Trip run identifier', aliases: ['trip_id', 'tripid', 'trip id', 'trip']},
    {key: 'departureTime', label: 'Departure Time (IST)', required: true, type: 'string', description: '24-hour HH:mm local IST time', aliases: ['departure_time', 'departure', 'dep_time', 'time']},
    {key: 'arrivalTime', label: 'Arrival Time (IST)', required: false, type: 'string', description: 'Optional 24-hour HH:mm local IST time', aliases: ['arrival_time', 'arrival', 'arr_time']},
    {key: 'serviceDayType', label: 'Service Day Type', required: true, type: 'enum', description: 'weekday, weekend, holiday, daily', aliases: ['service_day_type', 'day_type', 'service_day']},
    {key: 'effectiveFrom', label: 'Effective From', required: false, type: 'date', description: 'YYYY-MM-DD start date', aliases: ['effective_from', 'valid_from', 'start_date']},
    {key: 'effectiveUntil', label: 'Effective Until', required: false, type: 'date', description: 'YYYY-MM-DD end date', aliases: ['effective_until', 'valid_until', 'end_date']},
    {key: 'active', label: 'Active Status', required: false, type: 'boolean', description: 'true or false', aliases: ['is_active', 'enabled']},
  ],
  alerts: [
    {key: 'id', label: 'Alert ID', required: true, type: 'string', description: 'Unique service alert ID', aliases: ['alert_id', 'alertid', 'alert id']},
    {key: 'title', label: 'Title (English)', required: true, type: 'string', description: 'English alert headline', aliases: ['alert_title', 'headline', 'english_title']},
    {key: 'titleMr', label: 'Title (Marathi)', required: true, type: 'string', description: 'Marathi alert headline', aliases: ['title_mr', 'marathi_title']},
    {key: 'titleHi', label: 'Title (Hindi)', required: true, type: 'string', description: 'Hindi alert headline', aliases: ['title_hi', 'hindi_title']},
    {key: 'description', label: 'Description (English)', required: true, type: 'string', description: 'Full English advisory details', aliases: ['desc', 'message', 'details']},
    {key: 'descriptionMr', label: 'Description (Marathi)', required: true, type: 'string', description: 'Full Marathi advisory details', aliases: ['description_mr', 'marathi_description']},
    {key: 'descriptionHi', label: 'Description (Hindi)', required: true, type: 'string', description: 'Full Hindi advisory details', aliases: ['description_hi', 'hindi_description']},
    {key: 'severity', label: 'Severity', required: false, type: 'enum', description: 'information, minor, major, critical', aliases: ['alert_severity', 'level', 'priority']},
    {key: 'affectedRouteIds', label: 'Affected Route IDs', required: false, type: 'array', description: 'Pipe-separated route IDs', aliases: ['affected_routes', 'route_ids', 'routes']},
    {key: 'affectedStopIds', label: 'Affected Stop IDs', required: false, type: 'array', description: 'Pipe-separated stop IDs', aliases: ['affected_stops', 'stop_ids', 'stops']},
    {key: 'startAt', label: 'Start Timestamp', required: false, type: 'date', description: 'ISO 8601 start date/time', aliases: ['start_at', 'starts_at', 'from_time']},
    {key: 'endAt', label: 'End Timestamp', required: false, type: 'date', description: 'ISO 8601 end date/time', aliases: ['end_at', 'ends_at', 'to_time']},
    {key: 'status', label: 'Alert Status', required: false, type: 'enum', description: 'draft, scheduled, active, resolved, expired', aliases: ['alert_status', 'state']},
  ],
};

export interface ImportValidationIssue {
  row: number;
  recordId?: string;
  field: string;
  severity: 'error' | 'warning';
  message: string;
  originalValue?: string;
}

export interface FieldDiff {
  field: string;
  currentValue: string;
  importedValue: string;
}

export interface EvaluatedImportRow<T = Record<string, unknown>> {
  rowNumber: number;
  recordId: string;
  status: RecordValidationStatus;
  plannedAction: 'create' | 'update' | 'skip' | 'error';
  rawRow: Record<string, unknown>;
  mappedRow: Record<string, unknown>;
  normalizedRecord: T | null;
  issues: ImportValidationIssue[];
  diffs: FieldDiff[];
  excluded?: boolean;
}

export interface ImportPreviewResult<T = Record<string, unknown>> {
  importType: ImportEntityType;
  fileName: string;
  detectedFormat: 'csv' | 'json';
  totalRows: number;
  validRecords: T[];
  issues: ImportValidationIssue[];
  duplicateIds: string[];
  canCommit: boolean;
  rows: EvaluatedImportRow<T>[];
  summary: {
    total: number;
    valid: number;
    warnings: number;
    errors: number;
    duplicates: number;
    skipped: number;
    toCreate: number;
    toUpdate: number;
    toDeleteInReplace: number;
  };
}

export interface FileAnalysisResult {
  fileName: string;
  fileSizeBytes: number;
  detectedFormat: 'csv' | 'json' | 'backup' | 'invalid';
  detectedCategory: ImportEntityType | 'backup' | null;
  headers: string[];
  sampleValues: Record<string, string[]>;
  rawRows: Record<string, unknown>[];
  suggestedMapping: Record<string, string>;
  unmappedColumns: string[];
  missingRequiredFields: string[];
  requiresManualMapping: boolean;
  parseError: string | null;
}

/**
 * Strips UTF-8 Byte Order Mark (BOM) if present at the start of a file.
 */
export function stripUtf8Bom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/**
 * Full RFC-4180 state-machine CSV parser supporting:
 * - UTF-8 BOM handling
 * - Quoted fields with embedded commas and embedded line breaks
 * - Escaped double quotes ("")
 * - Marathi & Hindi Devanagari Unicode text
 * - Empty cells and trailing empty columns
 */
export function parseCsvWithHeaders(csvText: string): {
  headers: string[];
  rows: Record<string, string>[];
} {
  const cleaned = stripUtf8Bom(csvText).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!cleaned.trim()) {
    return {headers: [], rows: []};
  }

  const parsedRows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === '"') {
      if (inQuotes && cleaned[i + 1] === '"') {
        currentCell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\n' && !inQuotes) {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        parsedRows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      parsedRows.push(currentRow);
    }
  }

  if (parsedRows.length === 0) {
    return {headers: [], rows: []};
  }

  const headers = parsedRows[0].map((h, i) => h || `column_${i + 1}`);
  if (parsedRows.length < 2) {
    return {headers, rows: []};
  }

  const rows = parsedRows.slice(1).map((values) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = values[idx] ?? '';
    });
    return obj;
  });

  return {headers, rows};
}

/**
 * Backward-compatible CSV text parser returning row objects.
 */
export function parseCsvText(csvText: string): Record<string, string>[] {
  return parseCsvWithHeaders(csvText).rows;
}

/**
 * Suggests field mappings from uploaded column headers to application schema fields.
 */
export function suggestFieldMappings(
  entityType: ImportEntityType,
  uploadedHeaders: string[]
): {
  mapping: Record<string, string>;
  unmappedColumns: string[];
  missingRequiredFields: string[];
  requiresManualMapping: boolean;
} {
  const definitions = ENTITY_FIELD_DEFINITIONS[entityType];
  const mapping: Record<string, string> = {};
  const usedTargets = new Set<string>();
  const unmappedColumns: string[] = [];

  for (const header of uploadedHeaders) {
    const normalizedHeader = header.trim().toLowerCase().replace(/[\s-]+/g, '_');

    // 1. Check exact key match (case-insensitive)
    const exactMatch = definitions.find(
      (def) => def.key.toLowerCase() === header.trim().toLowerCase() && !usedTargets.has(def.key)
    );
    if (exactMatch) {
      mapping[header] = exactMatch.key;
      usedTargets.add(exactMatch.key);
      continue;
    }

    // 2. Check known canonical alias match
    const aliasMatch = definitions.find(
      (def) =>
        !usedTargets.has(def.key) &&
        (def.aliases.some((a) => a.toLowerCase().replace(/[\s-]+/g, '_') === normalizedHeader) ||
          def.label.toLowerCase().replace(/[\s()-]+/g, '_') === normalizedHeader)
    );
    if (aliasMatch) {
      mapping[header] = aliasMatch.key;
      usedTargets.add(aliasMatch.key);
      continue;
    }

    mapping[header] = '__ignore__';
    unmappedColumns.push(header);
  }

  const missingRequiredFields = definitions
    .filter((def) => def.required && !usedTargets.has(def.key))
    .map((def) => def.key);

  const requiresManualMapping =
    missingRequiredFields.length > 0 ||
    uploadedHeaders.some((h) => mapping[h] !== h && mapping[h] !== '__ignore__') ||
    unmappedColumns.length > 0;

  return {
    mapping,
    unmappedColumns,
    missingRequiredFields,
    requiresManualMapping,
  };
}

/**
 * Analyzes an uploaded file's structure, headers, sample values, and field mappings.
 */
export function analyzeImportFile(
  entityType: ImportEntityType,
  fileName: string,
  fileContent: string,
  fileSizeBytes?: number
): FileAnalysisResult {
  const actualBytes = fileSizeBytes ?? new TextEncoder().encode(fileContent).length;
  if (actualBytes > MAX_IMPORT_FILE_SIZE_BYTES) {
    return {
      fileName,
      fileSizeBytes: actualBytes,
      detectedFormat: 'invalid',
      detectedCategory: entityType,
      headers: [],
      sampleValues: {},
      rawRows: [],
      suggestedMapping: {},
      unmappedColumns: [],
      missingRequiredFields: [],
      requiresManualMapping: false,
      parseError: `File exceeds maximum allowed size of ${(MAX_IMPORT_FILE_SIZE_BYTES / (1024 * 1024)).toFixed(0)} MB.`,
    };
  }

  const trimmed = stripUtf8Bom(fileContent).trim();
  if (!trimmed) {
    return {
      fileName,
      fileSizeBytes: actualBytes,
      detectedFormat: 'invalid',
      detectedCategory: entityType,
      headers: [],
      sampleValues: {},
      rawRows: [],
      suggestedMapping: {},
      unmappedColumns: [],
      missingRequiredFields: [],
      requiresManualMapping: false,
      parseError: 'The uploaded file is empty. Please provide a valid CSV or JSON file.',
    };
  }

  const isJsonLikely =
    fileName.toLowerCase().endsWith('.json') || trimmed.startsWith('[') || trimmed.startsWith('{');

  let rawRows: Record<string, unknown>[] = [];
  let headers: string[] = [];
  let detectedFormat: 'csv' | 'json' | 'backup' = isJsonLikely ? 'json' : 'csv';
  let detectedCategory: ImportEntityType | 'backup' | null = entityType;

  try {
    if (isJsonLikely) {
      const parsed = JSON.parse(trimmed);
      if (
        parsed &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed) &&
        'metadata' in parsed &&
        'datasets' in parsed
      ) {
        detectedFormat = 'backup';
        detectedCategory = 'backup';
        const ds = (parsed as {datasets?: Record<string, unknown[]>}).datasets;
        const candidateRows = ds && Array.isArray(ds[entityType]) ? ds[entityType] : [];
        rawRows = candidateRows as Record<string, unknown>[];
      } else if (Array.isArray(parsed)) {
        rawRows = parsed.filter((item) => item && typeof item === 'object') as Record<string, unknown>[];
      } else if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if (Array.isArray(obj.records)) {
          rawRows = obj.records as Record<string, unknown>[];
        } else if (Array.isArray(obj[entityType])) {
          rawRows = obj[entityType] as Record<string, unknown>[];
        } else {
          rawRows = [obj];
        }
      }
      headers = Array.from(
        new Set(rawRows.slice(0, 50).flatMap((r) => Object.keys(r)))
      );
    } else {
      const csvParsed = parseCsvWithHeaders(trimmed);
      headers = csvParsed.headers;
      rawRows = csvParsed.rows;
    }
  } catch (err) {
    return {
      fileName,
      fileSizeBytes: actualBytes,
      detectedFormat: 'invalid',
      detectedCategory: entityType,
      headers: [],
      sampleValues: {},
      rawRows: [],
      suggestedMapping: {},
      unmappedColumns: [],
      missingRequiredFields: [],
      requiresManualMapping: false,
      parseError: `Could not parse ${isJsonLikely ? 'JSON' : 'CSV'} structure: ${
        err instanceof Error ? err.message : 'Syntax error'
      }`,
    };
  }

  if (rawRows.length > MAX_IMPORT_RECORDS) {
    return {
      fileName,
      fileSizeBytes: actualBytes,
      detectedFormat: 'invalid',
      detectedCategory,
      headers,
      sampleValues: {},
      rawRows: [],
      suggestedMapping: {},
      unmappedColumns: [],
      missingRequiredFields: [],
      requiresManualMapping: false,
      parseError: `File contains ${rawRows.length} records, exceeding the safety limit of ${MAX_IMPORT_RECORDS} records per import.`,
    };
  }

  const sampleValues: Record<string, string[]> = {};
  for (const h of headers) {
    const samples: string[] = [];
    for (let i = 0; i < Math.min(rawRows.length, 5); i++) {
      const val = rawRows[i]?.[h];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        const str = Array.isArray(val) ? val.join('|') : String(val).trim();
        if (!samples.includes(str)) {
          samples.push(str.slice(0, 80));
        }
      }
      if (samples.length >= 2) break;
    }
    sampleValues[h] = samples;
  }

  const mappingInfo = suggestFieldMappings(entityType, headers);

  return {
    fileName,
    fileSizeBytes: actualBytes,
    detectedFormat,
    detectedCategory,
    headers,
    sampleValues,
    rawRows,
    suggestedMapping: mappingInfo.mapping,
    unmappedColumns: mappingInfo.unmappedColumns,
    missingRequiredFields: mappingInfo.missingRequiredFields,
    requiresManualMapping: mappingInfo.requiresManualMapping,
    parseError: rawRows.length === 0 ? 'No data rows found in uploaded file.' : null,
  };
}

/**
 * Applies user-configured field mappings to a raw record.
 */
export function applyFieldMapping(
  rawRow: Record<string, unknown>,
  fieldMapping?: Record<string, string>
): Record<string, unknown> {
  if (!fieldMapping || Object.keys(fieldMapping).length === 0) {
    return {...rawRow};
  }
  const out: Record<string, unknown> = {};
  for (const [sourceCol, val] of Object.entries(rawRow)) {
    const targetField = fieldMapping[sourceCol];
    if (targetField && targetField !== '__ignore__') {
      out[targetField] = val;
    } else if (!targetField) {
      out[sourceCol] = val;
    }
  }
  return out;
}

function parseStrictNumber(v: unknown): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') {
    const trimmed = v.trim();
    if (trimmed.length === 0) return Number.NaN;
    return Number(trimmed);
  }
  return Number.NaN;
}

export function normalizeRow(
  type: ImportEntityType,
  raw: Record<string, unknown>,
  existingRecord?: Record<string, unknown>
): Record<string, unknown> {
  const toBool = (v: unknown, fallback = true): boolean => {
    if (typeof v === 'boolean') return v;
    if (typeof v === 'string') {
      const lower = v.trim().toLowerCase();
      if (lower === 'true' || lower === '1' || lower === 'yes') return true;
      if (lower === 'false' || lower === '0' || lower === 'no') return false;
    }
    return fallback;
  };

  const toList = (v: unknown, fallback: string[] = []): string[] => {
    if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
    if (typeof v === 'string' && v.trim().length > 0) {
      return v
        .split(/[|;,]/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
    return fallback;
  };

  const pickStr = (val: unknown, existingVal?: unknown, fallback = ''): string => {
    if (val !== undefined && val !== null && String(val).trim().length > 0) {
      return String(val).trim();
    }
    if (existingVal !== undefined && existingVal !== null && String(existingVal).trim().length > 0) {
      return String(existingVal).trim();
    }
    return fallback;
  };

  if (type === 'stops') {
    const name = pickStr(raw.name, existingRecord?.name);
    return {
      id: pickStr(raw.id, existingRecord?.id),
      name,
      nameMr: pickStr(raw.nameMr, existingRecord?.nameMr, name),
      nameHi: pickStr(raw.nameHi, existingRecord?.nameHi, name),
      aliases:
        raw.aliases !== undefined
          ? toList(raw.aliases)
          : Array.isArray(existingRecord?.aliases)
            ? (existingRecord.aliases as string[])
            : undefined,
      latitude:
        raw.latitude !== undefined && String(raw.latitude).trim() !== ''
          ? parseStrictNumber(raw.latitude)
          : existingRecord?.latitude !== undefined
            ? Number(existingRecord.latitude)
            : Number.NaN,
      longitude:
        raw.longitude !== undefined && String(raw.longitude).trim() !== ''
          ? parseStrictNumber(raw.longitude)
          : existingRecord?.longitude !== undefined
            ? Number(existingRecord.longitude)
            : Number.NaN,
      address: pickStr(raw.address, existingRecord?.address) || undefined,
      servedRouteIds:
        raw.servedRouteIds !== undefined && String(raw.servedRouteIds).trim() !== ''
          ? toList(raw.servedRouteIds)
          : Array.isArray(existingRecord?.servedRouteIds)
            ? (existingRecord.servedRouteIds as string[])
            : [],
      active: toBool(raw.active, typeof existingRecord?.active === 'boolean' ? existingRecord.active : true),
      verificationStatus: pickStr(raw.verificationStatus, existingRecord?.verificationStatus, 'unverified'),
    };
  }

  if (type === 'routes') {
    const orderedStopIds =
      raw.orderedStopIds !== undefined && String(raw.orderedStopIds).trim() !== ''
        ? toList(raw.orderedStopIds)
        : Array.isArray(existingRecord?.orderedStopIds)
          ? (existingRecord.orderedStopIds as string[])
          : [];
    const name = pickStr(raw.name, existingRecord?.name);
    const serviceDaysRaw = toList(raw.serviceDays);
    return {
      id: pickStr(raw.id, existingRecord?.id),
      routeNumber: pickStr(raw.routeNumber, existingRecord?.routeNumber),
      name,
      nameMr: pickStr(raw.nameMr, existingRecord?.nameMr, name),
      nameHi: pickStr(raw.nameHi, existingRecord?.nameHi, name),
      directionLabel: pickStr(raw.directionLabel, existingRecord?.directionLabel) || undefined,
      originStopId:
        orderedStopIds.length >= 2
          ? orderedStopIds[0]
          : pickStr(raw.originStopId, existingRecord?.originStopId, orderedStopIds[0] ?? ''),
      destinationStopId:
        orderedStopIds.length >= 2
          ? orderedStopIds[orderedStopIds.length - 1]
          : pickStr(
              raw.destinationStopId,
              existingRecord?.destinationStopId,
              orderedStopIds[orderedStopIds.length - 1] ?? ''
            ),
      orderedStopIds,
      estimatedDurationMinutes:
        raw.estimatedDurationMinutes !== undefined && String(raw.estimatedDurationMinutes).trim() !== ''
          ? parseStrictNumber(raw.estimatedDurationMinutes)
          : existingRecord?.estimatedDurationMinutes !== undefined
            ? Number(existingRecord.estimatedDurationMinutes)
            : 20,
      serviceDays:
        serviceDaysRaw.length > 0
          ? serviceDaysRaw
          : Array.isArray(existingRecord?.serviceDays) && existingRecord.serviceDays.length > 0
            ? (existingRecord.serviceDays as string[])
            : ['weekday'],
      operatingStatus: pickStr(raw.operatingStatus, existingRecord?.operatingStatus, 'active'),
      verificationStatus: pickStr(raw.verificationStatus, existingRecord?.verificationStatus, 'unverified'),
    };
  }

  if (type === 'buses') {
    return {
      id: pickStr(raw.id, existingRecord?.id),
      vehicleNumber: pickStr(raw.vehicleNumber, existingRecord?.vehicleNumber),
      displayName: pickStr(raw.displayName, existingRecord?.displayName),
      routeIds:
        raw.routeIds !== undefined && String(raw.routeIds).trim() !== ''
          ? toList(raw.routeIds)
          : Array.isArray(existingRecord?.routeIds)
            ? (existingRecord.routeIds as string[])
            : [],
      active: toBool(raw.active, typeof existingRecord?.active === 'boolean' ? existingRecord.active : true),
      trackingEnabled: toBool(
        raw.trackingEnabled,
        typeof existingRecord?.trackingEnabled === 'boolean' ? existingRecord.trackingEnabled : true
      ),
      capacity:
        raw.capacity !== undefined && String(raw.capacity).trim() !== ''
          ? parseStrictNumber(raw.capacity)
          : existingRecord?.capacity !== undefined
            ? Number(existingRecord.capacity)
            : undefined,
    };
  }

  if (type === 'schedules') {
    return {
      id: pickStr(raw.id, existingRecord?.id),
      routeId: pickStr(raw.routeId, existingRecord?.routeId),
      stopId: pickStr(raw.stopId, existingRecord?.stopId),
      tripId: pickStr(raw.tripId, existingRecord?.tripId),
      departureTime: pickStr(raw.departureTime, existingRecord?.departureTime),
      arrivalTime: pickStr(raw.arrivalTime, existingRecord?.arrivalTime) || undefined,
      serviceDayType: pickStr(raw.serviceDayType, existingRecord?.serviceDayType, 'weekday'),
      effectiveFrom: pickStr(raw.effectiveFrom, existingRecord?.effectiveFrom, '2026-01-01'),
      effectiveUntil: pickStr(raw.effectiveUntil, existingRecord?.effectiveUntil, '2027-12-31'),
      active: toBool(raw.active, typeof existingRecord?.active === 'boolean' ? existingRecord.active : true),
    };
  }

  const title = pickStr(raw.title, existingRecord?.title);
  const description = pickStr(raw.description, existingRecord?.description);
  return {
    id: pickStr(raw.id, existingRecord?.id),
    title,
    titleMr: pickStr(raw.titleMr, existingRecord?.titleMr, title),
    titleHi: pickStr(raw.titleHi, existingRecord?.titleHi, title),
    description,
    descriptionMr: pickStr(raw.descriptionMr, existingRecord?.descriptionMr, description),
    descriptionHi: pickStr(raw.descriptionHi, existingRecord?.descriptionHi, description),
    severity: pickStr(raw.severity, existingRecord?.severity, 'information'),
    affectedRouteIds:
      raw.affectedRouteIds !== undefined && String(raw.affectedRouteIds).trim() !== ''
        ? toList(raw.affectedRouteIds)
        : Array.isArray(existingRecord?.affectedRouteIds)
          ? (existingRecord.affectedRouteIds as string[])
          : [],
    affectedStopIds:
      raw.affectedStopIds !== undefined && String(raw.affectedStopIds).trim() !== ''
        ? toList(raw.affectedStopIds)
        : Array.isArray(existingRecord?.affectedStopIds)
          ? (existingRecord.affectedStopIds as string[])
          : [],
    startAt: pickStr(raw.startAt, existingRecord?.startAt, new Date().toISOString()),
    endAt: pickStr(raw.endAt, existingRecord?.endAt, new Date(Date.now() + 86400000).toISOString()),
    status: pickStr(raw.status, existingRecord?.status, 'active'),
  };
}

/**
 * Computes field-level differences between an existing record and an imported normalized record.
 */
export function computeRecordDiffs(
  existing: Record<string, unknown> | undefined,
  imported: Record<string, unknown>
): FieldDiff[] {
  if (!existing) return [];
  const ignoredKeys = new Set(['dataSource', 'source', 'createdAt', 'updatedAt', 'lastVerifiedAt', 'publishedAt', 'publishedBy']);
  const diffs: FieldDiff[] = [];

  for (const [key, nextVal] of Object.entries(imported)) {
    if (ignoredKeys.has(key) || nextVal === undefined) continue;
    const prevVal = existing[key];
    const formatVal = (v: unknown): string => {
      if (Array.isArray(v)) return v.join(' | ');
      if (v === null || v === undefined) return '';
      return String(v);
    };
    const prevStr = formatVal(prevVal);
    const nextStr = formatVal(nextVal);
    if (prevStr !== nextStr) {
      diffs.push({
        field: key,
        currentValue: prevStr || '(empty)',
        importedValue: nextStr || '(empty)',
      });
    }
  }

  return diffs;
}

export interface ValidateImportOptions {
  fieldMapping?: Record<string, string>;
  strategy?: ImportStrategy;
  duplicateHandling?: DuplicateHandling;
  existingRecordsById?: Map<string, Record<string, unknown>>;
  excludedRowNumbers?: Set<number>;
}

/**
 * Centralized validation & preview engine for KMT Saarthi imports.
 * Backward compatible with 4-argument calls while supporting full strategy, diffing, and field mappings.
 */
export function validateImportDataset(
  importType: ImportEntityType,
  fileName: string,
  fileContent: string,
  existingIds: {
    stops: Set<string>;
    routes: Set<string>;
    buses: Set<string>;
    schedules: Set<string>;
    alerts: Set<string>;
  },
  options?: ValidateImportOptions
): ImportPreviewResult {
  const strategy: ImportStrategy = options?.strategy ?? 'upsert';
  const duplicateHandling: DuplicateHandling =
    options?.duplicateHandling ??
    (strategy === 'add_only' ? 'skip' : 'update');
  const fieldMapping = options?.fieldMapping;
  const existingRecordsById = options?.existingRecordsById;
  const excludedRows = options?.excludedRowNumbers ?? new Set<number>();

  const issues: ImportValidationIssue[] = [];
  let rawRows: Record<string, unknown>[] = [];
  const trimmed = stripUtf8Bom(fileContent).trim();
  const isJson =
    fileName.toLowerCase().endsWith('.json') || trimmed.startsWith('[') || trimmed.startsWith('{');
  const detectedFormat: 'csv' | 'json' = isJson ? 'json' : 'csv';

  try {
    if (isJson) {
      const parsed = JSON.parse(trimmed);
      if (
        parsed &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed) &&
        'datasets' in parsed &&
        parsed.datasets &&
        typeof parsed.datasets === 'object'
      ) {
        const ds = parsed.datasets as Record<string, unknown>;
        rawRows = Array.isArray(ds[importType]) ? (ds[importType] as Record<string, unknown>[]) : [];
      } else if (Array.isArray(parsed)) {
        rawRows = parsed;
      } else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as {records?: unknown[]}).records)) {
        rawRows = (parsed as {records: Record<string, unknown>[]}).records;
      } else if (parsed && typeof parsed === 'object') {
        rawRows = [parsed as Record<string, unknown>];
      }
    } else {
      rawRows = parseCsvText(trimmed);
    }
  } catch (err) {
    return {
      importType,
      fileName,
      detectedFormat,
      totalRows: 0,
      validRecords: [],
      issues: [
        {
          row: 0,
          field: 'file',
          severity: 'error',
          message: `Could not parse file: ${err instanceof Error ? err.message : 'Invalid syntax'}`,
        },
      ],
      duplicateIds: [],
      canCommit: false,
      rows: [],
      summary: {
        total: 0,
        valid: 0,
        warnings: 0,
        errors: 1,
        duplicates: 0,
        skipped: 0,
        toCreate: 0,
        toUpdate: 0,
        toDeleteInReplace: 0,
      },
    };
  }

  if (rawRows.length === 0) {
    issues.push({
      row: 0,
      field: 'file',
      severity: 'error',
      message: 'No data rows found in uploaded file.',
    });
  }

  const schemaMap: Record<ImportEntityType, z.ZodTypeAny> = {
    stops: stopInputSchema,
    routes: routeInputSchema,
    buses: busInputSchema,
    schedules: scheduleInputSchema,
    alerts: alertInputSchema,
  };

  const schema = schemaMap[importType];
  const validRecords: Record<string, unknown>[] = [];
  const seenInFile = new Set<string>();
  const duplicateIds: string[] = [];
  const evaluatedRows: EvaluatedImportRow[] = [];

  let validCount = 0;
  let warningRowCount = 0;
  let errorRowCount = 0;
  let duplicateRowCount = 0;
  let skippedRowCount = 0;
  let toCreateCount = 0;
  let toUpdateCount = 0;

  rawRows.forEach((rawRow, index) => {
    const rowNumber = index + 1;
    const rowIssues: ImportValidationIssue[] = [];
    const mappedRow = applyFieldMapping(rawRow, fieldMapping);
    const rawId = String(mappedRow.id ?? '').trim();
    const existingRecord = rawId && existingRecordsById ? existingRecordsById.get(rawId) : undefined;
    const existsInDb = Boolean(rawId && existingIds[importType].has(rawId));

    if (excludedRows.has(rowNumber)) {
      skippedRowCount++;
      evaluatedRows.push({
        rowNumber,
        recordId: rawId || `ROW-${rowNumber}`,
        status: 'SKIPPED',
        plannedAction: 'skip',
        rawRow,
        mappedRow,
        normalizedRecord: null,
        issues: [],
        diffs: [],
        excluded: true,
      });
      return;
    }

    const normalized = normalizeRow(
      importType,
      mappedRow,
      strategy === 'update_only' || strategy === 'upsert' ? existingRecord : undefined
    );
    const parsed = schema.safeParse(normalized);

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const fieldName = issue.path.join('.') || 'row';
        const item: ImportValidationIssue = {
          row: rowNumber,
          recordId: rawId || undefined,
          field: fieldName,
          severity: 'error',
          message: `Row ${rowNumber}: ${issue.message}`,
          originalValue: mappedRow[fieldName] !== undefined ? String(mappedRow[fieldName]) : undefined,
        };
        rowIssues.push(item);
        issues.push(item);
      }
      errorRowCount++;
      evaluatedRows.push({
        rowNumber,
        recordId: rawId || `ROW-${rowNumber}`,
        status: 'ERROR',
        plannedAction: 'error',
        rawRow,
        mappedRow,
        normalizedRecord: null,
        issues: rowIssues,
        diffs: [],
      });
      return;
    }

    const record = parsed.data as Record<string, unknown>;
    const id = String(record.id);

    // Check duplicate ID within the uploaded file itself
    if (seenInFile.has(id)) {
      duplicateIds.push(id);
      const dupIssue: ImportValidationIssue = {
        row: rowNumber,
        recordId: id,
        field: 'id',
        severity: 'error',
        message: `Row ${rowNumber}: Duplicate record identifier "${id}" appears multiple times in the file.`,
        originalValue: id,
      };
      rowIssues.push(dupIssue);
      issues.push(dupIssue);
      errorRowCount++;
      duplicateRowCount++;
      evaluatedRows.push({
        rowNumber,
        recordId: id,
        status: 'ERROR',
        plannedAction: 'error',
        rawRow,
        mappedRow,
        normalizedRecord: null,
        issues: rowIssues,
        diffs: [],
      });
      return;
    }
    seenInFile.add(id);

    // Cross-reference relationship validation
    if (importType === 'routes') {
      const stopIds = (record.orderedStopIds as string[]) ?? [];
      for (const sid of stopIds) {
        if (!existingIds.stops.has(sid)) {
          const refIssue: ImportValidationIssue = {
            row: rowNumber,
            recordId: id,
            field: 'orderedStopIds',
            severity: 'error',
            message: `Row ${rowNumber}: Referenced stop "${sid}" does not exist. Import stops before routes.`,
            originalValue: sid,
          };
          rowIssues.push(refIssue);
          issues.push(refIssue);
        }
      }
    }

    if (importType === 'schedules') {
      const rid = String(record.routeId);
      const sid = String(record.stopId);
      if (!existingIds.routes.has(rid)) {
        const refIssue: ImportValidationIssue = {
          row: rowNumber,
          recordId: id,
          field: 'routeId',
          severity: 'error',
          message: `Row ${rowNumber}: Referenced route "${rid}" does not exist.`,
          originalValue: rid,
        };
        rowIssues.push(refIssue);
        issues.push(refIssue);
      }
      if (!existingIds.stops.has(sid)) {
        const refIssue: ImportValidationIssue = {
          row: rowNumber,
          recordId: id,
          field: 'stopId',
          severity: 'error',
          message: `Row ${rowNumber}: Referenced stop "${sid}" does not exist.`,
          originalValue: sid,
        };
        rowIssues.push(refIssue);
        issues.push(refIssue);
      }
    }

    if (importType === 'buses') {
      const rids = (record.routeIds as string[]) ?? [];
      for (const rid of rids) {
        if (!existingIds.routes.has(rid)) {
          const refIssue: ImportValidationIssue = {
            row: rowNumber,
            recordId: id,
            field: 'routeIds',
            severity: 'error',
            message: `Row ${rowNumber}: Assigned route "${rid}" does not exist.`,
            originalValue: rid,
          };
          rowIssues.push(refIssue);
          issues.push(refIssue);
        }
      }
    }

    if (importType === 'alerts') {
      const rids = (record.affectedRouteIds as string[]) ?? [];
      for (const rid of rids) {
        if (!existingIds.routes.has(rid)) {
          const warnIssue: ImportValidationIssue = {
            row: rowNumber,
            recordId: id,
            field: 'affectedRouteIds',
            severity: 'warning',
            message: `Row ${rowNumber}: Referenced affected route "${rid}" is not currently in the database.`,
            originalValue: rid,
          };
          rowIssues.push(warnIssue);
          issues.push(warnIssue);
        }
      }
      const sids = (record.affectedStopIds as string[]) ?? [];
      for (const sid of sids) {
        if (!existingIds.stops.has(sid)) {
          const warnIssue: ImportValidationIssue = {
            row: rowNumber,
            recordId: id,
            field: 'affectedStopIds',
            severity: 'warning',
            message: `Row ${rowNumber}: Referenced affected stop "${sid}" is not currently in the database.`,
            originalValue: sid,
          };
          rowIssues.push(warnIssue);
          issues.push(warnIssue);
        }
      }
    }

    if (rowIssues.some((i) => i.severity === 'error')) {
      errorRowCount++;
      evaluatedRows.push({
        rowNumber,
        recordId: id,
        status: 'ERROR',
        plannedAction: 'error',
        rawRow,
        mappedRow,
        normalizedRecord: null,
        issues: rowIssues,
        diffs: [],
      });
      return;
    }

    const diffs = computeRecordDiffs(existingRecord, record);

    // Evaluate against import strategy & duplicate handling
    if (existsInDb) {
      duplicateIds.push(id);
      duplicateRowCount++;

      if (strategy === 'add_only' || duplicateHandling === 'skip' || duplicateHandling === 'only_new') {
        const skipIssue: ImportValidationIssue = {
          row: rowNumber,
          recordId: id,
          field: 'id',
          severity: 'warning',
          message: `Row ${rowNumber}: Record "${id}" already exists and will be skipped under current import mode.`,
          originalValue: id,
        };
        rowIssues.push(skipIssue);
        issues.push(skipIssue);
        skippedRowCount++;
        evaluatedRows.push({
          rowNumber,
          recordId: id,
          status: 'SKIPPED',
          plannedAction: 'skip',
          rawRow,
          mappedRow,
          normalizedRecord: record,
          issues: rowIssues,
          diffs,
        });
        return;
      }

      // Updating existing record
      const dupWarn: ImportValidationIssue = {
        row: rowNumber,
        recordId: id,
        field: 'id',
        severity: 'warning',
        message: `Row ${rowNumber}: ID "${id}" already exists and will be updated on confirmation.`,
        originalValue: id,
      };
      rowIssues.push(dupWarn);
      issues.push(dupWarn);
      warningRowCount++;
      toUpdateCount++;
      validRecords.push(record);
      evaluatedRows.push({
        rowNumber,
        recordId: id,
        status: 'DUPLICATE',
        plannedAction: 'update',
        rawRow,
        mappedRow,
        normalizedRecord: record,
        issues: rowIssues,
        diffs,
      });
      return;
    }

    // Record does NOT exist in DB
    if (strategy === 'update_only') {
      const skipNewIssue: ImportValidationIssue = {
        row: rowNumber,
        recordId: id,
        field: 'id',
        severity: 'warning',
        message: `Row ${rowNumber}: Record "${id}" does not exist in database and will be skipped in Update Existing mode.`,
        originalValue: id,
      };
      rowIssues.push(skipNewIssue);
      issues.push(skipNewIssue);
      skippedRowCount++;
      evaluatedRows.push({
        rowNumber,
        recordId: id,
        status: 'SKIPPED',
        plannedAction: 'skip',
        rawRow,
        mappedRow,
        normalizedRecord: record,
        issues: rowIssues,
        diffs: [],
      });
      return;
    }

    const hasWarnings = rowIssues.length > 0;
    if (hasWarnings) {
      warningRowCount++;
    } else {
      validCount++;
    }
    toCreateCount++;
    validRecords.push(record);
    evaluatedRows.push({
      rowNumber,
      recordId: id,
      status: hasWarnings ? 'WARNING' : 'VALID',
      plannedAction: 'create',
      rawRow,
      mappedRow,
      normalizedRecord: record,
      issues: rowIssues,
      diffs: [],
    });
  });

  const existingSet = existingIds[importType];
  let toDeleteInReplace = 0;
  if (strategy === 'replace') {
    const importedValidIds = new Set(validRecords.map((r) => String(r.id)));
    for (const existingId of existingSet) {
      if (!importedValidIds.has(existingId)) {
        toDeleteInReplace++;
      }
    }
  }

  return {
    importType,
    fileName,
    detectedFormat,
    totalRows: rawRows.length,
    validRecords,
    issues,
    duplicateIds,
    canCommit: validRecords.length > 0,
    rows: evaluatedRows,
    summary: {
      total: rawRows.length,
      valid: validCount,
      warnings: warningRowCount,
      errors: errorRowCount,
      duplicates: duplicateRowCount,
      skipped: skippedRowCount,
      toCreate: toCreateCount,
      toUpdate: toUpdateCount,
      toDeleteInReplace,
    },
  };
}

/**
 * Protects exported CSV cells against Spreadsheet Formula Injection (CSV Injection).
 * Prefixes strings starting with =, +, @, \t, \r (or - when not a pure number) with a single quote.
 */
export function sanitizeCsvFormulaCell(val: string): string {
  if (!val) return '';
  const first = val[0];
  if (first === '=' || first === '+' || first === '@' || first === '\t' || first === '\r') {
    return `'${val}`;
  }
  if (first === '-' && Number.isNaN(Number(val))) {
    return `'${val}`;
  }
  return val;
}

export interface CsvExportOptions {
  includeMetadata?: boolean;
  includeUtf8Bom?: boolean;
}

/**
 * Exports transit records to RFC-4180 CSV with formula-injection protection and Unicode preservation.
 */
export function exportRecordsToCsv(
  records: (Stop | Route | Bus | ScheduleEntry | ServiceAlert | Record<string, unknown>)[],
  options?: CsvExportOptions
): string {
  if (records.length === 0) return '';
  const includeMeta = options?.includeMetadata ?? false;

  const flatRows = records.map((item) => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(item)) {
      if (k === 'dataSource' || k === 'source') {
        if (includeMeta && v && typeof v === 'object') {
          const prov = v as Record<string, unknown>;
          out.sourceName = String(prov.sourceName ?? '');
          out.sourceType = String(prov.sourceType ?? '');
          out.importedAt = String(prov.importedAt ?? '');
        }
        continue;
      }
      if (!includeMeta && (k === 'createdAt' || k === 'updatedAt' || k === 'lastVerifiedAt')) {
        out[k] = v === null || v === undefined ? '' : String(v);
        continue;
      }
      if (Array.isArray(v)) {
        out[k] = v.join('|');
      } else if (v === null || v === undefined) {
        out[k] = '';
      } else {
        out[k] = String(v);
      }
    }
    return out;
  });

  const headers = Array.from(new Set(flatRows.flatMap((r) => Object.keys(r))));
  const escapeCell = (rawVal: string) => {
    const val = sanitizeCsvFormulaCell(rawVal);
    if (val.includes(',') || val.includes('"') || val.includes('\n') || val.includes('\r')) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };

  const csvBody = [
    headers.join(','),
    ...flatRows.map((row) => headers.map((h) => escapeCell(row[h] ?? '')).join(',')),
  ].join('\n');

  return options?.includeUtf8Bom ? `\uFEFF${csvBody}` : csvBody;
}

export interface ExportFilterOptions {
  activeOnly?: boolean;
  verificationStatus?: VerificationStatus | 'all';
  searchQuery?: string;
  includeMetadata?: boolean;
  prettyJson?: boolean;
}

/**
 * Filters a dataset prior to export based on administrator criteria.
 */
export function filterDatasetForExport<T extends Record<string, unknown>>(
  records: T[],
  filters?: ExportFilterOptions
): T[] {
  if (!filters) return records;
  return records.filter((rec) => {
    if (filters.activeOnly) {
      if ('active' in rec && rec.active === false) return false;
      if ('operatingStatus' in rec && rec.operatingStatus !== 'active') return false;
      if ('status' in rec && rec.status !== 'active') return false;
    }
    if (filters.verificationStatus && filters.verificationStatus !== 'all') {
      const status =
        (rec.verificationStatus as string | undefined) ??
        ((rec.dataSource as {verificationStatus?: string} | undefined)?.verificationStatus) ??
        ((rec.source as {verificationStatus?: string} | undefined)?.verificationStatus);
      if (status && status !== filters.verificationStatus) return false;
    }
    if (filters.searchQuery && filters.searchQuery.trim().length > 0) {
      const q = filters.searchQuery.trim().toLowerCase();
      const text = JSON.stringify(rec).toLowerCase();
      if (!text.includes(q)) return false;
    }
    return true;
  });
}

/**
 * Formats a canonical KMT Saarthi export filename using the actual date.
 */
export function buildExportFilename(
  category: ImportEntityType | 'Full_Backup' | 'Multi_Export',
  format: 'csv' | 'json',
  now: Date = new Date()
): string {
  const datePart = now.toISOString().slice(0, 10);
  const labelMap: Record<ImportEntityType | 'Full_Backup' | 'Multi_Export', string> = {
    buses: 'Buses',
    routes: 'Routes',
    stops: 'Stops',
    schedules: 'Schedules',
    alerts: 'Alerts',
    Full_Backup: 'Full_Backup',
    Multi_Export: 'Selected_Datasets',
  };
  return `KMT_Saarthi_${labelMap[category]}_${datePart}.${format}`;
}

/**
 * Computes a deterministic 64-bit FNV-1a hex checksum for backup integrity verification.
 */
export function computeBackupChecksum(datasets: FullApplicationBackup['datasets']): string {
  const canonical = JSON.stringify({
    stops: datasets.stops.length,
    routes: datasets.routes.length,
    buses: datasets.buses.length,
    schedules: datasets.schedules.length,
    alerts: datasets.alerts.length,
    stopIds: datasets.stops.map((s) => s.id).sort(),
    routeIds: datasets.routes.map((r) => r.id).sort(),
    busIds: datasets.buses.map((b) => b.id).sort(),
    scheduleIds: datasets.schedules.map((s) => s.id).sort(),
    alertIds: datasets.alerts.map((a) => a.id).sort(),
  });

  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `fnv1a-${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Creates a versioned full application backup object with integrity metadata.
 */
export function createFullApplicationBackup(
  datasets: FullApplicationBackup['datasets'],
  exportedBy?: string,
  now: Date = new Date()
): FullApplicationBackup {
  const checksum = computeBackupChecksum(datasets);
  const metadata: BackupMetadata = {
    application: 'KMT Saarthi',
    backupType: 'full',
    schemaVersion: '1.0',
    formatVersion: 1,
    exportedAt: now.toISOString(),
    exportedBy,
    recordCounts: {
      stops: datasets.stops.length,
      routes: datasets.routes.length,
      buses: datasets.buses.length,
      schedules: datasets.schedules.length,
      alerts: datasets.alerts.length,
    },
    checksum,
  };

  return {
    metadata,
    datasets,
  };
}

export interface BackupValidationReport {
  valid: boolean;
  errors: string[];
  warnings: string[];
  metadata: BackupMetadata | null;
  datasetPreviews: Record<ImportEntityType, ImportPreviewResult> | null;
  totalRecords: number;
}

/**
 * Validates an uploaded backup JSON file before allowing restoration.
 */
export function validateFullBackupForRestore(
  rawJsonContent: string,
  currentDatasets: FullApplicationBackup['datasets'],
  strategy: ImportStrategy = 'upsert'
): BackupValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const trimmed = stripUtf8Bom(rawJsonContent).trim();

  if (!trimmed) {
    return {
      valid: false,
      errors: ['Backup file is empty.'],
      warnings: [],
      metadata: null,
      datasetPreviews: null,
      totalRecords: 0,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return {
      valid: false,
      errors: [`Invalid JSON syntax in backup file: ${err instanceof Error ? err.message : 'Parse error'}`],
      warnings: [],
      metadata: null,
      datasetPreviews: null,
      totalRecords: 0,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      valid: false,
      errors: ['File is not a structured KMT Saarthi backup object. Ordinary JSON arrays cannot be used for Full Restore.'],
      warnings: [],
      metadata: null,
      datasetPreviews: null,
      totalRecords: 0,
    };
  }

  const candidate = parsed as Partial<FullApplicationBackup>;
  if (!candidate.metadata || typeof candidate.metadata !== 'object') {
    return {
      valid: false,
      errors: ['Missing backup metadata header. Ensure you uploaded an authentic KMT Saarthi backup file.'],
      warnings: [],
      metadata: null,
      datasetPreviews: null,
      totalRecords: 0,
    };
  }

  if (candidate.metadata.application !== 'KMT Saarthi') {
    errors.push(
      `Incompatible application identifier "${String(candidate.metadata.application)}". Expected "KMT Saarthi".`
    );
  }

  if (candidate.metadata.schemaVersion !== '1.0' || candidate.metadata.formatVersion !== 1) {
    errors.push(
      `Unsupported backup schema version "${String(candidate.metadata.schemaVersion)}" (formatVersion: ${String(
        candidate.metadata.formatVersion
      )}). Supported version is 1.0.`
    );
  }

  if (!candidate.datasets || typeof candidate.datasets !== 'object') {
    return {
      valid: false,
      errors: [...errors, 'Missing datasets payload in backup file.'],
      warnings,
      metadata: candidate.metadata as BackupMetadata,
      datasetPreviews: null,
      totalRecords: 0,
    };
  }

  const requiredCollections: ImportEntityType[] = ['stops', 'routes', 'buses', 'schedules', 'alerts'];
  for (const col of requiredCollections) {
    if (!Array.isArray((candidate.datasets as Record<string, unknown>)[col])) {
      errors.push(`Backup is missing required dataset array: "${col}".`);
    }
  }

  if (errors.length > 0) {
    return {
      valid: false,
      errors,
      warnings,
      metadata: candidate.metadata as BackupMetadata,
      datasetPreviews: null,
      totalRecords: 0,
    };
  }

  const ds = candidate.datasets as FullApplicationBackup['datasets'];
  const expectedChecksum = computeBackupChecksum(ds);
  if (candidate.metadata.checksum && candidate.metadata.checksum !== expectedChecksum) {
    warnings.push(
      `Backup checksum mismatch (expected ${expectedChecksum}, found ${candidate.metadata.checksum}). The file may have been manually edited.`
    );
  }

  // Build combined stop/route ID sets (existing + incoming backup stops/routes) so relational integrity is verified across the backup
  const combinedStopIds = new Set<string>([
    ...(strategy === 'replace' ? [] : currentDatasets.stops.map((s) => s.id)),
    ...ds.stops.map((s) => String(s?.id ?? '').trim()).filter(Boolean),
  ]);
  const combinedRouteIds = new Set<string>([
    ...(strategy === 'replace' ? [] : currentDatasets.routes.map((r) => r.id)),
    ...ds.routes.map((r) => String(r?.id ?? '').trim()).filter(Boolean),
  ]);

  const existingIdsForValidation = {
    stops: combinedStopIds,
    routes: combinedRouteIds,
    buses: new Set(currentDatasets.buses.map((b) => b.id)),
    schedules: new Set(currentDatasets.schedules.map((s) => s.id)),
    alerts: new Set(currentDatasets.alerts.map((a) => a.id)),
  };

  const previews = {} as Record<ImportEntityType, ImportPreviewResult>;
  let totalRecords = 0;

  for (const col of requiredCollections) {
    const currentList = currentDatasets[col] as unknown as Record<string, unknown>[];
    const currentMap = new Map(currentList.map((item) => [String(item.id), item]));
    const dbSetForCol = new Set(currentList.map((item) => String(item.id)));

    const preview = validateImportDataset(
      col,
      `backup-${col}.json`,
      JSON.stringify(ds[col]),
      {
        ...existingIdsForValidation,
        [col]: dbSetForCol,
      },
      {
        strategy,
        existingRecordsById: currentMap,
      }
    );
    previews[col] = preview;
    totalRecords += ds[col].length;

    const colErrors = preview.issues.filter((i) => i.severity === 'error');
    if (colErrors.length > 0) {
      errors.push(
        `Dataset "${col}" has ${colErrors.length} validation error(s): ${colErrors[0].message}`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    metadata: candidate.metadata as BackupMetadata,
    datasetPreviews: previews,
    totalRecords,
  };
}

/**
 * Generates a downloadable CSV error report for failed/warning rows.
 */
export function generateErrorReportCsv(issues: ImportValidationIssue[]): string {
  const headers = ['row', 'recordId', 'field', 'severity', 'message', 'originalValue'];
  const escape = (val: string) => {
    const safe = sanitizeCsvFormulaCell(val);
    if (safe.includes(',') || safe.includes('"') || safe.includes('\n')) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  };
  return [
    headers.join(','),
    ...issues.map((issue) =>
      [
        String(issue.row),
        escape(issue.recordId ?? ''),
        escape(issue.field),
        escape(issue.severity),
        escape(issue.message),
        escape(issue.originalValue ?? ''),
      ].join(',')
    ),
  ].join('\n');
}
