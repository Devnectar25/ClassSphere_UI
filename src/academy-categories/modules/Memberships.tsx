'use client';

import { useEffect, useMemo, useState } from 'react';
import { Plus, RefreshCw, Pause, Play, Ban, Search, Pencil, Calendar, CheckCircle2, CreditCard } from 'lucide-react';
import Modal from '@/components/Modal';
import Pagination from '@/components/Pagination';
import SelectMenu from '@/components/SelectMenu';
import RazorpayTestCheckout, { RAZORPAY_TEST_ENABLED } from '@/app/dashboard/fees/razorpay-test-checkout';
import { useSession } from '@/lib/session';
import { useWorkspace } from '@/lib/workspace';
import { useApi, formatDate } from '@/lib/api';
import { confirmDialog, successDialog } from '@/lib/dialogs';
import { useAcademyCategory } from '../CategoryContext';
import {
    Empty, Field, FormError, LoadError, Loading, ModalActions, Pill, PrimaryButton, Tabs,
    StudentPicker, check, firstError, localDate, useCan, useMoney, useSubmit,
} from './shared';

type State = 'active' | 'expiring' | 'expired' | 'upcoming' | 'paused' | 'cancelled';
interface Membership {
    membershipId: string; studentId: string; studentName: string; enrollmentNumber: string;
    planName: string; amount: number; startDate: string; endDate: string; state: State; daysLeft: number; pausedOn: string | null; notes: string | null;
    /** Missing until database migration 038; null for memberships recorded before it */
    paymentStatus?: 'paid' | 'unpaid' | null; paidOn?: string | null; studentStatus?: string;
    /** Missing until database migration 040 */
    paymentMethod?: PaymentMethod | null; paymentReference?: string | null;
}

type PaymentMethod = 'cash' | 'upi' | 'card' | 'bank_transfer' | 'cheque' | 'online';
const PAYMENT_METHODS: Array<{ value: PaymentMethod; label: string; reference?: string }> = [
    { value: 'cash', label: 'Cash' },
    { value: 'upi', label: 'UPI', reference: 'UPI transaction ID' },
    { value: 'card', label: 'Card', reference: 'Card transaction ID' },
    { value: 'bank_transfer', label: 'Bank transfer', reference: 'UTR / bank reference' },
    { value: 'cheque', label: 'Cheque', reference: 'Cheque number' },
    { value: 'online', label: 'Online payment' },
];
const methodLabel = (m?: string | null) => PAYMENT_METHODS.find(x => x.value === m)?.label ?? '';
const isMethod = (v: string): v is PaymentMethod => PAYMENT_METHODS.some(x => x.value === v);

const TONE: Record<State, 'green' | 'amber' | 'red' | 'slate' | 'blue'> = {
    active: 'green', expiring: 'amber', expired: 'red', upcoming: 'blue', paused: 'slate', cancelled: 'slate',
};
const DURATIONS = [1, 3, 6, 12];
const isUnpaid = (m: Membership) => m.paymentStatus === 'unpaid' && Number(m.amount) > 0 && m.state !== 'cancelled';
const hasLeft = (m: Membership) => m.studentStatus === 'withdrawn' || m.studentStatus === 'completed';

