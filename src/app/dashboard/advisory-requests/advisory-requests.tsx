'use client';
import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CalendarDays, MessageSquare, RefreshCw, UserRound } from 'lucide-react';
import Topbar from '@/components/Topbar';
import PageState from '@/components/PageState';
import { api, initials, useApi } from '@/lib/api';
import { confirmDialog } from '@/lib/dialogs';
import { countRequestsByStatus, filterRequestsByStatus, normalizeAbsenceDateRange, normalizedStatus, type RequestCategory, type RequestStatusFilter } from './request-status';

interface AdvisoryBooking {
    bookingId: string;
    studentId: string;
    studentName: string;
    enrollmentNumber: string | null;
    photoUrl: string | null;
    requesterName: string | null;
    slotAt: string;
    topic: string;
    status: string;
    createdAt: string;
}

interface AbsenceRequest {
    requestId: string;
    studentId: string;
    studentName: string;
    enrollmentNumber: string | null;
    photoUrl: string | null;
    fromDate?: string | null;
    toDate?: string | null;
    /** Compatibility with absence API payloads produced before range grouping. */
    absenceDate?: string | null;
    reason: string;
    makeupRequested: boolean;
    status: string;
    requesterName: string | null;
    createdAt: string;
}

const STATUS_FILTERS: Array<{ id: RequestStatusFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'pending', label: 'Pending' },
    { id: 'confirmed', label: 'Confirmed' },
    { id: 'cancelled', label: 'Cancelled' },
];

function statusLabel(category: RequestCategory, status: string) {
    const normalized = normalizedStatus(category, status);
    if (normalized === 'pending') return 'Pending';
    if (normalized === 'cancelled') return 'Cancelled';
    if (normalized === 'confirmed') return 'Confirmed';
    return status || 'Unknown';
}

function statusTone(category: RequestCategory, status: string) {
    const normalized = normalizedStatus(category, status);
    if (normalized === 'pending') return { color: '#92400E', background: '#FEF3C7', border: '#FDE68A' };
    if (normalized === 'confirmed') return { color: '#166534', background: '#DCFCE7', border: '#BBF7D0' };
    if (normalized === 'cancelled') return { color: '#475569', background: '#F1F5F9', border: '#E2E8F0' };
    return { color: '#475569', background: '#F1F5F9', border: '#E2E8F0' };
}

function formatDate(value: string, withTime = false) {
    if (!value) return 'Date unavailable';
    const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat(undefined, withTime
        ? { dateStyle: 'medium', timeStyle: 'short' }
        : { dateStyle: 'medium' }).format(date);
}

function formatDateRange(request: Pick<AbsenceRequest, 'fromDate' | 'toDate' | 'absenceDate'>) {
    const range = normalizeAbsenceDateRange(request);
    if (!range) return 'Date unavailable';
    return range.fromDate === range.toDate
        ? formatDate(range.fromDate)
        : `${formatDate(range.fromDate)} – ${formatDate(range.toDate)}`;
}

function ProfileAvatar({ name, photoUrl }: { name: string; photoUrl: string | null }) {
    return (
        <div style={{ width: 44, height: 44, flexShrink: 0, overflow: 'hidden', borderRadius: '50%', background: 'var(--cs-primary, #4f46e5)', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 14, fontWeight: 750 }}>
            {photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- student photos are stored as profile data URLs
                <img src={photoUrl} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : initials(name)}
        </div>
    );
}

