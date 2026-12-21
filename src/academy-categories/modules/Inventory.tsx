'use client';

import { useState } from 'react';
import { Plus, Pencil, Trash2, Search, PackageCheck, Undo2, AlertTriangle } from 'lucide-react';
import Modal from '@/components/Modal';
import { useApi, formatDate } from '@/lib/api';
import { confirmDialog, successDialog } from '@/lib/dialogs';
import { useAcademyCategory } from '../CategoryContext';
import {
    Empty, Field, FormError, LoadError, Loading, ModalActions, Pill, PrimaryButton,
    BranchField, check, firstError, localDate, studentName, useActiveStudents, useCan, useDefaultBranch, useMoney, useSubmit,
} from './shared';

export type InventoryKind = 'equipment' | 'uniform' | 'costume' | 'instrument' | 'kit';
type Condition = 'new' | 'good' | 'fair' | 'damaged';
interface Issue { issueId: string; studentId: string; studentName: string; enrollmentNumber: string; quantity: number; issuedOn: string; dueOn: string | null; isOverdue: boolean }
interface Item {
    itemId: string; kind: InventoryKind; name: string; category: string | null; sizeSpec: string | null; totalQuantity: number;
    unitCost: number; condition: Condition; notes: string | null; issuedQuantity: number; availableQuantity: number; issues: Issue[];
    branchId?: string | null; canEdit?: boolean;
}

const NOUN: Record<InventoryKind, string> = { equipment: 'Equipment', uniform: 'Uniform', costume: 'Costume', instrument: 'Instrument', kit: 'Kit' };
const CONDITION_TONE: Record<Condition, 'green' | 'blue' | 'amber' | 'red'> = { new: 'green', good: 'blue', fair: 'amber', damaged: 'red' };

