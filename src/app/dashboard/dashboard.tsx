'use client';
import Link from 'next/link';
import Topbar from '@/components/Topbar';
import PageState from '@/components/PageState';
import React from 'react';
import {
    CreditCard, TrendingUp, AlertCircle, ArrowUpRight,
    ArrowDownRight, CheckCircle, Clock, BookOpen, Calendar,
    GraduationCap, Zap, Activity, Bell, ClipboardList, Trophy, Wallet, ChevronLeft, ChevronRight, Sparkles, Palette, Music
} from 'lucide-react';
import {
    AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
    ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell
} from 'recharts';
import { useApi, formatMoney, initials } from '@/lib/api';
import { useWorkspace } from '@/lib/workspace';
import { can, useSession } from '@/lib/session';
import { useLabels } from '@/academy-categories/labels';
import { useAcademyCategory } from '@/academy-categories/CategoryContext';
import { ActivityAnalyticsView, useActivitySummary } from '@/academy-categories/modules/ActivityAnalytics';
import { dateInDays } from '@/lib/installments';

interface DashboardSummary {
    stats: {
        revenueThisMonth: number;
        revenueLastMonth: number;
        outstandingAmount: number;
        outstandingCount: number;
        overdueAmount: number;
        overdueCount: number;
        activeStudents: number;
        newStudentsThisMonth: number;
        classesToday: number;
        collectionRate: number;
    };
    revenueTrend: Array<{ month: string; collected: number; pending: number }>;
    paymentModes: Array<{ name: string; value: number }>;
    batchCapacity: Array<{ name: string; students: number; capacity: number }>;
    recentActivity: Array<{ action: string; entityType: string; details: Record<string, string | number> | null; createdAt: string }>;
    upcoming: Array<{ eventId: string; title: string; eventType: string; startsAt: string }>;
    /** Tournaments not yet ended and their entry fees (added by GET /reports?type=dashboard) */
    tournaments?: {
        upcoming: number; inProgress: number; entries: number; completedThisYear: number; pendingRegistrations?: number; upcomingMatches?: number;
        fees: { invoiced: number; collected: number; outstanding: number; unpaidInvoices: number };
    };
    /** The same kind of cards for the other academy types (GET /reports?type=dashboard); null for sports and karate */
    categoryCards?: {
        category: string; kind?: string;
        events?: { upcoming: number; inProgress: number; entries: number; completedThisYear: number };
        fees?: { invoiced: number; collected: number; outstanding: number; unpaidInvoices: number };
        gradeExamsAhead?: number; itemsIssued?: number; portfolioReviewsThisMonth?: number;
    } | null;
}

/** "1 entry", "2 entries": a count with its word in singular or plural. */
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Words for the showcase-event cards of each academy type (like the tournament cards of a sports academy). */
const SHOWCASE_CARDS: Record<string, { events: string; fees: string; icon: typeof Trophy; extra: (c: NonNullable<DashboardSummary['categoryCards']>) => string; items: (n: number) => string }> = {
    music: { events: 'Upcoming Performances', fees: 'Performance & Instrument Fees Paid', icon: Music, items: n => count(n, 'instrument on rent', 'instruments on rent'), extra: c => count(c.gradeExamsAhead ?? 0, 'grade exam ahead', 'grade exams ahead') },
    dance: { events: 'Upcoming Performances', fees: 'Performance Fees Paid', icon: Sparkles, items: n => count(n, 'costume issued', 'costumes issued'), extra: c => count(c.gradeExamsAhead ?? 0, 'grade exam ahead', 'grade exams ahead') },
    creative: { events: 'Upcoming Exhibitions', fees: 'Exhibition Fees Paid', icon: Palette, items: n => count(n, 'kit issued', 'kits issued'), extra: c => count(c.portfolioReviewsThisMonth ?? 0, 'portfolio review this month', 'portfolio reviews this month') },
};

interface Aging {
    overdueInvoices: Array<{ invoiceId: string; studentName: string; batches: string | null; balanceAmount: number; daysOverdue: number }>;
}

