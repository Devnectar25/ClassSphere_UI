'use client';

import { useState } from 'react';
import { Plus, Search, Pencil, Trash2 } from 'lucide-react';
import Modal from '@/components/Modal';
import SelectMenu from '@/components/SelectMenu';
import { useApi, formatDate } from '@/lib/api';
import { confirmDialog, successDialog } from '@/lib/dialogs';
import { useAcademyCategory } from '../CategoryContext';
import {
    Empty, Field, FormError, LoadError, Loading, ModalActions, Pill, PrimaryButton,
    BranchField, StudentPicker, check, firstError, localDate, useCan, useDefaultBranch, useMoney, useSubmit, type StaffOption,
} from './shared';

export type InventoryKind = 'equipment' | 'uniform' | 'costume' | 'instrument' | 'kit';
type Condition = 'new' | 'good' | 'fair' | 'damaged';
type Outcome = 'return' | 'damaged' | 'lost';
/** The holder is a student, or a staff member (then studentId and enrollmentNumber are null) */
interface Issue { issueId: string; studentId: string | null; staffUserId?: string | null; studentName: string; enrollmentNumber: string | null; quantity: number; issuedOn: string; dueOn: string | null; isOverdue: boolean }
interface ClosedIssue { issueId: string; studentName: string; quantity: number; issuedOn: string; returnedOn: string; status: 'returned' | 'damaged' | 'lost' }
interface Item {
    itemId: string; kind: InventoryKind; name: string; category: string | null; sizeSpec: string | null; totalQuantity: number;
    unitCost: number; condition: Condition; notes: string | null; issuedQuantity: number; availableQuantity: number; issues: Issue[];
    branchId?: string | null; canEdit?: boolean;
    /** Missing until database migration 038 */
    history?: ClosedIssue[]; lostQuantity?: number; damagedQuantity?: number;
}

const NOUN: Record<InventoryKind, string> = { equipment: 'Equipment', uniform: 'Uniform', costume: 'Costume', instrument: 'Instrument', kit: 'Kit' };
/** Placeholders for the item form in each academy type's own words (QA BUG-C09: instruments showed "Training Jersey", "Cricket") */
const ITEM_HINTS: Record<InventoryKind, { name: string; category: string; size: string }> = {
    equipment: { name: 'e.g. Cricket Bat', category: 'e.g. Cricket', size: 'e.g. Size 6, M, 150cm' },
    uniform: { name: 'e.g. Karate Gi', category: 'e.g. Training wear', size: 'e.g. 150cm, M' },
    costume: { name: 'e.g. Kathak Lehenga', category: 'e.g. Classical', size: 'e.g. S, M, Age 8–10' },
    instrument: { name: 'e.g. Yamaha Violin', category: 'e.g. Strings', size: 'e.g. 4/4, 3/4, 61 keys' },
    kit: { name: 'e.g. Watercolour Kit', category: 'e.g. Painting', size: 'e.g. 12 colours, A4' },
};
/** Instruments are rented out; everything else is issued (QA BUG-C07) */
const isRental = (kind: InventoryKind) => kind === 'instrument';
const CONDITION_TONE: Record<Condition, 'green' | 'blue' | 'amber' | 'red'> = { new: 'green', good: 'blue', fair: 'amber', damaged: 'red' };
type Show = 'all' | 'available' | 'issued' | 'overdue' | 'damaged';
const shows = (i: Item, show: Show) => show === 'all' || (show === 'available' ? i.availableQuantity > 0 && i.condition !== 'damaged' : show === 'issued' ? i.issues.length > 0
    : show === 'overdue' ? i.issues.some(x => x.isOverdue) : i.condition === 'damaged' || Number(i.damagedQuantity ?? 0) > 0);
const PAGE_SIZE = 5;
const SHOW_TABS: Array<[Show, string]> = [['all', 'All items'], ['available', 'Available'], ['issued', 'Issued now'], ['overdue', 'Overdue'], ['damaged', 'Damaged']];
/** Small buttons with words (Issue, Edit, Delete) — easier to read at a glance than icons */
const TEXT_BTN_PRIMARY = 'h-8 inline-flex items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