export default function AdvisoryRequestsPage() {
    const { data: bookings, error, loading, reload } = useApi<AdvisoryBooking[]>('/advisory-bookings');
    const { data: absences, error: absenceError, loading: absenceLoading, reload: reloadAbsences } = useApi<AbsenceRequest[]>('/absence-requests');
    const [category, setCategory] = useState<RequestCategory>('advisory');
    const [filter, setFilter] = useState<RequestStatusFilter>('all');
    const [updatingId, setUpdatingId] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);

    const counts = useMemo(() => ({
        advisory: countRequestsByStatus(bookings ?? [], 'advisory'),
        absence: countRequestsByStatus(absences ?? [], 'absence'),
    }), [bookings, absences]);

    const visibleBookings = useMemo(
        () => filterRequestsByStatus(bookings ?? [], 'advisory', filter),
        [bookings, filter]
    );
    const visibleAbsences = useMemo(
        () => filterRequestsByStatus(absences ?? [], 'absence', filter),
        [absences, filter]
    );

    useEffect(() => {
        const refresh = () => { reload(); reloadAbsences(); };
        const interval = window.setInterval(() => {
            if (document.visibilityState === 'visible') refresh();
        }, 30_000);
        window.addEventListener('focus', refresh);
        return () => {
            window.clearInterval(interval);
            window.removeEventListener('focus', refresh);
        };
    }, [reload, reloadAbsences]);

    const selectCategory = (next: RequestCategory) => {
        setCategory(next);
        setFilter('all');
        setActionError(null);
    };

    const respondToAbsence = async (request: AbsenceRequest, status: 'approved' | 'rejected') => {
        if (status === 'rejected' && !(await confirmDialog(
            // The academy declines the request: "Reject", not "Cancel" (which reads as the parent withdrawing it; QA O-18)
            'Reject absence request?',
            `Reject the absence request for ${request.studentName} on ${formatDateRange(request)}? The parent is told it was not approved.`,
            'Yes, reject',
            { icon: 'warning' }
        ))) return;
        setUpdatingId(request.requestId);
        setActionError(null);
        try {
            await api('/absence-requests', {
                method: 'PATCH',
                body: JSON.stringify({ requestId: request.requestId, status }),
            });
            reloadAbsences();
        } catch (err) {
            setActionError((err as Error).message);
        } finally {
            setUpdatingId(null);
        }
    };

    const respondToAdvisory = async (booking: AdvisoryBooking, status: 'confirmed' | 'cancelled') => {
        if (status === 'cancelled' && !(await confirmDialog(
            'Cancel meeting request?',
            `Cancel the meeting request for ${booking.studentName}?`,
            'Yes, cancel request',
            { icon: 'warning' }
        ))) return;
        setUpdatingId(booking.bookingId);
        setActionError(null);
        try {
            await api('/advisory-bookings', {
                method: 'PATCH',
                body: JSON.stringify({ bookingId: booking.bookingId, status }),
            });
            reload();
        } catch (err) {
            setActionError((err as Error).message);
        } finally {
            setUpdatingId(null);
        }
    };

    const activeData = category === 'advisory' ? bookings : absences;
    const activeError = category === 'advisory' ? error : absenceError;
    const activeLoading = category === 'advisory' ? loading : absenceLoading;
    const activeCount = counts[category].all;
    const activeVisibleCount = category === 'advisory' ? visibleBookings.length : visibleAbsences.length;

    return (
        <>
            <Topbar title="Meeting Requests" subtitle="Manage parent meeting and absence requests" />
            <div className="page-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                    <div>
                        <div style={{ fontSize: 20, fontWeight: 750, color: 'var(--cs-text-primary)' }}>Requests inbox</div>
                        <div style={{ marginTop: 4, fontSize: 13, color: 'var(--cs-text-muted)' }}>
                            {counts.advisory.pending + counts.absence.pending} pending {counts.advisory.pending + counts.absence.pending === 1 ? 'request' : 'requests'} across both categories
                        </div>
                    </div>
                    <button type="button" className="btn-secondary" onClick={() => { reload(); reloadAbsences(); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <RefreshCw size={15} /> Refresh
                    </button>
                </div>

                <div role="tablist" aria-label="Request category" style={{ display: 'inline-flex', alignSelf: 'flex-start', gap: 4, padding: 4, borderRadius: 12, border: '1px solid var(--cs-border)', background: 'var(--cs-bg)' }}>
                    {([
                        { id: 'advisory', label: 'Meeting Requests' },
                        { id: 'absence', label: 'Absence Requests' },
                    ] as const).map(item => (
                        <button
                            key={item.id}
                            type="button"
                            role="tab"
                            aria-selected={category === item.id}
                            onClick={() => selectCategory(item.id)}
                            className={category === item.id ? 'btn-primary' : 'btn-secondary'}
                            style={{ minHeight: 42, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, whiteSpace: 'nowrap' }}
                        >
                            {item.id === 'advisory' ? <MessageSquare size={16} /> : <CalendarDays size={16} />}
                            {item.label}
                            <span style={{ opacity: 0.8 }}>({counts[item.id].all})</span>
                        </button>
                    ))}
                </div>

                <section className="cs-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                        <div>
                            <div style={{ fontSize: 18, fontWeight: 750, color: 'var(--cs-text-primary)' }}>{category === 'advisory' ? 'Meeting requests' : 'Absence requests'}</div>
                            <div style={{ marginTop: 3, fontSize: 12, color: 'var(--cs-text-muted)' }}>{activeVisibleCount} of {activeCount} requests</div>
                        </div>
                    </div>

                    <div role="group" aria-label={`${category === 'advisory' ? 'Meeting' : 'Absence'} request status filters`} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {STATUS_FILTERS.map(status => (
                            <button
                                key={status.id}
                                type="button"
                                aria-pressed={filter === status.id}
                                onClick={() => setFilter(status.id)}
                                className={filter === status.id ? 'btn-primary' : 'btn-secondary'}
                            >
                                {status.label} ({counts[category][status.id]})
                            </button>
                        ))}
                    </div>
                </section>

                {actionError && <div role="alert" className="cs-card" style={{ padding: 12, color: 'var(--cs-danger)' }}>{actionError}</div>}

                {activeData === null ? <PageState error={activeError} /> : activeVisibleCount === 0 ? (
                    <div className="cs-card" style={{ padding: 36, textAlign: 'center', color: 'var(--cs-text-muted)' }}>
                        {activeLoading ? 'Loading requests…' : filter === 'all'
                            ? `No ${category === 'advisory' ? 'meeting' : 'absence'} requests yet.`
                            : `No ${filter} ${category === 'advisory' ? 'meeting' : 'absence'} requests.`}
                    </div>
                ) : category === 'advisory' ? (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 390px), 1fr))', gap: 14 }}>
                        {visibleBookings.map(booking => {
                            const tone = statusTone('advisory', booking.status);
                            const pending = normalizedStatus('advisory', booking.status) === 'pending';
                            return (
                                <article key={booking.bookingId} className="cs-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 15 }}>
                                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                                            <ProfileAvatar name={booking.studentName} photoUrl={booking.photoUrl} />
                                            <div style={{ minWidth: 0 }}>
                                                <div style={{ fontWeight: 750, fontSize: 16, color: 'var(--cs-text-primary)', overflowWrap: 'anywhere' }}>{booking.studentName}</div>
                                                {booking.enrollmentNumber && <div style={{ marginTop: 3, fontSize: 12, color: 'var(--cs-text-muted)' }}>Student ID: {booking.enrollmentNumber}</div>}
                                            </div>
                                        </div>
                                        <span style={{ flexShrink: 0, borderRadius: 999, border: `1px solid ${tone.border}`, padding: '4px 9px', fontSize: 11, fontWeight: 700, color: tone.color, background: tone.background }}>{statusLabel('advisory', booking.status)}</span>
                                    </div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px', fontSize: 13, color: 'var(--cs-text-secondary)' }}>
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}><CalendarClock size={15} /> Meeting · {formatDate(booking.slotAt, true)}</span>
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}><CalendarDays size={15} /> Submitted · {formatDate(booking.createdAt, true)}</span>
                                    </div>
                                    <div style={{ borderRadius: 10, background: 'var(--cs-bg)', padding: 13 }}>
                                        <div style={{ fontSize: 10, fontWeight: 750, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--cs-text-muted)' }}>Meeting details</div>
                                        <div style={{ marginTop: 5, fontSize: 14, lineHeight: 1.5, color: 'var(--cs-text-primary)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{booking.topic}</div>
                                    </div>
                                    {booking.requesterName && <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, color: 'var(--cs-text-muted)' }}><UserRound size={14} /> Requested by {booking.requesterName}</div>}
                                    {pending && <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 'auto', paddingTop: 2 }}>
                                        <button type="button" className="btn-secondary" disabled={updatingId === booking.bookingId} onClick={() => void respondToAdvisory(booking, 'cancelled')}>{updatingId === booking.bookingId ? 'Saving…' : 'Cancel'}</button>
                                        <button type="button" className="btn-primary" disabled={updatingId === booking.bookingId} onClick={() => void respondToAdvisory(booking, 'confirmed')}>{updatingId === booking.bookingId ? 'Saving…' : 'Confirm'}</button>
                                    </div>}
                                </article>
                            );
                        })}
                    </div>
                ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 390px), 1fr))', gap: 14 }}>
                        {visibleAbsences.map(request => {
                            const tone = statusTone('absence', request.status);
                            const pending = normalizedStatus('absence', request.status) === 'pending';
                            return (
                                <article key={request.requestId} className="cs-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 15 }}>
                                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                                            <ProfileAvatar name={request.studentName} photoUrl={request.photoUrl} />
                                            <div style={{ minWidth: 0 }}>
                                                <div style={{ fontWeight: 750, fontSize: 16, color: 'var(--cs-text-primary)', overflowWrap: 'anywhere' }}>{request.studentName}</div>
                                                {request.enrollmentNumber && <div style={{ marginTop: 3, fontSize: 12, color: 'var(--cs-text-muted)' }}>Student ID: {request.enrollmentNumber}</div>}
                                            </div>
                                        </div>
                                        <span style={{ flexShrink: 0, borderRadius: 999, border: `1px solid ${tone.border}`, padding: '4px 9px', fontSize: 11, fontWeight: 700, color: tone.color, background: tone.background }}>{statusLabel('absence', request.status)}</span>
                                    </div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px', fontSize: 13, color: 'var(--cs-text-secondary)' }}>
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}><CalendarClock size={15} /> Absence · {formatDateRange(request)}</span>
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}><CalendarDays size={15} /> Submitted · {formatDate(request.createdAt, true)}</span>
                                    </div>
                                    <div style={{ borderRadius: 10, background: 'var(--cs-bg)', padding: 13 }}>
                                        <div style={{ fontSize: 10, fontWeight: 750, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--cs-text-muted)' }}>Reason</div>
                                        <div style={{ marginTop: 5, fontSize: 14, lineHeight: 1.5, color: 'var(--cs-text-primary)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{request.reason}</div>
                                    </div>
                                    <div style={{ fontSize: 12, color: 'var(--cs-text-muted)' }}>
                                        Make-up class: {request.makeupRequested ? 'Requested' : 'Not requested'}
                                    </div>
                                    {request.requesterName && <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, color: 'var(--cs-text-muted)' }}><UserRound size={14} /> Requested by {request.requesterName}</div>}
                                    {pending && <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 'auto', paddingTop: 2 }}>
                                        <button type="button" className="btn-secondary" disabled={updatingId === request.requestId} onClick={() => void respondToAbsence(request, 'rejected')}>{updatingId === request.requestId ? 'Saving…' : 'Reject'}</button>
                                        <button type="button" className="btn-primary" disabled={updatingId === request.requestId} onClick={() => void respondToAbsence(request, 'approved')}>{updatingId === request.requestId ? 'Saving…' : 'Confirm'}</button>
                                    </div>}
                                </article>
                            );
                        })}
                    </div>
                )}
            </div>
        </>
    );
}
