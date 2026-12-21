'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
    Bell, CheckCheck, CheckCircle2, Clock, RefreshCw, AlertCircle,
    ChevronLeft, ChevronRight, ExternalLink
} from 'lucide-react';
import { api, NOTIFICATIONS_EVENT, NOTIFICATIONS_READ_EVENT } from '@/lib/api';
import type { NotificationItem } from '@/components/NotificationCenter';

interface NotificationsApiResponse {
    items: NotificationItem[];
    total: number;
    unreadCount: number;
    page: number;
    limit: number;
    totalPages: number;
}

const MODULE_OPTIONS = [
    { value: 'all', label: 'All Modules' },
    { value: 'branches', label: 'Branches' },
    { value: 'courses', label: 'Courses' },
    { value: 'batches', label: 'Batches' },
    { value: 'students', label: 'Students' },
    { value: 'guardians', label: 'Guardians' },
    { value: 'id_cards', label: 'ID Cards' },
    { value: 'fees', label: 'Fees' },
    { value: 'invoices', label: 'Invoices' },
    { value: 'payments', label: 'Payments' },
    { value: 'attendance', label: 'Attendance' },
    { value: 'tests', label: 'Tests & Results' },
    { value: 'notices', label: 'Notice & Events' },
    { value: 'welcome_kits', label: 'Welcome Kit' },
];

const MODULE_LABELS: Record<string, string> = Object.fromEntries(MODULE_OPTIONS.map(m => [m.value, m.label]));

