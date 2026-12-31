'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
    Bell, CheckCheck, CheckCircle2, AlertTriangle,
    Megaphone, Info, Calendar, CreditCard, GraduationCap,
    ClipboardList, ExternalLink, Clock, RefreshCw,
    Building2, BookOpen, Layers, IdCard, Package, FileCheck2, AlertCircle,
    Trophy, Users, Shield, MapPin, Star, Dumbbell, Wallet, Banknote, UserCog, Medal, X
} from 'lucide-react';
import { MODULE_LABELS as SHARED_MODULE_LABELS, notificationTime, scopeForPath } from '@/lib/notification-scopes';
import { useLabels } from '@/academy-categories/labels';
import { api } from '@/lib/api';
import { NOTIFICATIONS_EVENT, NOTIFICATIONS_READ_EVENT, NOTIFICATIONS_SYNC_EVENT } from '@/lib/api';
import { useSession } from '@/lib/session';

export interface NotificationItem {
    notificationId: string;
    module: string;
    eventType: string;
    title: string;
    message: string;
    priority: 'urgent' | 'high' | 'normal' | 'low';
    entityType: string | null;
    entityId: string | null;
    link: string | null;
    metadata: Record<string, unknown>;
    branchId: string | null;
    branchName: string | null;
    isRead: boolean;
    readAt: string | null;
    createdAt: string;
}

interface NotificationsApiResponse {
    items: NotificationItem[];
    total: number;
    unreadCount: number;
    /** Unread across every module (the page bell's count is only its own modules) */
    totalUnread?: number;
    page: number;
    limit: number;
    totalPages: number;
}

const MODULE_LABELS = SHARED_MODULE_LABELS;

function timeAgo(dateString: string): string {
    try {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return 'Recently';
        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffSec = Math.floor(diffMs / 1000);
        if (diffSec < 60) return 'Just now';
        const diffMin = Math.floor(diffSec / 60);
        if (diffMin < 60) return `${diffMin}m ago`;
        const diffHours = Math.floor(diffMin / 60);
        if (diffHours < 24) return `${diffHours}h ago`;
        const diffDays = Math.floor(diffHours / 24);
        if (diffDays === 1) return 'Yesterday';
        if (diffDays < 7) return `${diffDays}d ago`;
        return date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
    } catch {
        return 'Recently';
    }
}

