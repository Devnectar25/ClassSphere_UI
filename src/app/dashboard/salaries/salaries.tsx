'use client';
import { useMemo, useState } from 'react';
import {
    Users, Wallet, CheckCircle2, Clock, Search, Plus, Trash2, History, Pencil, Loader2, Printer, Banknote, XCircle,
    AlertTriangle, CalendarDays, RefreshCw,
} from 'lucide-react';
import Topbar from '@/components/Topbar';
import PageState from '@/components/PageState';
import Modal from '@/components/Modal';
import Pagination from '@/components/Pagination';
import FieldError from '@/components/FieldError';
import SelectMenu from '@/components/SelectMenu';
import { api, useApi, formatMoney, formatDate } from '@/lib/api';
import { ROLE_LABELS, can, useSession } from '@/lib/session';
import { useWorkspace } from '@/lib/workspace';
import { localToday } from '@/lib/installments';
import { invalidStyle } from '@/lib/validation';
import { confirmDialog, errorDialog, successDialog } from '@/lib/dialogs';
import { PAY_TYPE_LABEL, earningLabel, monthName, printPayslip, type PayslipAcademy } from './payslip';

type PayType = 'monthly' | 'hourly' | 'per_session';
interface Line { name: string; amount: number }

interface Salary {
    salaryId: string;
    payType: PayType;
    baseAmount: number;
    allowances: Line[];
    deductions: Line[];
    effectiveFrom: string;
    paymentMethod: string;
    notes: string | null;
}

interface StaffSalary {
    membershipId: string;
    userId: string;
    fullName: string;
    email: string | null;
    role: string;
    title: string | null;
    isActive: boolean;
    branchId: string | null;
    branchName: string | null;
    salary: Salary | null;
}

interface HistoryRow extends Salary { isCurrent: boolean; createdAt: string }

interface Payout {
    payoutId: string;
    membershipId: string;
    userId: string;
    fullName: string;
    role: string;
    title: string | null;
    branchName: string | null;
    payType: PayType | null;
    baseAmount: number | null;
    units: number | null;
    grossAmount: number;
    allowances: Line[];
    deductions: Line[];
    netAmount: number;
    status: 'pending' | 'paid';
    paidOn: string | null;
    paymentMethod: string | null;
    reference: string | null;
    notes: string | null;
    expenseId: string | null;
    month: string;
}

interface Payroll { month: string; payouts: Payout[]; summary: { count: number; totalNet: number; paid: number; pending: number } }

const PAYMENT_METHODS = ['Cash', 'Bank Transfer', 'UPI', 'Card', 'Cheque', 'Other'];
const PAY_TYPES: Array<{ value: PayType; label: string; base: string; unit: string }> = [
    { value: 'monthly', label: 'Monthly (fixed)', base: 'Monthly salary', unit: 'month' },
    { value: 'hourly', label: 'Hourly', base: 'Hourly rate', unit: 'hour' },
    { value: 'per_session', label: 'Per session', base: 'Rate per session', unit: 'session' },
];
const MAX_LINES = 20;
const MAX_AMOUNT = 99_999_999;
const PAGE_SIZE = 10;

const round2 = (n: number) => Math.round(n * 100) / 100;
const total = (lines: Array<{ amount: number | string }>) => round2(lines.reduce((s, l) => s + (Number(l.amount) || 0), 0));
const needsUnits = (p: Payout) => p.status === 'pending' && !!p.payType && p.payType !== 'monthly' && !(Number(p.units) > 0);
/** Who may be managed: academy admins manage everyone; Finance neither themselves nor an academy admin (the API refuses too). */
type CanManage = (row: { userId: string; role: string }) => boolean;

/** 'YYYY-MM-DD' moved by whole years, as the API does. */
function shiftYears(date: string, years: number): string {
    const d = new Date(`${date}T00:00:00Z`);
    d.setUTCFullYear(d.getUTCFullYear() + years);
    return d.toISOString().slice(0, 10);
}

const unitWord = (t: PayType | null) => (t === 'hourly' ? 'hours' : 'sessions');