const PIE_COLORS = ['#4F46E5', '#06B6D4', '#F59E0B', '#10B981', '#EC4899'];
const EVENT_COLORS: Record<string, string> = { test: '#6C63FF', session: '#06B6D4', fee: '#F59E0B', event: '#10B981', match: '#EF4444', tournament: '#8B5CF6' };

/** One row of the "Upcoming" panel: core events (tests, fees, …) and scheduled activity events (matches, tournaments, …). */
interface UpcomingItem { key: string; title: string; type: string; date: Date; sortKey: string; detail?: string; href?: string }

/** Builds a local Date from YYYY-MM-DD (+ optional HH:MM) so the day isn't shifted by time zone. */
function localDateTime(day: string, time?: string | null): Date {
    const [y, m, d] = day.slice(0, 10).split('-').map(Number);
    const [hh, mm] = (time ?? '').split(':').map(Number);
    return new Date(y, (m || 1) - 1, d || 1, Number.isFinite(hh) ? hh : 0, Number.isFinite(mm) ? mm : 0);
}

function describeActivity(a: DashboardSummary['recentActivity'][0], money: (v: number) => string) {
    const d = a.details ?? {};
    if (a.action.startsWith('billing.payment')) return { text: `Payment of ${money(Number(d.amount ?? 0))} received${d.method ? ` via ${d.method}` : ''} (${d.receipt ?? 'receipt'})`, color: '#10B981', icon: CheckCircle };
    if (a.action.startsWith('billing.invoice_cycle')) return { text: `Invoice cycle generated: ${d.invoices ?? 0} invoices`, color: '#F59E0B', icon: CreditCard };
    if (a.action.startsWith('student.')) return { text: `${d.name ?? 'Student'} enrolled (${d.enrollmentNo ?? ''})`, color: '#6C63FF', icon: GraduationCap };
    if (a.action.startsWith('notice.')) return { text: `Notice "${d.title ?? ''}" ${a.action.split('.')[1]}`, color: '#F59E0B', icon: Bell };
    if (a.action === 'tenant.settings_updated') return { text: 'Workspace settings updated', color: '#64748B', icon: Clock };
    if (a.action === 'tenant.created') return { text: `Workspace "${d.name ?? ''}" created`, color: '#64748B', icon: Clock };
    if (a.action.startsWith('attendance.')) return { text: `Attendance recorded (${d.count ?? d.date ?? ''})`, color: '#06B6D4', icon: ClipboardList };
    return { text: `${a.action} on ${a.entityType}`, color: '#64748B', icon: Clock };
}

function timeAgo(iso: string) {
    const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (mins < 60) return `${Math.max(mins, 1)} mins ago`;
    if (mins < 1440) return `${Math.round(mins / 60)} hrs ago`;
    return `${Math.round(mins / 1440)} days ago`;
}

interface StatCardProps {
    label: string;
    value: string;
    sub?: string;
    trend?: string;
    icon: React.ElementType;
    color: string;
    /** Six cards in one row: smaller figure and icon so long amounts fit */
    compact?: boolean;
}

function StatCard({ label, value, sub, trend, icon: Icon, color, compact }: StatCardProps) {
    const isUp = trend?.startsWith('+');
    return (
        <div className="stat-card" style={compact ? { padding: '18px', minWidth: 0 } : undefined}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: compact ? '12px' : '16px' }}>
                <div style={{
                    width: compact ? 38 : 44, height: compact ? 38 : 44, borderRadius: '12px',
                    background: `${color}20`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    border: `1px solid ${color}30`
                }}>
                    <Icon size={compact ? 19 : 22} color={color} />
                </div>
                {trend && (
                    <div style={{
                        display: 'flex', alignItems: 'center', gap: '4px',
                        fontSize: '12px', fontWeight: 600,
                        color: isUp ? '#10B981' : '#EF4444',
                        background: isUp ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
                        padding: '4px 8px', borderRadius: '6px'
                    }}>
                        {isUp ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                        {trend}
                    </div>
                )}
            </div>
            <div>
                <div style={{ fontSize: compact ? '22px' : '28px', fontWeight: 800, color: 'var(--cs-text-primary)', fontFamily: "'Plus Jakarta Sans', sans-serif", letterSpacing: '-0.5px', whiteSpace: 'nowrap' }}>
                    {value}
                </div>
                <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)', marginTop: '2px' }}>{label}</div>
                {sub && <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', marginTop: '4px' }}>{sub}</div>}
            </div>
        </div>
    );
}

