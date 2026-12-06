const DB_NAME = 'myid_miniapps';
const DB_VERSION = 1;
const STORE_APP_STATE = 'app_state';
const STORE_SCENARIOS = 'scenarios';
const CHANNEL_NAME = 'myid_miniapps_sync';
const LS_PREFIX = 'myid_app_state:';

const TAB_ID = typeof crypto !== 'undefined' && crypto.randomUUID
  ? crypto.randomUUID()
  : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

let dbPromise = null;
let channel = null;

function getChannel() {
  if (channel) return channel;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
    } catch {
      channel = null;
    }
  }
  return channel;
}

function openDB() {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }

  dbPromise = new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_APP_STATE)) {
          db.createObjectStore(STORE_APP_STATE, { keyPath: 'appId' });
        }
        if (!db.objectStoreNames.contains(STORE_SCENARIOS)) {
          const scenarios = db.createObjectStore(STORE_SCENARIOS, {
            keyPath: 'id',
            autoIncrement: true
          });
          scenarios.createIndex('by_appId', 'appId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        reject(req.error || new Error('Failed to open IndexedDB'));
      };
    } catch (err) {
      dbPromise = null;
      reject(err);
    }
  });

  return dbPromise;
}

function clonePlain(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function readLocalFallback(appId) {
  try {
    const raw = localStorage.getItem(LS_PREFIX + appId);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.state ? { ...parsed, backend: 'localStorage' } : null;
  } catch {
    return null;
  }
}

function writeLocalFallback(appId, record) {
  try {
    localStorage.setItem(LS_PREFIX + appId, JSON.stringify(record));
  } catch {
    // Ignore quota/privacy errors
  }
}

function clearLocalFallback(appId) {
  try {
    localStorage.removeItem(LS_PREFIX + appId);
  } catch {
    // Ignore
  }
}

export async function loadAppState(appId) {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_APP_STATE, 'readonly');
      const store = tx.objectStore(STORE_APP_STATE);
      const req = store.get(appId);
      req.onsuccess = () => {
        const res = req.result;
        resolve(res ? { state: res.state, updatedAt: res.updatedAt, backend: 'indexeddb' } : null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return readLocalFallback(appId);
  }
}

export async function saveAppState(appId, state) {
  const updatedAt = Date.now();
  const plainState = clonePlain(state);
  const record = { appId, state: plainState, updatedAt };
  let backend = 'indexeddb';

  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_APP_STATE, 'readwrite');
      const store = tx.objectStore(STORE_APP_STATE);
      const req = store.put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    backend = 'localStorage';
    writeLocalFallback(appId, record);
  }

  const ch = getChannel();
  if (ch) {
    try {
      ch.postMessage({
        type: 'state-updated',
        appId,
        state: plainState,
        updatedAt,
        senderId: TAB_ID
      });
    } catch {
      // Ignore broadcast errors
    }
  }

  return { updatedAt, backend };
}

export async function clearAppState(appId) {
  const updatedAt = Date.now();
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_APP_STATE, 'readwrite');
      const store = tx.objectStore(STORE_APP_STATE);
      const req = store.delete(appId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Fallback handled below
  }
  clearLocalFallback(appId);

  const ch = getChannel();
  if (ch) {
    try {
      ch.postMessage({
        type: 'state-cleared',
        appId,
        updatedAt,
        senderId: TAB_ID
      });
    } catch {
      // Ignore
    }
  }
}

export function subscribeAppState(appId, onRemoteChange) {
  const ch = getChannel();
  let lastSeenUpdatedAt = 0;

  const handleMessage = (event) => {
    const msg = event.data;
    if (!msg || msg.appId !== appId || msg.senderId === TAB_ID) return;
    if (msg.updatedAt && msg.updatedAt <= lastSeenUpdatedAt) return;
    lastSeenUpdatedAt = msg.updatedAt || Date.now();

    if (msg.type === 'state-updated') {
      onRemoteChange({ type: 'updated', state: msg.state, updatedAt: lastSeenUpdatedAt });
    } else if (msg.type === 'state-cleared') {
      onRemoteChange({ type: 'cleared', state: null, updatedAt: lastSeenUpdatedAt });
    }
  };

  if (ch) {
    ch.addEventListener('message', handleMessage);
  }

  const handleVisibility = async () => {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    const latest = await loadAppState(appId);
    if (latest && latest.updatedAt > lastSeenUpdatedAt) {
      lastSeenUpdatedAt = latest.updatedAt;
      onRemoteChange({ type: 'updated', state: latest.state, updatedAt: latest.updatedAt });
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility);
  }

  return () => {
    if (ch) ch.removeEventListener('message', handleMessage);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibility);
    }
  };
}