function getNotificationStyle(moduleName: string, priority: string) {
    if (priority === 'urgent') {
        return { icon: AlertTriangle, bg: '#FEE2E2', color: '#DC2626', border: '#FCA5A5' };
    }
    switch (moduleName) {
        case 'branches':
            return { icon: Building2, bg: '#E0F2FE', color: '#0284C7', border: '#BAE6FD' };
        case 'courses':
            return { icon: BookOpen, bg: '#EDE9FE', color: '#7C3AED', border: '#DDD6FE' };
        case 'batches':
            return { icon: Layers, bg: '#E0E7FF', color: '#4F46E5', border: '#C7D2FE' };
        case 'students':
        case 'guardians':
            return { icon: GraduationCap, bg: '#EDE9FE', color: '#7C3AED', border: '#DDD6FE' };
        case 'id_cards':
            return { icon: IdCard, bg: '#CCFBF1', color: '#0D9488', border: '#99F6E4' };
        case 'fees':
        case 'invoices':
        case 'payments':
            return { icon: CreditCard, bg: priority === 'high' ? '#FEF3C7' : '#DCFCE7', color: priority === 'high' ? '#D97706' : '#059669', border: priority === 'high' ? '#FDE68A' : '#86EFAC' };
        case 'attendance':
            return { icon: ClipboardList, bg: '#E0E7FF', color: '#4F46E5', border: '#C7D2FE' };
        case 'tests':
            return { icon: FileCheck2, bg: '#F3E8FF', color: '#9333EA', border: '#E9D5FF' };
        case 'notices':
            return { icon: Megaphone, bg: 'rgba(108, 99, 255, 0.12)', color: '#6C63FF', border: 'rgba(108, 99, 255, 0.25)' };
        case 'advisory':
            return { icon: Calendar, bg: '#E0E7FF', color: '#4338CA', border: '#C7D2FE' };
        case 'welcome_kits':
            return { icon: Package, bg: '#FFEDD5', color: '#EA580C', border: '#FED7AA' };
        case 'memberships':
            return { icon: Medal, bg: '#FCE7F3', color: '#DB2777', border: '#FBCFE8' };
        case 'teams':
            return { icon: Users, bg: '#DBEAFE', color: '#2563EB', border: '#BFDBFE' };
        case 'matches':
            return { icon: Shield, bg: '#DCFCE7', color: '#16A34A', border: '#BBF7D0' };
        case 'tournaments':
        case 'events':
            return { icon: Trophy, bg: '#FEF3C7', color: '#D97706', border: '#FDE68A' };
        case 'achievements':
            return { icon: Trophy, bg: '#FEF9C3', color: '#CA8A04', border: '#FEF08A' };
        case 'facilities':
            return { icon: MapPin, bg: '#CCFBF1', color: '#0D9488', border: '#99F6E4' };
        case 'assessments':
            return { icon: Star, bg: '#F3E8FF', color: '#9333EA', border: '#E9D5FF' };
        case 'equipment':
            return { icon: Dumbbell, bg: priority === 'high' ? '#FEF3C7' : '#E0E7FF', color: priority === 'high' ? '#D97706' : '#4F46E5', border: priority === 'high' ? '#FDE68A' : '#C7D2FE' };
        case 'expenses':
            return { icon: Wallet, bg: '#FFE4E6', color: '#E11D48', border: '#FECDD3' };
        case 'payroll':
            return { icon: Banknote, bg: '#DCFCE7', color: '#059669', border: '#86EFAC' };
        case 'staff':
            return { icon: UserCog, bg: '#E0F2FE', color: '#0284C7', border: '#BAE6FD' };
        default:
            return { icon: Info, bg: '#F1F5F9', color: '#475569', border: '#E2E8F0' };
    }
}

