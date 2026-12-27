'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, CalendarCheck, CheckCircle2, Clock, XCircle, Coffee, Percent } from 'lucide-react';
import Topbar from '@/components/Topbar';
import { useApi } from '@/lib/api';
import { useWorkspace } from '@/lib/workspace';

interface Day { date: string; status: string | null; checkIn: string | null; checkOut: string | null; remarks: string | null; markedBy: string | null }
interface MyAttendance {
    from: string; to: string; days: Day[];
    summary: { present: number; late: number; halfDay: number; onLeave: number; excused: number; absent: number; marked: number; attendanceRate: number | null };
}

const STATUS: Record<string, { label: string; short: string; color: string; bg: string; border: string }> = {
    present: { label: 'Present', short: 'P', color: '#047857', bg: '#ECFDF5', border: '#A7F3D0' },
    late: { label: 'Late', short: 'L', color: '#B45309', bg: '#FFFBEB', border: '#FDE68A' },
    half_day: { label: 'Half day', short: 'H', color: '#7C3AED', bg: '#F5F3FF', border: '#DDD6FE' },
    on_leave: { label: 'On leave', short: 'LV', color: '#0369A1', bg: '#F0F9FF', border: '#BAE6FD' },
    excused: { label: 'Excused', short: 'E', color: '#475569', bg: '#F1F5F9', border: '#E2E8F0' },
    absent: { label: 'Absent', short: 'A', color: '#B91C1C', bg: '#FEF2F2', border: '#FECACA' },
};
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** YYYY-MM-DD of a date at UTC midnight (all calendar maths here is done on such dates) */
const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (s: string) => new Date(`${s}T00:00:00Z`);
const addDays = (s: string, n: number) => iso(new Date(utc(s).getTime() + n * 86_400_000));
/** Monday of the week containing the date */
const mondayOf = (s: string) => addDays(s, -((utc(s).getUTCDay() + 6) % 7));
const label = (s: string, opts: Intl.DateTimeFormatOptions) => utc(s).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });
const time12 = (t: string | null) => {
    if (!t) return null;
    const [h, m] = t.split(':').map(Number);
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};

