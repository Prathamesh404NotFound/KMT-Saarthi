import {openDB, type IDBPDatabase} from 'idb';
import type {TransitSnapshot} from '../../models/types';

const DB_NAME = 'kmt-saarthi-offline-cache';
const DB_VERSION = 1;
const STORE_NAME = 'transit';
const SNAPSHOT_KEY = 'public-snapshot-v1';

interface CachedEnvelope {
  key: string;
  cachedAt: string;
  snapshot: TransitSnapshot;
}

async function getDb(): Promise<IDBPDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return null;
  }
  try {
    return await openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, {keyPath: 'key'});
        }
      },
    });
  } catch {
    return null;
  }
}

/**
 * Caches read-only public transit data (routes, stops, schedules, public alerts)
 * in IndexedDB with its original timestamp for offline passenger availability.
 * Never stores admin credentials, tokens, or audit records.
 */
export async function savePublicTransitCache(snapshot: TransitSnapshot): Promise<string> {
  const cachedAt = new Date().toISOString();
  const db = await getDb();
  if (!db) return cachedAt;

  const envelope: CachedEnvelope = {
    key: SNAPSHOT_KEY,
    cachedAt,
    snapshot,
  };
  try {
    await db.put(STORE_NAME, envelope);
  } catch {
    // Ignore storage quota errors gracefully
  }
  return cachedAt;
}

export async function loadPublicTransitCache(): Promise<{
  snapshot: TransitSnapshot;
  cachedAt: string;
} | null> {
  const db = await getDb();
  if (!db) return null;

  try {
    const envelope = (await db.get(STORE_NAME, SNAPSHOT_KEY)) as CachedEnvelope | undefined;
    if (!envelope?.snapshot) return null;
    return {
      snapshot: envelope.snapshot,
      cachedAt: envelope.cachedAt,
    };
  } catch {
    return null;
  }
}

export async function clearPublicTransitCache(): Promise<void> {
  const db = await getDb();
  if (!db) return;
  try {
    await db.delete(STORE_NAME, SNAPSHOT_KEY);
  } catch {
    // ignore
  }
}
