'use client';

/**
 * Offline copy of API reads, kept in IndexedDB on this device.
 * Every successful GET is saved under the signed-in user, academy and branch view, so the app can show the
 * last data it saw when there is no connection. Sign-out wipes it, so the next person on a shared phone
 * never sees it.
 */
const DB_NAME = 'classsphere-offline';
const STORE = 'responses';
const MAX_ENTRIES = 400;

interface Entry { key: string; data: unknown; savedAt: number }

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    if (!dbPromise) {
        dbPromise = new Promise(resolve => {
            try {
                const req = indexedDB.open(DB_NAME, 1);
                req.onupgradeneeded = () => {
                    const store = req.result.createObjectStore(STORE, { keyPath: 'key' });
                    store.createIndex('savedAt', 'savedAt');
                };
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => resolve(null); // storage blocked: work online only
            } catch {
                resolve(null);
            }
        });
    }
    return dbPromise;
}

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | null> {
    return openDb().then(db => new Promise<T | null>(resolve => {
        if (!db) return resolve(null);
        try {
            const tx = db.transaction(STORE, mode);
            const req = work(tx.objectStore(STORE));
            tx.oncomplete = () => resolve(req ? (req.result ?? null) : null);
            tx.onerror = () => resolve(null);
            tx.onabort = () => resolve(null);
        } catch {
            resolve(null);
        }
    }));
}

export async function saveOffline(key: string, data: unknown) {
    await run('readwrite', store => { store.put({ key, data, savedAt: Date.now() } satisfies Entry); });
    // Keep the newest entries only
    const count = await run<number>('readonly', store => store.count());
    if (count && count > MAX_ENTRIES) {
        await run('readwrite', store => {
            let toDelete = count - MAX_ENTRIES;
            store.index('savedAt').openCursor().onsuccess = e => {
                const cursor = (e.target as IDBRequest<IDBCursorWithValue | null>).result;
                if (cursor && toDelete-- > 0) { cursor.delete(); cursor.continue(); }
            };
        });
    }
}

export async function readOffline<T>(key: string): Promise<{ data: T; savedAt: number } | null> {
    const entry = await run<Entry>('readonly', store => store.get(key));
    return entry ? { data: entry.data as T, savedAt: entry.savedAt } : null;
}

export async function clearOffline() {
    await run('readwrite', store => { store.clear(); });
}

/** True when the request failed because the device has no connection (not because the server said no). */
export function isNetworkFailure(err: unknown) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
    const e = err as Error;
    return e?.name === 'TypeError' || e?.name === 'AbortError';
}

/** Lets the offline banner say when the screen is showing saved data. */
const listeners = new Set<(savedAt: number) => void>();
export function onServedFromCache(listener: (savedAt: number) => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
export function notifyServedFromCache(savedAt: number) {
    listeners.forEach(l => l(savedAt));
}