export default function Inventory({ kind }: { kind: InventoryKind }) {
    const { t } = useAcademyCategory();
    const noun = NOUN[kind];
    const money = useMoney();
    const canWrite = useCan('students.write');
    const { data, error, reload } = useApi<Item[]>(`/inventory?kind=${kind}`);
    const [search, setSearch] = useState('');
    const [editing, setEditing] = useState<Item | 'new' | null>(null);
    const [issuing, setIssuing] = useState<Item | null>(null);
    const action = useSubmit();

    if (error) return <LoadError error={`Could not load ${noun.toLowerCase()}: ${error}`} />;
    if (!data) return <Loading />;

    const rows = data.filter(i => !search.trim() || `${i.name} ${i.category ?? ''} ${i.sizeSpec ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()));
    const overdue = data.reduce((n, i) => n + i.issues.filter(x => x.isOverdue).length, 0);
    const totals = data.reduce((a, i) => ({ total: a.total + i.totalQuantity, issued: a.issued + Number(i.issuedQuantity), value: a.value + i.totalQuantity * Number(i.unitCost) }), { total: 0, issued: 0, value: 0 });

    const close = async (item: Item, issue: Issue, verb: 'return' | 'lost') => {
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
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[['Items in stock', totals.total], ['Issued now', totals.issued], ['Overdue returns', overdue], ['Stock value', money(totals.value)]].map(([label, value]) => (
                    <div key={String(label)} className="cs-card p-4">
                        <div className="text-[11px] font-bold uppercase text-slate-400">{label}</div>
                        <div className={`mt-1 text-xl font-extrabold ${label === 'Overdue returns' && overdue > 0 ? 'text-red-600' : 'text-slate-900'}`}>{value}</div>
                    </div>
                ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-64">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input className="cs-input pl-8 text-xs" placeholder={`Search ${noun.toLowerCase()}…`} value={search} onChange={e => setSearch(e.target.value)} />
                </div>
                {canWrite && <PrimaryButton onClick={() => setEditing('new')}><Plus size={14} /> Add {noun}</PrimaryButton>}
            </div>
            <FormError error={action.error} />

            {data.length === 0 ? (
                <Empty title={`No ${noun.toLowerCase()} yet`} text={`Add stock, then issue it to ${t('studentPlural').toLowerCase()} and record returns.`} />
            ) : rows.length === 0 ? (
                <div className="cs-card px-4 py-10 text-center text-sm text-slate-500">Nothing matches your search.</div>
            ) : (
                <div className="cs-card divide-y divide-slate-100">
                    {rows.map(item => (
                        <div key={item.itemId} className="px-4 py-3 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <div className="font-bold text-slate-900 text-sm">{item.name}{item.sizeSpec ? ` · ${item.sizeSpec}` : ''}</div>
                                    <div className="text-xs text-slate-500">
                                        {item.category ?? noun} · {item.availableQuantity} of {item.totalQuantity} available
                                        {Number(item.unitCost) > 0 ? ` · ${money(item.unitCost)} each` : ''}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    {item.availableQuantity === 0 && item.totalQuantity > 0 && <Pill tone="amber">All issued</Pill>}
                                    <Pill tone={CONDITION_TONE[item.condition]}>{item.condition}</Pill>
                                    {canWrite && item.canEdit === false && <span className="text-[11px] text-slate-400" title="Academy-wide item: an administrator manages it">Academy-wide</span>}
                                    {canWrite && item.canEdit !== false && (
                                        <>
                                            <PrimaryButton onClick={() => setIssuing(item)} disabled={item.availableQuantity < 1 || item.condition === 'damaged'}
                                                title={item.condition === 'damaged' ? 'Damaged items cannot be issued' : item.availableQuantity < 1 ? 'None available' : undefined}>
                                                <PackageCheck size={13} /> Issue
                                            </PrimaryButton>
                                            <button type="button" className="btn-secondary text-xs" onClick={() => setEditing(item)} title="Edit"><Pencil size={13} /></button>
                                            <button type="button" className="btn-secondary text-xs text-red-600" onClick={() => remove(item)} disabled={action.busy || item.issues.length > 0}
                                                title={item.issues.length > 0 ? 'Record all returns before deleting' : 'Delete'}><Trash2 size={13} /></button>
                                        </>
                                    )}
                                </div>
                            </div>
                            {item.issues.length > 0 && (
                                <div className="space-y-1 pl-3 border-l-2 border-slate-100">
                                    {item.issues.map(x => (
                                        <div key={x.issueId} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                            <span className={x.isOverdue ? 'text-red-600 font-semibold' : 'text-slate-600'}>
                                                {x.isOverdue && <AlertTriangle size={12} className="inline mr-1" />}
                                                {x.quantity} × {x.studentName} ({x.enrollmentNumber}) · since {formatDate(x.issuedOn)}
                                                {x.dueOn ? ` · due ${formatDate(x.dueOn)}` : ''}
                                            </span>
                                            {canWrite && item.canEdit !== false && (
                                                <span className="flex gap-2">
                                                    <button type="button" className="font-bold text-emerald-600 hover:underline" disabled={action.busy} onClick={() => close(item, x, 'return')}><Undo2 size={12} className="inline" /> Returned</button>
                                                    <button type="button" className="font-bold text-red-500 hover:underline" disabled={action.busy} onClick={() => close(item, x, 'lost')}>Lost</button>
                                                </span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
            {editing && <ItemModal kind={kind} item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
            {issuing && <IssueModal item={issuing} onClose={() => setIssuing(null)} onSaved={() => { setIssuing(null); reload(); }} />}
        </div>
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
                <Field label="Name" required><input className="cs-input" maxLength={120} placeholder={kind === 'equipment' ? 'e.g. Cricket Bat' : 'e.g. Training Jersey'} value={f.name} onChange={set('name')} /></Field>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Category"><input className="cs-input" maxLength={80} placeholder="e.g. Cricket" value={f.category} onChange={set('category')} /></Field>
                    <Field label="Size / spec" hint="Each size is a separate item"><input className="cs-input" maxLength={80} placeholder="e.g. Size 6, M, 150cm" value={f.sizeSpec} onChange={set('sizeSpec')} /></Field>
                </div>
                <div className="grid grid-cols-3 gap-3">
                    <Field label="Total quantity" required hint={issued ? `${issued} issued now` : undefined}>
                        <input className="cs-input" inputMode="numeric" value={f.totalQuantity} onChange={e => setF(v => ({ ...v, totalQuantity: e.target.value.replace(/\D/g, '') }))} />
                    </Field>
                    <Field label="Unit cost (₹)">
                        <input className="cs-input" inputMode="decimal" value={f.unitCost} onChange={e => setF(v => ({ ...v, unitCost: e.target.value.replace(/[^\d.]/g, '') }))} />
                    </Field>
                    <Field label="Condition">
                        <select className="cs-input" value={f.condition} onChange={set('condition')}>
                            <option value="new">New</option><option value="good">Good</option><option value="fair">Fair</option><option value="damaged">Damaged</option>
                        </select>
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

function IssueModal({ item, onClose, onSaved }: { item: Item; onClose: () => void; onSaved: () => void }) {
    const { t } = useAcademyCategory();
    const { students, loading } = useActiveStudents();
    const submit = useSubmit();
    const [f, setF] = useState({ studentId: '', quantity: '1', dueOn: '', notes: '' });
    const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF(v => ({ ...v, [k]: e.target.value }));

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const err = firstError(
            f.studentId ? '' : `Choose a ${t('student').toLowerCase()}.`,
            check.int(f.quantity, 'Quantity', 1, 1000),
            Number(f.quantity) > item.availableQuantity ? `Only ${item.availableQuantity} available.` : '',
            f.dueOn && f.dueOn < localDate() ? 'Return date cannot be in the past.' : '',
        );
        if (err) { submit.setError(err); return; }
        if (await submit.run('/inventory', 'POST', { action: 'issue', itemId: item.itemId, ...f, dueOn: f.dueOn || null })) {
            void successDialog('Item issued');
            onSaved();
        }
    };
    return (
        <Modal title={`Issue ${item.name}${item.sizeSpec ? ` (${item.sizeSpec})` : ''}`} onClose={onClose} maxWidth="460px">
            <form className="space-y-3" onSubmit={save} noValidate>
                <p className="text-xs text-slate-500">{item.availableQuantity} available</p>
                <Field label={t('student')} required>
                    <select className="cs-input" value={f.studentId} onChange={set('studentId')} disabled={loading}>
                        <option value="">{loading ? 'Loading…' : `Select ${t('student').toLowerCase()}`}</option>
                        {students.map(s => <option key={s.studentId} value={s.studentId}>{studentName(s)} ({s.enrollmentNumber})</option>)}
                    </select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Quantity" required>
                        <input className="cs-input" inputMode="numeric" value={f.quantity} onChange={e => setF(v => ({ ...v, quantity: e.target.value.replace(/\D/g, '') }))} />
                    </Field>
                    <Field label="Return by" hint="Leave empty if it is kept">
                        <input type="date" className="cs-input" min={localDate()} value={f.dueOn} onChange={set('dueOn')} />
                    </Field>
                </div>
                <Field label="Notes"><input className="cs-input" maxLength={500} value={f.notes} onChange={set('notes')} /></Field>
                <FormError error={submit.error} />
                <ModalActions busy={submit.busy} onCancel={onClose} submitLabel="Issue" />
            </form>
        </Modal>
    );
}
