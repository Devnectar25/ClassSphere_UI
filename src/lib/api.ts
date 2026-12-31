'use client';
import { useCallback, useEffect, useState } from 'react';
import { clearSession, getSession, useSession } from '@/lib/session';
import { saveOffline, readOffline, isNetworkFailure, notifyServedFromCache } from '@/lib/offline-cache';

const OFFLINE_WRITE = "You're offline. Connect to the internet to save changes.";

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1';

/** Window event the notification bell fires when new notifications arrive; data hooks refetch on it. */
export const NOTIFICATIONS_EVENT = 'cs:notifications';
/** Window event fired after notifications are marked read, so the bell and the Notifications page stay in step. */
export const NOTIFICATIONS_READ_EVENT = 'cs:notifications-read';
/** Window event fired after a write API call so the notification bell checks immediately for new notifications. */
export const NOTIFICATIONS_SYNC_EVENT = 'cs:notifications-sync';

/*
 * Last responses, in memory only, so a page opened again shows its data at once while useApi refreshes it.
 * Keys contain the session token and branch view, so nothing carries over to another user or branch. Any write
 * forgets everything: after a change, no page starts from data that is out of date.
 */
const REMEMBER_MS = 5 * 60_000;
const REMEMBER_MAX = 80;
const responses = new Map<string, { data: unknown; at: number }>();
const running = new Map<string, { promise: Promise<unknown>; at: number }>();
let epoch = 0;

function forgetResponses() {
    epoch++;
    responses.clear();
    running.clear();
}

function remembered(key: string): unknown {
    const entry = responses.get(key);
    return entry && Date.now() - entry.at < REMEMBER_MS ? entry.data : undefined;
}

/** A GET shared by every component that asks for the same thing within `shareMs`. */
function sharedGet<T>(key: string, path: string, shareMs: number): Promise<T> {
    const current = running.get(key);
    if (current && Date.now() - current.at < shareMs) return current.promise as Promise<T>;
    const startedIn = epoch;
    const entry = {
        at: Date.now(),
        promise: api<T>(path).then(fresh => {
            // Same content: hand back the same object, so a background refresh that finds nothing new redraws nothing
            const old = responses.get(key)?.data;
            const data = old !== undefined && JSON.stringify(old) === JSON.stringify(fresh) ? old as T : fresh;
            if (startedIn === epoch) { // not when something was changed while this was loading
                responses.delete(key);
                responses.set(key, { data, at: Date.now() });
                if (responses.size > REMEMBER_MAX) responses.delete(responses.keys().next().value!);
            }
            return data;
        }, err => { responses.delete(key); throw err; }).finally(() => { if (running.get(key) === entry) running.delete(key); }),
    };
    running.set(key, entry);
    return entry.promise;
}

/**
 * Calls the ClassSphere backend with the signed-in session and selected branch view, and unwraps the
 * `{ success, data }` envelope; throws with the problem detail on failure. An expired session signs out.
 */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
    // Marking notifications as read changes nothing the pages show
    const changes = (init?.method ?? 'GET').toUpperCase() !== 'GET' && !path.startsWith('/notifications');
    if (!changes) return request<T>(path, init);
    forgetResponses();
    try {
        return await request<T>(path, init);
    } finally {
        forgetResponses(); // reads that started during the write may have seen the old data
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent(NOTIFICATIONS_SYNC_EVENT));
        }
    }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const session = getSession();
    const isRead = (init?.method ?? 'GET').toUpperCase() === 'GET';
    // Saved reads belong to one user, academy and branch view
    const offlineKey = isRead
        ? `${session?.user.userId ?? 'guest'}|${session?.session.tenantId ?? ''}|${session?.selectedBranchId ?? ''}|${path}`
        : null;
    if (!isRead && typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error(OFFLINE_WRITE);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
        const res = await fetch(`${BASE_URL}${path}`, {
            cache: 'no-store',
            ...init,
            signal: init?.signal || controller.signal,
            headers: {
                'Content-Type': 'application/json',
                ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
                ...(session?.selectedBranchId ? { 'X-Branch-Id': session.selectedBranchId } : {}),
                ...init?.headers,
            },
        });
        clearTimeout(timeoutId);
        const body = await res.json().catch(() => null);
        // AuthGuard then returns the user to sign-in; a suspended or deactivated account is signed out the same way
        const blocked = res.status === 403 && (body?.title === 'Account Suspended' || body?.title === 'Account Inactive');
        if ((res.status === 401 || blocked) && session) clearSession();
        if (!res.ok || !body?.success) {
            throw new Error(body?.detail || body?.title || `Request failed (${res.status})`);
        }
        if (offlineKey) void saveOffline(offlineKey, body.data);
        return body.data as T;
    } catch (err) {
        clearTimeout(timeoutId);
        if (isNetworkFailure(err)) {
            // No connection: show the last copy this device saw, or say why nothing can load
            if (offlineKey) {
                const saved = await readOffline<T>(offlineKey);
                if (saved) {
                    notifyServedFromCache(saved.savedAt);
                    return saved.data;
                }
                if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                    throw new Error("You're offline and this page hasn't been opened on this device yet.");
                }
            } else if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                throw new Error(OFFLINE_WRITE);
            }
        }
        if ((err as Error).name === 'AbortError') {
            throw new Error('Server took too long to respond. Please check your connection and try again.');
        }
        throw err;
    }
}

