import type { OfflineCityMap, OfflineLocalMarker } from '../types/offlineMap';

const DB_NAME = 'reliefgrid_private_offline_maps_v1';
const DB_VERSION = 1;
const STORE_NAME = 'city_maps';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB is unavailable in this browser context.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('downloadedAtIso', 'downloadedAtIso', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Failed to open local IndexedDB vault.'));
  });
}

export async function listOfflineMaps(): Promise<OfflineCityMap[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();

    req.onsuccess = () => {
      const rows = (req.result as OfflineCityMap[]) ?? [];
      rows.sort((a, b) => b.downloadedAtIso.localeCompare(a.downloadedAtIso));
      resolve(rows);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read offline maps.'));
  });
}

export async function saveOfflineMap(cityMap: OfflineCityMap): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const payload: OfflineCityMap = {
      ...cityMap,
      isPrivateLocal: true,
    };
    const req = store.put(payload);

    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to save offline map locally.'));
  });
}

export async function deleteOfflineMap(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);

    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to delete offline map.'));
  });
}

export async function updateOfflineMapMarkers(
  mapId: string,
  localMarkers: OfflineLocalMarker[],
): Promise<OfflineCityMap | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(mapId);

    getReq.onsuccess = () => {
      const existing = getReq.result as OfflineCityMap | undefined;
      if (!existing) {
        resolve(null);
        return;
      }
      const updated: OfflineCityMap = {
        ...existing,
        localMarkers,
      };
      const putReq = store.put(updated);
      putReq.onsuccess = () => resolve(updated);
      putReq.onerror = () =>
        reject(putReq.error ?? new Error('Failed to update offline map markers.'));
    };
    getReq.onerror = () => reject(getReq.error ?? new Error('Failed to load offline map.'));
  });
}

export async function getBrowserStorageEstimate(): Promise<{
  usageBytes: number;
  quotaBytes: number;
} | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
    return null;
  }
  try {
    const est = await navigator.storage.estimate();
    return {
      usageBytes: est.usage ?? 0,
      quotaBytes: est.quota ?? 0,
    };
  } catch {
    return null;
  }
}