function isRealDate(value: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [y, m, d] = value.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** A money amount with at most 2 decimals within [min, 99,999,999]; returns the message, or undefined when valid. */
function amountError(text: string, label: string, min = 0.01): string | undefined {
    const s = text.trim();
    if (!s) return `Enter the ${label.toLowerCase()}.`;
    const n = Number(s);
    if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(s) || !Number.isFinite(n)) return `${label} must be a number.`;
    if (n < min || n > MAX_AMOUNT) return min > 0 ? `${label} must be more than 0 and at most 99,999,999.` : `${label} must be between 0 and 99,999,999.`;
    if (!/^\+?(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(s)) return `${label} can have at most 2 decimal places.`;
    return undefined;
}

interface LineDraft { name: string; amount: string }
type Errors = Record<string, string | undefined>;

/** Validates allowance / deduction rows (same rules as the API); writes errors under `${prefix}.${i}.name|amount`. */
function validateLines(lines: LineDraft[], label: string, prefix: string, errs: Errors): Line[] {
    if (lines.length > MAX_LINES) errs[prefix] = `At most ${MAX_LINES} ${label.toLowerCase()}s.`;
    return lines.map((l, i) => {
        const name = l.name.trim();
        if (name.length < 1 || name.length > 60) errs[`${prefix}.${i}.name`] = 'Name must be 1–60 characters.';
        const err = amountError(l.amount, 'Amount');
        if (err) errs[`${prefix}.${i}.amount`] = err;
        return { name, amount: Number(l.amount) || 0 };
    });
}

const hasErrors = (e: Errors) => Object.values(e).some(Boolean);
const toDrafts = (lines: Line[] | null | undefined): LineDraft[] => (lines ?? []).map(l => ({ name: l.name, amount: String(l.amount) }));

function LinesEditor({ label, lines, onChange, prefix, errors, currency }: {
    label: string; lines: LineDraft[]; onChange: (lines: LineDraft[]) => void; prefix: string; errors: Errors; currency: string;
}) {
    const update = (i: number, patch: Partial<LineDraft>) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
    return (
        <div style={{ border: '1px solid var(--cs-border)', borderRadius: '10px', padding: '6px 8px 6px 14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: lines.length ? '6px' : 0 }}>
                <span className="cs-label" style={{ margin: 0 }}>{label}s <span style={{ color: 'var(--cs-text-muted)', fontWeight: 400 }}>{lines.length ? `(${lines.length}/${MAX_LINES})` : '(optional)'}</span></span>
                <button type="button" className="btn-ghost" style={{ padding: '4px 8px', fontSize: '12px', color: 'var(--cs-primary)' }} disabled={lines.length >= MAX_LINES}
                    onClick={() => onChange([...lines, { name: '', amount: '' }])}>
                    <Plus size={13} /> Add {label.toLowerCase()}
                </button>
            </div>
            {lines.map((l, i) => (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 140px 34px', gap: '8px', marginBottom: '8px', alignItems: 'start' }}>
                    <div>
                        <input className="cs-input" maxLength={60} placeholder={label === 'Allowance' ? 'e.g. Travel' : 'e.g. Advance recovery'} value={l.name}
                            style={invalidStyle(errors[`${prefix}.${i}.name`])} onChange={e => update(i, { name: e.target.value })} aria-label={`${label} ${i + 1} name`} />
                        <FieldError message={errors[`${prefix}.${i}.name`]} />
                    </div>
                    <div>
                        <input className="cs-input" inputMode="decimal" placeholder={`0.00 ${currency}`} value={l.amount}
                            style={invalidStyle(errors[`${prefix}.${i}.amount`])} onChange={e => update(i, { amount: e.target.value })} aria-label={`${label} ${i + 1} amount`} />
                        <FieldError message={errors[`${prefix}.${i}.amount`]} />
                    </div>
                    <button type="button" className="btn-ghost" style={{ padding: '8px', color: 'var(--cs-danger)' }} title={`Remove ${label.toLowerCase()}`}
                        onClick={() => onChange(lines.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
                </div>
            ))}
            <FieldError message={errors[prefix]} />
        </div>
    );
}

function ErrorBox({ message }: { message: string | null }) {
    if (!message) return null;
    return (
        <div role="alert" style={{ marginTop: '14px', padding: '10px 12px', borderRadius: '10px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', color: 'var(--cs-danger)', fontSize: '13px' }}>
            {message}
        </div>
    );
}

function StatCard({ label, value, sub, icon: Icon, color }: { label: string; value: string; sub?: string; icon: React.ElementType; color: string }) {
    return (
        <div className="cs-card" style={{ padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '16px', borderRadius: '16px' }}>
            <div style={{ width: 44, height: 44, borderRadius: '12px', background: `${color}1A`, border: `1px solid ${color}40`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon size={21} color={color} />
            </div>
            <div>
                <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--cs-text-primary)', lineHeight: 1.15 }}>{value}</div>
                <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)', fontWeight: 600, marginTop: '3px' }}>{label}</div>
                {sub && <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)', marginTop: '2px' }}>{sub}</div>}
            </div>
        </div>
    );
}

const actionsStyle = { display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '18px', flexWrap: 'wrap' as const };

// ===================================================================== Salary structures

interface SalaryForm {
    member: StaffSalary;
    payType: PayType;
    baseAmount: string;
    allowances: LineDraft[];
    deductions: LineDraft[];
    effectiveFrom: string;
    paymentMethod: string;
    notes: string;
}

function StructuresTab({ canWrite, canManage, currency }: { canWrite: boolean; canManage: CanManage; currency: string }) {
    const { data, error, reload } = useApi<StaffSalary[]>('/salaries?view=structures');
    const money = (v: number) => formatMoney(v, currency, 2);
    const [search, setSearch] = useState('');
    const [role, setRole] = useState('all');
    const [allocation, setAllocation] = useState<'all' | 'allocated' | 'not'>('all');
    const [page, setPage] = useState(1);
    const [form, setForm] = useState<SalaryForm | null>(null);
    const [errors, setErrors] = useState<Errors>({});
    const [formError, setFormError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [historyFor, setHistoryFor] = useState<StaffSalary | null>(null);

    const staff = useMemo(() => data ?? [], [data]);
    const roles = useMemo(() => Array.from(new Set(staff.map(s => s.role))).sort(), [staff]);
    const filtered = staff.filter(s => {
        const q = search.trim().toLowerCase();
        if (q && ![s.fullName, s.email, s.title, s.branchName].some(v => v?.toLowerCase().includes(q))) return false;
        if (role !== 'all' && s.role !== role) return false;
        if (allocation === 'allocated' && !s.salary) return false;
        if (allocation === 'not' && s.salary) return false;
        return true;
    });
    const notAllocated = staff.filter(s => s.isActive && !s.salary).length;
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const currentPage = Math.min(page, totalPages);
    const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

    const open = (m: StaffSalary) => {
        const s = m.salary;
        setForm({
            member: m, payType: s?.payType ?? 'monthly', baseAmount: s ? String(s.baseAmount) : '', allowances: toDrafts(s?.allowances), deductions: toDrafts(s?.deductions),
            effectiveFrom: s?.effectiveFrom ?? localToday(), paymentMethod: s?.paymentMethod ?? 'Bank Transfer', notes: s?.notes ?? '',
        });
        setErrors({});
        setFormError(null);
    };
    const patch = (p: Partial<SalaryForm>) => setForm(f => (f ? { ...f, ...p } : f));

    const today = localToday();
    const minEffective = shiftYears(today, -2);
    const maxEffective = shiftYears(today, 1);

    const save = async () => {
        if (!form || saving) return;
        const errs: Errors = {};
        const meta = PAY_TYPES.find(t => t.value === form.payType)!;
        errs.baseAmount = amountError(form.baseAmount, meta.base);
        const allowances = validateLines(form.allowances, 'Allowance', 'allowances', errs);
        const deductions = validateLines(form.deductions, 'Deduction', 'deductions', errs);
        const base = Number(form.baseAmount) || 0;
        if (form.payType === 'monthly' && !errs.baseAmount && total(deductions) > round2(base + total(allowances))) {
            errs.deductions = 'Deductions cannot be more than the salary plus allowances.';
        }
        if (!isRealDate(form.effectiveFrom)) errs.effectiveFrom = 'Enter a valid date.';
        else if (form.effectiveFrom < minEffective && form.effectiveFrom !== form.member.salary?.effectiveFrom) errs.effectiveFrom = 'Effective from cannot be more than 2 years ago.';
        else if (form.effectiveFrom > maxEffective) errs.effectiveFrom = 'Effective from cannot be more than a year ahead.';
        if (!PAYMENT_METHODS.includes(form.paymentMethod)) errs.paymentMethod = 'Choose a payment method.';
        if (form.notes.trim().length > 500) errs.notes = 'Notes can be at most 500 characters.';
        setErrors(errs);
        if (hasErrors(errs)) return;
        setSaving(true);
        setFormError(null);
        try {
            const result = await api<{ unchanged?: boolean }>('/salaries', {
                method: 'PUT',
                body: JSON.stringify({
                    action: 'set_salary', membershipId: form.member.membershipId, payType: form.payType, baseAmount: base, allowances, deductions,
                    effectiveFrom: form.effectiveFrom, paymentMethod: form.paymentMethod, notes: form.notes.trim() || null,
                }),
            });
            const name = form.member.fullName;
            setForm(null);
            reload();
            void successDialog(result?.unchanged ? 'No changes' : 'Salary saved',
                result?.unchanged ? `${name}'s salary is the same as before, so nothing was added to the history.` : `${name}'s salary structure is updated.`);
        } catch (err) {
            setFormError((err as Error).message);
        } finally {
            setSaving(false);
        }
    };

    // Live preview of the form
    const preview = form ? (() => {
        const base = Number(form.baseAmount) || 0;
        const allow = total(form.allowances);
        const ded = total(form.deductions);
        return { base, allow, ded, net: round2(base + allow - ded) };
    })() : null;
    const headline = preview ? (form?.payType === 'monthly' ? preview.net : preview.base) : 0;
    const formMeta = form ? PAY_TYPES.find(t => t.value === form.payType)! : null;

    if (!data) return <PageState error={error} />;

    return (
        <>
            {error && <div className="cs-card" style={{ padding: '12px 16px', marginBottom: '16px', color: 'var(--cs-danger)', fontSize: '13px' }}>Unable to refresh: {error}</div>}
            {notAllocated > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 16px', marginBottom: '16px', borderRadius: '12px', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.3)', color: '#B45309', fontSize: '13px' }}>
                    <AlertTriangle size={16} /> {notAllocated} active staff member{notAllocated === 1 ? ' has' : 's have'} no salary allocated and will be left out of payroll.
                </div>
            )}
            <div className="cs-card" style={{ overflow: 'hidden', borderRadius: '16px' }}>
                <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--cs-border)', display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)', borderRadius: '10px', padding: '0 10px', height: 38, width: 260 }}>
                        <Search size={14} color="var(--cs-text-muted)" />
                        <input className="cs-input" placeholder="Search name, email, branch" style={{ background: 'none', border: 'none', padding: 0, boxShadow: 'none', fontSize: '13px', width: '100%' }}
                            value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
                    </div>
                    <select className="cs-input" aria-label="Role" style={{ height: 38, width: 170, fontSize: '13px' }} value={role} onChange={e => { setRole(e.target.value); setPage(1); }}>
                        <option value="all">All roles</option>
                        {roles.map(r => <option key={r} value={r}>{ROLE_LABELS[r] ?? r}</option>)}
                    </select>
                    <div className="tab-list">
                        {([['all', 'All'], ['allocated', 'Allocated'], ['not', 'Not allocated']] as const).map(([v, l]) => (
                            <button key={v} type="button" className={`tab-trigger${allocation === v ? ' active' : ''}`} onClick={() => { setAllocation(v); setPage(1); }}>{l}</button>
                        ))}
                    </div>
                </div>
                <div style={{ overflowX: 'auto' }}>
                    <table className="cs-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                            <tr>
                                <th>Staff</th><th>Role &amp; branch</th><th>Pay type</th>
                                <th style={{ textAlign: 'right' }}>Base</th><th style={{ textAlign: 'right' }}>Allowances</th><th style={{ textAlign: 'right' }}>Deductions</th>
                                <th style={{ textAlign: 'right' }}>Net (monthly)</th><th style={{ textAlign: 'right' }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.length === 0 && <tr><td colSpan={8} style={{ textAlign: 'center', padding: '32px', color: 'var(--cs-text-muted)' }}>No staff match these filters.</td></tr>}
                            {rows.map(m => {
                                const s = m.salary;
                                const allow = s ? total(s.allowances) : 0;
                                const ded = s ? total(s.deductions) : 0;
                                const unit = s ? PAY_TYPES.find(t => t.value === s.payType)?.unit : '';
                                return (
                                    <tr key={m.membershipId} style={m.isActive ? undefined : { opacity: 0.6 }}>
                                        <td>
                                            <div style={{ fontWeight: 600 }}>{m.fullName} {!m.isActive && <span className="badge badge-secondary" style={{ marginLeft: 4 }}>Inactive</span>}</div>
                                            <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)', overflowWrap: 'anywhere' }}>{[m.title, m.email].filter(Boolean).join(' · ') || '—'}</div>
                                        </td>
                                        <td>
                                            <div>{ROLE_LABELS[m.role] ?? m.role}</div>
                                            <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)' }}>{m.branchName ?? 'All branches'}</div>
                                        </td>
                                        {s ? (
                                            <>
                                                <td>
                                                    <div>{PAY_TYPE_LABEL[s.payType]}</div>
                                                    <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)', whiteSpace: 'nowrap' }}>From {formatDate(s.effectiveFrom)}</div>
                                                </td>
                                                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{money(s.baseAmount)}{s.payType !== 'monthly' && <span style={{ color: 'var(--cs-text-muted)', fontSize: '11.5px' }}> /{unit}</span>}</td>
                                                <td style={{ textAlign: 'right', whiteSpace: 'nowrap', color: allow ? '#047857' : undefined }}>{allow ? `+${money(allow)}` : '—'}</td>
                                                <td style={{ textAlign: 'right', whiteSpace: 'nowrap', color: ded ? 'var(--cs-danger)' : undefined }}>{ded ? `−${money(ded)}` : '—'}</td>
                                                <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 700 }}>
                                                    {s.payType === 'monthly' ? money(round2(s.baseAmount + allow - ded)) : <span style={{ fontWeight: 400, fontSize: '12px', color: 'var(--cs-text-muted)' }}>Rate × {unit}s</span>}
                                                </td>
                                            </>
                                        ) : (
                                            <td colSpan={5}><span className="badge badge-warning">Not allocated</span></td>
                                        )}
                                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                            <div style={{ display: 'inline-flex', gap: '6px' }}>
                                                {canWrite && canManage(m) && (
                                                    <button type="button" className={s ? 'btn-secondary' : 'btn-primary'} style={{ padding: '5px 10px', fontSize: '12px' }} title={s ? 'Edit salary' : 'Allocate salary'} onClick={() => open(m)}>
                                                        {s ? <><Pencil size={13} /> Edit</> : <><Plus size={13} /> Allocate</>}
                                                    </button>
                                                )}
                                                {s && <button type="button" className="btn-ghost" style={{ padding: '5px 8px' }} title="Salary history" onClick={() => setHistoryFor(m)}><History size={14} /></button>}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                <Pagination currentPage={currentPage} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} recordLabel="staff" />
            </div>

            {form && formMeta && preview && (
                <Modal title={`${form.member.salary ? 'Edit' : 'Allocate'} salary — ${form.member.fullName}`} onClose={() => { if (!saving) setForm(null); }} maxWidth={540} className="salary-modal">
                    <div className="salary-form">
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', padding: '10px 14px', borderRadius: '10px', background: '#EEF2FF', border: '1px solid #C7D2FE' }}>
                            <div style={{ fontSize: '12.5px', color: 'var(--cs-text-secondary)' }}>
                                <strong style={{ color: 'var(--cs-text-primary)' }}>{ROLE_LABELS[form.member.role] ?? form.member.role}</strong> · {form.member.branchName ?? 'All branches'}
                            </div>
                            <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                <span style={{ fontSize: '11.5px', color: '#4338CA', marginRight: '6px' }}>{form.payType === 'monthly' ? 'Net pay:' : `Rate / ${formMeta.unit}:`}</span>
                                <strong style={{ fontSize: '15px', color: '#312E81' }}>{money(headline)}</strong>
                            </div>
                        </div>
                        {form.payType === 'monthly' && preview.net < 0 && (
                            <div style={{ fontSize: '12px', color: 'var(--cs-danger)' }}>Deductions are more than the salary plus allowances.</div>
                        )}
                        <div>
                            <span className="cs-label">Pay type *</span>
                            <div className="salary-pay-types" role="group" aria-label="Pay type">
                                {PAY_TYPES.map(t => (
                                    <button key={t.value} type="button" aria-pressed={form.payType === t.value}
                                        onClick={() => { patch({ payType: t.value }); setErrors(er => ({ ...er, baseAmount: undefined, deductions: undefined })); }}>{t.label}</button>
                                ))}
                            </div>
                            {form.payType !== 'monthly' && (
                                <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', marginTop: '6px' }}>
                                    You enter the {unitWord(form.payType)} worked on each month&apos;s payslip.
                                </div>
                            )}
                        </div>
                        <div>
                            <label className="cs-label" htmlFor="salary-base">{formMeta.base} ({currency}) *</label>
                            <input id="salary-base" className="cs-input" inputMode="decimal" placeholder="0.00" value={form.baseAmount} style={{ fontSize: '15px', fontWeight: 600, ...invalidStyle(errors.baseAmount) }}
                                onChange={e => { patch({ baseAmount: e.target.value }); setErrors(er => ({ ...er, baseAmount: undefined })); }} />
                            <FieldError message={errors.baseAmount} />
                        </div>
                        <LinesEditor label="Allowance" lines={form.allowances} prefix="allowances" errors={errors} currency={currency}
                            onChange={l => { patch({ allowances: l }); setErrors({}); }} />
                        <LinesEditor label="Deduction" lines={form.deductions} prefix="deductions" errors={errors} currency={currency}
                            onChange={l => { patch({ deductions: l }); setErrors({}); }} />
                        <div className="salary-pair">
                            <div>
                                <label className="cs-label" htmlFor="salary-from">Effective from *</label>
                                <input id="salary-from" type="date" className="cs-input" min={form.member.salary && form.member.salary.effectiveFrom < minEffective ? form.member.salary.effectiveFrom : minEffective} max={maxEffective} value={form.effectiveFrom} style={invalidStyle(errors.effectiveFrom)}
                                    onChange={e => { patch({ effectiveFrom: e.target.value }); setErrors(er => ({ ...er, effectiveFrom: undefined })); }} />
                                <FieldError message={errors.effectiveFrom} />
                            </div>
                            <div>
                                <span className="cs-label">Payment method *</span>
                                <SelectMenu required label="Payment method" placeholder="Select payment method" value={form.paymentMethod}
                                    options={PAYMENT_METHODS.map(m => ({ value: m, label: m }))} onChange={v => patch({ paymentMethod: v })} />
                                <FieldError message={errors.paymentMethod} />
                            </div>
                        </div>
                        <div>
                            <label className="cs-label" htmlFor="salary-notes">Notes <span style={{ color: 'var(--cs-text-muted)', fontWeight: 400 }}>(optional)</span></label>
                            <textarea id="salary-notes" className="cs-input no-scrollbar" rows={2} maxLength={500} value={form.notes} style={{ height: 'auto', minHeight: 56, resize: 'none', ...invalidStyle(errors.notes) }} onChange={e => patch({ notes: e.target.value })} />
                            <FieldError message={errors.notes} />
                        </div>
                    </div>
                    <div className="salary-modal-foot">
                        <ErrorBox message={formError} />
                        <div className="cs-modal-actions" style={{ ...actionsStyle, marginTop: formError ? '12px' : 0 }}>
                            <button type="button" className="btn-secondary" onClick={() => setForm(null)} disabled={saving}>Cancel</button>
                            <button type="button" className="btn-primary" onClick={() => void save()} disabled={saving}>{saving && <Loader2 size={14} className="animate-spin" />} {saving ? 'Saving…' : 'Save salary'}</button>
                        </div>
                    </div>
                </Modal>
            )}

            {historyFor && <HistoryModal member={historyFor} currency={currency} onClose={() => setHistoryFor(null)} />}
        </>
    );
}

