import {z} from 'zod';
import {isValidCoordinate} from './geo';
import {isValidLocalTime} from './time';

export const provenanceSchema = z.object({
  sourceName: z.string().min(2).max(120),
  sourceType: z.enum([
    'official-kmt',
    'authorised-vendor',
    'authorised-driver-device',
    'demo-simulator',
    'admin-manual',
    'csv-import',
    'json-import',
  ]),
  importedAt: z.string().min(4),
  lastVerifiedAt: z.string().nullable(),
  verificationStatus: z.enum(['verified', 'unverified', 'demo']),
  referenceUrl: z
    .string()
    .url()
    .refine((u) => u.startsWith('http://') || u.startsWith('https://'), 'Must use http or https URL')
    .optional()
    .or(z.literal('')),
  internalNotes: z.string().max(400).optional(),
});

export const stopInputSchema = z
  .object({
    id: z
      .string()
      .min(3, 'Stop ID must be at least 3 characters')
      .max(64)
      .regex(/^[A-Za-z0-9_-]+$/, 'Only letters, numbers, hyphens, and underscores allowed'),
    name: z.string().min(2, 'English name is required').max(120),
    nameMr: z.string().min(1, 'Marathi name is required').max(120),
    nameHi: z.string().min(1, 'Hindi name is required').max(120),
    aliases: z.array(z.string().max(80)).optional(),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    address: z.string().max(200).optional(),
    servedRouteIds: z.array(z.string()).default([]),
    active: z.boolean().default(true),
    verificationStatus: z.enum(['verified', 'unverified', 'demo']).default('demo'),
  })
  .refine((data) => isValidCoordinate(data.latitude, data.longitude), {
    message: 'Coordinates must be valid finite latitude/longitude values',
    path: ['latitude'],
  });

export const routeInputSchema = z
  .object({
    id: z
      .string()
      .min(3)
      .max(64)
      .regex(/^[A-Za-z0-9_-]+$/, 'Only letters, numbers, hyphens, and underscores allowed'),
    routeNumber: z.string().min(1, 'Route number is required').max(32),
    name: z.string().min(2, 'Route name is required').max(140),
    nameMr: z.string().min(1, 'Marathi route name is required').max(140),
    nameHi: z.string().min(1, 'Hindi route name is required').max(140),
    directionLabel: z.string().max(80).optional(),
    originStopId: z.string().min(1, 'Origin stop is required'),
    destinationStopId: z.string().min(1, 'Destination stop is required'),
    orderedStopIds: z.array(z.string().min(1)).min(2, 'A route must contain at least 2 stops'),
    estimatedDurationMinutes: z.number().int().min(1).max(360),
    serviceDays: z
      .array(z.enum(['weekday', 'weekend', 'holiday', 'daily']))
      .min(1, 'Select at least one service day type'),
    operatingStatus: z.enum(['active', 'suspended', 'partial', 'archived']).default('active'),
    verificationStatus: z.enum(['verified', 'unverified', 'demo']).default('demo'),
  })
  .refine((data) => data.originStopId !== data.destinationStopId, {
    message: 'Origin and destination stops must be different',
    path: ['destinationStopId'],
  })
  .refine(
    (data) =>
      data.orderedStopIds[0] === data.originStopId &&
      data.orderedStopIds[data.orderedStopIds.length - 1] === data.destinationStopId,
    {
      message: 'Ordered stop sequence must begin with originStopId and end with destinationStopId',
      path: ['orderedStopIds'],
    }
  )
  .refine((data) => new Set(data.orderedStopIds).size === data.orderedStopIds.length, {
    message: 'Ordered stop sequence must not contain duplicate stop IDs',
    path: ['orderedStopIds'],
  });

export const busInputSchema = z.object({
  id: z
    .string()
    .min(3)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/, 'Only letters, numbers, hyphens, and underscores allowed'),
  vehicleNumber: z.string().min(2, 'Vehicle label/identifier is required').max(40),
  displayName: z.string().min(2, 'Display name is required').max(100),
  routeIds: z.array(z.string()).default([]),
  active: z.boolean().default(true),
  trackingEnabled: z.boolean().default(true),
  capacity: z.number().int().min(10).max(120).optional(),
});

export const scheduleInputSchema = z
  .object({
    id: z
      .string()
      .min(3)
      .max(64)
      .regex(/^[A-Za-z0-9_-]+$/),
    routeId: z.string().min(1, 'Route is required'),
    stopId: z.string().min(1, 'Stop is required'),
    tripId: z.string().min(2, 'Trip ID is required').max(64),
    departureTime: z.string().refine(isValidLocalTime, 'Departure time must be HH:mm (24h local IST)'),
    arrivalTime: z
      .string()
      .refine((v) => !v || isValidLocalTime(v), 'Arrival time must be HH:mm (24h local IST)')
      .optional(),
    serviceDayType: z.enum(['weekday', 'weekend', 'holiday', 'daily']),
    effectiveFrom: z.string().min(8, 'Effective start date required'),
    effectiveUntil: z.string().min(8, 'Effective end date required'),
    active: z.boolean().default(true),
  })
  .refine((data) => data.effectiveFrom <= data.effectiveUntil, {
    message: 'Effective end date must be on or after effective start date',
    path: ['effectiveUntil'],
  });

export const alertInputSchema = z
  .object({
    id: z
      .string()
      .min(3)
      .max(64)
      .regex(/^[A-Za-z0-9_-]+$/),
    title: z.string().min(3, 'Title is required').max(160),
    titleMr: z.string().min(2, 'Marathi title is required').max(160),
    titleHi: z.string().min(2, 'Hindi title is required').max(160),
    description: z.string().min(5, 'Description is required').max(1200),
    descriptionMr: z.string().min(2, 'Marathi description is required').max(1200),
    descriptionHi: z.string().min(2, 'Hindi description is required').max(1200),
    severity: z.enum(['information', 'minor', 'major', 'critical']),
    affectedRouteIds: z.array(z.string()).default([]),
    affectedStopIds: z.array(z.string()).default([]),
    startAt: z.string().min(8),
    endAt: z.string().min(8),
    status: z.enum(['draft', 'scheduled', 'active', 'resolved', 'expired']).default('active'),
  })
  .refine((data) => Date.parse(data.startAt) <= Date.parse(data.endAt), {
    message: 'Alert end time must be after start time',
    path: ['endAt'],
  });

export const settingsInputSchema = z.object({
  demoModeEnabled: z.boolean(),
  freshnessThresholds: z
    .object({
      freshSeconds: z.number().int().min(10).max(600),
      delayedSeconds: z.number().int().min(30).max(1800),
    })
    .refine((t) => t.delayedSeconds > t.freshSeconds, {
      message: 'Delayed threshold must be greater than fresh threshold',
    }),
  mapProvider: z.enum(['openstreetmap', 'carto-light']),
  defaultVerificationStatus: z.enum(['verified', 'unverified', 'demo']),
  announcement: z.string().max(300),
  defaultLanguage: z.enum(['en', 'mr', 'hi']),
  transferBufferMinutes: z.number().int().min(1).max(30),
});
