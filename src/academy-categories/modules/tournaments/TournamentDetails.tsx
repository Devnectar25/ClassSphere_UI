'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Pencil, Send, Flag, XCircle, CalendarDays, MapPin, Users, Swords, Wallet, Trophy, Download, Plus, Clock } from 'lucide-react';
import Modal from '@/components/Modal';
import SelectWithOther from '@/components/SelectWithOther';
import { api, useApi } from '@/lib/api';
import { errorDialog, successDialog, confirmDialog } from '@/lib/dialogs';
import { useAcademyCategory } from '../../CategoryContext';
import { Empty, Field, FormError, LoadError, Loading, ModalActions, Pill, localDate, useCan, useMoney, useSubmit } from '../shared';
import TournamentForm from './TournamentForm';
import CancelTournamentModal from './CancelTournamentModal';
import MatchesTab from './MatchesTab';
import { EntriesTab } from './EntriesTab';
import TeamsTab from './TeamsTab';
import { STATUS_META, dateLabel, matchTypeLabel, time12, useTournamentManager, type Match, type TournamentDetail } from './types';

const TABS = [
    { id: 'overview', label: 'Overview' }, { id: 'matches', label: 'Matches' }, { id: 'entries', label: 'Participants / Entries' },
    { id: 'teams', label: 'Teams' }, { id: 'schedule', label: 'Schedule' }, { id: 'results', label: 'Results' },
    { id: 'expenses', label: 'Expenses' }, { id: 'reports', label: 'Reports' },
] as const;
type TabId = typeof TABS[number]['id'];

interface Standing { id: string; name: string; played: number; won: number; drawn: number; lost: number; points: number; scored: number; conceded: number }
interface Report {
    entries: { pending: number; approved: number; rejected: number; cancelled: number };
    matches: { total: number; scheduled: number; awaiting: number; confirmed: number; cancelled: number };
    fees: { invoiced: number; collected: number; outstanding: number; paidEntries: number; unpaidEntries: number };
    standings: Standing[]; expenses: Array<{ category: string; total: number; count: number }> | null; expensesTotal: number | null; net: number | null;
}