/**
 * Opens or downloads a file served by the API (PDF, image) with the signed-in session. A plain <a href> cannot be used:
 * it would point at the UI's own origin and would not send the Bearer token.
 */
export async function openApiFile(path: string, opts: { download?: boolean; filename?: string } = {}) {
    const session = getSession();
    const res = await fetch(`${BASE_URL}${path}`, {
        cache: 'no-store',
        headers: {
            ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
            ...(session?.selectedBranchId ? { 'X-Branch-Id': session.selectedBranchId } : {}),
        },
    });
    if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.detail || body?.title || `Request failed (${res.status})`);
    }
    const url = URL.createObjectURL(await res.blob());
    if (opts.download) {
        const a = document.createElement('a');
        a.href = url;
        a.download = opts.filename || /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] || 'document';
        document.body.appendChild(a);
        a.click();
        a.remove();
    } else {
        window.open(url, '_blank', 'noopener');
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Fetches on mount and whenever the path, signed-in session or branch view changes. Data seen in the last few minutes
 * shows at once and is replaced when the fresh response arrives.
 */
export function useApi<T>(path: string | null) {
    const [state, setState] = useState<{ key: string | null; data: T | null; error: string | null }>({ key: null, data: null, error: null });
    const [version, setVersion] = useState(0);
    const session = useSession();
    const key = path ? `${session?.token}|${session?.selectedBranchId ?? ''}|${path}` : null;

    useEffect(() => {
        if (!path || !key) return;
        let active = true;
        // A reload asks again; it only joins a request that other components started in the same moment
        sharedGet<T>(key, path, version ? 100 : 2000)
            .then(result => { if (active) setState(s => (s.key === key && s.data === result && s.error === null ? s : { key, data: result, error: null })); })
            .catch((err: Error) => { if (active) setState(s => ({ ...s, error: err.message })); });
        return () => { active = false; };
    }, [path, key, version]);

    // Back online, or something changed elsewhere (a new notification arrived): refresh what is on screen.
    // The previous data stays visible while refetching, so the page updates in place without a loading flash.
    useEffect(() => {
        if (!path) return;
        const refresh = () => setVersion(v => v + 1);
        window.addEventListener('online', refresh);
        window.addEventListener(NOTIFICATIONS_EVENT, refresh);
        return () => {
            window.removeEventListener('online', refresh);
            window.removeEventListener(NOTIFICATIONS_EVENT, refresh);
        };
    }, [path]);

    const reload = useCallback(() => setVersion(v => v + 1), []);
    // Until this path has loaded: its remembered data, else what was on screen before
    const data = (key && state.key !== key ? remembered(key) as T | undefined : undefined) ?? state.data;
    const error = state.error;
    return { data, error, loading: Boolean(path) && data === null && error === null, reload };
}

export function formatMoney(value: number, currency = 'INR', fractionDigits = 0) {
    const safeCurrency = (typeof currency === 'string' && /^[A-Za-z]{3}$/.test(currency.trim()))
        ? currency.trim().toUpperCase()
        : 'INR';
    try {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: safeCurrency,
            minimumFractionDigits: fractionDigits,
            maximumFractionDigits: fractionDigits,
        }).format(value || 0);
    } catch {
        return `₹${Number(value || 0).toLocaleString('en-IN')}`;
    }
}

export function formatDate(value: string | null | undefined) {
    return value ? new Date(value).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
}

export function initials(name: string | null | undefined) {
    if (!name || typeof name !== 'string') return '?';
    return (
        name
            .trim()
            .split(/\s+/)
            .filter(w => w && !/\.$/.test(w))
            .map(w => w[0])
            .join('')
            .slice(0, 2)
            .toUpperCase() || '?'
    );
}
