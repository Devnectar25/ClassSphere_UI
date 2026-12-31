'use client';

import { useEffect, useState } from 'react';
import { UserPlus, Check, X, Ban, Search } from 'lucide-react';
import Modal from '@/components/Modal';
import Pagination from '@/components/Pagination';
import { api, useApi } from '@/lib/api';
import { useWorkspace } from '@/lib/workspace';
import { confirmDialog, errorDialog, promptDialog, successDialog } from '@/lib/dialogs';
import { Empty, Field, FormError, LoadError, Loading, ModalActions, Pill, useCan, useMoney, useOpenBatches, useSubmit } from '../shared';
import { IconBtn } from './TournamentList';
import { SegmentedFilter, Toolbar, ToolbarButton } from './Toolbar';
import { ENTRY_TONE, PAYMENT_LABEL, dateLabel, useTournamentManager, type Candidate, type Entry, type TournamentDetail } from './types';

interface TeamsResponse { teams: Array<{ teamId: string; name: string; discipline: string | null; branchName: string | null; coachName: string | null; rosterSize: number; players: Array<{ studentId: string; name: string; entryStatus: string }> }>; available: Array<{ teamId: string; name: string; branchName: string | null }> }

/** Entries: register existing students, approve / reject / cancel, payment status, team for team tournaments. */
export function EntriesTab({ t, onChanged }: { t: TournamentDetail; onChanged: () => void }) {
    // Front desk (students.write) registers; approving, rejecting, cancelling and team moves are for managers
    const canRegister = useCan('students.write') && t.canEdit;
    const canManage = useTournamentManager() && t.canEdit;
    const money = useMoney();
    const open = t.status === 'scheduled';
    const { data, error, reload } = useApi<Entry[]>(`/tournaments/entries?tournamentId=${t.tournamentId}`);
    const { data: teams } = useApi<TeamsResponse>(t.tournamentType === 'team' ? `/tournaments/teams?tournamentId=${t.tournamentId}` : null);
    const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected' | 'cancelled'>('all');
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [registering, setRegistering] = useState(false);
    const [currentPage, setCurrentPage] = useState(1);
    const PAGE_SIZE = 10;
    useEffect(() => { setCurrentPage(1); }, [filter]);
    const rows = (data ?? []).filter(e => filter === 'all' || e.entryStatus === filter);
    const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    const safePage = Math.min(currentPage, totalPages);
    const pagedRows = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
    const count = (s: string) => (data ?? []).filter(e => e.entryStatus === s).length;
    const done = () => { reload(); onChanged(); setSelected(new Set()); };

    const act = async (ids: string[], action: 'approve' | 'reject' | 'cancel' | 'assign_team', teamId?: string) => {
        let note: string | null = null;
        if (action === 'reject') { note = await promptDialog('Reason for rejecting', 'Shown to the parents (optional)', 'Reject'); if (note === null) return; }
        if (action === 'cancel' && !(await confirmDialog(`Cancel ${ids.length} entr${ids.length === 1 ? 'y' : 'ies'}?`, 'Unpaid entry invoices are voided and the players are taken off upcoming matches.', 'Cancel entries', { icon: 'warning', cancelText: 'Keep them' }))) return;
        try {
            const res = await api<{ paidEntriesNeedingRefund: number }>('/tournaments/entries', { method: 'PUT', body: JSON.stringify({ tournamentId: t.tournamentId, studentIds: ids, action, note: note || undefined, teamId }) });
            done();
            void successDialog(action === 'approve' ? 'Entries approved' : action === 'reject' ? 'Entries rejected' : action === 'cancel' ? 'Entries cancelled' : 'Team updated',
                res?.paidEntriesNeedingRefund ? `${res.paidEntriesNeedingRefund} paid entry fee(s) need a refund decision.` : undefined);
        } catch (err) { void errorDialog((err as Error).message, 'Not saved'); }
    };
    const sel = [...selected];
    const selRows = (data ?? []).filter(e => selected.has(e.studentId));

    return (
        <div className="space-y-3">
            <Toolbar action={canRegister && open ? (
                <ToolbarButton icon={<UserPlus size={15} />} onClick={() => setRegistering(true)} disabled={t.isDraft} title={t.isDraft ? 'Publish the tournament first' : undefined}>Register students</ToolbarButton>
            ) : undefined}>
                <SegmentedFilter label="Entry filter" value={filter} onChange={setFilter}
                    options={(['all', 'pending', 'approved', 'rejected', 'cancelled'] as const).map(s => ({
                        id: s, label: s === 'all' ? 'All' : s[0].toUpperCase() + s.slice(1), count: s === 'all' ? data?.length ?? 0 : count(s), highlight: s === 'pending',
                    }))} />
            </Toolbar>
            {canManage && open && sel.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/50 px-3 py-2 text-xs">
                    <span className="font-semibold">{sel.length} selected</span>
                    {selRows.every(r => r.entryStatus === 'pending') && <button type="button" className="btn-primary text-xs" onClick={() => act(sel, 'approve')}><Check size={12} className="inline mr-1" />Approve</button>}
                    {selRows.every(r => r.entryStatus === 'pending') && <button type="button" className="btn-secondary text-xs" onClick={() => act(sel, 'reject')}><X size={12} className="inline mr-1" />Reject</button>}
                    {selRows.every(r => r.entryStatus === 'pending' || r.entryStatus === 'approved') && <button type="button" className="btn-secondary text-xs" onClick={() => act(sel, 'cancel')}><Ban size={12} className="inline mr-1" />Cancel</button>}
                    {t.tournamentType === 'team' && selRows.every(r => r.entryStatus !== 'rejected' && r.entryStatus !== 'cancelled') && (
                        <select className="cs-input text-xs" style={{ width: 'auto' }} defaultValue="" onChange={e => e.target.value && act(sel, 'assign_team', e.target.value)} aria-label="Move to team">
                            <option value="">Move to team…</option>
                            {(teams?.teams ?? []).map(tm => <option key={tm.teamId} value={tm.teamId}>{tm.name}</option>)}
                        </select>
                    )}
                </div>
            )}
            {error && !data ? <LoadError error={error} /> : !data ? <Loading /> : rows.length === 0 ? (
                <Empty title="No entries" text={t.isDraft ? 'Publish the tournament to start registering students.' : 'Register existing students to enter them for this tournament.'} />
            ) : (
                <div className="cs-card overflow-x-auto">
                    <table className="cs-table w-full text-sm">
                        <thead>
                            <tr>
                                {canManage && open && <th className="w-8"><input type="checkbox" aria-label="Select all" checked={rows.length > 0 && rows.every(r => selected.has(r.studentId))} onChange={e => setSelected(e.target.checked ? new Set(rows.map(r => r.studentId)) : new Set())} /></th>}
                                <th className="text-left">Entry ID</th><th className="text-left">Student</th><th className="text-left">Student ID</th><th className="text-left">Branch</th><th className="text-left">Sport</th>
                                {t.tournamentType === 'team' && <th className="text-left">Team</th>}
                                <th className="text-left">Registered</th><th><div className="text-center">Payment</div></th><th><div className="text-center">Status</div></th>
                                {canManage && open && <th><div className="text-right">Actions</div></th>}
                            </tr>
                        </thead>
                        <tbody>
                            {pagedRows.map(e => {
                                const pay = PAYMENT_LABEL[e.payment.status] ?? PAYMENT_LABEL.pending;
                                return (
                                    <tr key={e.studentId} data-focus-id={e.studentId}>
                                        {canManage && open && <td><input type="checkbox" aria-label={`Select ${e.name}`} checked={selected.has(e.studentId)} onChange={() => setSelected(s => { const n = new Set(s); if (n.has(e.studentId)) n.delete(e.studentId); else n.add(e.studentId); return n; })} /></td>}
                                        <td className="font-mono text-xs">{e.entryId ?? '—'}</td>
                                        <td className="font-semibold">{e.name}{e.reviewNote && <div className="text-[11px] font-normal text-slate-500">{e.reviewNote}</div>}</td>
                                        <td className="font-mono text-xs">{e.enrollmentNumber}</td>
                                        <td>{e.branchName ?? '—'}</td>
                                        <td>{e.sport ?? '—'}</td>
                                        {t.tournamentType === 'team' && <td>{e.teamName ?? <span className="text-slate-400">No team</span>}</td>}
                                        <td className="whitespace-nowrap">{dateLabel(e.registeredAt)}</td>
                                        <td className="text-center" title={e.payment.total ? `${money(e.payment.paid ?? 0)} of ${money(e.payment.total)}${e.payment.invoiceNumber ? ` · ${e.payment.invoiceNumber}` : ''}` : undefined}><Pill tone={pay.tone}>{pay.label}</Pill></td>
                                        <td className="text-center"><Pill tone={ENTRY_TONE[e.entryStatus]}>{e.entryStatus}</Pill></td>
                                        {canManage && open && (
                                            <td className="text-right whitespace-nowrap">
                                                <div className="inline-flex gap-1.5">
                                                    {e.entryStatus === 'pending' && <IconBtn title="Approve" onClick={() => act([e.studentId], 'approve')}><Check size={13} /></IconBtn>}
                                                    {e.entryStatus === 'pending' && <IconBtn title="Reject" tone="amber" onClick={() => act([e.studentId], 'reject')}><X size={13} /></IconBtn>}
                                                    {(e.entryStatus === 'pending' || e.entryStatus === 'approved') && <IconBtn title="Cancel entry" tone="red" onClick={() => act([e.studentId], 'cancel')}><Ban size={13} /></IconBtn>}
                                                </div>
                                            </td>
                                        )}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                    <Pagination
                        currentPage={safePage}
                        totalItems={rows.length}
                        pageSize={PAGE_SIZE}
                        onPageChange={setCurrentPage}
                        recordLabel="entries"
                    />
                </div>
            )}
            {registering && <RegisterForm t={t} canApprove={canManage} teams={teams?.teams ?? []} onClose={() => setRegistering(false)} onSaved={msg => { setRegistering(false); done(); void successDialog('Students registered', msg); }} />}
        </div>
    );
}

function RegisterForm({ t, teams, canApprove, onClose, onSaved }: { t: TournamentDetail; teams: TeamsResponse['teams']; canApprove: boolean; onClose: () => void; onSaved: (message?: string) => void }) {
    const action = useSubmit();
    const { workspace } = useWorkspace();
    const [search, setSearch] = useState('');
    const [branchId, setBranchId] = useState('');
    const [batchId, setBatchId] = useState('');
    const [teamId, setTeamId] = useState(teams[0]?.teamId ?? '');
    const [approve, setApprove] = useState(canApprove);
    const [eligibleOnly, setEligibleOnly] = useState(true);
    // Sport, skill level and age filters (QA BUG-T-14)
    const [sport, setSport] = useState('');
    const [level, setLevel] = useState('');
    const [maxAge, setMaxAge] = useState('');
    const [picked, setPicked] = useState<Set<string>>(new Set());
    const batches = useOpenBatches(t.branchId ?? (branchId || null));
    const qs = new URLSearchParams({ tournamentId: t.tournamentId, candidates: '1', ...(search.trim() ? { search: search.trim() } : {}), ...(branchId ? { branchId } : {}), ...(batchId ? { batchId } : {}) });
    const { data } = useApi<Candidate[]>(`/tournaments/entries?${qs.toString()}`);
    const split = (s: string | null) => (s ?? '').split(',').map(x => x.trim()).filter(Boolean);
    const sportOptions = [...new Set((data ?? []).flatMap(c => split(c.sports)))].sort();
    const levelOptions = [...new Set((data ?? []).flatMap(c => split(c.levels)))].sort();
    const list = (data ?? []).filter(c => !(c.entryStatus === 'pending' || c.entryStatus === 'approved')).filter(c => !eligibleOnly || c.eligible)
        .filter(c => !sport || split(c.sports).includes(sport))
        .filter(c => !level || split(c.levels).includes(level))
        .filter(c => !maxAge || (c.ageAtStart !== null && c.ageAtStart < Number(maxAge)));
    const left = t.capacity && t.tournamentType !== 'team' ? Math.max(0, t.capacity - t.placesTaken) : null;
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (picked.size === 0) { action.setError('Choose at least one student.'); return; }
        if (t.tournamentType === 'team' && !teamId) { action.setError('Add a team in the Teams tab first, then choose it here.'); return; }
        const res = await action.run('/tournaments/entries', 'POST', { tournamentId: t.tournamentId, studentIds: [...picked], approve, ...(t.tournamentType === 'team' ? { teamId } : {}) }) as { warnings?: Array<{ reason: string }> } | null;
        if (res) onSaved(res.warnings?.length ? `Note: ${res.warnings.map(w => w.reason).join(' ')}` : undefined);
    };
    return (
        <Modal title="Register students" onClose={onClose} maxWidth="720px">
            <form onSubmit={submit} className="space-y-3">
                <FormError error={action.error} />
                <p className="text-xs text-slate-500">Existing students only. Eligibility: {t.discipline ? `enrolled in ${t.discipline}` : 'any sport'}{t.ageGroup ? `, ${t.ageGroup}` : ''}{t.skillLevel ? ` (level ${t.skillLevel} recommended)` : ''}.{left !== null ? ` ${left} place(s) left.` : ''}</p>
                <div className="flex flex-wrap gap-2">
                    <div className="relative flex-1 min-w-[200px]"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="cs-input pl-8 text-sm" placeholder="Search name or student ID…" value={search} onChange={e => setSearch(e.target.value)} /></div>
                    {!t.branchId && (workspace?.branches?.length ?? 0) > 1 && (
                        <select className="cs-input text-sm" style={{ width: 'auto' }} value={branchId} onChange={e => { setBranchId(e.target.value); setBatchId(''); }} aria-label="Branch">
                            <option value="">All branches</option>{workspace!.branches.map(b => <option key={b.branchId} value={b.branchId}>{b.name}</option>)}
                        </select>
                    )}
                    <select className="cs-input text-sm" style={{ width: 'auto' }} value={batchId} onChange={e => setBatchId(e.target.value)} aria-label="Batch">
                        <option value="">All batches</option>{(batches ?? []).map(b => <option key={b.batchId} value={b.batchId}>{b.name}</option>)}
                    </select>
                    {sportOptions.length > 0 && (
                        <select className="cs-input text-sm" style={{ width: 'auto' }} value={sport} onChange={e => setSport(e.target.value)} aria-label="Sport">
                            <option value="">All sports</option>{sportOptions.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                    )}
                    {levelOptions.length > 0 && (
                        <select className="cs-input text-sm" style={{ width: 'auto' }} value={level} onChange={e => setLevel(e.target.value)} aria-label="Skill level">
                            <option value="">All levels</option>{levelOptions.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                    )}
                    <select className="cs-input text-sm" style={{ width: 'auto' }} value={maxAge} onChange={e => setMaxAge(e.target.value)} aria-label="Age group">
                        <option value="">Any age</option>{[8, 10, 12, 14, 16, 18, 21].map(a => <option key={a} value={a}>Under {a}</option>)}
                    </select>
                    <label className="flex items-center gap-1.5 text-xs font-semibold"><input type="checkbox" checked={eligibleOnly} onChange={e => setEligibleOnly(e.target.checked)} /> Eligible only</label>
                </div>
                <div className="max-h-[320px] overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                    {!data ? <div className="p-4 text-sm text-slate-500">Loading students…</div> : list.length === 0 ? <div className="p-4 text-sm text-slate-500">No students match.</div> : list.map(c => (
                        <label key={c.studentId} className={`flex items-center gap-3 px-3 py-2 ${c.eligible ? 'cursor-pointer' : 'opacity-60'}`}>
                            <input type="checkbox" disabled={!c.eligible} checked={picked.has(c.studentId)} onChange={() => setPicked(s => { const n = new Set(s); if (n.has(c.studentId)) n.delete(c.studentId); else n.add(c.studentId); return n; })} />
                            <div className="flex-1 min-w-0">
                                <div className="text-sm font-semibold truncate">{c.name} <span className="font-mono text-[11px] text-slate-500">{c.enrollmentNumber}</span></div>
                                <div className="text-[11px] text-slate-500 truncate">{[c.branchName, c.batches, c.levels].filter(Boolean).join(' · ') || '—'}</div>
                            </div>
                            {!c.eligible && <Pill tone="red">{c.reason}</Pill>}
                            {c.entryStatus && <Pill tone="slate">was {c.entryStatus}</Pill>}
                        </label>
                    ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {t.tournamentType === 'team' && (
                        <Field label="Team" required>
                            <select className="cs-input" value={teamId} onChange={e => setTeamId(e.target.value)}>
                                {teams.length === 0 && <option value="">Add a team in the Teams tab first</option>}
                                {teams.map(tm => <option key={tm.teamId} value={tm.teamId}>{tm.name}</option>)}
                            </select>
                        </Field>
                    )}
                    {canApprove
                        ? <label className="flex items-center gap-2 text-sm font-semibold self-end pb-2"><input type="checkbox" checked={approve} onChange={e => setApprove(e.target.checked)} /> Approve now{t.entryFee > 0 ? ' (raises the entry fee invoice)' : ''}</label>
                        : <p className="text-xs text-slate-500 self-end pb-2">Registrations wait for a manager&apos;s approval.</p>}
                </div>
                <div className="text-xs font-semibold text-indigo-700">{picked.size} selected</div>
                <ModalActions busy={action.busy} onCancel={onClose} submitLabel={`Register ${picked.size || ''}`.trim()} />
            </form>
        </Modal>
    );
}
