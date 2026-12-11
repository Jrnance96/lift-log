// Thin IndexedDB wrapper: one object store "kv", one record per State key.

const DB_NAME = 'liftlog';
const STORE = 'kv';
const KEYS = ['exercises', 'programs', 'workouts', 'runs', 'settings', 'draft', 'restoreSnapshot'];

let dbPromise = null;

export function openDb() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

const done = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onerror = () => reject(tx.error);
  tx.onabort = () => reject(tx.error);
});

/** Every stored key, as a partial State. */
export async function loadAll() {
  const db = await openDb();
  const tx = db.transaction(STORE, 'readonly');
  const store = tx.objectStore(STORE);
  const out = {};
  for (const k of KEYS) {
    const req = store.get(k);
    req.onsuccess = () => { if (req.result !== undefined) out[k] = req.result; };
  }
  await done(tx);
  return out;
}

/** Write the given keys of state in one transaction. */
export async function saveKeys(state, keys) {
  const db = await openDb();
  const tx = db.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  for (const k of keys) store.put(state[k] ?? null, k);
  await done(tx);
}

/** Ask the browser not to evict our data under storage pressure. */
export async function requestPersist() {
  try {
    return navigator.storage?.persist ? await navigator.storage.persist() : false;
  } catch {
    return false;
  }
}