/** One tournament, managed step by step in tabs: overview, matches, entries, teams, schedule, results, expenses, reports. */
export default function TournamentDetails() {
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();
    const id = params.get('id') ?? '';
    const tab = (TABS.some(x => x.id === params.get('tab')) ? params.get('tab') : 'overview') as TabId;
    const { config } = useAcademyCategory();
    const canManage = useTournamentManager();
    const money = useMoney();
    const { data: t, error, reload } = useApi<TournamentDetail>(id ? `/tournaments?tournamentId=${id}` : null);
    const { data: matches, reload: reloadMatches } = useApi<Match[]>(id ? `/tournaments/matches?tournamentId=${id}` : null);
    const [editing, setEditing] = useState(false);
    const [completing, setCompleting] = useState(false);
    const [cancelling, setCancelling] = useState(false);
    const refresh = () => { reload(); reloadMatches(); };
    const setTab = (next: TabId) => router.replace(`${pathname}?id=${id}&tab=${next}`);

    if (!id) return <Empty title="No tournament chosen" text="Open a tournament from the Tournaments list." />;
    if (error && !t) return <LoadError error={error} />;
    if (!t) return <Loading />;

    const open = t.status === 'scheduled';
    const manage = canManage && t.canEdit;
    const status = STATUS_META[t.displayStatus];
    const placesPct = t.capacity ? Math.min(100, Math.round((t.placesTaken / t.capacity) * 100)) : null;
    const matchPct = t.matches ? Math.round((t.completedMatches / t.matches) * 100) : 0;

    const act = async (body: Record<string, unknown>, done: string) => {
        try {
            const res = await api<{ paidEntriesNeedingRefund?: number }>('/tournaments', { method: 'PUT', body: JSON.stringify({ tournamentId: t.tournamentId, ...body }) });
            refresh();
            void successDialog(done, res?.paidEntriesNeedingRefund ? `${res.paidEntriesNeedingRefund} paid entry fee(s) need a refund decision.` : undefined);
        } catch (err) { void errorDialog((err as Error).message, 'Not saved'); }
    };

    return (
        <div className="space-y-4">
            <Link href="/dashboard/tournaments" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800"><ArrowLeft size={13} /> All tournaments</Link>

            {/* Header */}
            <div className="cs-card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-xl font-extrabold text-slate-900">{t.title}</h2>
                            <Pill tone={status.tone}>{status.label}</Pill>
                        </div>
                        <div className="mt-1 text-xs text-slate-500 font-mono">{t.code} · {t.tournamentType === 'team' ? 'Team' : 'Individual'} · {t.discipline}{t.ageGroup ? ` · ${t.ageGroup}` : ''}{t.skillLevel ? ` · ${t.skillLevel}` : ''}</div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
                            <span className="inline-flex items-center gap-1"><CalendarDays size={14} /> {dateLabel(t.startDate)}{t.endDate !== t.startDate ? ` – ${dateLabel(t.endDate)}` : ''}</span>
                            {t.venue && <span className="inline-flex items-center gap-1"><MapPin size={14} /> {t.venue}</span>}
                            <span>{t.branchName ?? 'All branches'}</span>
                        </div>
                    </div>
                    {manage && open && (
                        <div className="flex flex-wrap gap-2">
                            <button type="button" className="btn-secondary text-xs inline-flex items-center gap-1" onClick={() => setEditing(true)}><Pencil size={13} /> Edit</button>
                            {t.isDraft && <button type="button" className="btn-primary text-xs inline-flex items-center gap-1" onClick={() => act({ action: 'publish' }, 'Tournament published')}><Send size={13} /> Publish</button>}
                            {!t.isDraft && t.startDate <= t.today && <button type="button" className="btn-primary text-xs inline-flex items-center gap-1" onClick={() => setCompleting(true)}><Flag size={13} /> Complete</button>}
                            <button type="button" className="btn-secondary text-xs inline-flex items-center gap-1 text-amber-700" onClick={() => setCancelling(true)}><XCircle size={13} /> Cancel</button>
                        </div>
                    )}
                </div>
                {t.winner && <div className="inline-flex items-center gap-1.5 text-sm font-bold"><Trophy size={15} className="text-amber-500" /> Winner: {t.winner}</div>}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <Progress label={t.tournamentType === 'team' ? 'Teams registered' : 'Registered participants'} value={`${t.placesTaken}${t.capacity ? ` / ${t.capacity}` : ''}`} pct={placesPct} sub={`${t.pending} pending approval`} color={config.accentColor} />
                    <Progress label="Matches played" value={`${t.completedMatches} / ${t.matches}`} pct={matchPct} sub={`${t.matches - t.completedMatches} to play`} color="#059669" />
                    <Progress label="Registration" value={t.registrationDeadline ? `Closes ${dateLabel(t.registrationDeadline)}` : `Closes ${dateLabel(t.startDate)}`} pct={null} sub={t.registrationStart ? `Opens ${dateLabel(t.registrationStart)}` : 'Open now'} color="#2563EB" />
                    <Progress label="Entry fees" value={money(t.fees.collected)} pct={t.fees.invoiced ? Math.round((t.fees.collected / t.fees.invoiced) * 100) : null} sub={`${money(t.fees.outstanding)} still due · fee ${money(t.entryFee)}`} color="#0EA5E9" />
                </div>
            </div>

            {/* Tabs */}
            <div className="cs-card px-3 py-2 overflow-x-auto">
                <div className="flex gap-1 min-w-max">
                    {TABS.filter(x => x.id !== 'teams' || t.tournamentType === 'team').map(x => (
                        <button key={x.id} type="button" onClick={() => setTab(x.id)}
                            className={`rounded-lg px-3 py-2 text-sm font-semibold whitespace-nowrap ${tab === x.id ? 'text-white' : 'text-slate-600 hover:bg-slate-50'}`}
                            style={tab === x.id ? { backgroundColor: config.accentColor } : undefined}>
                            {x.label}{x.id === 'matches' ? ` (${t.matches})` : x.id === 'entries' ? ` (${t.entries})` : ''}
                        </button>
                    ))}
                </div>
            </div>

            {tab === 'overview' && <Overview t={t} matches={matches ?? []} onTab={setTab} />}
            {tab === 'matches' && (matches ? <MatchesTab t={t} matches={matches} onChanged={refresh} /> : <Loading />)}
            {tab === 'entries' && <EntriesTab t={t} onChanged={refresh} />}
            {tab === 'teams' && <TeamsTab t={t} onChanged={refresh} />}
            {tab === 'schedule' && <Schedule matches={matches ?? []} t={t} />}
            {tab === 'results' && <Results t={t} matches={matches ?? []} />}
            {tab === 'expenses' && <Expenses t={t} onChanged={refresh} />}
            {tab === 'reports' && <Reports t={t} matches={matches ?? []} />}

            {editing && <TournamentForm tournament={t} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); refresh(); void successDialog('Tournament saved'); }} />}
            {cancelling && <CancelTournamentModal t={t} onClose={() => setCancelling(false)} onCancelled={refunds => { setCancelling(false); refresh(); void successDialog('Tournament cancelled', refunds ? `${refunds} paid entry fee(s) need a refund decision.` : 'Its matches were cancelled and unpaid entry invoices voided.'); }} />}
            {completing && <CompleteForm t={t} onClose={() => setCompleting(false)} onDone={() => { setCompleting(false); refresh(); void successDialog('Tournament completed', 'Results are published to parents.'); }} />}
        </div>
    );
}