export default function Inventory({ kind }: { kind: InventoryKind }) {
    const { t, config } = useAcademyCategory();
    const noun = NOUN[kind];
    const money = useMoney();
    const canWrite = useCan('students.write');
    const { data, error, reload } = useApi<Item[]>(`/inventory?kind=${kind}`);
    const [search, setSearch] = useState('');
    const [editing, setEditing] = useState<Item | 'new' | null>(null);
    const [issuing, setIssuing] = useState<Item | null>(null);
    const [closing, setClosing] = useState<{ item: Item; issue: Issue; outcome: Outcome } | null>(null);
    // The item whose holders window is open (by id, so it shows fresh data after a return)
    const [holdersOf, setHoldersOf] = useState<string | null>(null);
    const [show, setShow] = useState<Show>('all');
    const [page, setPage] = useState(1);
    const action = useSubmit();

    if (error) return <LoadError error={`Could not load ${noun.toLowerCase()}: ${error}`} />;
    if (!data) return <Loading />;

    const rows = data.filter(i => !search.trim() || `${i.name} ${i.category ?? ''} ${i.sizeSpec ?? ''} ${i.issues.map(x => x.studentName).join(' ')}`.toLowerCase().includes(search.trim().toLowerCase()))
        .filter(i => shows(i, show));
    const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    const currentPage = Math.min(page, totalPages);
    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const pagedRows = rows.slice(startIdx, startIdx + PAGE_SIZE);
    const overdue = data.reduce((n, i) => n + i.issues.filter(x => x.isOverdue).length, 0);
    const openLoans = data.reduce((n, i) => n + i.issues.length, 0);
    const counts = Object.fromEntries(SHOW_TABS.map(([id]) => [id, data.filter(i => shows(i, id)).length])) as Record<Show, number>;
    const totals = data.reduce((a, i) => ({ total: a.total + i.totalQuantity, issued: a.issued + Number(i.issuedQuantity), value: a.value + i.totalQuantity * Number(i.unitCost) }), { total: 0, issued: 0, value: 0 });

    const close = async (item: Item, issue: Issue, verb: 'return' | 'lost') => {
        // Newer databases also take part returns and damage: ask for the details
        if (item.history) { setClosing({ item, issue, outcome: verb }); return; }
        const ok = await confirmDialog(
            verb === 'return' ? `Record ${issue.studentName}'s return?` : `Mark ${issue.quantity} ${item.name} as lost?`,
            verb === 'return' ? `${issue.quantity} × ${item.name} goes back into stock.` : 'Lost items are removed from the total stock.',
            verb === 'return' ? 'Record return' : 'Mark lost', { icon: verb === 'lost' ? 'warning' : 'question' },
        );
        if (!ok) return;
        if (await action.run('/inventory', 'PUT', { action: verb, issueId: issue.issueId })) {
            reload();
            void successDialog(verb === 'return' ? 'Return recorded' : 'Marked as lost');
        }
    };
    const remove = async (item: Item) => {
        if (!(await confirmDialog(`Delete ${item.name}?`, 'Its issue history is removed too.', 'Delete', { icon: 'warning' }))) return;
        if (await action.run(`/inventory?itemId=${item.itemId}`, 'DELETE')) {
            reload();
            void successDialog('Item deleted');
        }
    };

    return (
        <div className="space-y-4">
            {/* Stock at a glance */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {([
                    ['Items in stock', totals.total, `${data.length} item${data.length === 1 ? '' : 's'} · ${totals.total - totals.issued} on the shelf`],
                    [isRental(kind) ? 'Rented out' : 'Issued now', totals.issued, `${openLoans} active ${isRental(kind) ? 'rental' : 'loan'}${openLoans === 1 ? '' : 's'}`],
                    ['Overdue returns', overdue, overdue > 0 ? 'Past their return date' : `All ${isRental(kind) ? 'rentals' : 'loans'} on time`],
                    ['Stock value', money(totals.value), 'Quantity × unit cost'],
                ] as const).map(([label, value, sub]) => (
                    <div key={label} className="cs-card p-4">
                        <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{label}</div>
                        <div className={`mt-1 text-xl font-extrabold tabular-nums ${label === 'Overdue returns' && overdue > 0 ? 'text-red-600' : 'text-slate-900'}`}>{value}</div>
                        <div className="mt-0.5 text-[11px] text-slate-400">{sub}</div>
                    </div>
                ))}
            </div>

            {/* Search, add and filter */}
            <div className="cs-card p-3 space-y-3">
                <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative flex-1 min-w-[220px]">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input className="cs-input pl-8 text-xs w-full" placeholder={`Search ${noun.toLowerCase()}, category, size or holder…`} aria-label={`Search ${noun.toLowerCase()}`}
                            value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
                    </div>
                    {canWrite && <PrimaryButton onClick={() => setEditing('new')}><Plus size={14} /> Add {noun}</PrimaryButton>}
                </div>
                <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Show">
                    {SHOW_TABS.map(([id, label]) => (
                        <button key={id} type="button" role="tab" aria-selected={show === id} onClick={() => { setShow(id); setPage(1); }}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${show === id ? 'text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                            style={show === id ? { backgroundColor: config.accentColor } : undefined}>
                            {id === 'issued' && isRental(kind) ? 'Rented out' : label}
                            <span className={`rounded-md px-1.5 text-[10.5px] ${show === id ? 'bg-white/20 text-white' : id === 'overdue' && counts.overdue > 0 ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-500'}`}>{counts[id]}</span>
                        </button>
                    ))}
                </div>
            </div>
            <FormError error={action.error} />

            {data.length === 0 ? (
                <Empty title={`No ${noun.toLowerCase()} yet`} text={`Add stock, then issue it to ${t('studentPlural').toLowerCase()} and record returns.`} />
            ) : rows.length === 0 ? (
                <div className="cs-card px-4 py-10 text-center text-sm text-slate-500">Nothing matches this search or filter.</div>
            ) : (
                <div className="cs-card overflow-hidden">
                    {/* Fixed columns that always fit the card (no sideways scrolling). Who holds an item opens in a window (View) */}
                    <table className="w-full table-fixed text-sm">
                        <colgroup>
                            <col style={{ width: '29%' }} /><col style={{ width: '14%' }} /><col style={{ width: '20%' }} />
                            <col className="hidden sm:table-column" style={{ width: '10%' }} /><col style={{ width: '9%' }} /><col style={{ width: canWrite ? '18%' : '8%' }} />
                        </colgroup>
                        <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                <th className="px-4 py-3">Item</th>
                                <th className="px-3 py-3">Stock</th>
                                <th className="px-3 py-3">{isRental(kind) ? 'Rented to' : 'On loan'}</th>
                                <th className="px-3 py-3 text-right hidden sm:table-cell">Unit cost</th>
                                <th className="px-3 py-3">Condition</th>
                                <th className="px-4 py-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {pagedRows.map(item => {
                                const manage = canWrite && item.canEdit !== false;
                                const notes = [Number(item.damagedQuantity ?? 0) > 0 ? `${item.damagedQuantity} damaged` : '', Number(item.lostQuantity ?? 0) > 0 ? `${item.lostQuantity} lost` : ''].filter(Boolean).join(' · ');
                                const late = item.issues.filter(x => x.isOverdue).length;
                                const nextDue = item.issues.map(x => x.dueOn).filter((d): d is string => Boolean(d)).sort()[0];
                                const used = item.totalQuantity > 0 ? Math.round(100 * (item.totalQuantity - item.availableQuantity) / item.totalQuantity) : 0;
                                const holders = item.issues.length;
                                const returned = item.history?.length ?? 0;
                                const canIssue = manage && item.availableQuantity > 0 && item.condition !== 'damaged';
                                return (
                                    <tr key={item.itemId} data-focus-id={item.itemId} className="align-middle hover:bg-slate-50/60">
                                        <td className="px-4 py-3">
                                            <div className="font-semibold text-slate-900 truncate" title={item.name}>{item.name}</div>
                                            <div className="text-xs text-slate-500 truncate">{[item.category ?? noun, item.sizeSpec, item.canEdit === false && canWrite ? 'Academy-wide' : ''].filter(Boolean).join(' · ')}</div>
                                        </td>
                                        <td className="px-3 py-3">
                                            <div className="whitespace-nowrap"><span className={`font-semibold tabular-nums ${item.availableQuantity === 0 ? 'text-amber-600' : 'text-slate-900'}`}>{item.availableQuantity}</span><span className="text-slate-400"> of {item.totalQuantity} free</span></div>
                                            <div className="mt-1 h-1.5 w-full max-w-[110px] rounded-full bg-slate-100"><div className="h-1.5 rounded-full" style={{ width: `${used}%`, backgroundColor: config.accentColor }} /></div>
                                            {notes && <div className="mt-0.5 text-[11px] text-slate-400 truncate">{notes}</div>}
                                        </td>
                                        <td className="px-3 py-3">
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="min-w-0 text-xs">
                                                    <div className={`font-semibold truncate ${holders ? 'text-slate-800' : 'text-slate-400'}`}>{holders ? `${holders} ${holders === 1 ? t('student').toLowerCase() : t('studentPlural').toLowerCase()}` : 'Nobody'}</div>
                                                    {holders > 0 && <div className={`truncate text-[11px] ${late ? 'font-semibold text-red-600' : 'text-slate-500'}`}>{late ? `${late} overdue` : nextDue ? `Due ${formatDate(nextDue)}` : 'No return date'}</div>}
                                                </div>
                                                {(holders > 0 || returned > 0) && (
                                                    <button type="button" onClick={() => setHoldersOf(item.itemId)} className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">View</button>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-3 py-3 text-right text-slate-700 whitespace-nowrap tabular-nums hidden sm:table-cell">{Number(item.unitCost) > 0 ? money(item.unitCost) : '—'}</td>
                                        <td className="px-3 py-3"><Pill tone={CONDITION_TONE[item.condition]}>{item.condition}</Pill></td>
                                        <td className="px-4 py-3">
                                            {/* Plain words instead of icons: Issue · Edit · Delete, in the same place on every row */}
                                            {canWrite ? (
                                                <div className="flex items-center justify-end gap-1.5">
                                                    <button type="button" className={TEXT_BTN_PRIMARY} onClick={() => setIssuing(item)} disabled={!canIssue}
                                                        title={!manage ? 'Managed by an administrator' : item.condition === 'damaged' ? `Damaged items cannot be ${isRental(kind) ? 'rented out' : 'issued'}` : item.availableQuantity < 1 ? 'None available' : undefined}>
                                                        {isRental(kind) ? 'Rent out' : 'Issue'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                                        onClick={() => setEditing(item)}
                                                        disabled={!manage}
                                                        aria-label={`Edit ${item.name}`}
                                                        title={manage ? 'Edit' : 'Managed by an administrator'}
                                                    >
                                                        <Pencil size={14} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-red-600 hover:bg-red-50 hover:border-red-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                                        onClick={() => remove(item)}
                                                        disabled={!manage || action.busy || holders > 0}
                                                        aria-label={`Delete ${item.name}`}
                                                        title={holders > 0 ? 'Record all returns before deleting' : manage ? 'Delete' : 'Managed by an administrator'}
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            ) : <span className="block text-right text-xs text-slate-400">View only</span>}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                    {rows.length > PAGE_SIZE && (
                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
                            <span>
                                Showing <strong className="text-slate-900">{startIdx + 1}</strong>–<strong className="text-slate-900">{Math.min(startIdx + PAGE_SIZE, rows.length)}</strong> of <strong className="text-slate-900">{rows.length}</strong> items
                            </span>
                            <div className="flex items-center gap-1.5">
                                <button type="button" disabled={currentPage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}
                                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer">Previous</button>
                                {Array.from({ length: totalPages }, (_, i) => i + 1).map(n => (
                                    <button key={n} type="button" onClick={() => setPage(n)}
                                        className={`min-w-[30px] rounded-lg px-2 py-1.5 font-semibold transition-colors cursor-pointer ${n === currentPage ? 'text-white' : 'border border-slate-200 text-slate-700 hover:bg-slate-50'}`}
                                        style={n === currentPage ? { backgroundColor: config.accentColor } : undefined}>{n}</button>
                                ))}
                                <button type="button" disabled={currentPage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer">Next</button>
                            </div>
                        </div>
                    )}
                </div>
            )}
            {editing && <ItemModal kind={kind} item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
            {closing && <CloseIssueModal {...closing} onClose={() => setClosing(null)} onSaved={() => { setClosing(null); reload(); }} />}
            {holdersOf && data.find(i => i.itemId === holdersOf) && (() => {
                const item = data.find(i => i.itemId === holdersOf)!;
                return <HoldersModal item={item} kind={kind} manage={canWrite && item.canEdit !== false} busy={action.busy} onClose={() => setHoldersOf(null)} onAction={(issue, verb) => close(item, issue, verb)} />;
            })()}
            {issuing && <IssueModal kind={kind} item={issuing} onClose={() => setIssuing(null)} onSaved={() => { setIssuing(null); reload(); }} />}
        </div>
    );
}

/** Closes all or part of an issue: back in stock, or written off as damaged or lost. */
function CloseIssueModal({ item, issue, outcome: first, onClose, onSaved }: { item: Item; issue: Issue; outcome: Outcome; onClose: () => void; onSaved: () => void }) {
    const submit = useSubmit();
    const [outcome, setOutcome] = useState<Outcome>(first);
    const [quantity, setQuantity] = useState(String(issue.quantity));
    const left = issue.quantity - Number(quantity || 0);
    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const err = check.int(quantity, 'Quantity', 1, issue.quantity);
        if (err) { submit.setError(err); return; }
        if (await submit.run('/inventory', 'PUT', { action: outcome, issueId: issue.issueId, quantity: Number(quantity) })) {
            void successDialog(outcome === 'return' ? 'Return recorded' : outcome === 'damaged' ? 'Marked as damaged' : 'Marked as lost');
            onSaved();
        }
    };
    return (
        <Modal title={`${item.name} · ${issue.studentName}`} onClose={onClose} maxWidth="440px">
            <form className="space-y-3" onSubmit={save} noValidate>
                <Field label="What happened?" required>
                    <div className="grid grid-cols-3 gap-2">
                        {([['return', 'Returned'], ['damaged', 'Damaged'], ['lost', 'Lost']] as const).map(([id, label]) => (
                            <button key={id} type="button" aria-pressed={outcome === id} onClick={() => setOutcome(id)}
                                className={`rounded-lg border px-3 py-2 text-xs font-bold ${outcome === id ? 'border-indigo-300 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-500'}`}>{label}</button>
                        ))}
                    </div>
                </Field>
                <Field label="Quantity" required hint={left > 0 && left < issue.quantity ? `${left} stay${left === 1 ? 's' : ''} issued.` : `${issue.quantity} issued.`}>
                    <input className="cs-input" inputMode="numeric" aria-label="Quantity" value={quantity} onChange={e => setQuantity(e.target.value.replace(/\D/g, ''))} />
                </Field>
                <p className="text-xs text-slate-500">{outcome === 'return' ? 'Goes back into stock.' : `Taken off the total stock and counted as ${outcome}.`}</p>
                <FormError error={submit.error} />
                <ModalActions busy={submit.busy} onCancel={onClose} submitLabel="Save" />
            </form>
        </Modal>
    );
}

/**
 * Who has an item now (search, 10 per page, Return / Lost) and, on newer databases, who returned it. A window instead of
 * rows in the table, so an item lent to 50 students stays readable.
 */
function HoldersModal({ item, kind, manage, busy, onClose: close, onAction }: {
    item: Item; kind: InventoryKind; manage: boolean; busy: boolean; onClose: () => void; onAction: (issue: Issue, verb: 'return' | 'lost') => void;
}) {
    const { t } = useAcademyCategory();
    const [tab, setTab] = useState<'now' | 'returned'>(item.issues.length ? 'now' : 'returned');
    const [q, setQ] = useState('');
    const [page, setPage] = useState(1);
    const SIZE = 10;
    const now = item.issues.filter(x => !q.trim() || x.studentName.toLowerCase().includes(q.trim().toLowerCase()) || (x.enrollmentNumber ?? '').toLowerCase().includes(q.trim().toLowerCase()))
        .sort((x, y) => Number(y.isOverdue) - Number(x.isOverdue) || (x.dueOn ?? '9').localeCompare(y.dueOn ?? '9') || x.studentName.localeCompare(y.studentName));
    const past = (item.history ?? []).filter(h => !q.trim() || h.studentName.toLowerCase().includes(q.trim().toLowerCase()));
    const list = tab === 'now' ? now : past;
    const pages = Math.max(1, Math.ceil(list.length / SIZE));
    const current = Math.min(page, pages);
    const shown = list.slice((current - 1) * SIZE, current * SIZE);
    const who = t('studentPlural').toLowerCase();
    return (
        <Modal title={item.name} onClose={close} maxWidth="640px">
            <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                    {([['now', `${isRental(kind) ? 'Rented now' : 'With ' + who} (${item.issues.length})`], ['returned', `Returned (${item.history?.length ?? 0})`]] as const).map(([id, label]) => (
                        <button key={id} type="button" onClick={() => { setTab(id); setPage(1); }}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${tab === id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{label}</button>
                    ))}
                    <div className="relative flex-1 min-w-[240px]">
                        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input className="cs-input pl-7 text-xs w-full" placeholder={`Search ${who}…`} aria-label={`Search ${who}`} value={q} onChange={e => { setQ(e.target.value); setPage(1); }} />
                    </div>
                </div>
                <div className="overflow-hidden rounded-xl border border-slate-200">
                    <table className="w-full table-fixed text-xs">
                        <thead>
                            <tr className="bg-slate-50 text-left text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                                <th className="px-3 py-2" style={{ width: tab === 'now' && manage ? '42%' : '55%' }}>{t('student')}</th>
                                <th className="px-3 py-2">{tab === 'now' ? 'Return by' : 'Returned'}</th>
                                {tab === 'now' ? manage && <th className="px-3 py-2 text-right" style={{ width: '34%' }}>Record</th> : <th className="px-3 py-2 text-right">Status</th>}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {shown.length === 0 && <tr><td colSpan={3} className="px-3 py-6 text-center text-slate-400">{q ? 'Nobody matches this search.' : 'Nobody yet.'}</td></tr>}
                            {tab === 'now' ? (shown as Issue[]).map(x => (
                                <tr key={x.issueId} className={x.isOverdue ? 'bg-red-50/50' : undefined}>
                                    <td className="px-3 py-2">
                                        <div className="font-semibold text-slate-800 truncate">{x.quantity > 1 ? `${x.quantity} × ` : ''}{x.studentName}</div>
                                        <div className="text-[11px] text-slate-400 truncate">{x.enrollmentNumber ?? 'Staff'} · since {formatDate(x.issuedOn)}</div>
                                    </td>
                                    <td className={`px-3 py-2 ${x.isOverdue ? 'font-semibold text-red-600' : 'text-slate-600'}`}>{x.dueOn ? `${formatDate(x.dueOn)}${x.isOverdue ? ' · overdue' : ''}` : '—'}</td>
                                    {manage && (
                                        <td className="px-3 py-2">
                                            <div className="flex justify-end gap-1.5">
                                                <button type="button" disabled={busy} onClick={() => onAction(x, 'return')}
                                                    className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer disabled:opacity-50">Returned</button>
                                                <button type="button" disabled={busy} onClick={() => onAction(x, 'lost')}
                                                    className="rounded-md border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-50">Lost</button>
                                            </div>
                                        </td>
                                    )}
                                </tr>
                            )) : (shown as ClosedIssue[]).map(h => (
                                <tr key={h.issueId}>
                                    <td className="px-3 py-2"><div className="font-semibold text-slate-800 truncate">{h.quantity > 1 ? `${h.quantity} × ` : ''}{h.studentName}</div><div className="text-[11px] text-slate-400">since {formatDate(h.issuedOn)}</div></td>
                                    <td className="px-3 py-2 text-slate-600">{formatDate(h.returnedOn)}</td>
                                    <td className="px-3 py-2 text-right"><Pill tone={h.status === 'returned' ? 'green' : h.status === 'damaged' ? 'amber' : 'red'}>{h.status}</Pill></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                {pages > 1 && (
                    <div className="flex items-center justify-between text-xs text-slate-600">
                        <span>{(current - 1) * SIZE + 1}–{Math.min(current * SIZE, list.length)} of {list.length}</span>
                        <div className="flex gap-1.5">
                            <button type="button" disabled={current <= 1} onClick={() => setPage(current - 1)} className="rounded-lg border border-slate-200 px-2.5 py-1 font-medium hover:bg-slate-50 disabled:opacity-40 cursor-pointer">Previous</button>
                            <button type="button" disabled={current >= pages} onClick={() => setPage(current + 1)} className="rounded-lg border border-slate-200 px-2.5 py-1 font-medium hover:bg-slate-50 disabled:opacity-40 cursor-pointer">Next</button>
                        </div>
                    </div>
                )}
                {tab === 'returned' && (item.history?.length ?? 0) >= 50 && <p className="text-[11px] text-slate-400">Showing the latest 50 returns.</p>}
            </div>
        </Modal>
    );
}

function ItemModal({ kind, item, onClose, onSaved }: { kind: InventoryKind; item: Item | null; onClose: () => void; onSaved: () => void }) {
    const noun = NOUN[kind];
    const submit = useSubmit();
    const defaultBranch = useDefaultBranch();
    const [f, setF] = useState({
        name: item?.name ?? '', category: item?.category ?? '', sizeSpec: item?.sizeSpec ?? '', totalQuantity: item ? String(item.totalQuantity) : '',
        unitCost: item && Number(item.unitCost) ? String(Number(item.unitCost)) : '', condition: item?.condition ?? 'new', notes: item?.notes ?? '',
        branchId: item ? (item.branchId ?? '') : defaultBranch,
    });
    const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF(v => ({ ...v, [k]: e.target.value }));
    const issued = Number(item?.issuedQuantity ?? 0);

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const err = firstError(
            check.text(f.name, 'Name', 2, 120),
            check.text(f.category, 'Category', 1, 80, false),
            check.text(f.sizeSpec, 'Size / spec', 1, 80, false),
            check.int(f.totalQuantity, 'Quantity', 0, 100000),
            Number(f.totalQuantity) < issued ? `${issued} are issued right now; quantity cannot be lower than that.` : '',
            check.money(f.unitCost, 'Unit cost'),
        );
        if (err) { submit.setError(err); return; }
        const body = { kind, ...f, branchId: f.branchId || null, ...(item ? { itemId: item.itemId } : {}) };
        if (await submit.run('/inventory', item ? 'PUT' : 'POST', body)) {
            void successDialog(item ? 'Item updated' : 'Item added');
            onSaved();
        }
    };
    return (
        <Modal title={item ? `Edit ${item.name}` : `Add ${noun}`} onClose={onClose} maxWidth="500px">
            <form className="space-y-3" onSubmit={save} noValidate>
                <Field label="Name" required><input className="cs-input" maxLength={120} placeholder={ITEM_HINTS[kind].name} value={f.name} onChange={set('name')} /></Field>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Category"><input className="cs-input" maxLength={80} placeholder={ITEM_HINTS[kind].category} value={f.category} onChange={set('category')} /></Field>
                    <Field label="Size / spec" hint="Each size is a separate item"><input className="cs-input" maxLength={80} placeholder={ITEM_HINTS[kind].size} value={f.sizeSpec} onChange={set('sizeSpec')} /></Field>
                </div>
                <div className="grid grid-cols-3 gap-3">
                    <Field label="Total quantity" required hint={issued ? `${issued} issued now` : undefined}>
                        <input className="cs-input" inputMode="numeric" value={f.totalQuantity} onChange={e => setF(v => ({ ...v, totalQuantity: e.target.value.replace(/\D/g, '') }))} />
                    </Field>
                    <Field label="Unit cost (₹)">
                        <input className="cs-input" inputMode="decimal" value={f.unitCost} onChange={e => setF(v => ({ ...v, unitCost: e.target.value.replace(/[^\d.]/g, '') }))} />
                    </Field>
                    <Field label="Condition">
                        <SelectMenu
                            label="Condition"
                            placeholder="Select condition"
                            required
                            value={f.condition}
                            options={[
                                { value: 'new', label: 'New' },
                                { value: 'good', label: 'Good' },
                                { value: 'fair', label: 'Fair' },
                                { value: 'damaged', label: 'Damaged' },
                            ]}
                            onChange={condition => setF(v => ({ ...v, condition: condition as Condition }))}
                        />
                    </Field>
                </div>
                <BranchField value={f.branchId} onChange={branchId => setF(v => ({ ...v, branchId }))} />
                <Field label="Notes"><input className="cs-input" maxLength={500} value={f.notes} onChange={set('notes')} /></Field>
                <FormError error={submit.error} />
                <ModalActions busy={submit.busy} onCancel={onClose} submitLabel={item ? 'Save Changes' : `Add ${noun}`} />
            </form>
        </Modal>
    );
}

function IssueModal({ kind, item, onClose, onSaved }: { kind: InventoryKind; item: Item; onClose: () => void; onSaved: () => void }) {
    const { t } = useAcademyCategory();
    const rental = isRental(kind);
    const [rentalFee, setRentalFee] = useState('');
    const submit = useSubmit();
    // Coaches of the item's branch (the same list a team's coach is chosen from)
    const [to, setTo] = useState<'student' | 'coach'>('student');
    const [staffUserId, setStaffUserId] = useState('');
    const { data: coaches } = useApi<StaffOption[]>(to === 'coach' ? `/teams?action=coaches${item.branchId ? `&branchId=${item.branchId}` : ''}` : null);
    const [f, setF] = useState({ studentId: '', quantity: '1', dueOn: '', notes: '' });
    const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF(v => ({ ...v, [k]: e.target.value }));

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const err = firstError(
            to === 'student' ? (f.studentId ? '' : `Choose a ${t('student').toLowerCase()}.`) : (staffUserId ? '' : `Choose a ${t('instructor').toLowerCase()}.`),
            check.int(f.quantity, 'Quantity', 1, 1000),
            Number(f.quantity) > item.availableQuantity ? `Only ${item.availableQuantity} available.` : '',
            f.dueOn && f.dueOn < localDate() ? 'Return date cannot be in the past.' : '',
            rental && to === 'student' && rentalFee ? check.money(rentalFee, 'Rental charge', 100000) : '',
        );
        if (err) { submit.setError(err); return; }
        if (await submit.run('/inventory', 'POST', { action: 'issue', itemId: item.itemId, ...f, ...(to === 'coach' ? { studentId: null, staffUserId } : {}), dueOn: f.dueOn || null,
            ...(rental && to === 'student' && Number(rentalFee) > 0 ? { rentalFee } : {}) })) {
            void successDialog(rental ? (to === 'student' && Number(rentalFee) > 0 ? 'Instrument rented out · invoice raised' : 'Instrument rented out') : 'Item issued');
            onSaved();
        }
    };
    return (
        <Modal title={`${rental ? 'Rent out' : 'Issue'} ${item.name}${item.sizeSpec ? ` (${item.sizeSpec})` : ''}`} onClose={onClose} maxWidth="460px">
            <form className="space-y-3" onSubmit={save} noValidate>
                <p className="text-xs text-slate-500">{item.availableQuantity} available</p>
                {item.history && (
                    <div className="flex gap-2">
                        {([['student', t('student')], ['coach', t('instructor')]] as const).map(([id, label]) => (
                            <button key={id} type="button" aria-pressed={to === id} onClick={() => setTo(id)}
                                className={`rounded-lg border px-3 py-1 text-xs font-bold ${to === id ? 'border-indigo-300 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-500'}`}>{label}</button>
                        ))}
                    </div>
                )}
                {to === 'student' ? (
                    <StudentPicker branchId={item.branchId} value={f.studentId} onChange={studentId => setF(v => ({ ...v, studentId }))} />
                ) : (
                    <Field label={t('instructor')} required>
                        <select className="cs-input" aria-label={t('instructor')} value={staffUserId} onChange={e => setStaffUserId(e.target.value)}>
                            <option value="">{coaches ? `Select ${t('instructor').toLowerCase()}` : 'Loading…'}</option>
                            {(coaches ?? []).map(c => <option key={c.userId} value={c.userId}>{c.fullName}{c.role === 'TenantAdmin' ? ' (Academy admin)' : ''}</option>)}
                        </select>
                    </Field>
                )}
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Quantity" required>
                        <input className="cs-input" inputMode="numeric" value={f.quantity} onChange={e => setF(v => ({ ...v, quantity: e.target.value.replace(/\D/g, '') }))} />
                    </Field>
                    <Field label="Return by" hint="Leave empty if it is kept">
                        <input type="date" className="cs-input" min={localDate()} value={f.dueOn} onChange={set('dueOn')} />
                    </Field>
                </div>
                {rental && to === 'student' && (
                    <Field label="Rental charge (₹)" hint="Optional. Invoiced to the student now; it appears under Dues and Invoices.">
                        <input className="cs-input" inputMode="decimal" placeholder="0" value={rentalFee} onChange={e => setRentalFee(e.target.value.replace(/[^\d.]/g, ''))} />
                    </Field>
                )}
                <Field label="Notes"><input className="cs-input" maxLength={500} value={f.notes} onChange={set('notes')} /></Field>
                <FormError error={submit.error} />
                <ModalActions busy={submit.busy} onCancel={onClose} submitLabel={rental ? 'Rent out' : 'Issue'} />
            </form>
        </Modal>
    );
}
