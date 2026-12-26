'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, Search, Eye, Pencil, Ban, Trash2, Trophy, CalendarDays, Users, Clock } from 'lucide-react';
import Pagination from '@/components/Pagination';
import { api, useApi } from '@/lib/api';
import { useWorkspace } from '@/lib/workspace';
import { confirmDialog, errorDialog, successDialog } from '@/lib/dialogs';
import { useAcademyCategory } from '../../CategoryContext';
import { Empty, LoadError, Loading, Pill, Tabs } from '../shared';
import TournamentForm from './TournamentForm';
import TournamentWizard from './TournamentWizard';
import ActionMenu, { type ActionItem } from './ActionMenu';
import CancelTournamentModal from './CancelTournamentModal';
import { STATUS_META, dateLabel, useTournamentManager, type DisplayStatus, type Tournament } from './types';

type StatusFilter = 'all' | DisplayStatus;
interface ListResponse { total: number; page: number; pageSize: number; counts: Record<string, number>; sports: string[]; items: Tournament[] }
const PAGE_SIZE = 10;
export const detailsHref = (id: string, tab?: string) => `/dashboard/tournaments/details?id=${id}${tab ? `&tab=${tab}` : ''}`;

/** Tournament Management: every tournament with its figures, search, filters and the actions allowed for the user. */
export default function TournamentList() {
    const router = useRouter();
    const { config } = useAcademyCategory();
    const { workspace } = useWorkspace();
    const canManage = useTournamentManager();
    const [status, setStatus] = useState<StatusFilter>('all');
    const [search, setSearch] = useState('');
    const [branch, setBranch] = useState('all');
    const [sport, setSport] = useState('');
    const [page, setPage] = useState(1);
    const [form, setForm] = useState<Tournament | 'new' | null>(null);
    const qs = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE), status, ...(search.trim() ? { search: search.trim() } : {}), ...(branch !== 'all' ? { branchId: branch } : {}), ...(sport ? { sport } : {}) });
    const { data, error, reload } = useApi<ListResponse>(`/tournaments?${qs.toString()}`);
    const branches = workspace?.branches ?? [];

    const [cancelling, setCancelling] = useState<Tournament | null>(null);
    const cancel = (t: Tournament) => setCancelling(t);
    const remove = async (t: Tournament) => {
        const hasData = t.matches + t.entries + t.teams > 0;
        const ok = await confirmDialog(`Delete "${t.title}"?`, hasData
            ? `It has ${t.matches} match(es), ${t.entries} entr${t.entries === 1 ? 'y' : 'ies'} and ${t.teams} team(s). They are deleted with it, unpaid entry invoices are voided and facility bookings released. Paid tournaments must be cancelled instead.`
            : 'This tournament and anything left on it (cancelled matches; its expenses stay on the Expenses page) will be removed permanently.', 'Delete', { icon: 'warning', cancelText: 'Keep it' });
        if (!ok) return;
        try {
            // The user confirmed above, with what is deleted; the server still refuses paid or completed tournaments (QA BUG-T-08)
            await api(`/tournaments?tournamentId=${t.tournamentId}&confirm=true`, { method: 'DELETE' });
            reload();
            void successDialog('Tournament deleted');
        } catch (err) { void errorDialog((err as Error).message, 'Not deleted'); }
    };

    const counts = data?.counts ?? {};
    const stat = (label: string, value: number, icon: React.ReactNode, color: string) => (
        <div className="cs-card px-4 py-3.5 flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl flex items-center justify-center" style={{ background: `${color}18`, color }}>{icon}</div>
            <div><div className="text-xl font-extrabold text-slate-900 leading-tight">{value}</div><div className="text-xs text-slate-500">{label}</div></div>
        </div>
    );

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {stat('All tournaments', counts.all ?? 0, <Trophy size={18} />, config.accentColor)}
                {stat('Registration open', counts.registration_open ?? 0, <Users size={18} />, '#059669')}
                {stat('Upcoming', counts.upcoming ?? 0, <CalendarDays size={18} />, '#2563EB')}
                {stat('Ongoing', counts.ongoing ?? 0, <Clock size={18} />, '#D97706')}
            </div>

            <div className="cs-card overflow-hidden">
                <div className="px-4 py-3 flex flex-wrap items-center gap-3 border-b border-slate-100">
                    <div className="relative flex-1 min-w-[240px]">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input className="cs-input pl-8 text-sm w-full" placeholder="Search name, code, venue or sport…" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
                    </div>
                    {branches.length > 1 && (
                        <select className="cs-input text-sm" style={{ width: 'auto' }} value={branch} onChange={e => { setBranch(e.target.value); setPage(1); }} aria-label="Branch">
                            <option value="all">All branches</option>
                            {branches.map(b => <option key={b.branchId} value={b.branchId}>{b.name}</option>)}
                        </select>
                    )}
                    {(data?.sports.length ?? 0) > 1 && (
                        <select className="cs-input text-sm" style={{ width: 'auto' }} value={sport} onChange={e => { setSport(e.target.value); setPage(1); }} aria-label="Sport">
                            <option value="">All sports</option>
                            {data!.sports.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                    )}
                    {canManage && (
                        <button type="button" className="btn-primary text-sm inline-flex items-center gap-1.5" style={{ backgroundColor: config.accentColor, borderColor: config.accentColor }} onClick={() => setForm('new')}>
                            <Plus size={15} /> Create Tournament
                        </button>
                    )}
                </div>
                <div className="px-4 py-2.5 border-b border-slate-100">
                    <Tabs<StatusFilter> value={status} onChange={s => { setStatus(s); setPage(1); }} options={[
                        { id: 'all', label: 'All', count: counts.all ?? 0 },
                        ...(Object.keys(STATUS_META) as DisplayStatus[]).map(s => ({ id: s, label: STATUS_META[s].label, count: counts[s] ?? 0 })),
                    ]} />
                </div>

                {error && !data ? <div className="p-4"><LoadError error={`Could not load tournaments: ${error}`} /></div> : !data ? <Loading /> : data.items.length === 0 ? (
                    <div className="p-4"><Empty title={counts.all ? 'No tournaments match these filters' : 'No tournaments yet'} text={counts.all ? 'Change the search or filters.' : 'Create a tournament, then add its matches and register students.'} /></div>
                ) : (
                    <>
                        <div className="overflow-x-auto">
                            <table className="cs-table w-full text-sm">
                                <thead>
                                    <tr>
                                        <th className="text-left">Tournament</th><th className="text-left">Sport</th><th className="text-left">Venue</th><th className="text-left">Dates</th>
                                        <th><div className="text-center">Matches</div></th><th><div className="text-center">Registered</div></th><th><div className="text-center">Status</div></th>
                                        <th><div className="text-center">Actions</div></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.items.map(t => {
                                        const closed = t.status !== 'scheduled';
                                        const editable = canManage && t.canEdit;
                                        const menu: ActionItem[] = [
                                            ...(editable && !closed ? [{ label: 'Edit tournament', icon: <Pencil size={15} className="text-blue-600" />, onClick: () => setForm(t) }] : []),
                                            { label: 'Matches & schedule', icon: <CalendarDays size={15} className="text-indigo-600" />, onClick: () => router.push(detailsHref(t.tournamentId, 'matches')) },
                                            { label: t.tournamentType === 'team' ? 'Teams & players' : 'Participants', icon: <Users size={15} className="text-emerald-600" />, onClick: () => router.push(detailsHref(t.tournamentId, t.tournamentType === 'team' ? 'teams' : 'entries')) },
                                            ...(editable && !closed ? [{ label: 'Cancel tournament', icon: <Ban size={15} className="text-amber-600" />, onClick: () => cancel(t) }] : []),
                                            ...(editable && t.status !== 'completed' ? [{ label: 'Delete tournament', icon: <Trash2 size={15} />, onClick: () => remove(t), tone: 'danger' as const }] : []),
                                        ];
                                        return (
                                            <tr key={t.tournamentId} data-focus-id={t.tournamentId} className="align-middle">
                                                <td className="min-w-[160px]">
                                                    <Link href={detailsHref(t.tournamentId)} className="font-bold text-slate-900 hover:underline">{t.title}</Link>
                                                    <div className="text-[11px] text-slate-500 font-mono">{t.code ?? '—'} · {t.tournamentType === 'team' ? 'Team' : 'Individual'}</div>
                                                </td>
                                                <td>{t.discipline ?? '—'}</td>
                                                <td className="max-w-[180px]">
                                                    <div className="truncate" title={t.venue ?? undefined}>{t.venue ?? '—'}</div>
                                                    <div className="text-[11px] text-slate-500">{t.branchName ?? 'All branches'}</div>
                                                </td>
                                                <td className="min-w-[150px]">
                                                    <div className="whitespace-nowrap">{dateLabel(t.startDate)}</div>
                                                    {t.endDate !== t.startDate && <div className="whitespace-nowrap text-slate-500">to {dateLabel(t.endDate)}</div>}
                                                    <div className="text-[11px] text-slate-500">Registration closes {dateLabel(t.registrationDeadline ?? t.startDate)}</div>
                                                </td>
                                                <td className="text-center font-semibold">{t.matches}</td>
                                                <td className="text-center whitespace-nowrap">
                                                    <span className="font-semibold">{t.placesTaken}</span>{t.capacity ? <span className="text-slate-500"> / {t.capacity}</span> : null}
                                                    <div className="text-[11px] text-slate-500">{t.tournamentType === 'team' ? `${t.teams} teams · ${t.entries} players` : 'participants'}{t.pending ? ` · ${t.pending} pending` : ''}</div>
                                                </td>
                                                <td className="text-center"><Pill tone={STATUS_META[t.displayStatus].tone}>{STATUS_META[t.displayStatus].label}</Pill></td>
                                                <td className="whitespace-nowrap">
                                                    <div className="flex items-center justify-center gap-1.5">
                                                        <button type="button" onClick={() => router.push(detailsHref(t.tournamentId))} aria-label={`View ${t.title}`}
                                                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50">
                                                            <Eye size={14} /> View
                                                        </button>
                                                        <ActionMenu label={`Actions for ${t.title}`} items={menu} />
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        <Pagination currentPage={page} totalItems={data.total} pageSize={PAGE_SIZE} onPageChange={setPage} recordLabel="tournaments" />
                    </>
                )}
            </div>

            {cancelling && (
                <CancelTournamentModal t={cancelling} onClose={() => setCancelling(null)}
                    onCancelled={refunds => { setCancelling(null); reload(); void successDialog('Tournament cancelled', refunds ? `${refunds} paid entry fee(s) need a refund decision.` : 'Its matches were cancelled and unpaid entry invoices voided.'); }} />
            )}
            {form === 'new' && (
                <TournamentWizard onClose={() => setForm(null)}
                    onDone={id => { setForm(null); reload(); void successDialog('Tournament created'); router.push(detailsHref(id)); }} />
            )}
            {form && form !== 'new' && (
                <TournamentForm tournament={form} onClose={() => setForm(null)}
                    onSaved={() => { setForm(null); reload(); void successDialog('Tournament saved'); }} />
            )}
        </div>
    );
}

const ICON_TONES = {
    primary: { color: 'var(--cs-primary)', hover: 'hover:bg-indigo-50 hover:border-indigo-200' },
    slate: { color: '#475569', hover: 'hover:bg-slate-100 hover:border-slate-300' },
    blue: { color: '#2563EB', hover: 'hover:bg-blue-50 hover:border-blue-200' },
    amber: { color: '#D97706', hover: 'hover:bg-amber-50 hover:border-amber-200' },
    red: { color: '#DC2626', hover: 'hover:bg-red-50 hover:border-red-200' },
} as const;

/** Small square icon button used in tournament tables and cards; the title is its tooltip and accessible name. */
export function IconBtn({ title, onClick, children, tone = 'primary' }: { title: string; onClick: () => void; children: React.ReactNode; tone?: keyof typeof ICON_TONES }) {
    const t = ICON_TONES[tone];
    return (
        <button type="button" title={title} aria-label={title} onClick={onClick}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white transition-colors ${t.hover}`} style={{ color: t.color }}>
            {children}
        </button>
    );
}