/** `showBadge`: the red unread count on the bell. The academy panel hides it (owner's choice); the parent portal shows it. */
export default function NotificationCenter({ showBadge = true }: { showBadge?: boolean } = {}) {
    const router = useRouter();
    const session = useSession();
    const pathname = usePathname();
    const L = useLabels();
    // On a module page the bell is that page's: only its modules are listed, counted and marked read
    const scope = useMemo(() => {
        const s = scopeForPath(pathname);
        if (!s) return null;
        return s.modules[0] === 'courses' ? { ...s, label: L.courses } : s;
    }, [pathname, L.courses]);
    const scopeKey = scope ? scope.modules.join(',') : '';
    const [otherUnread, setOtherUnread] = useState(0);

    const [isOpen, setIsOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<'all' | 'unread' | 'notices' | 'finance'>('all');
    const [notifications, setNotifications] = useState<NotificationItem[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [toastItem, setToastItem] = useState<NotificationItem | null>(null);

    const containerRef = useRef<HTMLDivElement>(null);
    const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const isOpenRef = useRef(isOpen);
    isOpenRef.current = isOpen;
    // Ids already seen, so newly arrived notifications can be announced to the open page (null = first load)
    const seenIds = useRef<Set<string> | null>(null);
    const seenScope = useRef<string | null>(null);
    const isGuardian = session?.session?.role === 'Guardian';

    const fetchNotifications = useCallback(async (forceSync = false) => {
        if (!session?.user) return;
        setLoading(true);
        setError(null);
        try {
            const qs = new URLSearchParams({
                page: '1',
                limit: '15',
                ...(scopeKey ? { module: scopeKey } : {}),
                ...(forceSync ? { sync: '1' } : {}),
            });
            const res = await api<NotificationsApiResponse>(`/notifications?${qs.toString()}`);
            const items = Array.isArray(res?.items) ? res.items : [];
            setNotifications(items);
            const pageUnread = typeof res?.unreadCount === 'number' ? res.unreadCount : 0;
            setUnreadCount(pageUnread);
            setOtherUnread(scopeKey && typeof res?.totalUnread === 'number' ? Math.max(0, res.totalUnread - pageUnread) : 0);
            // Something new happened (a parent's request, a payment, a notice…): let the open page refetch its data
            // seenIds is per page: a page change starts again, so the other page's items are not announced as new
            if (seenScope.current !== scopeKey) { seenIds.current = null; seenScope.current = scopeKey; }
            const fresh = seenIds.current ? items.filter(i => !seenIds.current!.has(i.notificationId)) : [];
            seenIds.current = new Set(items.map(i => i.notificationId));
            if (fresh.length > 0) {
                window.dispatchEvent(new CustomEvent(NOTIFICATIONS_EVENT, { detail: { modules: [...new Set(fresh.map(i => i.module))] } }));
                const freshUnread = fresh.filter(i => !i.isRead);
                if (freshUnread.length > 0 && !isOpenRef.current) {
                    setToastItem(freshUnread[0]);
                    if (toastTimer.current) clearTimeout(toastTimer.current);
                    toastTimer.current = setTimeout(() => {
                        setToastItem(null);
                        toastTimer.current = null;
                    }, 3000);
                }
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load notifications');
        } finally {
            setLoading(false);
        }
    }, [session?.user, scopeKey]);

    // Initial load + efficient visibility-aware polling (every 30s)
    useEffect(() => {
        if (!session?.user) return;
        fetchNotifications(false);

        const interval = setInterval(() => {
            if (document.visibilityState === 'visible') {
                fetchNotifications(false);
            }
        }, 30_000);

        const onFocus = () => {
            if (document.visibilityState === 'visible') {
                fetchNotifications(false);
            }
        };
        const onSync = () => {
            if (document.visibilityState === 'visible') {
                fetchNotifications(false);
            }
        };
        window.addEventListener('focus', onFocus);
        window.addEventListener(NOTIFICATIONS_SYNC_EVENT, onSync);

        return () => {
            clearInterval(interval);
            window.removeEventListener('focus', onFocus);
            window.removeEventListener(NOTIFICATIONS_SYNC_EVENT, onSync);
            if (toastTimer.current) clearTimeout(toastTimer.current);
        };
    }, [session?.user, fetchNotifications]);

    // Refresh when opening dropdown
    useEffect(() => {
        if (isOpen) {
            fetchNotifications(false);
        }
    }, [isOpen, fetchNotifications]);

    // Close on outside click or Escape
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }
        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                setIsOpen(false);
            }
        }

        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
            document.addEventListener('keydown', handleKeyDown);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen]);

    // A new page: its own list (a stale list of the last page must not show for a moment)
    const [listedScope, setListedScope] = useState(scopeKey);
    if (listedScope !== scopeKey) {
        setListedScope(scopeKey);
        setNotifications([]);
        setUnreadCount(0);
        setActiveTab('all');
    }

    const filteredNotifications = useMemo(() => {
        if (activeTab === 'unread') return notifications.filter(n => !n.isRead);
        if (activeTab === 'notices') return notifications.filter(n => n.module === 'notices');
        if (activeTab === 'finance') return notifications.filter(n => ['fees', 'invoices', 'payments'].includes(n.module));
        return notifications;
    }, [notifications, activeTab]);

    const markSingleAsRead = useCallback(async (notificationId: string) => {
        setNotifications(prev => prev.map(n => n.notificationId === notificationId ? { ...n, isRead: true } : n));
        setUnreadCount(prev => Math.max(0, prev - 1));
        try {
            const res = await api<{ unreadCount: number }>('/notifications', {
                method: 'PATCH',
                body: JSON.stringify({ action: 'mark_read', notificationId }),
            });
            // The reply counts every module; a page bell keeps its own count (already lowered above)
            if (!scopeKey && typeof res?.unreadCount === 'number') {
                setUnreadCount(res.unreadCount);
            }
            window.dispatchEvent(new CustomEvent(NOTIFICATIONS_READ_EVENT, { detail: { source: 'bell' } }));
        } catch {
            // Silently ignore; next poll reconciles
        }
    }, [scopeKey]);

    const markAllAsRead = useCallback(async () => {
        setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
        setUnreadCount(0);
        try {
            await api('/notifications', {
                method: 'PATCH',
                body: JSON.stringify({ action: 'mark_all_read', ...(scope ? { modules: scope.modules } : {}) }),
            });
            window.dispatchEvent(new CustomEvent(NOTIFICATIONS_READ_EVENT, { detail: { source: 'bell' } }));
        } catch {
            fetchNotifications(false);
        }
    }, [fetchNotifications, scope]);

    // Items marked read elsewhere (the Notifications page): refresh the count and list at once
    useEffect(() => {
        const onRead = (event: Event) => {
            if ((event as CustomEvent<{ source?: string }>).detail?.source !== 'bell') void fetchNotifications(false);
        };
        window.addEventListener(NOTIFICATIONS_READ_EVENT, onRead);
        return () => window.removeEventListener(NOTIFICATIONS_READ_EVENT, onRead);
    }, [fetchNotifications]);

    const handleNotificationClick = useCallback((item: NotificationItem) => {
        if (!item.isRead) {
            markSingleAsRead(item.notificationId);
        }
        setIsOpen(false);
        if (item.entityType === 'absence_request' || item.eventType.startsWith('absence.')) {
            const requestId = item.entityId || String(item.metadata.requestId ?? '');
            const studentId = String(item.metadata.studentId ?? '');
            window.dispatchEvent(new CustomEvent('portal-absence-request', {
                detail: { requestId, studentId },
            }));
        }
        if (item.link) {
            router.push(item.link);
        }
    }, [markSingleAsRead, router]);

    return (
        <div ref={containerRef} style={{ position: 'relative' }}>
            {/* Bell Icon Button */}
            <button
                type="button"
                className="cs-topbar-bell"
                aria-label={scope ? `${scope.label} notifications (${unreadCount} unread)` : `Notifications (${unreadCount} unread)`}
                aria-expanded={isOpen}
                onClick={() => setIsOpen(prev => !prev)}
                title={scope ? `${scope.label} notifications${unreadCount > 0 ? ` · ${unreadCount} unread` : ''}` : unreadCount > 0 ? `${unreadCount} unread notifications` : 'Notifications'}
                style={{
                    width: 40,
                    height: 40,
                    borderRadius: '10px',
                    background: isOpen ? 'var(--cs-surface-3, #f1f5f9)' : 'var(--cs-surface-2)',
                    border: isOpen ? '1px solid #6C63FF' : '1px solid var(--cs-border)',
                    cursor: 'pointer',
                    position: 'relative',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: isOpen ? '#6C63FF' : 'var(--cs-text-secondary)',
                    transition: 'all 0.2s ease',
                    boxShadow: isOpen ? '0 0 0 3px rgba(108, 99, 255, 0.15)' : 'none',
                }}
            >
                <Bell size={18} />

                {showBadge && unreadCount > 0 && (
                    <span
                        style={{
                            position: 'absolute',
                            top: '-4px',
                            right: '-4px',
                            background: '#EF4444',
                            color: '#FFFFFF',
                            fontSize: '10px',
                            fontWeight: 700,
                            minWidth: '18px',
                            height: '18px',
                            borderRadius: '999px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '0 4px',
                            border: '2px solid #FFFFFF',
                            lineHeight: 1,
                            boxShadow: '0 2px 4px rgba(239, 68, 68, 0.35)',
                            pointerEvents: 'none',
                        }}
                    >
                        {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                )}
            </button>

            {/* Dropdown */}
            {isOpen && (
                <div
                    style={{
                        position: 'absolute',
                        top: 'calc(100% + 10px)',
                        right: 0,
                        width: '410px',
                        maxWidth: '94vw',
                        background: '#FFFFFF',
                        border: '1px solid var(--cs-border)',
                        borderRadius: '14px',
                        boxShadow: '0 16px 36px -4px rgba(0, 0, 0, 0.12), 0 6px 12px -2px rgba(0, 0, 0, 0.05)',
                        zIndex: 1000,
                        display: 'flex',
                        flexDirection: 'column',
                        overflow: 'hidden',
                    }}
                >
                    {/* Header */}
                    <div
                        style={{
                            padding: '14px 16px',
                            borderBottom: '1px solid var(--cs-border)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: 'var(--cs-surface-2, #F8FAFC)',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Bell size={16} color="#6C63FF" />
                            <span style={{ fontWeight: 700, fontSize: '14px', color: 'var(--cs-text-primary)' }}>
                                {scope ? scope.label : 'Notifications'}
                            </span>
                            {unreadCount > 0 ? (
                                <span
                                    style={{
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        background: 'rgba(239, 68, 68, 0.1)',
                                        color: '#EF4444',
                                        padding: '2px 8px',
                                        borderRadius: '999px',
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    {unreadCount} unread
                                </span>
                            ) : (
                                <span
                                    style={{
                                        fontSize: '11px',
                                        fontWeight: 600,
                                        background: 'rgba(16, 185, 129, 0.1)',
                                        color: '#10B981',
                                        padding: '2px 8px',
                                        borderRadius: '999px',
                                    }}
                                >
                                    All read
                                </span>
                            )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            {unreadCount > 0 && (
                                <button
                                    type="button"
                                    onClick={markAllAsRead}
                                    title="Mark all as read"
                                    style={{
                                        background: 'none',
                                        border: 'none',
                                        color: '#6C63FF',
                                        fontSize: '12px',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        padding: '4px 8px',
                                        borderRadius: '6px',
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    <CheckCheck size={14} />
                                    <span>Mark all read</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => fetchNotifications(true)}
                                title="Refresh notifications"
                                aria-label="Refresh notifications"
                                style={{
                                    background: 'none',
                                    border: 'none',
                                    color: 'var(--cs-text-muted)',
                                    cursor: 'pointer',
                                    padding: '4px',
                                    borderRadius: '6px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                }}
                            >
                                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                            </button>
                        </div>
                    </div>

                    {/* Filter Tabs */}
                    <div
                        style={{
                            display: 'flex',
                            gap: '4px',
                            padding: '8px 12px',
                            background: '#FFFFFF',
                            borderBottom: '1px solid var(--cs-border)',
                        }}
                    >
                        {(scope
                            ? [{ key: 'all', label: 'All' }, { key: 'unread', label: 'Unread' }] as const
                            : [
                                { key: 'all', label: 'All' },
                                { key: 'unread', label: 'Unread' },
                                { key: 'notices', label: 'Notices' },
                                { key: 'finance', label: 'Finance' },
                            ] as const).map(tab => {
                            const isActive = activeTab === tab.key;
                            return (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => setActiveTab(tab.key)}
                                    style={{
                                        flex: 1,
                                        padding: '6px 8px',
                                        fontSize: '12px',
                                        fontWeight: isActive ? 700 : 500,
                                        color: isActive ? '#6C63FF' : 'var(--cs-text-muted)',
                                        background: isActive ? 'rgba(108, 99, 255, 0.08)' : 'transparent',
                                        border: 'none',
                                        borderRadius: '8px',
                                        cursor: 'pointer',
                                        transition: 'all 0.15s',
                                    }}
                                >
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>

                    {/* Body */}
                    <div style={{ maxHeight: '390px', overflowY: 'auto', padding: '4px 0' }}>
                        {loading && notifications.length === 0 ? (
                            <div style={{ padding: '36px 20px', textAlign: 'center', color: 'var(--cs-text-muted)', fontSize: '13px' }}>
                                Loading notifications...
                            </div>
                        ) : error ? (
                            <div style={{ padding: '28px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                                <AlertCircle size={22} color="#EF4444" />
                                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--cs-text-primary)' }}>
                                    Unable to load notifications
                                </div>
                                <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}>{error}</div>
                                <button type="button" className="btn-secondary" onClick={() => fetchNotifications(true)} style={{ fontSize: '12px', padding: '6px 12px' }}>
                                    Retry
                                </button>
                            </div>
                        ) : filteredNotifications.length === 0 ? (
                            <div style={{ padding: '36px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                                <div
                                    style={{
                                        width: '44px',
                                        height: '44px',
                                        borderRadius: '50%',
                                        background: 'rgba(108, 99, 255, 0.08)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: '#6C63FF',
                                    }}
                                >
                                    <CheckCircle2 size={22} />
                                </div>
                                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--cs-text-primary)' }}>
                                    All caught up!
                                </div>
                                <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', maxWidth: '250px' }}>
                                    {scope
                                        ? `No ${activeTab === 'unread' ? 'unread ' : ''}${scope.label} notifications right now.`
                                        : `No ${activeTab !== 'all' ? activeTab : ''} notifications to show right now.`}
                                </div>
                            </div>
                        ) : (
                            filteredNotifications.map(item => {
                                const { icon: ItemIcon, bg, color, border } = getNotificationStyle(item.module, item.priority);
                                const moduleLabel = item.module === 'courses' ? L.courses : MODULE_LABELS[item.module] || item.module;
                                return (
                                    <div
                                        key={item.notificationId}
                                        onClick={() => handleNotificationClick(item)}
                                        style={{
                                            padding: '12px 16px',
                                            display: 'flex',
                                            alignItems: 'flex-start',
                                            gap: '12px',
                                            borderBottom: '1px solid rgba(0,0,0,0.04)',
                                            background: item.isRead ? '#FFFFFF' : 'rgba(108, 99, 255, 0.04)',
                                            cursor: 'pointer',
                                            transition: 'background 0.15s',
                                        }}
                                        onMouseEnter={e => {
                                            e.currentTarget.style.background = item.isRead
                                                ? 'var(--cs-surface-2, #F8FAFC)'
                                                : 'rgba(108, 99, 255, 0.08)';
                                        }}
                                        onMouseLeave={e => {
                                            e.currentTarget.style.background = item.isRead
                                                ? '#FFFFFF'
                                                : 'rgba(108, 99, 255, 0.04)';
                                        }}
                                    >
                                        <div
                                            style={{
                                                width: '34px',
                                                height: '34px',
                                                borderRadius: '9px',
                                                background: bg,
                                                color,
                                                border: `1px solid ${border}`,
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                flexShrink: 0,
                                                marginTop: '2px',
                                            }}
                                        >
                                            <ItemIcon size={16} />
                                        </div>

                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                                                <div
                                                    style={{
                                                        fontSize: '13px',
                                                        fontWeight: item.isRead ? 600 : 700,
                                                        color: item.isRead ? 'var(--cs-text-primary)' : '#1E1B4B',
                                                        lineHeight: 1.3,
                                                        overflow: 'hidden',
                                                        textOverflow: 'ellipsis',
                                                        whiteSpace: 'nowrap',
                                                    }}
                                                >
                                                    {item.title}
                                                </div>
                                                {!item.isRead && (
                                                    <span
                                                        style={{
                                                            width: '7px',
                                                            height: '7px',
                                                            borderRadius: '50%',
                                                            background: '#6C63FF',
                                                            flexShrink: 0,
                                                        }}
                                                    />
                                                )}
                                            </div>

                                            <div
                                                style={{
                                                    fontSize: '12px',
                                                    color: 'var(--cs-text-muted)',
                                                    marginTop: '3px',
                                                    lineHeight: 1.4,
                                                    display: '-webkit-box',
                                                    WebkitLineClamp: 2,
                                                    WebkitBoxOrient: 'vertical',
                                                    overflow: 'hidden',
                                                }}
                                            >
                                                {item.message}
                                            </div>

                                            <div
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    flexWrap: 'wrap',
                                                    gap: '6px',
                                                    marginTop: '6px',
                                                    fontSize: '11px',
                                                    color: 'var(--cs-text-muted)',
                                                }}
                                            >
                                                <span
                                                    style={{
                                                        fontSize: '10px',
                                                        fontWeight: 600,
                                                        background: '#F1F5F9',
                                                        color: '#475569',
                                                        padding: '1px 6px',
                                                        borderRadius: '4px',
                                                    }}
                                                >
                                                    {moduleLabel}
                                                </span>
                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }} title={notificationTime(item.createdAt)}>
                                                    <Clock size={11} /> {timeAgo(item.createdAt)} · {notificationTime(item.createdAt)}
                                                </span>
                                                {item.branchName && (
                                                    <span style={{ fontSize: '10px', color: 'var(--cs-text-muted)' }}>
                                                        • {item.branchName}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        {!item.isRead && (
                                            <button
                                                type="button"
                                                onClick={e => {
                                                    e.stopPropagation();
                                                    markSingleAsRead(item.notificationId);
                                                }}
                                                title="Mark as read"
                                                aria-label="Mark as read"
                                                style={{
                                                    background: 'none',
                                                    border: 'none',
                                                    color: 'var(--cs-text-muted)',
                                                    cursor: 'pointer',
                                                    padding: '2px',
                                                    borderRadius: '4px',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    flexShrink: 0,
                                                }}
                                            >
                                                <CheckCheck size={14} />
                                            </button>
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </div>

                    {/* Footer */}
                    <div
                        style={{
                            padding: '10px 16px',
                            borderTop: '1px solid var(--cs-border)',
                            background: 'var(--cs-surface-2, #F8FAFC)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                        }}
                    >
                        <button
                            type="button"
                            onClick={() => {
                                setIsOpen(false);
                                router.push(isGuardian ? '/portal?page=notices' : scope ? `/dashboard/notifications?module=${encodeURIComponent(scopeKey)}` : '/dashboard/notifications');
                            }}
                            style={{
                                background: 'none',
                                border: 'none',
                                color: '#6C63FF',
                                fontSize: '12px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                            }}
                        >
                            {scope ? `View all ${scope.label}` : 'View All Notifications'} <ExternalLink size={12} />
                        </button>

                        {scope && otherUnread > 0 && (
                            <button
                                type="button"
                                onClick={() => { setIsOpen(false); router.push('/dashboard/notifications'); }}
                                title="Unread notifications of other pages"
                                style={{ background: 'none', border: 'none', color: 'var(--cs-text-muted)', fontSize: '11.5px', cursor: 'pointer' }}
                            >
                                {otherUnread} unread elsewhere
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={() => setIsOpen(false)}
                            style={{
                                background: 'none',
                                border: 'none',
                                color: 'var(--cs-text-muted)',
                                fontSize: '12px',
                                cursor: 'pointer',
                            }}
                        >
                            Close
                        </button>
                    </div>
                </div>
            )}

            {/* Temporary 3-second toast when a new notification arrives */}
            {toastItem && !isOpen && (
                <div
                    role="status"
                    aria-live="polite"
                    onClick={() => {
                        setToastItem(null);
                        if (toastTimer.current) { clearTimeout(toastTimer.current); toastTimer.current = null; }
                        setIsOpen(true);
                    }}
                    style={{
                        position: 'fixed',
                        top: '72px',
                        right: '20px',
                        zIndex: 9999,
                        width: '360px',
                        maxWidth: 'calc(100vw - 32px)',
                        background: '#FFFFFF',
                        border: '1px solid #C7D2FE',
                        borderLeft: '4px solid #6C63FF',
                        borderRadius: '12px',
                        boxShadow: '0 14px 32px -4px rgba(15, 23, 42, 0.16), 0 4px 10px -2px rgba(15, 23, 42, 0.06)',
                        padding: '12px 14px',
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '10px',
                        cursor: 'pointer',
                    }}
                >
                    <div
                        style={{
                            width: '32px',
                            height: '32px',
                            borderRadius: '8px',
                            background: 'rgba(108, 99, 255, 0.1)',
                            color: '#6C63FF',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                        }}
                    >
                        <Bell size={16} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--cs-text-primary)', lineHeight: 1.3, marginBottom: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {toastItem.title}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--cs-text-secondary)', lineHeight: 1.4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                            {toastItem.message}
                        </div>
                    </div>
                    <button
                        type="button"
                        aria-label="Dismiss notification"
                        onClick={(e) => {
                            e.stopPropagation();
                            setToastItem(null);
                            if (toastTimer.current) { clearTimeout(toastTimer.current); toastTimer.current = null; }
                        }}
                        style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--cs-text-muted)',
                            cursor: 'pointer',
                            padding: '2px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                        }}
                    >
                        <X size={14} />
                    </button>
                </div>
            )}
        </div>
    );
}
