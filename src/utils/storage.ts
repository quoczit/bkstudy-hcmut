import type { AppState } from '../types';

const DB_NAME = 'bkstudy_hcmut_db';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';
const STATE_KEY = 'main_state_v3';
const FALLBACK_LS_KEY = 'bkstudy_hcmut_state_fallback_v3';
const LEGACY_KEYS = ['main_state_v1', 'main_state_v2'];

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadAppState(): Promise<AppState | null> {
  try {
    const db = await openDB();
    // Clean up legacy state keys so old test documents don't linger
    try {
      const cleanTx = db.transaction(STORE_NAME, 'readwrite');
      const cleanStore = cleanTx.objectStore(STORE_NAME);
      LEGACY_KEYS.forEach((k) => cleanStore.delete(k));
    } catch {
      // ignore cleanup errors
    }
    return await new Promise<AppState | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(STATE_KEY);
      req.onsuccess = () => resolve((req.result as AppState) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(FALLBACK_LS_KEY);
      return raw ? (JSON.parse(raw) as AppState) : null;
    } catch {
      return null;
    }
  }
}

export async function saveAppState(state: AppState): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(state, STATE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      // Save without huge rawText if falling back to localStorage
      const compact: AppState = {
        ...state,
        documents: state.documents.map((d) => ({
          ...d,
          rawText: d.rawText.slice(0, 15000),
        })),
      };
      localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(compact));
    } catch {
      // ignore storage quota errors
    }
  }
}

export async function clearAppState(): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(STATE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // ignore
  }
  try {
    localStorage.removeItem(FALLBACK_LS_KEY);
  } catch {
    // ignore
  }
}