function Progress({ label, value, pct, sub, color }: { label: string; value: string; pct: number | null; sub: string; color: string }) {
    return (
        <div className="rounded-xl border border-slate-200 p-3">
            <div className="text-[11px] font-bold uppercase text-slate-400">{label}</div>
            <div className="mt-0.5 text-base font-extrabold text-slate-900">{value}</div>
            {pct !== null && <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} /></div>}
            <div className="mt-1 text-[11px] text-slate-500">{sub}</div>
        </div>
    );
}

function Overview({ t, matches, onTab }: { t: TournamentDetail; matches: Match[]; onTab: (tab: TabId) => void }) {
    const next = matches.filter(m => m.status === 'scheduled').slice(0, 4);
    const details = [
        { label: 'Code', value: t.code, mono: true },
        { label: 'Type', value: t.tournamentType === 'team' ? 'Team' : 'Individual' },
        { label: 'Sport', value: t.discipline },
        { label: 'Age group / level', value: [t.ageGroup ?? 'Open', t.skillLevel].filter(Boolean).join(' · ') },
        { label: 'Registration', value: `${t.registrationStart ? `${dateLabel(t.registrationStart)} – ` : 'Until '}${dateLabel(t.registrationDeadline ?? t.startDate)}` },
        { label: 'Maximum', value: t.capacity ? `${t.capacity} ${t.tournamentType === 'team' ? 'teams' : 'participants'}` : 'No limit' },
    ];
    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
            <div className="cs-card p-5 lg:col-span-2 space-y-4">
                <div className="section-title">Tournament Details</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {details.map(item => (
                        <div key={item.label} className="rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5">
                            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">{item.label}</div>
                            <div className={`mt-1 text-sm font-semibold text-slate-900 ${item.mono ? 'font-mono' : ''}`}>{item.value}</div>
                        </div>
                    ))}
                </div>
                {t.description && (
                    <div className="pt-2 border-t border-slate-100">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">Description and rules</div>
                        <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">{t.description}</p>
                    </div>
                )}
            </div>
            <div className="cs-card p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                    <div className="section-title" style={{ marginBottom: 0 }}>Next matches</div>
                    <button type="button" onClick={() => onTab('matches')} className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer">
                        View all
                    </button>
                </div>
                {next.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center text-xs text-slate-500">
                        No upcoming matches scheduled.
                    </div>
                ) : (
                    <div className="space-y-2">
                        {next.map(m => (
                            <div key={m.matchId} className="rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 text-sm">
                                <div className="font-semibold text-slate-900">{m.title}</div>
                                <div className="mt-0.5 text-xs text-slate-500">
                                    {dateLabel(m.matchDate)} · {time12(m.startTime)}{m.facilityName || m.venue ? ` · ${m.facilityName ?? m.venue}` : ''}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

function Schedule({ matches, t }: { matches: Match[]; t: TournamentDetail }) {
    const live = matches.filter(m => m.status !== 'cancelled');
    const days = [...new Set(live.map(m => m.matchDate))].sort();
    const today = localDate();
    if (!live.length) return <Empty title="No schedule yet" text="Matches you add appear here day by day." />;
    return (
        <div className="space-y-3">
            {days.map(d => (
                <div key={d} className="cs-card p-4">
                    <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">{dateLabel(d)}{d === today && <Pill tone="amber">Today</Pill>}</div>
                    <div className="mt-2 divide-y divide-slate-100">
                        {live.filter(m => m.matchDate === d).map(m => (
                            <div key={m.matchId} className="py-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                                <span className="w-32 shrink-0 font-semibold text-slate-700 inline-flex items-center gap-1"><Clock size={13} />{time12(m.startTime)}–{time12(m.endTime)}</span>
                                <span className="flex-1 min-w-[180px]"><b>{m.title}</b> <span className="text-xs text-slate-500">{matchTypeLabel(m.matchType)}</span>
                                    {t.tournamentType === 'team' && <span className="block text-xs text-slate-600">{m.teamAName ?? 'TBD'} vs {m.teamBName ?? 'TBD'}</span>}</span>
                                <span className="text-xs text-slate-600 inline-flex items-center gap-1"><MapPin size={12} />{m.facilityName ?? m.venue ?? '—'}</span>
                                <Pill tone={m.status === 'completed' ? 'green' : 'blue'}>{m.status === 'completed' ? 'Played' : 'Scheduled'}</Pill>
                            </div>
                        ))}
                    </div>
                </div>
            ))}
        </div>
    );
}

function StandingsTable({ rows, team }: { rows: Standing[]; team: boolean }) {
    if (!rows.length) return <p className="text-sm text-slate-500">Standings appear once results are confirmed.</p>;
    return (
        <table className="cs-table w-full text-sm">
            <thead><tr><th className="text-left">#</th><th className="text-left">{team ? 'Team' : 'Player'}</th><th><div className="text-center">P</div></th><th><div className="text-center">W</div></th><th><div className="text-center">D</div></th><th><div className="text-center">L</div></th>{team && <th><div className="text-center">For</div></th>}{team && <th><div className="text-center">Against</div></th>}<th><div className="text-center">Pts</div></th></tr></thead>
            <tbody>{rows.map((r, i) => (
                <tr key={r.id}><td>{i + 1}</td><td className="font-semibold">{r.name}</td><td className="text-center">{r.played}</td><td className="text-center">{r.won}</td><td className="text-center">{r.drawn}</td><td className="text-center">{r.lost}</td>
                    {team && <td className="text-center">{r.scored}</td>}{team && <td className="text-center">{r.conceded}</td>}<td className="text-center font-extrabold">{r.points}</td></tr>
            ))}</tbody>
        </table>
    );
}

function Results({ t, matches }: { t: TournamentDetail; matches: Match[] }) {
    const { data } = useApi<Report>(`/tournaments/report?tournamentId=${t.tournamentId}`);
    const done = matches.filter(m => m.status === 'completed');
    const upcoming = matches.filter(m => m.status === 'scheduled');
    const side = (m: Match, s: 'a' | 'b' | 'draw' | null) => s === 'draw' ? 'Draw' : !s ? '—' : t.tournamentType === 'team' ? ((s === 'a' ? m.teamAName : m.teamBName) ?? s.toUpperCase()) : `Side ${s.toUpperCase()}`;
    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="cs-card p-5 space-y-3">
                <div className="section-title">Standings</div>
                {!data ? <Loading /> : <StandingsTable rows={data.standings} team={t.tournamentType === 'team'} />}
            </div>
            <div className="space-y-4">
                <div className="cs-card p-5 space-y-2">
                    <div className="section-title">Completed matches ({done.length})</div>
                    {done.length === 0 ? <p className="text-sm text-slate-500">No results yet.</p> : done.map(m => (
                        <div key={m.matchId} className="flex items-center justify-between gap-2 border-b border-slate-100 py-1.5 text-sm last:border-0">
                            <div><b>{m.title}</b><div className="text-xs text-slate-500">{dateLabel(m.matchDate)} · {m.scoreA ?? '–'} : {m.scoreB ?? '–'} · Winner {m.winnerStudentName ?? side(m, m.winnerSide)}</div></div>
                            <Pill tone={m.resultStatus === 'draft' ? 'amber' : 'green'}>{m.resultStatus === 'draft' ? 'To confirm' : 'Confirmed'}</Pill>
                        </div>
                    ))}
                </div>
                <div className="cs-card p-5 space-y-2">
                    <div className="section-title">Upcoming matches ({upcoming.length})</div>
                    {upcoming.length === 0 ? <p className="text-sm text-slate-500">None.</p> : upcoming.map(m => <div key={m.matchId} className="text-sm"><b>{m.title}</b> <span className="text-xs text-slate-500">{dateLabel(m.matchDate)} · {time12(m.startTime)}</span></div>)}
                </div>
            </div>
        </div>
    );
}

function Expenses({ t, onChanged }: { t: TournamentDetail; onChanged: () => void }) {
    const canRead = useCan('expenses.read');
    const canWrite = useCan('expenses.write');
    const money = useMoney();
    const { data, error, reload } = useApi<Array<{ expenseId: string; category: string; title: string; amount: number; expenseDate: string; paymentMethod: string; vendor: string | null; isVoid: boolean }>>(canRead ? `/tournaments/expenses?tournamentId=${t.tournamentId}` : null);
    const [adding, setAdding] = useState(false);
    if (!canRead) return <Empty title="Expenses are for Finance and admins" text="Your role cannot see the academy's spending." />;
    const total = (data ?? []).filter(e => !e.isVoid).reduce((s, e) => s + e.amount, 0);
    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
                <div className="text-sm"><span className="text-slate-500">Total spent:</span> <b>{money(total)}</b></div>
                {canWrite && <button type="button" className="btn-primary text-xs inline-flex items-center gap-1" onClick={() => setAdding(true)}><Plus size={13} /> Add expense</button>}
            </div>
            {error && !data ? <LoadError error={error} /> : !data ? <Loading /> : data.length === 0 ? <Empty title="No expenses yet" text="Referees, travel, trophies, ground hire… They also appear on the Expenses page." /> : (
                <div className="cs-card overflow-x-auto">
                    <table className="cs-table w-full text-sm">
                        <thead><tr><th className="text-left">Date</th><th className="text-left">Description</th><th className="text-left">Category</th><th className="text-left">Paid to</th><th className="text-left">Method</th><th><div className="text-right">Amount</div></th></tr></thead>
                        <tbody>{data.map(e => (
                            <tr key={e.expenseId} style={e.isVoid ? { opacity: 0.5 } : undefined}><td>{dateLabel(e.expenseDate)}</td><td className="font-semibold">{e.title}{e.isVoid && ' (void)'}</td><td>{e.category}</td><td>{e.vendor ?? '—'}</td><td>{e.paymentMethod}</td><td className="text-right font-bold">{money(e.amount)}</td></tr>
                        ))}</tbody>
                    </table>
                </div>
            )}
            {adding && <ExpenseForm t={t} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); onChanged(); void successDialog('Expense added'); }} />}
        </div>
    );
}