interface TooltipPayloadItem {
    name: string;
    value: number;
    color: string;
}

interface CustomTooltipProps {
    active?: boolean;
    payload?: TooltipPayloadItem[];
    label?: string;
    money: (v: number) => string;
}

const CustomTooltip = ({ active, payload, label, money }: CustomTooltipProps) => {
    if (active && payload && payload.length) {
        return (
            <div style={{
                background: '#FFFFFF', border: '1px solid #E2E8F0',
                borderRadius: '8px', padding: '10px 14px', boxShadow: '0px 4px 6px -1px rgba(15, 23, 42, 0.05), 0px 20px 24px -4px rgba(15, 23, 42, 0.08)'
            }}>
                <p style={{ color: 'var(--cs-text-muted)', fontSize: '12px', marginBottom: '6px' }}>{label}</p>
                {payload.map((p) => (
                    <div key={p.name} style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '13px', color: 'var(--cs-text-primary)' }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: p.color, display: 'inline-block' }} />
                        <span style={{ color: 'var(--cs-text-secondary)' }}>{p.name}:</span>
                        <strong>{money(p.value)}</strong>
                    </div>
                ))}
            </div>
        );
    }
    return null;
};

export default function DashboardPage() {
    const { workspace, currency } = useWorkspace();
    const L = useLabels();
    const { category, config } = useAcademyCategory();
    const { data, error } = useApi<DashboardSummary>('/reports?type=dashboard');
    // Tournament cards: only for academy types that have tournaments (e.g. Sports)
    // Upcoming panel: two events at a time, moved with the arrows
    const [upcomingPage, setUpcomingPage] = React.useState(0);
    const showTournamentCards = config.sidebar.some(g => g.items.some(i => i.section === 'tournaments'));
    // Music, dance and creative academies get the same two cards for their own showcase: recitals, performances, exhibitions
    const categoryCards = !showTournamentCards ? data?.categoryCards ?? null : null;
    const showSixCards = showTournamentCards || Boolean(categoryCards && SHOWCASE_CARDS[categoryCards.category]);
    // Sports (and other non-tuition) academies: matches, tournaments, memberships and bookings from GET /reports?type=activities.
    // The hook only fetches when the academy type has activity modules.
    const activity = useActivitySummary();
    const showActivity = category !== 'tuition' && activity.modules.size > 0;
    const { data: aging } = useApi<Aging>('/reports?type=aging');
    const session = useSession();
    // Events and meetings published on Notices & Events also belong in "Upcoming" (QA-A-12)
    const { data: noticeList } = useApi<Array<{ noticeId: string; title: string; noticeType: string; status: string; eventStartAt?: string | null; venue?: string | null }>>('/notices');
    const money = (v: number) => formatMoney(v, currency);

    const now = new Date();
    const hour = now.getHours();
    const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';
    const firstName = workspace?.actor?.fullName.split(' ')[0] ?? '';
    const monthLabel = now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

    const s = data?.stats;
    const revenueTrend = s && s.revenueLastMonth > 0
        ? `${s.revenueThisMonth >= s.revenueLastMonth ? '+' : ''}${(((s.revenueThisMonth - s.revenueLastMonth) / s.revenueLastMonth) * 100).toFixed(1)}%`
        : undefined;
    const modesTotal = data?.paymentModes.reduce((sum, m) => sum + m.value, 0) ?? 0;
    const pieData = data?.paymentModes.map((m, i) => ({
        name: m.name,
        value: modesTotal > 0 ? Math.round((m.value / modesTotal) * 100) : 0,
        color: PIE_COLORS[i % PIE_COLORS.length],
    })) ?? [];

    // "Upcoming · Next 30 days": core events plus the activity events scheduled in that window
    const until = dateInDays(30);
    const activityRoute = (kind: string) => kind === 'match'
        ? activity.modules.get('matches')?.route
        : activity.modules.get('events')?.route;
    const upcomingItems: UpcomingItem[] = [
        ...(data?.upcoming ?? []).map(ev => ({
            key: ev.eventId, title: ev.title, type: ev.eventType, date: new Date(ev.startsAt), sortKey: new Date(ev.startsAt).toISOString(),
        })),
        ...(noticeList ?? [])
            .filter(n => (n.noticeType === 'event' || n.noticeType === 'meeting') && n.status === 'published' && n.eventStartAt
                && new Date(n.eventStartAt).getTime() >= now.getTime() && new Date(n.eventStartAt).getTime() < now.getTime() + 30 * 86400000)
            .map(n => {
                const date = new Date(n.eventStartAt as string);
                return {
                    key: `notice-${n.noticeId}`, title: n.title, type: n.noticeType, date, sortKey: date.toISOString(),
                    detail: n.venue || undefined, href: '/dashboard/notices',
                };
            }),
        ...(showActivity ? (activity.data?.events.upcoming ?? []) : [])
            .filter(ev => ev.eventDate.slice(0, 10) <= until)
            .map(ev => {
                const date = localDateTime(ev.eventDate, ev.startTime);
                const vs = ev.kind === 'match' && ev.opponent ? `${ev.teamName ? `${ev.teamName} ` : ''}vs ${ev.opponent}` : null;
                return {
                    key: `act-${ev.eventId}`, title: ev.title, type: ev.kind, date, sortKey: date.toISOString(),
                    detail: [vs, ev.startTime ? ev.startTime.slice(0, 5) : null, ev.venue].filter(Boolean).join(' · ') || undefined,
                    href: activityRoute(ev.kind),
                };
            }),
    ].sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    const UPCOMING_PER_PAGE = 2;
    const upcomingPages = Math.max(1, Math.ceil(upcomingItems.length / UPCOMING_PER_PAGE));
    const upcomingAt = Math.min(upcomingPage, upcomingPages - 1);
    const upcomingShown = upcomingItems.slice(upcomingAt * UPCOMING_PER_PAGE, upcomingAt * UPCOMING_PER_PAGE + UPCOMING_PER_PAGE);
    const classesTodayLabel = category === 'tuition' ? L.dashClassesToday : `${L.batches} Today`;
    const classesTodaySub = category === 'tuition' ? L.dashScheduledBatchSessions : `Sessions scheduled across ${L.batchesLower}`;

    return (
        <>
            <Topbar title="Dashboard" subtitle={`${workspace?.organization.name ?? ''} • ${monthLabel}`} />

            <div className="page-body">
                {!data || !s ? <PageState error={error} /> : (
                    <>
                        {/* Hero banner */}
                        <div style={{
                            background: 'linear-gradient(135deg, #4F46E5 0%, #3730A3 50%, #312E81 100%)',
                            border: 'none',
                            borderRadius: '12px',
                            padding: '28px 32px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            overflow: 'hidden',
                            position: 'relative',
                            boxShadow: '0px 24px 48px -12px rgba(79, 70, 229, 0.25)',
                        }}>
                            <div style={{
                                position: 'absolute', top: '-40px', right: '40px',
                                width: '300px', height: '300px', borderRadius: '50%',
                                background: 'radial-gradient(circle, rgba(255,255,255,0.08) 0%, transparent 70%)',
                            }} />
                            <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                                    <div className="badge badge-success">● Live</div>
                                </div>
                                <h2 style={{ fontFamily: "'Inter', sans-serif", fontSize: '24px', fontWeight: 700, color: 'white', marginBottom: '8px', letterSpacing: '-0.015em' }}>
                                    {greeting}{firstName ? `, ${firstName}` : ''}! 👋
                                </h2>
                                <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: '14px', maxWidth: '440px' }}>
                                    You have <strong style={{ color: '#F59E0B' }}>{s.overdueCount} overdue invoices</strong> totaling {money(s.overdueAmount)} pending collection.
                                    {revenueTrend && ` Collections this month are ${revenueTrend} vs last month.`}
                                </p>
                            </div>
                            <div style={{ display: 'flex', gap: '12px', flexShrink: 0 }}>
                                <div style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '8px', padding: '20px 24px', textAlign: 'center' }}>
                                    <div style={{ fontSize: '28px', fontWeight: 700, color: 'white', fontFamily: "'Inter', sans-serif", letterSpacing: '-0.015em' }}>{s.activeStudents}</div>
                                    <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.5)', marginTop: '2px' }}>{L.dashActiveStudents}</div>
                                </div>
                                <div style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '14px', padding: '20px 24px', textAlign: 'center' }}>
                                    <div style={{ fontSize: '28px', fontWeight: 700, color: '#10B981', fontFamily: "'Inter', sans-serif", letterSpacing: '-0.015em' }}>{s.collectionRate}%</div>
                                    <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.5)', marginTop: '2px' }}>Fee Collection</div>
                                </div>
                            </div>
                        </div>

                        {/* Stats row */}
                        {/* With the tournament cards: all six in one row; two rows of three on smaller screens */}
                        <style>{`.dash-stats-6 { grid-template-columns: repeat(6, minmax(0, 1fr)); } @media (max-width: 1300px) { .dash-stats-6 { grid-template-columns: repeat(3, minmax(0, 1fr)); } }`}</style>
                        <div className={showSixCards ? 'dash-stats-6' : undefined} style={{ display: 'grid', ...(showSixCards ? {} : { gridTemplateColumns: 'repeat(4, 1fr)' }), gap: showSixCards ? '12px' : '16px' }}>
                            <StatCard compact={showSixCards} label="Collected This Month" value={money(s.revenueThisMonth)} trend={revenueTrend} icon={TrendingUp} color="#4F46E5" sub={`vs ${money(s.revenueLastMonth)} last month`} />
                            <StatCard compact={showSixCards} label="Outstanding Dues" value={money(s.outstandingAmount)} icon={AlertCircle} color="#EF4444" sub={`${s.outstandingCount} invoices pending`} />
                            <StatCard compact={showSixCards} label={L.dashActiveStudents} value={String(s.activeStudents)} trend={s.newStudentsThisMonth ? `+${s.newStudentsThisMonth}` : undefined} icon={GraduationCap} color="#10B981" sub={`${s.newStudentsThisMonth} new this month`} />
                            <StatCard compact={showSixCards} label={classesTodayLabel} value={String(s.classesToday)} icon={BookOpen} color="#F59E0B" sub={classesTodaySub} />
                            {showTournamentCards && (() => {
                                const t = data.tournaments ?? { upcoming: 0, inProgress: 0, entries: 0, completedThisYear: 0, fees: { invoiced: 0, collected: 0, outstanding: 0, unpaidInvoices: 0 } };
                                return (
                                    <>
                                        <StatCard compact={showTournamentCards} label="Upcoming Tournaments" value={String(t.upcoming + t.inProgress)} icon={Trophy} color="#8B5CF6"
                                            sub={`${t.inProgress} ongoing · ${t.completedThisYear} completed · ${t.entries} registered${t.pendingRegistrations ? ` · ${t.pendingRegistrations} pending` : ''}${t.upcomingMatches ? ` · ${t.upcomingMatches} matches ahead` : ''}`} />
                                        <StatCard compact={showTournamentCards} label="Tournament Fees Paid" value={money(t.fees.collected)} icon={Wallet} color="#0EA5E9"
                                            sub={`${money(t.fees.outstanding)} still due`} />
                                    </>
                                );
                            })()}
                            {categoryCards && SHOWCASE_CARDS[categoryCards.category] && categoryCards.events && categoryCards.fees && (() => {
                                const w = SHOWCASE_CARDS[categoryCards.category], e = categoryCards.events!, f = categoryCards.fees!;
                                return (
                                    <>
                                        <StatCard compact label={w.events} value={String(e.upcoming + e.inProgress)} icon={w.icon} color="#8B5CF6"
                                            sub={`${e.inProgress ? `${e.inProgress} today · ` : ''}${e.completedThisYear} completed · ${count(e.entries, 'entry', 'entries')} · ${w.extra(categoryCards)}`} />
                                        <StatCard compact label={w.fees} value={money(f.collected)} icon={Wallet} color="#0EA5E9"
                                            sub={`${money(f.outstanding)} still due · ${w.items(categoryCards.itemsIssued ?? 0)}`} />
                                    </>
                                );
                            })()}
                        </div>

                        {/* Sports / activity overview: upcoming matches & tournaments, results due, expiring memberships, today's bookings */}
                        {showActivity && <ActivityAnalyticsView variant="dashboard" {...activity} />}

                        {/* Charts row */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: '20px' }}>
                            {/* Revenue Chart */}
                            <div className="cs-card" style={{ padding: '24px' }}>
                                <div style={{ marginBottom: '20px' }}>
                                    <div className="section-title">Fee Collection Trend</div>
                                    <div className="section-subtitle">Collected vs pending dues, last 6 months</div>
                                </div>
                                <ResponsiveContainer width="100%" height={220}>
                                    <AreaChart data={data.revenueTrend}>
                                        <defs>
                                            <linearGradient id="cGrad" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.2} />
                                                <stop offset="95%" stopColor="#4F46E5" stopOpacity={0} />
                                            </linearGradient>
                                            <linearGradient id="pGrad" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#EF4444" stopOpacity={0.25} />
                                                <stop offset="95%" stopColor="#EF4444" stopOpacity={0} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                                        <XAxis dataKey="month" tick={{ fill: 'var(--cs-text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
                                        <YAxis tick={{ fill: 'var(--cs-text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} tickFormatter={v => money(v)} width={80} />
                                        <Tooltip content={<CustomTooltip money={money} />} />
                                        <Area isAnimationActive={false} type="monotone" dataKey="collected" name="Collected" stroke="#4F46E5" strokeWidth={2.5} fill="url(#cGrad)" />
                                        <Area isAnimationActive={false} type="monotone" dataKey="pending" name="Pending" stroke="#EF4444" strokeWidth={2} fill="url(#pGrad)" strokeDasharray="4 2" />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>

                            {/* Payment mode pie */}
                            <div className="cs-card" style={{ padding: '24px' }}>
                                <div className="section-title" style={{ marginBottom: '4px' }}>Payment Modes</div>
                                <div className="section-subtitle" style={{ marginBottom: '20px' }}>{now.toLocaleDateString(undefined, { month: 'long' })} breakdown</div>
                                {pieData.length === 0 ? (
                                    <div style={{ fontSize: '13px', color: 'var(--cs-text-muted)' }}>No payments recorded this month.</div>
                                ) : (
                                    <>
                                        <ResponsiveContainer width="100%" height={160}>
                                            <PieChart>
                                                <Pie isAnimationActive={false} data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={75} paddingAngle={3} dataKey="value">
                                                    {pieData.map(entry => <Cell key={entry.name} fill={entry.color} />)}
                                                </Pie>
                                                <Tooltip formatter={(v) => `${v}%`} contentStyle={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '8px', boxShadow: '0px 4px 6px -1px rgba(15, 23, 42, 0.05)' }} />
                                            </PieChart>
                                        </ResponsiveContainer>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                                            {pieData.map(d => (
                                                <div key={d.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        <span style={{ width: 10, height: 10, borderRadius: '3px', background: d.color, display: 'inline-block' }} />
                                                        <span style={{ fontSize: '13px', color: 'var(--cs-text-secondary)' }}>{d.name}</span>
                                                    </div>
                                                    <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--cs-text-primary)' }}>{d.value}%</span>
                                                </div>
                                            ))}
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* Batch capacity + Overdue */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                            {/* Batch fill */}
                            <div className="cs-card" style={{ padding: '24px' }}>
                                <div className="section-title" style={{ marginBottom: '4px' }}>{L.dashBatchCapacity}</div>
                                <div className="section-subtitle" style={{ marginBottom: '20px' }}>Enrollment vs capacity</div>
                                <ResponsiveContainer width="100%" height={180}>
                                    <BarChart data={data.batchCapacity} layout="vertical" barCategoryGap="20%">
                                        <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" horizontal={false} />
                                        <XAxis type="number" tick={{ fill: 'var(--cs-text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                                        <YAxis type="category" dataKey="name" tick={{ fill: 'var(--cs-text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} width={140} />
                                        <Tooltip contentStyle={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '8px', boxShadow: '0px 4px 6px -1px rgba(15, 23, 42, 0.05)' }} />
                                        <Bar isAnimationActive={false} dataKey="students" name="Enrolled" fill="#4F46E5" radius={[0, 4, 4, 0]} />
                                        <Bar isAnimationActive={false} dataKey="capacity" name="Capacity" fill="rgba(79,70,229,0.12)" radius={[0, 4, 4, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>

                            {/* Overdue */}
                            <div className="cs-card" style={{ padding: '24px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                                    <div>
                                        <div className="section-title">Overdue Fees</div>
                                        <div className="section-subtitle">Requires immediate follow-up</div>
                                    </div>
                                    <Link href="/dashboard/invoices" className="btn-danger" style={{ fontSize: '12px', padding: '6px 14px' }}>View Invoices</Link>
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                    {aging?.overdueInvoices.length === 0 && <div style={{ fontSize: '13px', color: 'var(--cs-text-muted)' }}>No overdue invoices. 🎉</div>}
                                    {aging?.overdueInvoices.slice(0, 4).map(inv => (
                                        <div key={inv.invoiceId} style={{
                                            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                            background: '#F8FAFC', borderRadius: '8px', padding: '12px 14px',
                                            border: '1px solid #E2E8F0'
                                        }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                <div className="avatar-placeholder" style={{ width: 32, height: 32, fontSize: '11px' }}>{initials(inv.studentName)}</div>
                                                <div>
                                                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--cs-text-primary)' }}>{inv.studentName}</div>
                                                    <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)' }}>{inv.batches ?? '—'}</div>
                                                </div>
                                            </div>
                                            <div style={{ textAlign: 'right' }}>
                                                <div style={{ fontSize: '14px', fontWeight: 700, color: '#EF4444' }}>{money(inv.balanceAmount)}</div>
                                                <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)' }}>{inv.daysOverdue} days overdue</div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Upcoming + Quick Actions */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px', alignItems: 'start' }}>
                            {/* Upcoming events */}
                            <div className="cs-card" style={{ padding: '24px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                                    <div>
                                        <div className="section-title" style={{ marginBottom: '2px' }}>Upcoming</div>
                                        <div className="section-subtitle">Next 30 days</div>
                                    </div>
                                    {upcomingItems.length > 0 && (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                            <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--cs-text-muted)', whiteSpace: 'nowrap' }}>
                                                {upcomingItems.length > UPCOMING_PER_PAGE
                                                    ? `${upcomingAt * UPCOMING_PER_PAGE + 1}–${upcomingAt * UPCOMING_PER_PAGE + upcomingShown.length} of ${upcomingItems.length}`
                                                    : `${upcomingItems.length} scheduled`}
                                            </span>
                                            {upcomingItems.length > UPCOMING_PER_PAGE && (['prev', 'next'] as const).map(dir => {
                                                const disabled = dir === 'prev' ? upcomingAt === 0 : upcomingAt >= upcomingPages - 1;
                                                return (
                                                    <button key={dir} type="button" disabled={disabled} aria-label={dir === 'prev' ? 'Previous events' : 'Next events'}
                                                        onClick={() => setUpcomingPage(upcomingAt + (dir === 'prev' ? -1 : 1))}
                                                        style={{ width: 30, height: 30, borderRadius: '8px', border: '1px solid var(--cs-border)', background: 'var(--cs-surface, #fff)',
                                                            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: disabled ? 'not-allowed' : 'pointer',
                                                            color: disabled ? '#CBD5E1' : 'var(--cs-text-secondary)' }}>
                                                        {dir === 'prev' ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '10px' }}>
                                    {upcomingItems.length === 0 && <div style={{ fontSize: '13px', color: 'var(--cs-text-muted)' }}>Nothing scheduled.</div>}
                                    {upcomingShown.map(ev => {
                                        const color = EVENT_COLORS[ev.type] ?? '#10B981';
                                        const date = ev.date;
                                        const row = (
                                            <div key={ev.key} style={{
                                                display: 'flex', alignItems: 'center', gap: '12px',
                                                background: '#F8FAFC', borderRadius: '10px', padding: '12px 14px',
                                                border: '1px solid #E2E8F0', height: '100%'
                                            }}>
                                                <div style={{
                                                    width: 44, height: 44, borderRadius: '10px',
                                                    background: `${color}20`, border: `1px solid ${color}30`,
                                                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                                                }}>
                                                    <div style={{ fontSize: '12px', fontWeight: 700, color }}>{date.getDate()}</div>
                                                    <div style={{ fontSize: '9px', color, fontWeight: 600, textTransform: 'uppercase' }}>
                                                        {date.toLocaleDateString(undefined, { month: 'short' })}
                                                    </div>
                                                </div>
                                                <div style={{ minWidth: 0, flex: 1 }}>
                                                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--cs-text-primary)', lineHeight: 1.3 }}>{ev.title}</div>
                                                    {ev.detail && <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ev.detail}</div>}
                                                    <span className={`badge badge-${ev.type === 'fee' ? 'warning' : ev.type === 'test' ? 'primary' : ev.type === 'event' ? 'success' : ev.type === 'match' ? 'danger' : 'info'}`} style={{ marginTop: '4px', fontSize: '10px', padding: '2px 8px' }}>
                                                        {ev.type}
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                        return ev.href ? <Link key={ev.key} href={ev.href} style={{ textDecoration: 'none' }}>{row}</Link> : row;
                                    })}
                                </div>
                            </div>

                            {/* Quick actions */}
                            <div className="cs-card" style={{ padding: '24px' }}>
                                <div className="section-title" style={{ marginBottom: '4px' }}>Quick Actions</div>
                                <div className="section-subtitle" style={{ marginBottom: '16px' }}>Common daily shortcuts</div>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                                    {/* The academy's own word for a learner, and only the shortcuts the role can use (QA-A-18 / QA-A-19) */}
                                    {[
                                        { label: `Add ${L.student}`, icon: GraduationCap, color: '#4F46E5', href: '/dashboard/students', permission: 'students.write' },
                                        { label: 'Collect Fee', icon: CreditCard, color: '#10B981', href: '/dashboard/invoices', permission: 'billing.write' },
                                        { label: 'Mark Attend.', icon: Calendar, color: '#06B6D4', href: '/dashboard/attendance', permission: 'attendance.write' },
                                        { label: 'Send Notice', icon: Zap, color: '#F59E0B', href: '/dashboard/notices', permission: 'notices.write' },
                                    ].filter(action => can(session, action.permission)).map(action => (
                                        <Link key={action.label} href={action.href} className="btn-secondary" style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center', gap: '8px', padding: '0 12px', fontSize: '13px', fontWeight: 600 }}>
                                            <action.icon size={16} color={action.color} />
                                            <span>{action.label}</span>
                                        </Link>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </>
    );
}