/** Today as the academy sees it (its time zone) */
function academyToday(timeZone?: string) {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: timeZone || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
    catch { return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
}

/**
 * My Attendance: the signed-in staff member's own attendance (as marked by the academy), by week or by month.
 * Read-only; the records come from GET /attendance?mode=my, which only ever returns the caller's own days.
 */
export default function MyAttendancePage() {
    const { workspace } = useWorkspace();
    const today = academyToday(workspace?.organization?.timezone);
    const [view, setView] = useState<'week' | 'month'>('week');
    const [anchor, setAnchor] = useState(today);

    const range = useMemo(() => {
        if (view === 'week') {
            const from = mondayOf(anchor);
            return { from, to: addDays(from, 6), title: `${label(from, { day: 'numeric', month: 'short' })} – ${label(addDays(from, 6), { day: 'numeric', month: 'short', year: 'numeric' })}` };
        }
        const first = `${anchor.slice(0, 7)}-01`;
        const next = new Date(utc(first)); next.setUTCMonth(next.getUTCMonth() + 1);
        return { from: first, to: addDays(iso(next), -1), title: label(first, { month: 'long', year: 'numeric' }) };
    }, [view, anchor]);

    const { data, error } = useApi<MyAttendance>(`/attendance?mode=my&from=${range.from}&to=${range.to}`);
    const shown = data && data.from === range.from && data.to === range.to ? data : null;

    const step = (dir: -1 | 1) => {
        if (view === 'week') { setAnchor(addDays(anchor, dir * 7)); return; }
        const d = utc(`${anchor.slice(0, 7)}-01`); d.setUTCMonth(d.getUTCMonth() + dir); setAnchor(iso(d));
    };
    const isCurrent = view === 'week' ? mondayOf(today) === range.from : today.slice(0, 7) === range.from.slice(0, 7);
    const s = shown?.summary;

    const cards = [
        { label: 'Present', value: s ? s.present : '–', icon: CheckCircle2, color: '#059669', bg: '#ECFDF5' },
        { label: 'Late', value: s ? s.late : '–', icon: Clock, color: '#D97706', bg: '#FFFBEB' },
        { label: 'Half day', value: s ? s.halfDay : '–', icon: Clock, color: '#7C3AED', bg: '#F5F3FF' },
        { label: 'Leave / Excused', value: s ? s.onLeave + s.excused : '–', icon: Coffee, color: '#0284C7', bg: '#F0F9FF' },
        { label: 'Absent', value: s ? s.absent : '–', icon: XCircle, color: '#DC2626', bg: '#FEF2F2' },
        { label: 'Attendance', value: s ? (s.attendanceRate === null ? '—' : `${s.attendanceRate}%`) : '–', icon: Percent, color: '#4F46E5', bg: '#EEF2FF' },
    ];

    return (
        <>
            <Topbar title="My Attendance" subtitle="Your attendance as marked by the academy" />
            <div className="page-body my-att">
                <style>{`
                    .my-att .ma-cards { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 12px; }
                    .my-att .ma-week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 10px; }
                    .my-att .ma-month { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
                    @media (max-width: 1100px) { .my-att .ma-cards { grid-template-columns: repeat(3, minmax(0, 1fr)); } .my-att .ma-week { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
                    @media (max-width: 640px) { .my-att .ma-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); } .my-att .ma-week { grid-template-columns: 1fr; } .my-att .ma-cell-extra { display: none; } }
                `}</style>

                {/* Week / month, and the period */}
                <div className="cs-card" style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'inline-flex', background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)', borderRadius: '10px', padding: '3px' }}>
                        {(['week', 'month'] as const).map(v => (
                            <button key={v} type="button" onClick={() => setView(v)}
                                style={{ border: 'none', borderRadius: '8px', padding: '6px 16px', fontSize: '13px', fontWeight: 600, cursor: 'pointer',
                                    background: view === v ? '#fff' : 'transparent', color: view === v ? 'var(--cs-primary)' : 'var(--cs-text-secondary)',
                                    boxShadow: view === v ? '0 1px 2px rgba(0,0,0,0.08)' : 'none' }}>
                                {v === 'week' ? 'Weekly' : 'Monthly'}
                            </button>
                        ))}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button type="button" className="btn-secondary" onClick={() => step(-1)} aria-label={`Previous ${view}`} style={{ width: 34, height: 34, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><ChevronLeft size={16} /></button>
                        <div style={{ minWidth: '190px', textAlign: 'center', fontWeight: 700, fontSize: '14px', color: 'var(--cs-text-primary)' }}>{range.title}</div>
                        <button type="button" className="btn-secondary" onClick={() => step(1)} aria-label={`Next ${view}`} style={{ width: 34, height: 34, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><ChevronRight size={16} /></button>
                        {!isCurrent && (
                            <button type="button" className="btn-secondary" onClick={() => setAnchor(today)} style={{ height: 34, padding: '0 12px', fontSize: '12.5px' }}>
                                {view === 'week' ? 'This week' : 'This month'}
                            </button>
                        )}
                    </div>
                </div>

                {/* Summary */}
                <div className="ma-cards">
                    {cards.map(c => (
                        <div key={c.label} className="cs-card" style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <div style={{ width: 36, height: 36, borderRadius: '10px', background: c.bg, color: c.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><c.icon size={18} /></div>
                            <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--cs-text-primary)', lineHeight: 1.1 }}>{c.value}</div>
                                <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.label}</div>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Days */}
                <div className="cs-card" style={{ padding: '18px' }}>
                    {error && !shown ? (
                        <div style={{ padding: '28px', textAlign: 'center', color: '#DC2626', fontSize: '13px' }}>Could not load your attendance: {error}</div>
                    ) : !shown ? (
                        <div style={{ padding: '28px', textAlign: 'center', color: 'var(--cs-text-muted)', fontSize: '13px' }}>Loading your attendance…</div>
                    ) : view === 'week' ? (
                        <div className="ma-week">
                            {shown.days.map(d => <DayCard key={d.date} day={d} today={today} />)}
                        </div>
                    ) : (
                        <>
                            <div className="ma-month" style={{ marginBottom: '6px' }}>
                                {WEEKDAYS.map(w => <div key={w} style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--cs-text-muted)', textAlign: 'center', padding: '4px 0' }}>{w}</div>)}
                            </div>
                            <div className="ma-month">
                                {Array.from({ length: (utc(shown.from).getUTCDay() + 6) % 7 }).map((_, i) => <div key={`pad-${i}`} />)}
                                {shown.days.map(d => <MonthCell key={d.date} day={d} today={today} />)}
                            </div>
                        </>
                    )}
                    {shown && shown.summary.marked === 0 && (
                        <div style={{ marginTop: '14px', padding: '12px', borderRadius: '10px', background: 'var(--cs-surface-2)', fontSize: '12.5px', color: 'var(--cs-text-secondary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <CalendarCheck size={15} color="var(--cs-primary)" /> No attendance has been marked for you in this {view} yet.
                        </div>
                    )}
                    {/* Legend */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '14px', fontSize: '11.5px', color: 'var(--cs-text-muted)' }}>
                        {Object.entries(STATUS).map(([k, v]) => (
                            <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                <span style={{ width: 10, height: 10, borderRadius: '3px', background: v.bg, border: `1px solid ${v.border}` }} /> {v.label}
                            </span>
                        ))}
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                            <span style={{ width: 10, height: 10, borderRadius: '3px', background: '#fff', border: '1px dashed var(--cs-border)' }} /> Not marked
                        </span>
                    </div>
                </div>
            </div>
        </>
    );
}

function DayCard({ day, today }: { day: Day; today: string }) {
    const st = day.status ? STATUS[day.status] : null;
    const future = day.date > today;
    return (
        <div style={{ border: `1px ${st ? 'solid' : 'dashed'} ${st ? st.border : 'var(--cs-border)'}`, background: st ? st.bg : '#fff', borderRadius: '12px', padding: '12px', minHeight: '118px',
            outline: day.date === today ? '2px solid var(--cs-primary)' : 'none', outlineOffset: '1px', opacity: future ? 0.6 : 1 }}>
            <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--cs-text-muted)' }}>{label(day.date, { weekday: 'short' })}{day.date === today ? ' · Today' : ''}</div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--cs-text-primary)' }}>{label(day.date, { day: 'numeric', month: 'short' })}</div>
            <div style={{ marginTop: '8px', fontSize: '12.5px', fontWeight: 700, color: st ? st.color : 'var(--cs-text-muted)' }}>{st ? st.label : future ? 'Upcoming' : 'Not marked'}</div>
            {(day.checkIn || day.checkOut) && (
                <div style={{ fontSize: '11.5px', color: 'var(--cs-text-secondary)', marginTop: '3px' }}>{time12(day.checkIn) ?? '—'} – {time12(day.checkOut) ?? '—'}</div>
            )}
            {day.remarks && <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={day.remarks}>{day.remarks}</div>}
        </div>
    );
}

function MonthCell({ day, today }: { day: Day; today: string }) {
    const st = day.status ? STATUS[day.status] : null;
    const future = day.date > today;
    const tip = [label(day.date, { weekday: 'long', day: 'numeric', month: 'long' }), st?.label ?? (future ? 'Upcoming' : 'Not marked'),
        day.checkIn || day.checkOut ? `${time12(day.checkIn) ?? '—'} – ${time12(day.checkOut) ?? '—'}` : '', day.remarks ?? ''].filter(Boolean).join('\n');
    return (
        <div title={tip} style={{ border: `1px ${st ? 'solid' : 'dashed'} ${st ? st.border : 'var(--cs-border)'}`, background: st ? st.bg : '#fff', borderRadius: '10px', padding: '8px', minHeight: '64px',
            outline: day.date === today ? '2px solid var(--cs-primary)' : 'none', outlineOffset: '1px', opacity: future ? 0.55 : 1 }}>
            <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--cs-text-primary)' }}>{Number(day.date.slice(8))}</div>
            {st && <div style={{ marginTop: '4px', fontSize: '11px', fontWeight: 700, color: st.color }}>{st.label}</div>}
            {st && day.checkIn && <div className="ma-cell-extra" style={{ fontSize: '10.5px', color: 'var(--cs-text-muted)' }}>{time12(day.checkIn)}</div>}
        </div>
    );
}
