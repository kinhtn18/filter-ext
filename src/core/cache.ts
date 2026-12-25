import type { DossierDetail } from '../types';

const DB_NAME = 'vimda_filter_plus_cache_v2';
const DB_VERSION = 1;
const STORE_NAME = 'dossiers';
const CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

const memoryFallback = new Map<string, DossierDetail>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

function isValidCachedDetail(record: DossierDetail | undefined): record is DossierDetail {
  if (!record) return false;
  if (Date.now() - record.fetchedAt >= CACHE_TTL_MS) return false;
  return Boolean(
    record.tenTBYT ||
      record.tenChuSoHuu ||
      record.tenCoSoSanXuat ||
      record.chungLoai ||
      record.maSanPham ||
      record.isCluster
  );
}

export async function getCachedDetail(id: string): Promise<DossierDetail | null> {
  const mem = memoryFallback.get(id);
  if (isValidCachedDetail(mem)) {
    return mem;
  }

  const db = await openDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => {
        const record = req.result as DossierDetail | undefined;
        if (isValidCachedDetail(record)) {
          memoryFallback.set(id, record);
          resolve(record);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function setCachedDetail(detail: DossierDetail): Promise<void> {
  memoryFallback.set(detail.id, detail);

  const db = await openDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(detail);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearCache(): Promise<void> {
  memoryFallback.clear();

  const db = await openDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getCacheCount(): Promise<number> {
  const db = await openDb();
  if (!db) return memoryFallback.size;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).count();
      req.onsuccess = () => resolve(req.result ?? 0);
      req.onerror = () => resolve(memoryFallback.size);
    } catch {
      resolve(memoryFallback.size);
    }
  });
}