function HistoryModal({ member, currency, onClose }: { member: StaffSalary; currency: string; onClose: () => void }) {
    const { data, error } = useApi<HistoryRow[]>(`/salaries?view=history&membershipId=${encodeURIComponent(member.membershipId)}`);
    const money = (v: number) => formatMoney(v, currency, 2);
    return (
        <Modal title={`Salary history — ${member.fullName}`} onClose={onClose} maxWidth={960}>
            {!data ? <PageState error={error} /> : data.length === 0 ? (
                <div style={{ padding: '24px', textAlign: 'center', color: 'var(--cs-text-muted)', fontSize: '13px' }}>No salary has been allocated yet.</div>
            ) : (
                <div>
                    <table className="cs-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                            <tr>
                                <th style={{ padding: '10px 10px' }}>Effective from</th>
                                <th style={{ padding: '10px 10px' }}>Pay type</th>
                                <th style={{ padding: '10px 10px', textAlign: 'right' }}>Base</th>
                                <th style={{ padding: '10px 10px' }}>Allowances</th>
                                <th style={{ padding: '10px 10px' }}>Deductions</th>
                                <th style={{ padding: '10px 10px' }}>Method</th>
                                <th style={{ padding: '10px 10px', textAlign: 'right' }}>Changed on</th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.map(h => (
                                <tr key={h.salaryId}>
                                    <td style={{ padding: '10px 10px', whiteSpace: 'nowrap' }}>{formatDate(h.effectiveFrom)} {h.isCurrent && <span className="badge badge-success" style={{ marginLeft: 4 }}>Current</span>}</td>
                                    <td style={{ padding: '10px 10px', whiteSpace: 'nowrap' }}>{PAY_TYPE_LABEL[h.payType]}</td>
                                    <td style={{ padding: '10px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}>{money(h.baseAmount)}</td>
                                    <td style={{ padding: '10px 10px', fontSize: '12px' }}>{h.allowances?.length ? h.allowances.map(l => `${l.name}: ${money(l.amount)}`).join(', ') : '—'}</td>
                                    <td style={{ padding: '10px 10px', fontSize: '12px' }}>{h.deductions?.length ? h.deductions.map(l => `${l.name}: ${money(l.amount)}`).join(', ') : '—'}</td>
                                    <td style={{ padding: '10px 10px', whiteSpace: 'nowrap' }}>{h.paymentMethod}</td>
                                    <td style={{ padding: '10px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}>{formatDate(h.createdAt)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </Modal>
    );
}

// ===================================================================== Monthly payroll

interface AdjustForm { payout: Payout; units: string; allowances: LineDraft[]; deductions: LineDraft[]; notes: string }
interface PayForm { payouts: Payout[]; paidOn: string; paymentMethod: string; reference: string }

function PayrollTab({ canWrite, canManage, currency, academy }: { canWrite: boolean; canManage: CanManage; currency: string; academy: PayslipAcademy }) {
    const thisMonth = localToday().slice(0, 7);
    const [month, setMonth] = useState(thisMonth);
    const validMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
    const { data, error, reload } = useApi<Payroll>(validMonth ? `/salaries?view=payroll&month=${month}` : null);
    const money = (v: number) => formatMoney(v, currency, 2);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [busy, setBusy] = useState<string | null>(null);
    const [page, setPage] = useState(1);
    const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'paid'>('all');
    const [adjust, setAdjust] = useState<AdjustForm | null>(null);
    const [pay, setPay] = useState<PayForm | null>(null);
    const [errors, setErrors] = useState<Errors>({});
    const [modalError, setModalError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    // Only data for the month on screen counts (the previous month stays visible while the new one loads)
    const current = data && data.month === month ? data : null;
    const payouts = useMemo(() => current?.payouts ?? [], [current]);
    const pendingIds = new Set(payouts.filter(p => p.status === 'pending').map(p => p.payoutId));
    const chosen = payouts.filter(p => selected.has(p.payoutId) && pendingIds.has(p.payoutId));
    const missingUnits = payouts.filter(needsUnits);
    // Paid / pending filter for the table (the summary cards keep showing the whole month)
    const listed = statusFilter === 'all' ? payouts : payouts.filter(p => p.status === statusFilter);
    const totalPages = Math.max(1, Math.ceil(listed.length / PAGE_SIZE));
    const currentPage = Math.min(page, totalPages);
    const rows = listed.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
    const isFuture = month > thisMonth;

    const changeMonth = (m: string) => { setMonth(m); setSelected(new Set()); setPage(1); };
    const toggle = (id: string) => setSelected(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    const payable = (p: Payout) => p.status === 'pending' && !needsUnits(p) && p.netAmount > 0 && canManage(p);
    const selectablePage = rows.filter(payable);
    const allPageSelected = selectablePage.length > 0 && selectablePage.every(p => selected.has(p.payoutId));

    const generate = async () => {
        if (busy) return;
        if (isFuture) { await errorDialog('Payroll can only be generated for the current or a past month.'); return; }
        const ok = await confirmDialog(`Generate payroll for ${monthName(month)}?`,
            'A pending payslip is created for every active staff member with a salary in effect that month. Existing payslips are kept.', 'Generate');
        if (!ok) return;
        setBusy('generate');
        try {
            const r = await api<{ created: number }>('/salaries', { method: 'POST', body: JSON.stringify({ action: 'generate', month }) });
            reload();
            await successDialog(r.created > 0 ? `${r.created} payslip${r.created === 1 ? '' : 's'} created` : 'No new payslips',
                r.created > 0 ? undefined : 'Everyone with a salary already has a payslip for this month, or no salaries are allocated.');
        } catch (err) {
            await errorDialog((err as Error).message, 'Could not generate payroll');
        } finally {
            setBusy(null);
        }
    };

    const runAction = async (p: Payout, action: 'cancel' | 'undo_payment') => {
        if (busy) return;
        const ok = action === 'cancel'
            ? await confirmDialog(`Cancel ${p.fullName}'s payslip?`, `The ${monthName(month)} payslip is removed. You can generate it again later.`, 'Cancel payslip', { icon: 'warning', cancelText: 'Keep' })
            : await confirmDialog(`Undo ${p.fullName}'s payment?`, 'The payslip goes back to pending and its salary expense is voided.', 'Undo payment', { icon: 'warning', cancelText: 'Keep' });
        if (!ok) return;
        setBusy(p.payoutId);
        try {
            await api('/salaries', { method: 'PUT', body: JSON.stringify({ action, payoutId: p.payoutId }) });
            setSelected(s => { const n = new Set(s); n.delete(p.payoutId); return n; });
            reload();
            void successDialog(action === 'cancel' ? 'Payslip cancelled' : 'Payment undone');
        } catch (err) {
            await errorDialog((err as Error).message);
        } finally {
            setBusy(null);
        }
    };

    const openAdjust = (p: Payout) => {
        setAdjust({ payout: p, units: p.units != null ? String(p.units) : '', allowances: toDrafts(p.allowances), deductions: toDrafts(p.deductions), notes: p.notes ?? '' });
        setErrors({});
        setModalError(null);
    };
    const openPay = (list: Payout[]) => {
        const blocked = list.filter(needsUnits);
        if (blocked.length) {
            void errorDialog(`Enter the ${unitWord(blocked[0].payType)} for ${blocked.map(b => b.fullName).join(', ')} (Adjust) before paying.`, 'Hours or sessions needed');
            return;
        }
        const methods = Array.from(new Set(list.map(p => p.paymentMethod).filter(Boolean)));
        const today = localToday();
        setPay({ payouts: list, paidOn: today < `${month}-01` ? `${month}-01` : today, paymentMethod: methods.length === 1 && PAYMENT_METHODS.includes(methods[0]!) ? methods[0]! : 'Bank Transfer', reference: '' });
        setErrors({});
        setModalError(null);
    };

    const adjustPreview = adjust ? (() => {
        const p = adjust.payout;
        const units = Number(adjust.units) || 0;
        const gross = !p.payType || p.payType === 'monthly' ? p.grossAmount : round2((p.baseAmount ?? 0) * units);
        const allow = total(adjust.allowances);
        const ded = total(adjust.deductions);
        return { gross, allow, ded, net: round2(gross + allow - ded) };
    })() : null;

    const saveAdjust = async () => {
        if (!adjust || !adjustPreview || saving) return;
        const p = adjust.payout;
        const errs: Errors = {};
        const hourly = !!p.payType && p.payType !== 'monthly';
        if (hourly) {
            const s = adjust.units.trim();
            if (!s) errs.units = `Enter the ${unitWord(p.payType)}.`;
            else if (!/^\+?(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(s)) errs.units = 'Enter a number with at most 2 decimal places.';
            else if (Number(s) > 1000) errs.units = 'Must be between 0 and 1000.';
        }
        const allowances = validateLines(adjust.allowances, 'Allowance', 'allowances', errs);
        const deductions = validateLines(adjust.deductions, 'Deduction', 'deductions', errs);
        if (!hasErrors(errs) && adjustPreview.net < 0) {
            errs.deductions = hourly
                ? `Deductions are more than the pay for these ${unitWord(p.payType)} plus allowances. Enter the ${unitWord(p.payType)} worked or reduce the deductions.`
                : 'Deductions cannot be more than the gross pay plus allowances.';
        }
        if (adjust.notes.trim().length > 500) errs.notes = 'Notes can be at most 500 characters.';
        setErrors(errs);
        if (hasErrors(errs)) return;
        setSaving(true);
        setModalError(null);
        try {
            await api('/salaries', {
                method: 'PUT',
                body: JSON.stringify({ action: 'adjust', payoutId: p.payoutId, ...(hourly ? { units: Number(adjust.units) } : {}), allowances, deductions, notes: adjust.notes.trim() || null }),
            });
            setAdjust(null);
            reload();
            void successDialog('Payslip updated');
        } catch (err) {
            setModalError((err as Error).message);
        } finally {
            setSaving(false);
        }
    };

    const savePay = async () => {
        if (!pay || saving) return;
        const errs: Errors = {};
        const today = localToday();
        if (!isRealDate(pay.paidOn)) errs.paidOn = 'Enter a valid date.';
        else if (pay.paidOn > today) errs.paidOn = 'Paid on cannot be in the future.';
        else if (pay.paidOn < `${month}-01`) errs.paidOn = 'Paid on cannot be before the payroll month.';
        if (!PAYMENT_METHODS.includes(pay.paymentMethod)) errs.paymentMethod = 'Choose a payment method.';
        if (pay.reference.trim().length > 80) errs.reference = 'Reference can be at most 80 characters.';
        setErrors(errs);
        if (hasErrors(errs)) return;
        setSaving(true);
        setModalError(null);
        try {
            const r = await api<{ paid: number }>('/salaries', {
                method: 'PUT',
                body: JSON.stringify({ action: 'pay', payoutIds: pay.payouts.map(p => p.payoutId), paidOn: pay.paidOn, paymentMethod: pay.paymentMethod, reference: pay.reference.trim() || null }),
            });
            setPay(null);
            setSelected(new Set());
            reload();
            void successDialog(`${r.paid} payslip${r.paid === 1 ? '' : 's'} paid`, 'Each payment is recorded as a Salaries expense.');
        } catch (err) {
            setModalError((err as Error).message);
        } finally {
            setSaving(false);
        }
    };

    const print = (p: Payout) => {
        if (!printPayslip(p, academy)) void errorDialog('Allow pop-ups for this site to print the payslip.', 'Pop-up blocked');
    };

    return (
        <>
            <div className="cs-card" style={{ padding: '14px 18px', marginBottom: '16px', display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
                <CalendarDays size={16} color="var(--cs-text-muted)" />
                <label className="cs-label" style={{ margin: 0 }} htmlFor="payroll-month">Payroll month</label>
                <input id="payroll-month" type="month" className="cs-input" style={{ height: 38, width: 170, fontSize: '13px' }} value={month}
                    onChange={e => { if (e.target.value) changeMonth(e.target.value); }} />
                {month !== thisMonth && <button type="button" className="btn-ghost" style={{ fontSize: '12.5px' }} onClick={() => changeMonth(thisMonth)}>This month</button>}
                <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {canWrite && chosen.length > 0 && (
                        <button type="button" className="btn-primary" onClick={() => openPay(chosen)} disabled={busy !== null}>
                            <Banknote size={14} /> Pay selected ({chosen.length}) · {money(total(chosen.map(p => ({ amount: p.netAmount }))))}
                        </button>
                    )}
                    {canWrite && (
                        <button type="button" className={chosen.length ? 'btn-secondary' : 'btn-primary'} onClick={() => void generate()} disabled={busy !== null || isFuture || !validMonth}
                            title={isFuture ? 'Only the current or a past month' : undefined}>
                            {busy === 'generate' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Generate payroll
                        </button>
                    )}
                </div>
                {isFuture && <div style={{ width: '100%', fontSize: '12.5px', color: '#B45309' }}>Payroll can only be generated for the current or a past month.</div>}
            </div>

            {!current ? <PageState error={validMonth ? error : 'Choose a valid month.'} /> : (
                <>
                    {error && <div className="cs-card" style={{ padding: '12px 16px', marginBottom: '16px', color: 'var(--cs-danger)', fontSize: '13px' }}>Unable to refresh: {error}</div>}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px', marginBottom: '16px' }}>
                        <StatCard label="Staff on payroll" value={String(current.summary.count)} sub={monthName(month)} icon={Users} color="#6366F1" />
                        <StatCard label="Total net pay" value={money(current.summary.totalNet)} icon={Wallet} color="#0EA5E9" />
                        <StatCard label="Paid" value={money(current.summary.paid)} sub={`${payouts.filter(p => p.status === 'paid').length} payslips`} icon={CheckCircle2} color="#10B981" />
                        <StatCard label="Pending" value={money(current.summary.pending)} sub={`${pendingIds.size} payslips`} icon={Clock} color="#F59E0B" />
                    </div>

                    {missingUnits.length > 0 && (
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '12px 16px', marginBottom: '16px', borderRadius: '12px', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.3)', color: '#B45309', fontSize: '13px' }}>
                            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                            <span>
                                {missingUnits.length} hourly or per-session payslip{missingUnits.length === 1 ? ' needs' : 's need'} hours or sessions before {missingUnits.length === 1 ? 'it' : 'they'} can be paid:{' '}
                                <b>{missingUnits.map(p => p.fullName).join(', ')}</b>. Use <b>Adjust</b> to enter them.
                            </span>
                        </div>
                    )}

                    {payouts.length > 0 && (
                        <div className="flex flex-wrap gap-2 mb-3" role="tablist" aria-label="Payslip status">
                            {([['all', 'All'], ['pending', 'Pending'], ['paid', 'Paid']] as const).map(([id, label]) => {
                                const n = id === 'all' ? payouts.length : payouts.filter(p => p.status === id).length;
                                const on = statusFilter === id;
                                return (
                                    <button key={id} type="button" role="tab" aria-selected={on} onClick={() => { setStatusFilter(id); setPage(1); }}
                                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${on ? 'text-white' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
                                        style={on ? { background: 'var(--cs-primary)', borderColor: 'var(--cs-primary)' } : undefined}>
                                        {label} ({n})
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    <div className="cs-card" style={{ overflow: 'hidden', borderRadius: '16px' }}>
                        <div style={{ overflowX: 'auto' }}>
                            <table className="cs-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                                <thead>
                                    <tr>
                                        {canWrite && (
                                            <th style={{ width: 36 }}>
                                                <input type="checkbox" aria-label="Select all payable on this page" checked={allPageSelected} disabled={selectablePage.length === 0}
                                                    onChange={() => setSelected(s => {
                                                        const n = new Set(s);
                                                        selectablePage.forEach(p => (allPageSelected ? n.delete(p.payoutId) : n.add(p.payoutId)));
                                                        return n;
                                                    })} />
                                            </th>
                                        )}
                                        <th>Staff</th><th>Pay type</th><th style={{ textAlign: 'right' }}>Gross</th><th style={{ textAlign: 'right' }}>Allowances</th>
                                        <th style={{ textAlign: 'right' }}>Deductions</th><th style={{ textAlign: 'right' }}>Net pay</th><th>Status</th><th style={{ textAlign: 'right' }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.length === 0 && payouts.length > 0 && (
                                        <tr><td colSpan={canWrite ? 9 : 8} style={{ textAlign: 'center', padding: '32px', color: 'var(--cs-text-muted)' }}>
                                            No {statusFilter} payslips for {monthName(month)}.
                                        </td></tr>
                                    )}
                                    {payouts.length === 0 && (
                                        <tr><td colSpan={canWrite ? 9 : 8} style={{ textAlign: 'center', padding: '32px', color: 'var(--cs-text-muted)' }}>
                                            No payslips for {monthName(month)}.{canWrite && !isFuture ? ' Use "Generate payroll" to create them for staff with an allocated salary.' : ''}
                                        </td></tr>
                                    )}
                                    {rows.map(p => {
                                        const missing = needsUnits(p);
                                        const allow = total(p.allowances ?? []);
                                        const ded = total(p.deductions ?? []);
                                        const rowBusy = busy === p.payoutId;
                                        const manage = canWrite && canManage(p);
                                        const zeroPay = p.status === 'pending' && !missing && !(p.netAmount > 0);
                                        return (
                                            <tr key={p.payoutId}>
                                                {canWrite && (
                                                    <td>
                                                        {p.status === 'pending' && manage && (
                                                            <input type="checkbox" aria-label={`Select ${p.fullName}`} checked={selected.has(p.payoutId)} disabled={!payable(p)}
                                                                title={missing ? `Enter ${unitWord(p.payType)} first` : zeroPay ? 'Net pay is 0' : undefined} onChange={() => toggle(p.payoutId)} />
                                                        )}
                                                    </td>
                                                )}
                                                <td>
                                                    <div style={{ fontWeight: 600 }}>{p.fullName}</div>
                                                    <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)' }}>{[ROLE_LABELS[p.role] ?? p.role, p.title, p.branchName].filter(Boolean).join(' · ')}</div>
                                                </td>
                                                <td>
                                                    <div>{PAY_TYPE_LABEL[p.payType ?? 'monthly']}</div>
                                                    {p.payType && p.payType !== 'monthly' && (
                                                        missing
                                                            ? <div style={{ fontSize: '11.5px', color: '#B45309', fontWeight: 600 }}><AlertTriangle size={11} style={{ display: 'inline', verticalAlign: '-1px' }} /> Enter {unitWord(p.payType)}</div>
                                                            : <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)' }}>{earningLabel(p, currency)}</div>
                                                    )}
                                                </td>
                                                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{money(p.grossAmount)}</td>
                                                <td style={{ textAlign: 'right', whiteSpace: 'nowrap', color: allow ? '#047857' : undefined }}>{allow ? `+${money(allow)}` : '—'}</td>
                                                <td style={{ textAlign: 'right', whiteSpace: 'nowrap', color: ded ? 'var(--cs-danger)' : undefined }}>{ded ? `−${money(ded)}` : '—'}</td>
                                                <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 800 }}>{money(p.netAmount)}</td>
                                                <td>
                                                    {p.status === 'paid'
                                                        ? <><span className="badge badge-success">Paid</span><div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)', marginTop: 2, overflowWrap: 'anywhere' }}>{formatDate(p.paidOn)} · {p.paymentMethod}{p.reference ? ` · ${p.reference}` : ''}</div></>
                                                        : <span className="badge badge-warning">Pending</span>}
                                                </td>
                                                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                    <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                                                        <button type="button" className="btn-ghost" style={{ padding: '5px 8px' }} title="Print payslip" onClick={() => print(p)}><Printer size={14} /></button>
                                                        {manage && p.status === 'pending' && (
                                                            <>
                                                                <button type="button" className="btn-ghost" style={{ padding: '5px 8px', fontSize: '12px' }} onClick={() => openAdjust(p)} disabled={busy !== null}><Pencil size={13} /> Adjust</button>
                                                                <button type="button" className="btn-primary" style={{ padding: '5px 10px', fontSize: '12px' }} onClick={() => openPay([p])} disabled={busy !== null || missing || zeroPay}
                                                                    title={missing ? `Enter ${unitWord(p.payType)} first` : zeroPay ? 'Net pay is 0: adjust the payslip or cancel it' : undefined}><Banknote size={13} /> Pay</button>
                                                                <button type="button" className="btn-ghost" style={{ padding: '5px 8px', color: 'var(--cs-danger)' }} title="Cancel payslip" onClick={() => void runAction(p, 'cancel')} disabled={busy !== null}>
                                                                    {rowBusy ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}
                                                                </button>
                                                            </>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        <Pagination currentPage={currentPage} totalItems={listed.length} pageSize={PAGE_SIZE} onPageChange={setPage} recordLabel="payslips" />
                    </div>
                </>
            )}

            {adjust && adjustPreview && (
                <Modal title="Adjust payslip" onClose={() => { if (!saving) setAdjust(null); }} maxWidth={520}>
                    <div style={{ display: 'grid', gap: '14px' }}>
                        {/* Who and which month, with the live net pay (same strip as the salary pop-up) */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', padding: '10px 14px', borderRadius: '10px', background: '#EEF2FF', border: '1px solid #C7D2FE' }}>
                            <div style={{ minWidth: 0, fontSize: '12.5px', color: 'var(--cs-text-secondary)' }}>
                                <strong style={{ color: 'var(--cs-text-primary)' }}>{adjust.payout.fullName}</strong> · {monthName(month)}
                            </div>
                            <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                <span style={{ fontSize: '11.5px', color: '#4338CA', marginRight: '6px' }}>Net pay:</span>
                                <strong style={{ fontSize: '15px', color: adjustPreview.net < 0 ? 'var(--cs-danger)' : '#312E81' }}>{money(adjustPreview.net)}</strong>
                            </div>
                        </div>
                        {adjust.payout.payType && adjust.payout.payType !== 'monthly' && (
                            <div>
                                <label className="cs-label">{adjust.payout.payType === 'hourly' ? 'Hours worked' : 'Sessions taken'} * <span style={{ fontWeight: 400, color: 'var(--cs-text-muted)' }}>({money(adjust.payout.baseAmount ?? 0)} per {adjust.payout.payType === 'hourly' ? 'hour' : 'session'})</span></label>
                                <input className="cs-input" inputMode="decimal" placeholder="0" value={adjust.units} style={{ maxWidth: 200, ...invalidStyle(errors.units) }}
                                    onChange={e => { setAdjust({ ...adjust, units: e.target.value }); setErrors(er => ({ ...er, units: undefined })); }} />
                                <FieldError message={errors.units} />
                            </div>
                        )}
                        <LinesEditor label="Allowance" lines={adjust.allowances} prefix="allowances" errors={errors} currency={currency} onChange={l => { setAdjust({ ...adjust, allowances: l }); setErrors({}); }} />
                        <LinesEditor label="Deduction" lines={adjust.deductions} prefix="deductions" errors={errors} currency={currency} onChange={l => { setAdjust({ ...adjust, deductions: l }); setErrors({}); }} />
                        <div style={{ display: 'grid', gap: '7px', borderRadius: '12px', border: '1px solid var(--cs-border)', background: 'var(--cs-surface-2)', padding: '12px 14px', fontSize: '13px', fontVariantNumeric: 'tabular-nums' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', color: 'var(--cs-text-secondary)' }}><span>Gross ({earningLabel({ ...adjust.payout, units: Number(adjust.units) || 0 }, currency)})</span><span style={{ color: 'var(--cs-text-primary)', fontWeight: 600 }}>{money(adjustPreview.gross)}</span></div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', color: '#047857' }}><span>Allowances</span><span>+{money(adjustPreview.allow)}</span></div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', color: 'var(--cs-danger)' }}><span>Deductions</span><span>−{money(adjustPreview.ded)}</span></div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontWeight: 800, borderTop: '1px solid var(--cs-border)', marginTop: '2px', paddingTop: '8px' }}>
                                <span>Net pay</span><span style={{ color: adjustPreview.net < 0 ? 'var(--cs-danger)' : undefined }}>{money(adjustPreview.net)}</span>
                            </div>
                        </div>
                        <div>
                            <label className="cs-label">Notes <span style={{ color: 'var(--cs-text-muted)', fontWeight: 400 }}>(optional)</span></label>
                            <textarea className="cs-input no-scrollbar" rows={2} maxLength={500} placeholder="e.g. Bonus for the tournament weekend" value={adjust.notes} style={{ height: 'auto', minHeight: 56, resize: 'none', ...invalidStyle(errors.notes) }} onChange={e => setAdjust({ ...adjust, notes: e.target.value })} />
                            <FieldError message={errors.notes} />
                        </div>
                    </div>
                    <ErrorBox message={modalError} />
                    <div className="cs-modal-actions" style={{ ...actionsStyle, borderTop: '1px solid var(--cs-border)', paddingTop: '16px', marginTop: '16px' }}>
                        <button type="button" className="btn-secondary" onClick={() => setAdjust(null)} disabled={saving}>Cancel</button>
                        <button type="button" className="btn-primary" onClick={() => void saveAdjust()} disabled={saving}>{saving && <Loader2 size={14} className="animate-spin" />} Save payslip</button>
                    </div>
                </Modal>
            )}

            {pay && (
                <Modal title={pay.payouts.length === 1 ? `Pay ${pay.payouts[0].fullName}` : `Pay ${pay.payouts.length} payslips`} onClose={() => { if (!saving) setPay(null); }} maxWidth={520}>
                    <div style={{ borderRadius: '12px', border: '1px solid var(--cs-border)', background: 'var(--cs-surface-2)', padding: '12px 14px', fontSize: '13px', marginBottom: '14px', maxHeight: 180, overflowY: 'auto' }}>
                        {pay.payouts.map(p => (
                            <div key={p.payoutId} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}><span>{p.fullName}</span><span>{money(p.netAmount)}</span></div>
                        ))}
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, borderTop: '1px solid var(--cs-border)', marginTop: '6px', paddingTop: '6px' }}>
                            <span>Total · {monthName(month)}</span><span>{money(total(pay.payouts.map(p => ({ amount: p.netAmount }))))}</span>
                        </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                        <div>
                            <label className="cs-label">Paid on *</label>
                            <input type="date" className="cs-input" min={`${month}-01`} max={localToday()} value={pay.paidOn} style={invalidStyle(errors.paidOn)}
                                onChange={e => { setPay({ ...pay, paidOn: e.target.value }); setErrors(er => ({ ...er, paidOn: undefined })); }} />
                            <FieldError message={errors.paidOn} />
                        </div>
                        <div>
                            <label className="cs-label">Payment method *</label>
                            <select className="cs-input" value={pay.paymentMethod} style={invalidStyle(errors.paymentMethod)} onChange={e => setPay({ ...pay, paymentMethod: e.target.value })}>
                                {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                            </select>
                            <FieldError message={errors.paymentMethod} />
                        </div>
                        <div style={{ gridColumn: '1 / -1' }}>
                            <label className="cs-label">Reference</label>
                            <input className="cs-input" maxLength={80} placeholder="Transaction / cheque no." value={pay.reference} style={invalidStyle(errors.reference)}
                                onChange={e => { setPay({ ...pay, reference: e.target.value }); setErrors(er => ({ ...er, reference: undefined })); }} />
                            <FieldError message={errors.reference} />
                        </div>
                    </div>
                    <div style={{ marginTop: '10px', fontSize: '12px', color: 'var(--cs-text-muted)' }}>Each payment is also recorded in the Expense Tracker under Salaries.</div>
                    <ErrorBox message={modalError} />
                    <div className="cs-modal-actions" style={actionsStyle}>
                        <button type="button" className="btn-secondary" onClick={() => setPay(null)} disabled={saving}>Cancel</button>
                        <button type="button" className="btn-primary" onClick={() => void savePay()} disabled={saving}>{saving && <Loader2 size={14} className="animate-spin" />} Mark as paid</button>
                    </div>
                </Modal>
            )}
        </>
    );
}

// ===================================================================== Page

export default function SalariesPage() {
    const session = useSession();
    const { workspace, currency } = useWorkspace();
    const canWrite = can(session, 'payroll.write');
    const isAdmin = session?.session?.role === 'TenantAdmin';
    const myUserId = session?.user?.userId;
    const canManage: CanManage = row => isAdmin || (row.userId !== myUserId && row.role !== 'TenantAdmin');
    const [tab, setTab] = useState<'structures' | 'payroll'>('structures');
    const org = workspace?.organization;
    const academy: PayslipAcademy = {
        name: org?.name ?? session?.session?.tenantName ?? 'Academy',
        logoUrl: org?.branding?.logoUrl ?? null,
        address: org?.branding?.academyAddress || org?.settings?.address || null,
        phone: org?.branding?.academyPhone || org?.settings?.phone || null,
        email: org?.settings?.email || null,
        currency,
    };

    return (
        <>
            <Topbar title="Staff Salaries" subtitle="Allocate salaries, run monthly payroll and print payslips" />
            <div className="page-body hide-page-scrollbar">
                <div className="tab-list" style={{ marginBottom: '16px', alignSelf: 'flex-start' }}>
                    <button type="button" className={`tab-trigger${tab === 'structures' ? ' active' : ''}`} onClick={() => setTab('structures')}>Salary structures</button>
                    <button type="button" className={`tab-trigger${tab === 'payroll' ? ' active' : ''}`} onClick={() => setTab('payroll')}>Monthly payroll</button>
                </div>
                {tab === 'structures'
                    ? <StructuresTab canWrite={canWrite} canManage={canManage} currency={currency} />
                    : <PayrollTab canWrite={canWrite} canManage={canManage} currency={currency} academy={academy} />}
            </div>
        </>
    );
}