const EXPENSE_CATEGORIES = ['Events', 'Travel', 'Equipment', 'Supplies', 'Maintenance', 'Marketing', 'Taxes & Fees', 'Other'];
function ExpenseForm({ t, onClose, onSaved }: { t: TournamentDetail; onClose: () => void; onSaved: () => void }) {
    const action = useSubmit();
    const [f, setF] = useState({ category: 'Events', title: '', amount: '', expenseDate: localDate(), paymentMethod: 'Cash', vendor: '' });
    const set = (k: keyof typeof f, v: string) => setF(p => ({ ...p, [k]: v }));
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (f.category.trim().length < 2) { action.setError('Enter the category (at least 2 characters).'); return; }
        if (await action.run('/tournaments/expenses', 'POST', { tournamentId: t.tournamentId, ...f, category: f.category.trim(), amount: Number(f.amount), vendor: f.vendor.trim() || null, title: f.title.trim() })) onSaved();
    };
    return (
        <Modal title="Add tournament expense" onClose={onClose} maxWidth="560px">
            <form onSubmit={submit} className="grid grid-cols-2 gap-3">
                <div className="col-span-2"><FormError error={action.error} /></div>
                <div className="col-span-2"><Field label="Description" required><input className="cs-input" maxLength={160} value={f.title} onChange={e => set('title', e.target.value)} placeholder="e.g. Referee fees" /></Field></div>
                <Field label="Category" required><SelectWithOther label="Category" options={EXPENSE_CATEGORIES} value={f.category} onChange={v => set('category', v)} placeholder="Type the category, e.g. Trophies" /></Field>
                <Field label="Amount" required><input type="number" min={0.01} step="0.01" className="cs-input" value={f.amount} onChange={e => set('amount', e.target.value)} /></Field>
                <Field label="Date" required><input type="date" className="cs-input" max={localDate()} value={f.expenseDate} onChange={e => set('expenseDate', e.target.value)} /></Field>
                <Field label="Payment method"><select className="cs-input" value={f.paymentMethod} onChange={e => set('paymentMethod', e.target.value)}>{['Cash', 'Bank Transfer', 'UPI', 'Card', 'Cheque', 'Other'].map(m => <option key={m}>{m}</option>)}</select></Field>
                <div className="col-span-2"><Field label="Paid to"><input className="cs-input" maxLength={120} value={f.vendor} onChange={e => set('vendor', e.target.value)} /></Field></div>
                <div className="col-span-2"><ModalActions busy={action.busy} onCancel={onClose} submitLabel="Add expense" /></div>
            </form>
        </Modal>
    );
}

