'use client';

import Link from 'next/link';
import Topbar from '@/components/Topbar';
import {
    AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
    ResponsiveContainer, BarChart, Bar,
} from 'recharts';
import { ArrowUpRight, Calendar, Sparkles, AlertCircle } from 'lucide-react';
import { useAcademyCategory } from '../CategoryContext';
import { CATEGORY_ICONS } from '../icons';
import { useApi, formatMoney, formatDate } from '@/lib/api';
import { useWorkspace } from '@/lib/workspace';
import { ActivityAnalyticsView, useActivitySummary } from '../modules/ActivityAnalytics';

/** Same summary the Academic dashboard reads: GET /reports?type=dashboard */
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
    batchCapacity: Array<{ name: string; students: number; capacity: number }>;
    upcoming: Array<{ eventId: string; title: string; eventType: string; startsAt: string }>;
}

interface Aging {
    overdueInvoices: Array<{ invoiceId: string; studentName: string; batches: string | null; balanceAmount: number; daysOverdue: number }>;
}

function EmptyLine({ text }: { text: string }) {
    return <div className="rounded-xl border border-dashed border-slate-200 px-3.5 py-6 text-center text-xs text-slate-400">{text}</div>;
}

export default function CategoryDashboard() {
    const { config, t } = useAcademyCategory();
    const { workspace } = useWorkspace();
    const { data, error } = useApi<DashboardSummary>('/reports?type=dashboard');
    const { data: aging } = useApi<Aging>('/reports?type=aging');
    const activity = useActivitySummary();

    const currency = workspace?.organization?.currency || 'INR';
    const money = (v: number) => formatMoney(v, currency);
    const AccentIcon = CATEGORY_ICONS[config.icon] ?? Sparkles;
    const academyName = workspace?.organization?.name || config.subtitle;
    const members = t('studentPlural');
    const sessions = t('batchPlural');

    const s = data?.stats;
    const revenueChange = s && s.revenueLastMonth > 0
        ? Math.round(((s.revenueThisMonth - s.revenueLastMonth) / s.revenueLastMonth) * 100)
        : null;
    const kpis = s ? [
        { label: 'Collected This Month', value: money(s.revenueThisMonth), note: revenueChange === null ? 'No collections last month' : `${revenueChange >= 0 ? '+' : ''}${revenueChange}% vs last month` },
        { label: 'Pending Dues', value: money(s.outstandingAmount), note: `${s.outstandingCount} unpaid invoice${s.outstandingCount === 1 ? '' : 's'}` },
        { label: `Active ${members}`, value: String(s.activeStudents), note: `${s.newStudentsThisMonth} joined this month` },
        { label: `${sessions} Today`, value: String(s.classesToday), note: `${s.collectionRate}% fees collected` },
    ] : [];
    const overdue = aging?.overdueInvoices ?? [];
    // One schedule: academy events plus the category's matches, tournaments, performances…
    const upcoming = [
        ...(data?.upcoming ?? []).map(e => ({ id: e.eventId, title: e.title, type: e.eventType, at: e.startsAt, sub: formatDate(e.startsAt) })),
        ...(activity.data?.events.upcoming ?? []).map(e => ({
            id: e.eventId, title: e.title, type: e.kind,
            at: `${e.eventDate}T${e.startTime ?? '00:00'}`,
            sub: [formatDate(e.eventDate), e.startTime?.slice(0, 5), e.venue].filter(Boolean).join(' · '),
        })),
    ].sort((a, b) => a.at.localeCompare(b.at));
    const scheduleLink = activity.modules.get('matches')?.route ?? activity.modules.get('events')?.route ?? '/dashboard/batches';

    return (
        <>
            <Topbar title="Dashboard" subtitle={`${config.subtitle} — ${academyName}`} />

            <div className="page-body space-y-6">
                {error ? (
                    <div className="cs-card p-5 flex items-center gap-2 text-sm text-red-600">
                        <AlertCircle size={16} /> Could not load the dashboard: {error}
                    </div>
                ) : !data ? (
                    <div className="space-y-5 animate-pulse">
                        <div className="h-32 rounded-2xl bg-slate-200/70" />
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            {[1, 2, 3, 4].map(i => <div key={i} className="h-24 rounded-2xl bg-slate-200/70" />)}
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                            <div className="h-72 rounded-2xl bg-slate-200/70" />
                            <div className="h-72 rounded-2xl bg-slate-200/70" />
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Hero banner */}
                        <div
                            className="rounded-2xl p-6 text-white shadow-md flex flex-wrap items-center justify-between gap-5"
                            style={{ background: 'linear-gradient(135deg, #4F46E5, #06B6D4)' }}
                        >
                            <div className="flex items-start gap-4 max-w-xl">
                                <div className="h-12 w-12 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center shrink-0">
                                    <AccentIcon size={24} color="#FFFFFF" />
                                </div>
                                <div>
                                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-white/80">
                                        {academyName} · {config.subtitle}
                                    </div>
                                    <h2 className="text-xl font-extrabold mt-0.5 leading-snug">
                                        {s!.activeStudents === 0
                                            ? `Welcome! Add your first ${t('student').toLowerCase()} to get started`
                                            : s!.overdueCount > 0
                                                ? `${s!.overdueCount} overdue payment${s!.overdueCount === 1 ? '' : 's'} need follow-up`
                                                : 'All dues are on track'}
                                    </h2>
                                    <p className="text-xs text-white/80 mt-1">
                                        {s!.activeStudents === 0
                                            ? `Set up your ${t('programPlural').toLowerCase()} and ${sessions.toLowerCase()}, then enrol ${members.toLowerCase()}.`
                                            : `Track ${members.toLowerCase()}, ${sessions.toLowerCase()} and fee collection in one place.`}
                                    </p>
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-3">
                                {[`${s!.activeStudents} Active ${members}`, `${s!.classesToday} ${sessions} Today`].map(stat => (
                                    <div key={stat} className="rounded-xl bg-white/15 backdrop-blur px-4 py-2.5 border border-white/15">
                                        <div className="text-sm font-extrabold">{stat}</div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Stat cards */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            {kpis.map(kpi => (
                                <div key={kpi.label} className="cs-card p-5">
                                    <div className="text-xs font-bold uppercase text-slate-400">{kpi.label}</div>
                                    <div className="mt-1.5 text-2xl font-extrabold text-slate-900">{kpi.value}</div>
                                    <div className="mt-1 text-xs font-semibold" style={{ color: config.accentColor }}>{kpi.note}</div>
                                </div>
                            ))}
                        </div>

                        {/* Charts */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                            <div className="cs-card p-5">
                                <div className="section-title mb-3">Fee Collection Trend</div>
                                <div className="h-64">
                                    {data.revenueTrend.length === 0 ? (
                                        <EmptyLine text="No fee collections yet." />
                                    ) : (
                                        <ResponsiveContainer width="100%" height="100%">
                                            <AreaChart data={data.revenueTrend}>
                                                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                                                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                                                <YAxis tick={{ fontSize: 11 }} />
                                                <Tooltip formatter={(val: unknown) => money(Number(val))} />
                                                <Area type="monotone" dataKey="collected" name="Collected" stroke={config.accentColor} fill={`${config.accentColor}25`} strokeWidth={2.5} />
                                            </AreaChart>
                                        </ResponsiveContainer>
                                    )}
                                </div>
                            </div>

                            <div className="cs-card p-5">
                                <div className="section-title mb-3">{sessions}: Enrolled vs Capacity</div>
                                <div className="h-64">
                                    {data.batchCapacity.length === 0 ? (
                                        <EmptyLine text={`No ${sessions.toLowerCase()} created yet.`} />
                                    ) : (
                                        <ResponsiveContainer width="100%" height="100%">
                                            <BarChart data={data.batchCapacity}>
                                                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                                                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                                                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                                                <Tooltip />
                                                <Bar dataKey="students" name={members} fill={config.accentColor} radius={[6, 6, 0, 0]} />
                                                <Bar dataKey="capacity" name="Capacity" fill="#CBD5E1" radius={[6, 6, 0, 0]} />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Lists */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                            <div className="cs-card p-5 space-y-3">
                                <div className="flex items-center justify-between">
                                    <h3 className="section-title">Upcoming Schedule</h3>
                                    <Link href={scheduleLink} className="text-xs font-bold inline-flex items-center gap-1" style={{ color: config.accentColor }}>
                                        View all <ArrowUpRight size={13} />
                                    </Link>
                                </div>
                                <div className="space-y-2">
                                    {upcoming.length === 0 ? <EmptyLine text="Nothing scheduled yet." /> : upcoming.slice(0, 5).map(ev => (
                                        <div key={ev.id} className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <Calendar size={15} style={{ color: config.accentColor }} className="shrink-0" />
                                                <div className="min-w-0">
                                                    <div className="text-xs font-bold text-slate-900 truncate">{ev.title}</div>
                                                    <div className="text-[11px] text-slate-500 truncate">{ev.sub}</div>
                                                </div>
                                            </div>
                                            <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize" style={{ backgroundColor: config.accentSoft, color: config.accentColor }}>
                                                {ev.type}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="cs-card p-5 space-y-3">
                                <div className="flex items-center justify-between">
                                    <h3 className="section-title">Overdue Payments</h3>
                                    <Link href="/dashboard/invoices" className="text-xs font-bold inline-flex items-center gap-1" style={{ color: config.accentColor }}>
                                        Manage <ArrowUpRight size={13} />
                                    </Link>
                                </div>
                                <div className="space-y-2">
                                    {overdue.length === 0 ? <EmptyLine text="No overdue payments." /> : overdue.slice(0, 5).map(inv => (
                                        <div key={inv.invoiceId} className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 flex items-center justify-between gap-3">
                                            <div className="min-w-0">
                                                <div className="text-xs font-bold text-slate-900 truncate">{inv.studentName}</div>
                                                <div className="text-[11px] text-slate-500 truncate">{inv.batches || '—'} · {inv.daysOverdue} days overdue</div>
                                            </div>
                                            <span className="text-xs font-bold text-red-600 shrink-0">{money(inv.balanceAmount)}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <ActivityAnalyticsView variant="dashboard" {...activity} />
                    </>
                )}
            </div>
        </>
    );
}