export default function NotificationsPage() {
    const router = useRouter();
    const [items, setItems] = useState<NotificationItem[]>([]);
    const [total, setTotal] = useState(0);
    const [unreadCount, setUnreadCount] = useState(0);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [moduleFilter, setModuleFilter] = useState('all');
    const [unreadOnly, setUnreadOnly] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadNotifications = useCallback(async (forceSync = false) => {
        setLoading(true);
        setError(null);
        try {
            const qs = new URLSearchParams({
                page: String(page),
                limit: '15',
                module: moduleFilter,
                unreadOnly: String(unreadOnly),
                ...(forceSync ? { sync: '1' } : {}),
            });
            const res = await api<NotificationsApiResponse>(`/notifications?${qs.toString()}`);
            setItems(Array.isArray(res?.items) ? res.items : []);
            setTotal(res?.total ?? 0);
            setUnreadCount(res?.unreadCount ?? 0);
            setTotalPages(res?.totalPages ?? 1);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load notifications');
        } finally {
            setLoading(false);
        }
    }, [page, moduleFilter, unreadOnly]);

    useEffect(() => {
        loadNotifications(false);
    }, [loadNotifications]);

    // Stay in step with the bell: new notifications arrived, or items were marked read there
    useEffect(() => {
        const refresh = (event: Event) => {
            if ((event as CustomEvent<{ source?: string }>).detail?.source !== 'page') void loadNotifications(false);
        };
        window.addEventListener(NOTIFICATIONS_EVENT, refresh);
        window.addEventListener(NOTIFICATIONS_READ_EVENT, refresh);
        return () => {
            window.removeEventListener(NOTIFICATIONS_EVENT, refresh);
            window.removeEventListener(NOTIFICATIONS_READ_EVENT, refresh);
        };
    }, [loadNotifications]);
    const announceRead = () => window.dispatchEvent(new CustomEvent(NOTIFICATIONS_READ_EVENT, { detail: { source: 'page' } }));

    const markAsRead = async (notificationId: string) => {
        setItems(prev => prev.map(n => n.notificationId === notificationId ? { ...n, isRead: true } : n));
        setUnreadCount(prev => Math.max(0, prev - 1));
        try {
            const res = await api<{ unreadCount: number }>('/notifications', {
                method: 'PATCH',
                body: JSON.stringify({ action: 'mark_read', notificationId }),
            });
            if (typeof res?.unreadCount === 'number') setUnreadCount(res.unreadCount);
            announceRead();
        } catch {}
    };

    const markAllAsRead = async () => {
        setItems(prev => prev.map(n => ({ ...n, isRead: true })));
        setUnreadCount(0);
        try {
            await api('/notifications', {
                method: 'PATCH',
                body: JSON.stringify({ action: 'mark_all_read' }),
            });
            announceRead();
            if (unreadOnly) loadNotifications(false);
        } catch {
            loadNotifications(false);
        }
    };

    const handleOpen = (item: NotificationItem) => {
        if (!item.isRead) markAsRead(item.notificationId);
        if (item.link) router.push(item.link);
    };

    return (
        <div className="cs-page">
            <div className="cs-page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                    <h1 className="cs-page-title" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <Bell size={22} color="#6C63FF" />
                        Notifications
                        {unreadCount > 0 && (
                            <span style={{ fontSize: '12px', fontWeight: 700, background: 'rgba(239,68,68,0.1)', color: '#EF4444', padding: '3px 10px', borderRadius: '999px' }}>
                                {unreadCount} unread
                            </span>
                        )}
                    </h1>
                    <p className="cs-page-subtitle">Role-based academy alerts, reminders, and module updates.</p>
                </div>

                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    {unreadCount > 0 && (
                        <button type="button" className="btn-secondary" onClick={markAllAsRead} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <CheckCheck size={15} /> Mark All as Read
                        </button>
                    )}
                    <button type="button" className="btn-primary" onClick={() => loadNotifications(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
                    </button>
                </div>
            </div>

            {/* Filters */}
            <div className="cs-card" style={{ padding: '14px 16px', marginBottom: '16px', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <select
                        className="cs-input"
                        value={moduleFilter}
                        onChange={e => { setModuleFilter(e.target.value); setPage(1); }}
                        style={{ minWidth: '180px' }}
                    >
                        {MODULE_OPTIONS.map(opt => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                    </select>

                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 500, cursor: 'pointer' }}>
                        <input
                            type="checkbox"
                            checked={unreadOnly}
                            onChange={e => { setUnreadOnly(e.target.checked); setPage(1); }}
                        />
                        Unread only
                    </label>
                </div>

                <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                    {total} total notification{total === 1 ? '' : 's'}
                </div>
            </div>

            {/* List */}
            <div className="cs-card" style={{ overflow: 'hidden' }}>
                {loading && items.length === 0 ? (
                    <div style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--cs-text-muted)' }}>
                        Loading notifications...
                    </div>
                ) : error ? (
                    <div style={{ padding: '48px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                        <AlertCircle size={26} color="#EF4444" />
                        <div style={{ fontWeight: 600 }}>Unable to load notifications</div>
                        <div style={{ fontSize: '13px', color: 'var(--cs-text-muted)' }}>{error}</div>
                        <button type="button" className="btn-secondary" onClick={() => loadNotifications(true)}>Retry</button>
                    </div>
                ) : items.length === 0 ? (
                    <div style={{ padding: '56px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                        <CheckCircle2 size={28} color="#6C63FF" />
                        <div style={{ fontWeight: 600, fontSize: '15px' }}>All caught up!</div>
                        <div style={{ fontSize: '13px', color: 'var(--cs-text-muted)' }}>No notifications match your current filters.</div>
                    </div>
                ) : (
                    <div>
                        {items.map(item => (
                            <div
                                key={item.notificationId}
                                onClick={() => handleOpen(item)}
                                style={{
                                    padding: '16px 20px',
                                    borderBottom: '1px solid var(--cs-border)',
                                    background: item.isRead ? '#FFFFFF' : 'rgba(108, 99, 255, 0.03)',
                                    display: 'flex',
                                    alignItems: 'flex-start',
                                    justifyContent: 'space-between',
                                    gap: '16px',
                                    cursor: 'pointer',
                                }}
                            >
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                        {!item.isRead && (
                                            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#6C63FF', flexShrink: 0 }} />
                                        )}
                                        <span style={{ fontWeight: item.isRead ? 600 : 700, fontSize: '14px', color: 'var(--cs-text-primary)' }}>
                                            {item.title}
                                        </span>
                                        <span style={{ fontSize: '11px', fontWeight: 600, background: '#F1F5F9', color: '#475569', padding: '2px 8px', borderRadius: '999px' }}>
                                            {MODULE_LABELS[item.module] || item.module}
                                        </span>
                                        {item.branchName && (
                                            <span style={{ fontSize: '11px', color: 'var(--cs-text-muted)' }}>• {item.branchName}</span>
                                        )}
                                    </div>
                                    <div style={{ fontSize: '13px', color: 'var(--cs-text-muted)', marginTop: '4px', lineHeight: 1.5 }}>
                                        {item.message}
                                    </div>
                                    <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                            <Clock size={11} /> {new Date(item.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                                        </span>
                                        {item.link && (
                                            <span style={{ color: '#6C63FF', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                                Open module <ExternalLink size={11} />
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {!item.isRead && (
                                    <button
                                        type="button"
                                        className="btn-ghost"
                                        onClick={e => {
                                            e.stopPropagation();
                                            markAsRead(item.notificationId);
                                        }}
                                        style={{ fontSize: '12px', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                    >
                                        <CheckCheck size={14} /> Mark as read
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                )}

                {/* Pagination */}
                {totalPages > 1 && (
                    <div style={{ padding: '12px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--cs-border)', background: 'var(--cs-surface-2, #F8FAFC)' }}>
                        <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                            Page {page} of {totalPages}
                        </div>
                        <div style={{ display: 'flex', gap: '8px' }}>
                            <button
                                type="button"
                                className="btn-secondary"
                                disabled={page <= 1}
                                onClick={() => setPage(p => Math.max(1, p - 1))}
                                style={{ padding: '6px 10px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            >
                                <ChevronLeft size={14} /> Previous
                            </button>
                            <button
                                type="button"
                                className="btn-secondary"
                                disabled={page >= totalPages}
                                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                style={{ padding: '6px 10px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            >
                                Next <ChevronRight size={14} />
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
