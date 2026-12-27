'use client';

import { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { Trophy, CalendarDays, MapPin, Users, Clock, ArrowRight, Eye } from 'lucide-react';
import { useApi, formatDate } from '@/lib/api';
import { useWorkspace } from '@/lib/workspace';
import { useAcademyCategory } from '../CategoryContext';
import { useCan } from './shared';
import type { EventRow } from './Events';

const MAX_ROWS = 5;

/** Today as the academy sees it (its time zone), as YYYY-MM-DD */
function academyToday(timeZone?: string) {
    try {
        return new Intl.DateTimeFormat('en-CA', { timeZone: timeZone || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    } catch {
        return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    }
}

type Status = { label: string; color: string; bg: string; border: string };
const STATUS = {
    live: { label: 'In Progress', color: '#B45309', bg: '#FFFBEB', border: '#FDE68A' },
    open: { label: 'Registration Open', color: '#047857', bg: '#ECFDF5', border: '#A7F3D0' },
    full: { label: 'Full', color: '#4338CA', bg: '#EEF2FF', border: '#C7D2FE' },
    closed: { label: 'Registration Closed', color: '#475569', bg: '#F1F5F9', border: '#E2E8F0' },
} satisfies Record<string, Status>;

/**
 * The next tournaments on the dashboard. Scheduled tournaments that have not ended yet (started today or later, or still
 * running), nearest first, at most five; cancelled and completed ones are left out. The list is GET /events?kind=tournament,
 * which already keeps to the user's academy, branch and assignments, and it refreshes when a notification arrives
 * (a tournament created, changed, cancelled or completed) and when the window gets focus again.
 */
export default function UpcomingTournaments() {
    const { config } = useAcademyCategory();
    const { workspace } = useWorkspace();
    const canRead = useCan('academics.read');
    const hasTournaments = config.sidebar.some(g => g.items.some(i => i.section === 'tournaments'));
    const route = config.sidebar.flatMap(g => g.items).find(i => i.section === 'tournaments')?.route ?? '/dashboard/tournaments';
    const enabled = hasTournaments && canRead;
    const { data, error, reload } = useApi<EventRow[]>(enabled ? '/events?kind=tournament' : null);

    useEffect(() => {
        if (!enabled) return;
        const onFocus = () => { if (document.visibilityState === 'visible') reload(); };
        window.addEventListener('focus', onFocus);
        return () => window.removeEventListener('focus', onFocus);
    }, [enabled, reload]);

    const today = academyToday(workspace?.organization?.timezone);
    const branchName = useMemo(() => new Map((workspace?.branches ?? []).map(b => [b.branchId, b.name])), [workspace?.branches]);

    if (!enabled) return null;

    const upcoming = (data ?? [])
        .filter(t => t.kind === 'tournament' && t.status === 'scheduled' && !t.isDraft && (t.endDate || t.eventDate).slice(0, 10) >= today)
        .sort((a, b) => a.eventDate.localeCompare(b.eventDate) || (a.startTime ?? '').localeCompare(b.startTime ?? '') || a.title.localeCompare(b.title));
    const shown = upcoming.slice(0, MAX_ROWS);

    const statusOf = (t: EventRow): Status => {
        if (t.eventDate.slice(0, 10) <= today) return STATUS.live;
        if (t.registrationDeadline && t.registrationDeadline.slice(0, 10) < today) return STATUS.closed;
        if (t.capacity && t.participants.length >= t.capacity) return STATUS.full;
        return STATUS.open;
    };

    return (
        <div className="cs-card upcoming-tournaments" style={{ padding: '22px 24px' }}>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '14px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{ width: 34, height: 34, borderRadius: '9px', background: '#FEF3C7', color: '#D97706', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Trophy size={17} />
                    </div>
                    <div>
                        <div className="section-title" style={{ marginBottom: 0 }}>Upcoming Tournaments</div>
                        <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                            {data ? (upcoming.length > MAX_ROWS ? `Next ${MAX_ROWS} of ${upcoming.length}` : `${upcoming.length} scheduled`) : 'Loading…'}
                        </div>
                    </div>
                </div>
                <Link href={route} style={{ fontSize: '13px', fontWeight: 600, color: 'var(--cs-primary)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    View All <ArrowRight size={14} />
                </Link>
            </div>

            {error && !data ? (
                <div style={{ padding: '18px', textAlign: 'center', fontSize: '13px', color: '#DC2626' }}>Could not load tournaments: {error}</div>
            ) : !data ? (
                <div style={{ padding: '18px', textAlign: 'center', fontSize: '13px', color: 'var(--cs-text-muted)' }}>Loading tournaments…</div>
            ) : shown.length === 0 ? (
                <div style={{ padding: '26px 16px', textAlign: 'center', border: '1px dashed var(--cs-border)', borderRadius: '12px' }}>
                    <Trophy size={24} color="#CBD5E1" style={{ margin: '0 auto 8px' }} />
                    <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--cs-text-primary)' }}>No upcoming tournaments</div>
                    <div style={{ fontSize: '12.5px', color: 'var(--cs-text-muted)', marginTop: '4px' }}>
                        Scheduled tournaments appear here until they end. <Link href={route} style={{ color: 'var(--cs-primary)', fontWeight: 600 }}>Open Tournaments</Link>
                    </div>
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
                    {shown.map(t => {
                        const status = statusOf(t);
                        const entered = t.participants.length;
                        const left = t.capacity ? Math.max(0, t.capacity - entered) : null;
                        const teams = new Set((t.fixtures ?? []).map(f => f.teamName).filter(Boolean)).size;
                        const branch = t.branchId ? branchName.get(t.branchId) ?? 'Branch' : 'All branches';
                        return (
                            <div
                                key={t.eventId}
                                style={{
                                    border: '1px solid var(--cs-border)',
                                    borderRadius: '14px',
                                    padding: '16px',
                                    background: 'var(--cs-surface, #fff)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '12px',
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
                                    <div style={{ minWidth: 0 }}>
                                        <div style={{ fontSize: '14.5px', fontWeight: 700, color: 'var(--cs-text-primary)', lineHeight: 1.35 }} title={t.title}>{t.title}</div>
                                        <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', marginTop: '3px' }}>
                                            {t.discipline || 'Sport not set'} · {branch}
                                        </div>
                                    </div>
                                    <span style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11px', fontWeight: 600, padding: '3px 9px', borderRadius: '999px', whiteSpace: 'nowrap', color: status.color, background: status.bg, border: `1px solid ${status.border}` }}>
                                        <span style={{ width: 6, height: 6, borderRadius: '50%', background: status.color }} />
                                        {status.label}
                                    </span>
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', fontSize: '12.5px', color: 'var(--cs-text-secondary)', padding: '10px 12px', borderRadius: '10px', background: 'var(--cs-surface-2, #F8FAFC)', border: '1px solid var(--cs-border-subtle, #F1F5F9)' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, color: 'var(--cs-text-primary)' }}>
                                        <CalendarDays size={13} color="var(--cs-primary)" style={{ flexShrink: 0 }} />
                                        <span>{formatDate(t.eventDate)}{t.endDate && t.endDate !== t.eventDate ? ` – ${formatDate(t.endDate)}` : ''}</span>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', color: 'var(--cs-text-muted)' }}>
                                        <Clock size={12} style={{ flexShrink: 0 }} />
                                        <span>{t.registrationDeadline ? `Registration closes ${formatDate(t.registrationDeadline)}` : 'No registration deadline'}</span>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }} title={t.venue ?? undefined}>
                                        <MapPin size={13} color="var(--cs-primary)" style={{ flexShrink: 0 }} />
                                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.venue || 'Venue not set'}</span>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <Users size={13} color="var(--cs-primary)" style={{ flexShrink: 0 }} />
                                        <span style={{ fontWeight: 600, color: 'var(--cs-text-primary)' }}>{entered}{t.capacity ? ` / ${t.capacity}` : ''} registered</span>
                                        <span style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)' }}>
                                            · {[left === null ? 'Open places' : `${left} slot${left === 1 ? '' : 's'} left`, teams ? `${teams} team${teams === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ')}
                                        </span>
                                    </div>
                                </div>

                                <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'flex-end' }}>
                                    <Link href={`${route}/details?id=${encodeURIComponent(t.eventId)}`} className="btn-secondary"
                                        style={{ padding: '6px 12px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap' }}
                                        aria-label={`View details of ${t.title}`}>
                                        <Eye size={14} /> View Details
                                    </Link>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