export default function Memberships() {
    const { t } = useAcademyCategory();
    const money = useMoney();
    const canWrite = useCan('students.write');
    const { data, error, reload } = useApi<Membership[]>('/memberships');
    const [tab, setTab] = useState<'all' | 'unpaid' | State>('all');
    const [search, setSearch] = useState('');
    const [adding, setAdding] = useState(false);
    const [renewing, setRenewing] = useState<Membership | null>(null);
    const [editing, setEditing] = useState<Membership | null>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const PAGE_SIZE = 10;
    const action = useSubmit();

    useEffect(() => {
        setCurrentPage(1);
    }, [tab, search]);

    const counts = useMemo(() => {
        const c: Record<string, number> = {};
        for (const m of data ?? []) c[m.state] = (c[m.state] ?? 0) + 1;
        return c;
    }, [data]);

    if (error) return <LoadError error={`Could not load memberships: ${error}`} />;
    if (!data) return <Loading />;

    const rows = data
        .filter(m => tab === 'all' || (tab === 'unpaid' ? isUnpaid(m) : m.state === tab))
        .filter(m => !search.trim() || `${m.studentName} ${m.planName} ${m.enrollmentNumber}`.toLowerCase().includes(search.trim().toLowerCase()));
    const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    const safePage = Math.min(currentPage, totalPages);
    const pagedRows = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

    const act = async (m: Membership, verb: 'pause' | 'resume' | 'cancel') => {
        const prompts = {
            pause: [`Pause ${m.studentName}'s membership?`, 'The paused days are added back to the end date when it is resumed.'],
            resume: [`Resume ${m.studentName}'s membership?`, 'The end date moves forward by the days it was paused.'],
            cancel: [`Cancel ${m.studentName}'s "${m.planName}"?`, 'This cannot be undone. A new membership can be created afterwards.'],
        } as const;
        if (!(await confirmDialog(prompts[verb][0], prompts[verb][1], verb === 'cancel' ? 'Cancel membership' : 'Confirm', { icon: verb === 'cancel' ? 'warning' : 'question', cancelText: 'Back' }))) return;
        if (await action.run('/memberships', 'PUT', { membershipId: m.membershipId, action: verb })) {
            reload();
            void successDialog(verb === 'pause' ? 'Membership paused' : verb === 'resume' ? 'Membership resumed' : 'Membership cancelled');
        }
    };

    return (
        <div className="space-y-4">
            {/* Toolbar: Tabs + Full-width Search & Primary Action */}
            <div className="cs-card p-3.5 flex flex-col gap-3">
                <Tabs
                    value={tab}
                    onChange={setTab}
                    options={[
                        { id: 'all', label: 'All', count: data.length },
                        { id: 'active', label: 'Active', count: counts.active ?? 0 },
                        { id: 'upcoming', label: 'Upcoming', count: counts.upcoming ?? 0 },
                        { id: 'expiring', label: 'Expiring (7 days)', count: counts.expiring ?? 0 },
                        { id: 'expired', label: 'Expired', count: counts.expired ?? 0 },
                        { id: 'paused', label: 'Paused', count: counts.paused ?? 0 },
                        { id: 'cancelled', label: 'Cancelled', count: counts.cancelled ?? 0 },
                        ...(data.some(m => m.paymentStatus !== undefined) ? [{ id: 'unpaid' as const, label: 'Unpaid', count: data.filter(isUnpaid).length }] : []),
                    ]}
                />
                <div className="flex flex-wrap items-center gap-3">
                    <div className="relative flex-1 min-w-[240px]">
                        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            className="cs-input pl-10 text-xs w-full"
                            style={{ height: '38px' }}
                            placeholder="Search by member name, ID, or membership plan…"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                        />
                    </div>
                    {canWrite && (
                        <PrimaryButton onClick={() => setAdding(true)}>
                            <Plus size={14} /> New Membership
                        </PrimaryButton>
                    )}
                </div>
            </div>
            <FormError error={action.error} />

            {data.length === 0 ? (
                <Empty title="No memberships yet" text={`Create a membership plan for each ${t('student').toLowerCase()} to track renewals and expiry.`} />
            ) : (
                <div className="cs-card overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="cs-table w-full">
                            <thead>
                                <tr>
                                    <th style={{ padding: '11px 12px 11px 16px' }}>{t('student')}</th>
                                    <th style={{ padding: '11px 12px' }}>Membership Plan</th>
                                    <th style={{ padding: '11px 12px' }}>Amount</th>
                                    <th style={{ padding: '11px 12px' }}>Validity</th>
                                    <th style={{ padding: '11px 12px', textAlign: 'center' }}>Status</th>
                                    <th style={{ padding: '11px 16px 11px 12px', textAlign: 'right' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                                            No memberships match this filter.
                                        </td>
                                    </tr>
                                ) : pagedRows.map(m => {
                                    const initials = m.studentName
                                        .split(/\s+/)
                                        .filter(Boolean)
                                        .slice(0, 2)
                                        .map(part => part[0]?.toUpperCase() || '')
                                        .join('');
                                    return (
                                        <tr key={m.membershipId} data-focus-id={m.membershipId}>
                                            <td style={{ padding: '12px 12px 12px 16px', verticalAlign: 'middle' }}>
                                                <div className="flex items-center gap-2.5">
                                                    <div
                                                        className="h-8 w-8 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0"
                                                        style={{ background: 'var(--cs-surface-container-low)', color: 'var(--cs-primary)' }}
                                                    >
                                                        {initials || 'M'}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="font-bold text-slate-900 text-xs whitespace-nowrap">{m.studentName}</div>
                                                        <div className="text-[11px] text-slate-400 font-mono">{m.enrollmentNumber}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td style={{ padding: '12px', verticalAlign: 'middle' }}>
                                                <div className="text-xs font-semibold text-slate-800">{m.planName}</div>
                                                {m.notes && <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">{m.notes}</div>}
                                            </td>
                                            <td style={{ padding: '12px', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                                                <div className="flex items-center gap-1.5">
                                                    <span className="text-xs font-bold text-slate-900">{money(m.amount)}</span>
                                                    {m.paymentStatus && Number(m.amount) > 0 && m.state !== 'cancelled' && (
                                                        <span title={m.paidOn ? `Marked paid on ${formatDate(m.paidOn)}${m.paymentReference ? ` · Ref ${m.paymentReference}` : ''}` : undefined}>
                                                            <Pill tone={m.paymentStatus === 'paid' ? 'green' : 'amber'}>{m.paymentStatus}{m.paymentStatus === 'paid' && m.paymentMethod ? ` · ${methodLabel(m.paymentMethod)}` : ''}</Pill>
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td style={{ padding: '12px', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                                                <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium">
                                                    <Calendar size={13} className="text-slate-400 shrink-0" />
                                                    <span>{formatDate(m.startDate)} → {formatDate(m.endDate)}</span>
                                                </div>
                                                <div className="text-[11px] text-slate-400 mt-0.5 pl-[19px]">
                                                    {(m.state === 'active' || m.state === 'expiring') && `${m.daysLeft} day${m.daysLeft === 1 ? '' : 's'} left`}
                                                    {m.state === 'paused' && m.pausedOn && `Paused since ${formatDate(m.pausedOn)}`}
                                                    {hasLeft(m) && `${t('student')} ${m.studentStatus}`}
                                                    {m.state === 'expired' && !hasLeft(m) && 'Renewal due'}
                                                    {m.state === 'upcoming' && 'Scheduled'}
                                                </div>
                                            </td>
                                            <td style={{ padding: '12px', verticalAlign: 'middle', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                                <Pill tone={TONE[m.state]}>{m.state}</Pill>
                                            </td>
                                            <td style={{ padding: '12px 16px 12px 12px', verticalAlign: 'middle', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                {canWrite && m.state !== 'cancelled' ? (
                                                    <div className="inline-flex items-center justify-end gap-1.5">
                                                        {m.state !== 'paused' && !hasLeft(m) ? (
                                                            <button
                                                                type="button"
                                                                className="btn-primary text-[11px]"
                                                                style={{ width: '82px', height: '30px', padding: '0 10px', borderRadius: '7px', justifyContent: 'center' }}
                                                                onClick={() => setRenewing(m)}
                                                                disabled={action.busy}
                                                                title="Renew membership"
                                                            >
                                                                <RefreshCw size={12} /> Renew
                                                            </button>
                                                        ) : (
                                                            <span style={{ width: '82px', display: 'inline-block' }} />
                                                        )}
                                                        {(m.state === 'active' || m.state === 'expiring') ? (
                                                            <button
                                                                type="button"
                                                                className="btn-secondary text-[11px]"
                                                                style={{ width: '30px', height: '30px', padding: 0, borderRadius: '7px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                                                                disabled={action.busy}
                                                                onClick={() => act(m, 'pause')}
                                                                title="Pause membership"
                                                                aria-label="Pause membership"
                                                            >
                                                                <Pause size={13} />
                                                            </button>
                                                        ) : (m.state === 'paused' && !hasLeft(m)) ? (
                                                            <button
                                                                type="button"
                                                                className="btn-secondary text-[11px]"
                                                                style={{ width: '30px', height: '30px', padding: 0, borderRadius: '7px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'var(--cs-success)' }}
                                                                disabled={action.busy}
                                                                onClick={() => act(m, 'resume')}
                                                                title="Resume membership"
                                                                aria-label="Resume membership"
                                                            >
                                                                <Play size={13} />
                                                            </button>
                                                        ) : (
                                                            <span style={{ width: '30px', display: 'inline-block' }} />
                                                        )}
                                                        {m.paymentStatus !== undefined && (
                                                            <button
                                                                type="button"
                                                                className="btn-secondary text-[11px]"
                                                                style={{ width: '30px', height: '30px', padding: 0, borderRadius: '7px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                                                                disabled={action.busy}
                                                                onClick={() => setEditing(m)}
                                                                title="Edit membership"
                                                                aria-label="Edit membership"
                                                            >
                                                                <Pencil size={13} />
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            className="btn-secondary text-[11px]"
                                                            style={{ width: '30px', height: '30px', padding: 0, borderRadius: '7px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#DC2626', borderColor: '#FECACA', background: '#FEF2F2' }}
                                                            disabled={action.busy}
                                                            onClick={() => act(m, 'cancel')}
                                                            title="Cancel membership"
                                                            aria-label="Cancel membership"
                                                        >
                                                            <Ban size={13} />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <span className="text-xs text-slate-300">—</span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    <Pagination
                        currentPage={safePage}
                        totalItems={rows.length}
                        pageSize={PAGE_SIZE}
                        onPageChange={setCurrentPage}
                        recordLabel="memberships"
                    />
                </div>
            )}

            {adding && <NewMembershipModal askPayment={data.some(m => m.paymentStatus !== undefined)} withMethods={data.length === 0 || data.some(m => m.paymentMethod !== undefined)} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
            {editing && <EditMembershipModal membership={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
            {renewing && <RenewModal membership={renewing} onClose={() => setRenewing(null)} onSaved={() => { setRenewing(null); reload(); }} />}
        </div>
    );
}

function NewMembershipModal({ askPayment, withMethods, onClose, onSaved }: { askPayment: boolean; withMethods: boolean; onClose: () => void; onSaved: () => void }) {
    const { t } = useAcademyCategory();
    const submit = useSubmit();
    const [f, setF] = useState({ studentId: '', planName: '', amount: '', startDate: localDate(), durationMonths: '1', endDate: '', notes: '', custom: false });
    const [pay, setPay] = useState({ value: 'unpaid', reference: '' });
    const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF(v => ({ ...v, [k]: e.target.value }));

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const err = firstError(
            f.studentId ? '' : `Select a ${t('student').toLowerCase()}.`,
            check.text(f.planName, 'Plan name', 2, 120),
            check.money(f.amount, 'Amount'),
            f.startDate ? '' : 'Start date is required.',
            f.custom ? (f.endDate ? (f.endDate < f.startDate ? 'End date must be on or after the start date.' : '') : 'End date is required.') : '',
            askPayment && Number(f.amount) > 0 ? paymentError(pay) : '',
        );
        if (err) { submit.setError(err); return; }
        const body = {
            studentId: f.studentId, planName: f.planName.trim(), amount: f.amount || 0, startDate: f.startDate, notes: f.notes,
            ...(askPayment ? paymentBody(Number(f.amount) > 0 ? pay : { value: 'unpaid', reference: '' }) : {}),
            ...(f.custom ? { endDate: f.endDate } : { durationMonths: Number(f.durationMonths) }),
        };
        if (await submit.run('/memberships', 'POST', body)) {
            void successDialog('Membership created');
            onSaved();
        }
    };

    return (
        <Modal title="New Membership" onClose={onClose} maxWidth="520px">
            <form className="space-y-3" onSubmit={save} noValidate>
                <StudentPicker value={f.studentId} onChange={studentId => setF(v => ({ ...v, studentId }))} />
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Plan name" required>
                        <input className="cs-input" maxLength={120} placeholder="e.g. Cricket Quarterly" value={f.planName} onChange={set('planName')} />
                    </Field>
                    <Field label="Amount (₹)">
                        <input className="cs-input" inputMode="decimal" placeholder="0" value={f.amount} onChange={e => { setF(v => ({ ...v, amount: e.target.value.replace(/[^\d.]/g, '') })); if (pay.value === 'online') setPay(p => ({ ...p, reference: '' })); }} />
                    </Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Start date" required>
                        <input type="date" className="cs-input" min={localDate(-365)} max={localDate(365)} value={f.startDate} onChange={set('startDate')} />
                    </Field>
                    {f.custom ? (
                        <Field label="End date" required>
                            <input type="date" className="cs-input" min={f.startDate} max={f.startDate ? new Date(Date.parse(f.startDate) + 3 * 365 * 86400000).toISOString().slice(0, 10) : undefined} value={f.endDate} onChange={set('endDate')} />
                        </Field>
                    ) : (
                        <Field label="Duration" required>
                            <select className="cs-input" value={f.durationMonths} onChange={set('durationMonths')}>
                                {DURATIONS.map(m => <option key={m} value={m}>{m} month{m > 1 ? 's' : ''}</option>)}
                            </select>
                        </Field>
                    )}
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-600">
                    <input type="checkbox" checked={f.custom} onChange={e => setF(v => ({ ...v, custom: e.target.checked }))} /> Choose a custom end date
                </label>
                {askPayment && Number(f.amount) > 0 && (
                    <PaymentChoice value={pay.value} reference={pay.reference} onChange={(value, reference) => setPay({ value, reference })}
                        withMethods={withMethods} amount={Number(f.amount)} description={f.planName.trim() || 'Membership'} />
                )}
                <Field label="Notes">
                    <textarea className="cs-input" rows={2} maxLength={500} value={f.notes} onChange={set('notes')} />
                </Field>
                <FormError error={submit.error} />
                <ModalActions busy={submit.busy} onCancel={onClose} submitLabel="Create Membership" />
            </form>
        </Modal>
    );
}

/** Corrects the plan name, price, notes and payment status. Dates change only by renewing, pausing and resuming. */
function EditMembershipModal({ membership, onClose, onSaved }: { membership: Membership; onClose: () => void; onSaved: () => void }) {
    const submit = useSubmit();
    const [f, setF] = useState({
        planName: membership.planName, amount: String(Number(membership.amount)), notes: membership.notes ?? '',
    });
    const withMethods = membership.paymentMethod !== undefined;
    const [pay, setPay] = useState({
        value: membership.paymentStatus === 'paid' ? (membership.paymentMethod ?? 'paid') : (membership.paymentStatus ?? ''),
        reference: membership.paymentReference ?? '',
    });
    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const err = firstError(check.text(f.planName, 'Plan name', 2, 120), check.money(f.amount, 'Amount'), pay.value ? paymentError(pay) : '');
        if (err) { submit.setError(err); return; }
        const body = {
            membershipId: membership.membershipId, action: 'update', planName: f.planName.trim(), amount: f.amount || 0, notes: f.notes,
            ...(pay.value ? paymentBody(pay) : {}),
        };
        if (await submit.run('/memberships', 'PUT', body)) {
            void successDialog('Membership updated');
            onSaved();
        }
    };
    return (
        <Modal title="Edit Membership" onClose={onClose} maxWidth="480px">
            <form className="space-y-3" onSubmit={save} noValidate>
                <p className="text-xs text-slate-600">{membership.studentName} · {formatDate(membership.startDate)} → {formatDate(membership.endDate)}</p>
                <Field label="Plan name" required><input className="cs-input" maxLength={120} value={f.planName} onChange={e => setF(v => ({ ...v, planName: e.target.value }))} /></Field>
                <Field label="Amount (₹)">
                    <input className="cs-input" inputMode="decimal" value={f.amount} onChange={e => { setF(v => ({ ...v, amount: e.target.value.replace(/[^\d.]/g, '') })); if (pay.value === 'online' && membership.paymentMethod !== 'online') setPay(p => ({ ...p, reference: '' })); }} />
                </Field>
                <PaymentChoice value={pay.value} reference={pay.reference} onChange={(value, reference) => setPay({ value, reference })}
                    withMethods={withMethods} amount={Number(f.amount)} description={f.planName.trim() || membership.planName} payerName={membership.studentName}
                    extra={[
                        ...(!membership.paymentStatus ? [{ value: '', label: 'Not recorded' }] : []),
                        ...(membership.paymentStatus === 'paid' && !membership.paymentMethod ? [{ value: 'paid', label: 'Paid (method not recorded)' }] : []),
                    ]} />
                <p className="text-[11px] text-slate-400">Payment here is a note for your team. Record the money and its receipt in Dues or Invoice.</p>
                <Field label="Notes"><textarea className="cs-input" rows={2} maxLength={500} value={f.notes} onChange={e => setF(v => ({ ...v, notes: e.target.value }))} /></Field>
                <FormError error={submit.error} />
                <ModalActions busy={submit.busy} onCancel={onClose} submitLabel="Save Changes" />
            </form>
        </Modal>
    );
}

/** Request fields for a payment choice: 'unpaid', 'paid' (method not recorded) or a method, which means paid. */
function paymentBody(pay: { value: string; reference: string }) {
    if (pay.value === 'unpaid') return { paymentStatus: 'unpaid' };
    if (!isMethod(pay.value)) return { paymentStatus: 'paid' };
    return { paymentStatus: 'paid', paymentMethod: pay.value, paymentReference: pay.value === 'cash' ? null : (pay.reference.trim() || null) };
}

function paymentError(pay: { value: string; reference: string }) {
    if (pay.value === 'online' && !pay.reference.trim()) {
        return RAZORPAY_TEST_ENABLED ? 'Complete the online payment first, or choose another payment option.' : 'Enter the transaction ID of the online payment.';
    }
    return pay.reference.trim().length > 100 ? 'Payment reference must be at most 100 characters.' : '';
}

/**
 * "Not paid yet" or how the membership was paid. Online payment opens the Razorpay checkout in test mode
 * (outside production: no keys, no money moves) and keeps its payment id as the reference; in production the
 * transaction ID is typed in. Without migration 040 only Not paid / Paid are offered.
 */
function PaymentChoice({ value, reference, onChange, withMethods, amount, description, payerName, extra = [] }: {
    value: string; reference: string; onChange: (value: string, reference: string) => void; withMethods: boolean;
    amount: number; description: string; payerName?: string; extra?: Array<{ value: string; label: string }>;
}) {
    const session = useSession();
    const { workspace } = useWorkspace();
    const money = useMoney();
    const [checkout, setCheckout] = useState(false);
    const options = [
        ...extra,
        { value: 'unpaid', label: 'Not paid yet' },
        ...(withMethods ? PAYMENT_METHODS.map(m => ({ value: m.value, label: m.label })) : [{ value: 'paid', label: 'Paid' }]),
    ];
    const method = PAYMENT_METHODS.find(m => m.value === value);
    return (
        <div className="space-y-2">
            <Field label="Payment" required>
                <SelectMenu label="Payment" placeholder="Choose payment" required value={value} options={options}
                    onChange={v => onChange(v, v === value ? reference : '')} />
            </Field>
            {method?.reference && (
                <Field label={method.reference} hint="Optional">
                    <input className="cs-input" maxLength={100} placeholder={method.reference} value={reference} onChange={e => onChange(value, e.target.value)} />
                </Field>
            )}
            {value === 'online' && (reference ? (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                    <CheckCircle2 size={15} className="shrink-0" />
                    <span className="min-w-0 flex-1 truncate">Paid online · <span className="font-mono">{reference}</span></span>
                    <button type="button" className="font-semibold underline cursor-pointer" onClick={() => onChange(value, '')}>Change</button>
                </div>
            ) : RAZORPAY_TEST_ENABLED ? (
                <button type="button" className="btn-primary w-full justify-center" style={{ height: '38px' }} disabled={!(amount > 0)} onClick={() => setCheckout(true)}>
                    <CreditCard size={15} /> Pay {money(amount)} online (test)
                </button>
            ) : (
                <Field label="Online transaction ID" required>
                    <input className="cs-input" maxLength={100} placeholder="Payment / transaction ID" value={reference} onChange={e => onChange(value, e.target.value)} />
                </Field>
            ))}
            {checkout && (
                <RazorpayTestCheckout amount={amount} currency={workspace?.organization?.currency || 'INR'}
                    academyName={session?.session?.tenantName ?? 'Academy'} payerName={payerName || 'Member'}
                    description={`Membership · ${description}`} autopay={false} doneLabel="Mark membership paid"
                    onSuccess={r => { setCheckout(false); onChange('online', r.paymentId); }} onClose={() => setCheckout(false)} />
            )}
        </div>
    );
}

function RenewModal({ membership, onClose, onSaved }: { membership: Membership; onClose: () => void; onSaved: () => void }) {
    const submit = useSubmit();
    const [months, setMonths] = useState('1');
    const [amount, setAmount] = useState(String(Number(membership.amount)));
    const priced = membership.paymentStatus !== undefined;
    const expired = membership.state === 'expired';
    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const err = check.money(amount, 'Amount');
        if (err) { submit.setError(err); return; }
        if (await submit.run('/memberships', 'PUT', { membershipId: membership.membershipId, action: 'renew', months: Number(months), ...(priced ? { amount: amount || 0 } : {}) })) {
            void successDialog('Membership renewed');
            onSaved();
        }
    };
    return (
        <Modal title={`Renew ${membership.planName}`} onClose={onClose} maxWidth="420px">
            <form className="space-y-3" onSubmit={save}>
                <p className="text-xs text-slate-600">
                    {membership.studentName} · currently ends {formatDate(membership.endDate)}.{' '}
                    {expired ? 'It has expired, so the renewal starts today.' : 'The renewal is added after the current end date.'}
                </p>
                <Field label="Extend by" required>
                    <select className="cs-input" value={months} onChange={e => setMonths(e.target.value)}>
                        {DURATIONS.map(m => <option key={m} value={m}>{m} month{m > 1 ? 's' : ''}</option>)}
                    </select>
                </Field>
                {isUnpaid(membership) && (
                    <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                        The current period (₹{Number(membership.amount).toLocaleString('en-IN')}) is still marked unpaid. If it was paid, set that first with Edit. Otherwise it is kept in the notes.
                    </p>
                )}
                {priced && (
                    <Field label="Amount for the new period (₹)" hint="The new period starts as unpaid.">
                        <input className="cs-input" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
                    </Field>
                )}
                <FormError error={submit.error} />
                <ModalActions busy={submit.busy} onCancel={onClose} submitLabel="Renew" />
            </form>
        </Modal>
    );
}
