'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { WifiOff } from 'lucide-react';
import { onServedFromCache } from '@/lib/offline-cache';

function subscribe(cb: () => void) {
    window.addEventListener('online', cb);
    window.addEventListener('offline', cb);
    return () => { window.removeEventListener('online', cb); window.removeEventListener('offline', cb); };
}

/** Registers the service worker (production builds) and shows a banner while the device is offline. */
export default function OfflineSupport() {
    const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
    const [savedAt, setSavedAt] = useState<number | null>(null);

    useEffect(() => {
        if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
        navigator.serviceWorker.register('/sw.js').catch(() => { /* offline support unavailable */ });
    }, []);

    useEffect(() => onServedFromCache(at => setSavedAt(prev => (prev === null || at < prev ? at : prev))), []);
    useEffect(() => { if (online) setSavedAt(null); }, [online]);

    if (online) return null;
    const when = savedAt ? new Date(savedAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : null;
    return (
        <div role="status" style={{
            position: 'fixed', left: '50%', bottom: 16, transform: 'translateX(-50%)', zIndex: 9999,
            display: 'flex', alignItems: 'center', gap: 10, maxWidth: 'calc(100vw - 32px)',
            padding: '10px 16px', borderRadius: 14, background: '#0F172A', color: '#fff',
            fontSize: 13, fontWeight: 600, boxShadow: '0 8px 24px rgba(15,23,42,.25)',
        }}>
            <WifiOff size={16} style={{ flexShrink: 0 }} />
            <span>
                You&apos;re offline{when ? ` — showing data saved ${when}` : ' — showing data saved on this device'}. Changes can&apos;t be saved until you reconnect.
            </span>
        </div>
    );
}

/** Asks the service worker to save the menu pages so they open offline even if not visited yet. */
export function OfflineWarmup({ paths }: { paths: string[] }) {
    const key = paths.join('|');
    useEffect(() => {
        if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator) || !navigator.onLine) return;
        const done = `classsphere.warm:${key}`;
        try { if (sessionStorage.getItem(done)) return; } catch { /* ignore */ }
        // Wait until the page has settled so warming never competes with what the user is doing
        const timer = window.setTimeout(() => {
            navigator.serviceWorker.ready.then(reg => {
                reg.active?.postMessage({ type: 'warm', paths: key.split('|') });
                try { sessionStorage.setItem(done, '1'); } catch { /* ignore */ }
            });
        }, 4000);
        return () => window.clearTimeout(timer);
    }, [key]);
    return null;
}
