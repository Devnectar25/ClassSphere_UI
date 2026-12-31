'use client';

/**
 * Analytics for the category modules (memberships, matches, events, facilities, assessments, inventory),
 * read from GET /reports?type=activities. Only the modules the academy's category uses are shown.
 * Used by the category dashboard (compact) and the Reports page (full, with exports).
 */
import Link from 'next/link';
import {
    BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import { AlertCircle, ArrowUpRight, Download } from 'lucide-react';
import { useApi, formatDate } from '@/lib/api';
import { useAcademyCategory } from '../CategoryContext';
import { useMoney, Pill } from './shared';

export interface UpcomingActivity {
    eventId: string; kind: string; title: string; eventDate: string; startTime: string | null;
    venue: string | null; teamName: string | null; opponent: string | null; participants: number; capacity: number | null;
}

export interface ActivitySummary {
    memberships: {
        active: number; expiring: number; expired: number; paused: number; upcoming: number; cancelled: number;
        activeValue: number; newThisMonth: number;
        byPlan: Array<{ name: string; value: number }>;
        renewalsDue: Array<{ membershipId: string; studentName: string; planName: string; endDate: string; daysLeft: number; state: string }>;
    };
    matches: {
        played: number; won: number; lost: number; drawn: number; winRate: number | null;
        recent: Array<{ eventId: string; title: string; teamName: string | null; opponent: string | null; ourScore: string | null; opponentScore: string | null; result: string | null; eventDate: string }>;
    };
    events: {
        upcoming: UpcomingActivity[];
        resultsDue: number;
        byKind: Record<string, { scheduled: number; completed: number; cancelled: number }>;
        entries: number; podiums: number;
    };
    facilities: {
        count: number; bookingsToday: number; bookingsNext7Days: number; bookingsThisMonth: number;
        hoursThisMonth: number; revenueThisMonth: number;
        utilisation: Array<{ name: string; bookedHours: number; openHours: number; rate: number | null }>;
        trend: Array<{ month: string; bookings: number; hours: number; revenue: number }>;
    };
    inventory: {
        items: number; totalUnits: number; issuedUnits: number; stockValue: number; damaged: number; overdue: number;
        outOfStock: Array<{ name: string; sizeSpec: string | null; kind: string; total: number; issued: number }>;
        overdueList: Array<{ item: string; studentName: string; quantity: number; dueOn: string; daysOverdue: number }>;
    };
    assessments: {
        total: number; last30Days: number; averageScore: number | null; passRate: number | null; pending: number;
        trend: Array<{ month: string; count: number; average: number | null }>;
        skills: Array<{ skill: string; average: number; count: number }>;
        topStudents: Array<{ studentName: string; average: number; count: number }>;
    };
}

type Module = 'memberships' | 'matches' | 'events' | 'facilities' | 'assessments' | 'inventory';

const SECTION_MODULE: Record<string, Module> = {
    memberships: 'memberships',
    'teams-matches': 'matches',
    tournaments: 'events', performances: 'events', recitals: 'events', exhibitions: 'events',
    'facility-booking': 'facilities',
    'skill-assessments': 'assessments', 'belt-grading': 'assessments', 'grade-exams': 'assessments',
    'practice-log': 'assessments', 'video-assignments': 'assessments', portfolio: 'assessments',
    equipment: 'inventory', uniforms: 'inventory', costumes: 'inventory', 'instrument-rental': 'inventory', 'material-kits': 'inventory',
};

/** Which modules this academy's category uses, with the sidebar label and route of each. */
export function useActivityModules() {
    const { config } = useAcademyCategory();
    const found = new Map<Module, { label: string; route: string }>();
    for (const group of config.sidebar) {
        for (const item of group.items) {
            const m = SECTION_MODULE[item.section];
            if (m && !found.has(m)) found.set(m, { label: item.label, route: item.route });
        }
    }
    return found;
}

/** Loads the summary only when the category has at least one module. */
export function useActivitySummary() {
    const modules = useActivityModules();
    const { data, error } = useApi<ActivitySummary>(modules.size > 0 ? '/reports?type=activities' : null);
    return { modules, data, error };
}

function downloadCsv(filename: string, columns: string[], rows: Array<Array<string | number | null>>) {
    const esc = (v: string | number | null) => {
        const s = v === null || v === undefined ? '' : String(v);
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const blob = new Blob([[columns, ...rows].map(r => r.map(esc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
}

function Card({ title, link, onExport, children }: { title: string; link?: { label: string; route: string }; onExport?: () => void; children: React.ReactNode }) {
    const { config } = useAcademyCategory();
    return (
        <div className="cs-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
                <h3 className="section-title">{title}</h3>
                <div className="flex items-center gap-3">
                    {onExport && (
                        <button type="button" onClick={onExport} className="text-xs font-bold inline-flex items-center gap-1 text-slate-500 hover:text-slate-800">
                            <Download size={13} /> CSV
                        </button>
                    )}
                    {link && (
                        <Link href={link.route} className="text-xs font-bold inline-flex items-center gap-1" style={{ color: config.accentColor }}>
                            {link.label} <ArrowUpRight size={13} />
                        </Link>
                    )}
                </div>
            </div>
            {children}
        </div>
    );
}

function Stat({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: 'red' | 'amber' }) {
    const { config } = useAcademyCategory();
    const color = tone === 'red' ? '#DC2626' : tone === 'amber' ? '#D97706' : config.accentColor;
    return (
        // Label, figure and note centred in the card (owner's request)
        <div className="cs-card p-5 text-center flex flex-col items-center justify-center">
            <div className="text-xs font-bold uppercase text-slate-400">{label}</div>
            <div className="mt-1.5 text-2xl font-extrabold text-slate-900">{value}</div>
            {note && <div className="mt-1 text-xs font-semibold" style={{ color }}>{note}</div>}
        </div>
    );
}

function Row({ title, sub, right }: { title: string; sub: string; right: React.ReactNode }) {
    return (
        <div className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 truncate">{title}</div>
                <div className="text-[11px] text-slate-500 truncate">{sub}</div>
            </div>
            <div className="shrink-0">{right}</div>
        </div>
    );
}

/** Display names of event kinds; a music academy's recitals are called Performances (simple names) */
const KIND_TITLE: Record<string, string> = { match: 'Matches', tournament: 'Tournaments', performance: 'Performances', recital: 'Performances', exhibition: 'Exhibitions', grading: 'Gradings' };

function None({ text }: { text: string }) {
    return <div className="rounded-xl border border-dashed border-slate-200 px-3.5 py-6 text-center text-xs text-slate-400">{text}</div>;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * variant "dashboard": headline numbers, two charts and the lists that need action.
 * variant "report": everything, with breakdowns and CSV exports.
 */
export default function ActivityAnalytics({ variant }: { variant: 'dashboard' | 'report' }) {
    return <ActivityAnalyticsView variant={variant} {...useActivitySummary()} />;
}

export function ActivityAnalyticsView({ variant, modules, data, error }: { variant: 'dashboard' | 'report' } & ReturnType<typeof useActivitySummary>) {
    const { config, t, category } = useAcademyCategory();
    // Sports words only in a sports academy (QA BUG-C09: a music dashboard said "competing" and "podiums")
    const sporty = category === 'sports' || category === 'karate';
    const money = useMoney();
    if (modules.size === 0) return null;
    if (error) {
        return <div className="cs-card p-5 flex items-center gap-2 text-sm text-red-600"><AlertCircle size={16} /> Could not load activity analytics: {error}</div>;
    }
    if (!data) return <div className="h-40 rounded-2xl bg-slate-200/70 animate-pulse" />;

    const full = variant === 'report';
    const has = (m: Module) => modules.has(m);
    const link = (m: Module, label = 'Open') => {
        const x = modules.get(m);
        return x ? { label, route: x.route } : undefined;
    };
    const { memberships: ms, matches: mt, events: ev, facilities: fc, inventory: iv, assessments: as } = data;
    const students = t('studentPlural').toLowerCase();
    const assessLabel = modules.get('assessments')?.label ?? 'Assessments';
    const accent = config.accentColor;

    const stats: Array<{ label: string; value: string; note?: string; tone?: 'red' | 'amber' }> = [];
    if (has('memberships')) stats.push({ label: 'Active Memberships', value: String(ms.active + ms.expiring), note: ms.expiring > 0 ? `${ms.expiring} expiring within 7 days` : `${money(ms.activeValue)} in active plans`, tone: ms.expiring > 0 ? 'amber' : undefined });
    if (has('matches')) stats.push({ label: 'Match Record', value: `${mt.won}W · ${mt.lost}L · ${mt.drawn}D`, note: mt.played > 0 ? `${mt.winRate}% win rate over ${plural(mt.played, 'match', 'matches')}` : 'No completed matches yet' });
    if (has('events')) {
        const label = modules.get('events')!.label;
        stats.push({ label: `Upcoming ${label}`, value: String(ev.upcoming.length), note: ev.resultsDue > 0 ? `${ev.resultsDue} past event${ev.resultsDue === 1 ? '' : 's'} need results` : `${plural(ev.entries, 'entry', 'entries')} · ${ev.podiums} ${sporty ? 'podium' : 'top award'}${ev.podiums === 1 ? '' : 's'}`, tone: ev.resultsDue > 0 ? 'amber' : undefined });
    }
    if (has('facilities')) stats.push({ label: 'Bookings This Month', value: String(fc.bookingsThisMonth), note: `${fc.hoursThisMonth} h · ${money(fc.revenueThisMonth)} · ${fc.bookingsToday} today` });
    if (has('assessments')) stats.push({ label: `${assessLabel} (90 days)`, value: as.averageScore === null ? '—' : `${as.averageScore}/10`, note: `${as.last30Days} in the last 30 days${as.passRate !== null ? ` · ${as.passRate}% pass` : ''}` });
    if (has('inventory')) {
        const label = modules.get('inventory')!.label;
        stats.push({ label: `${label} Issued`, value: `${iv.issuedUnits}/${iv.totalUnits}`, note: iv.overdue > 0 ? `${iv.overdue} overdue return${iv.overdue === 1 ? '' : 's'}` : iv.outOfStock.length > 0 ? `${iv.outOfStock.length} out of stock` : 'All returns on time', tone: iv.overdue > 0 ? 'red' : iv.outOfStock.length > 0 ? 'amber' : undefined });
    }

    const charts: React.ReactNode[] = [];
    if (has('facilities')) charts.push(
        <Card key="fac" title="Facility Bookings (6 months)" link={link('facilities')}
            onExport={full ? () => downloadCsv('facility-bookings.csv', ['Month', 'Bookings', 'Hours', 'Revenue'], fc.trend.map(m => [m.month, m.bookings, m.hours, m.revenue])) : undefined}>
            <div className={fc.trend.every(m => m.bookings === 0) ? undefined : "h-56"}>
                {fc.trend.every(m => m.bookings === 0) ? <None text="No bookings in the last 6 months." /> : (
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={fc.trend}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                            <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                            <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                            <Tooltip />
                            <Bar isAnimationActive={false} dataKey="bookings" name="Bookings" fill={accent} radius={[6, 6, 0, 0]} />
                            <Bar isAnimationActive={false} dataKey="hours" name="Hours" fill="#CBD5E1" radius={[6, 6, 0, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                )}
            </div>
        </Card>,
    );
    if (has('assessments')) charts.push(
        <Card key="asm" title={`${assessLabel}: Average Score`} link={link('assessments')}
            onExport={full ? () => downloadCsv('assessment-trend.csv', ['Month', 'Assessments', 'Average score'], as.trend.map(m => [m.month, m.count, m.average])) : undefined}>
            <div className={as.trend.every(m => m.count === 0) ? undefined : "h-56"}>
                {as.trend.every(m => m.count === 0) ? <None text="No assessments in the last 6 months." /> : (
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={as.trend}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                            <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                            <YAxis yAxisId="score" domain={[0, 10]} tick={{ fontSize: 11 }} />
                            <YAxis yAxisId="count" orientation="right" allowDecimals={false} tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Legend wrapperStyle={{ fontSize: 11 }} />
                            <Line isAnimationActive={false} yAxisId="score" type="monotone" dataKey="average" name="Average /10" stroke={accent} strokeWidth={2.5} connectNulls />
                            <Line isAnimationActive={false} yAxisId="count" type="monotone" dataKey="count" name="Assessments" stroke="#94A3B8" strokeDasharray="4 2" />
                        </LineChart>
                    </ResponsiveContainer>
                )}
            </div>
        </Card>,
    );
    if (has('memberships') && (full || charts.length < 2)) charts.push(
        <Card key="plans" title="Active Members by Plan" link={link('memberships')}
            onExport={full ? () => downloadCsv('memberships-by-plan.csv', ['Plan', 'Active members'], ms.byPlan.map(p => [p.name, p.value])) : undefined}>
            <div className={ms.byPlan.length === 0 ? undefined : "h-56"}>
                {ms.byPlan.length === 0 ? <None text="No active memberships." /> : (
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={ms.byPlan} layout="vertical">
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                            <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Bar isAnimationActive={false} dataKey="value" name="Members" fill={accent} radius={[0, 6, 6, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                )}
            </div>
        </Card>,
    );
    if (has('assessments') && full) charts.push(
        <Card key="skills" title="Skill Averages (90 days)"
            onExport={() => downloadCsv('skill-averages.csv', ['Skill', 'Average', 'Scored'], as.skills.map(s => [s.skill, s.average, s.count]))}>
            <div className={as.skills.length === 0 ? undefined : "h-56"}>
                {as.skills.length === 0 ? <None text="No skill scores recorded." /> : (
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={as.skills} layout="vertical">
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                            <XAxis type="number" domain={[0, 10]} tick={{ fontSize: 11 }} />
                            <YAxis type="category" dataKey="skill" width={110} tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Bar isAnimationActive={false} dataKey="average" name="Average /10" fill={accent} radius={[0, 6, 6, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                )}
            </div>
        </Card>,
    );

    const lists: React.ReactNode[] = [];
    if (has('memberships')) lists.push(
        <Card key="renew" title="Renewals Due" link={link('memberships', 'Manage')}
            onExport={full ? () => downloadCsv('renewals-due.csv', ['Member', 'Plan', 'Ends', 'Days left'], ms.renewalsDue.map(r => [r.studentName, r.planName, r.endDate, r.daysLeft])) : undefined}>
            <div className="space-y-2">
                {ms.renewalsDue.length === 0 ? <None text="No memberships expiring this week." /> : ms.renewalsDue.slice(0, full ? 8 : 5).map(r => (
                    <Row key={r.membershipId} title={r.studentName} sub={`${r.planName} · ends ${formatDate(r.endDate)}`}
                        right={<Pill tone={r.daysLeft < 0 ? 'red' : 'amber'}>{r.daysLeft < 0 ? `expired ${-r.daysLeft}d ago` : r.daysLeft === 0 ? 'ends today' : `${r.daysLeft}d left`}</Pill>} />
                ))}
            </div>
        </Card>,
    );
    if (has('matches')) lists.push(
        <Card key="results" title="Recent Results" link={link('matches')}
            onExport={full ? () => downloadCsv('match-results.csv', ['Date', 'Match', 'Team', 'Opponent', 'Score', 'Result'], mt.recent.map(m => [m.eventDate, m.title, m.teamName, m.opponent, `${m.ourScore ?? ''}-${m.opponentScore ?? ''}`, m.result])) : undefined}>
            <div className="space-y-2">
                {mt.recent.length === 0 ? <None text="No match results recorded yet." /> : mt.recent.map(m => (
                    <Row key={m.eventId} title={`${m.teamName ?? m.title} vs ${m.opponent ?? '—'}`}
                        sub={`${formatDate(m.eventDate)}${m.ourScore !== null ? ` · ${m.ourScore}–${m.opponentScore ?? ''}` : ''}`}
                        right={<Pill tone={m.result === 'won' ? 'green' : m.result === 'lost' ? 'red' : 'slate'}>{m.result ?? '—'}</Pill>} />
                ))}
            </div>
        </Card>,
    );
    if (has('inventory') && (full || iv.overdueList.length > 0 || iv.outOfStock.length > 0)) lists.push(
        <Card key="inv" title={`${modules.get('inventory')!.label}: Needs Attention`} link={link('inventory', 'Manage')}
            onExport={full ? () => downloadCsv('overdue-returns.csv', ['Item', 'Holder', 'Qty', 'Due', 'Days overdue'], iv.overdueList.map(o => [o.item, o.studentName, o.quantity, o.dueOn, o.daysOverdue])) : undefined}>
            <div className="space-y-2">
                {iv.overdueList.length === 0 && iv.outOfStock.length === 0 ? <None text="Nothing overdue and everything in stock." /> : (
                    <>
                        {iv.overdueList.slice(0, 5).map((o, i) => (
                            <Row key={`o${i}`} title={`${o.item} × ${o.quantity}`} sub={`${o.studentName} · due ${formatDate(o.dueOn)}`} right={<Pill tone="red">{o.daysOverdue}d overdue</Pill>} />
                        ))}
                        {iv.outOfStock.slice(0, 5).map((o, i) => (
                            <Row key={`s${i}`} title={o.name} sub={`${o.sizeSpec ? `${o.sizeSpec} · ` : ''}all ${o.total} issued`} right={<Pill tone="amber">out of stock</Pill>} />
                        ))}
                    </>
                )}
            </div>
        </Card>,
    );
    if (full && has('assessments')) lists.push(
        <Card key="top" title={`Top ${t('studentPlural')} (90 days)`}>
            <div className="space-y-2">
                {as.topStudents.length === 0 ? <None text={`No scored ${assessLabel.toLowerCase()} yet.`} /> : as.topStudents.map((s, i) => (
                    <Row key={i} title={s.studentName} sub={plural(s.count, 'assessment')} right={<Pill tone="accent">{s.average}/10</Pill>} />
                ))}
            </div>
        </Card>,
    );
    if (full && has('facilities')) lists.push(
        <Card key="util" title="Facility Utilisation (30 days)"
            onExport={() => downloadCsv('facility-utilisation.csv', ['Facility', 'Booked hours', 'Open hours', 'Utilisation %'], fc.utilisation.map(u => [u.name, u.bookedHours, u.openHours, u.rate]))}>
            <div className="space-y-2">
                {fc.utilisation.length === 0 ? <None text="No facilities added." /> : fc.utilisation.map((u, i) => (
                    <div key={i} className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-900">{u.name}</span>
                            <span className="text-slate-500">{u.bookedHours} of {u.openHours} h · {u.rate ?? 0}%</span>
                        </div>
                        <div className="mt-1.5 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                            <div className="h-full rounded-full" style={{ width: `${Math.min(100, u.rate ?? 0)}%`, backgroundColor: accent }} />
                        </div>
                    </div>
                ))}
            </div>
        </Card>,
    );
    if (full && has('events')) {
        const kinds = Object.entries(ev.byKind);
        lists.push(
            <Card key="kinds" title="Events by Type">
                <div className="space-y-2">
                    {kinds.length === 0 ? <None text="No events recorded yet." /> : kinds.map(([kind, k]) => (
                        <Row key={kind} title={KIND_TITLE[kind] ?? kind.charAt(0).toUpperCase() + kind.slice(1)} sub={`${k.completed} completed · ${k.cancelled} cancelled`} right={<Pill tone="accent">{k.scheduled} scheduled</Pill>} />
                    ))}
                </div>
            </Card>,
        );
    }

    const shownCharts = full ? charts : charts.slice(0, 2);
    const shownLists = full ? lists : lists.slice(0, 2);
    return (
        <div className="space-y-5">
            <div>
                <div className="section-title">{full ? `${config.label} Analytics` : 'Activity Overview'}</div>
                <div className="section-subtitle">
                    {full ? `Live figures from your ${[...modules.values()].map(m => m.label.toLowerCase()).join(', ')}` : sporty ? `How your ${students} are training, competing and using the academy` : `How your ${students} are learning, performing and using the academy`}
                </div>
            </div>
            {/* The headline cards share the row whatever their number (3 left an empty quarter); a single chart or list uses the full width */}
            <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
                {stats.map(s => <Stat key={s.label} {...s} />)}
            </div>
            {shownCharts.length > 0 && <div className={`grid grid-cols-1 gap-5 ${shownCharts.length > 1 ? 'lg:grid-cols-2' : ''}`}>{shownCharts}</div>}
            {shownLists.length > 0 && <div className={`grid grid-cols-1 gap-5 ${shownLists.length > 1 ? 'lg:grid-cols-2' : ''}`}>{shownLists}</div>}
        </div>
    );
}