function Reports({ t, matches }: { t: TournamentDetail; matches: Match[] }) {
    const money = useMoney();
    const { data, error } = useApi<Report>(`/tournaments/report?tournamentId=${t.tournamentId}`);
    if (error && !data) return <LoadError error={error} />;
    if (!data) return <Loading />;
    const exportCsv = () => {
        const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const lines = [['Match', 'Type', 'Date', 'Start', 'End', 'Venue', 'Team A / Side A', 'Team B / Side B', 'Score A', 'Score B', 'Winner', 'Status'].map(esc).join(',')];
        for (const m of matches) lines.push([m.title, matchTypeLabel(m.matchType), m.matchDate, m.startTime, m.endTime, m.facilityName ?? m.venue, m.teamAName, m.teamBName, m.scoreA, m.scoreB, m.winnerStudentName ?? m.winnerSide, m.status === 'completed' ? (m.resultStatus === 'draft' ? 'Result to confirm' : 'Completed') : m.status].map(esc).join(','));
        lines.push('', ['Standings', 'P', 'W', 'D', 'L', 'Pts'].map(esc).join(','));
        for (const s of data.standings) lines.push([s.name, s.played, s.won, s.drawn, s.lost, s.points].map(esc).join(','));
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
        a.download = `${t.code ?? 'tournament'}-report.csv`;
        a.click();
        URL.revokeObjectURL(a.href);
    };
    const card = (icon: React.ReactNode, label: string, value: string, sub: string) => (
        <div className="cs-card p-4"><div className="flex items-center gap-2 text-xs font-bold uppercase text-slate-400">{icon}{label}</div><div className="mt-1 text-lg font-extrabold">{value}</div><div className="text-xs text-slate-500">{sub}</div></div>
    );
    return (
        <div className="space-y-4">
            <div className="flex justify-end"><button type="button" className="btn-secondary text-xs inline-flex items-center gap-1" onClick={exportCsv}><Download size={13} /> Export CSV</button></div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {card(<Users size={13} />, 'Entries', String(data.entries.approved), `${data.entries.pending} pending · ${data.entries.rejected} rejected · ${data.entries.cancelled} cancelled`)}
                {card(<Swords size={13} />, 'Matches', `${data.matches.confirmed} / ${data.matches.total - data.matches.cancelled}`, `${data.matches.scheduled} to play · ${data.matches.awaiting} to confirm`)}
                {card(<Wallet size={13} />, 'Fees collected', money(data.fees.collected), `${money(data.fees.outstanding)} still due · ${data.fees.paidEntries} paid`)}
                {data.net !== null ? card(<Trophy size={13} />, 'Net (fees − expenses)', money(data.net), `${money(data.expensesTotal ?? 0)} spent`) : card(<Trophy size={13} />, 'Standings', String(data.standings.length), 'teams / players ranked')}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="cs-card p-5 space-y-3"><div className="section-title">Standings</div><StandingsTable rows={data.standings} team={t.tournamentType === 'team'} /></div>
                {data.expenses && (
                    <div className="cs-card p-5 space-y-2">
                        <div className="section-title">Expenses by category</div>
                        {data.expenses.length === 0 ? <p className="text-sm text-slate-500">No expenses recorded.</p> : data.expenses.map(e => (
                            <div key={e.category} className="flex justify-between text-sm border-b border-slate-100 py-1 last:border-0"><span>{e.category} <span className="text-xs text-slate-500">({e.count})</span></span><b>{money(e.total)}</b></div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

function CompleteForm({ t, onClose, onDone }: { t: TournamentDetail; onClose: () => void; onDone: () => void }) {
    const action = useSubmit();
    const { data } = useApi<Report>(`/tournaments/report?tournamentId=${t.tournamentId}`);
    const [winner, setWinner] = useState('');
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!(await confirmDialog(`Complete "${t.title}"?`, 'A completed tournament can no longer be changed; results are published to parents.', 'Complete'))) return;
        if (await action.run('/tournaments', 'PUT', { tournamentId: t.tournamentId, action: 'complete', winner: winner.trim() || null })) onDone();
    };
    return (
        <Modal title="Complete tournament" onClose={onClose} maxWidth="520px">
            <form onSubmit={submit} className="space-y-3">
                <FormError error={action.error} />
                <p className="text-xs text-slate-500">Every match needs a confirmed result (or must be cancelled) first.</p>
                <Field label="Winner" hint="The champion team or player (optional).">
                    <input className="cs-input" list="tournament-winners" maxLength={120} value={winner} onChange={e => setWinner(e.target.value)} placeholder={data?.standings[0]?.name ?? ''} />
                    <datalist id="tournament-winners">{(data?.standings ?? []).map(s => <option key={s.id} value={s.name} />)}</datalist>
                </Field>
                <ModalActions busy={action.busy} onCancel={onClose} submitLabel="Complete tournament" />
            </form>
        </Modal>
    );
}
