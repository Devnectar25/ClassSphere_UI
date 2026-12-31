'use client';
import { useEffect, useMemo, useState } from 'react';
import {
    Wallet, CalendarDays, TrendingUp, TrendingDown, Receipt, Plus, Search, Download, Pencil, Trash2, Loader2, Filter,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import Topbar from '@/components/Topbar';
import PageState from '@/components/PageState';
import Modal from '@/components/Modal';
import Pagination from '@/components/Pagination';
import SelectMenu from '@/components/SelectMenu';
import FieldError from '@/components/FieldError';
import { api, useApi, formatMoney, formatDate } from '@/lib/api';
import { can, useSession } from '@/lib/session';
import { useWorkspace } from '@/lib/workspace';
import { localToday } from '@/lib/installments';
import { invalidStyle } from '@/lib/validation';
import { confirmDialog, errorDialog, successDialog } from '@/lib/dialogs';

interface Expense {
    expenseId: string;
    branchId: string | null;
    branchName: string | null;
    category: string;
    title: string;
    amount: number;
    expenseDate: string;
    paymentMethod: string;
    vendor: string | null;
    reference: string | null;
    notes: string | null;
    source: 'manual' | 'payroll';
    isVoid: boolean;
    voidReason: string | null;
    createdByName: string | null;
    createdAt: string;
    /** Finance approval: only approved expenses count in the totals (an academy admin's own count at once) */
    approvalStatus?: 'pending' | 'approved' | 'rejected';
    rejectionReason?: string | null;
    attachmentUrl?: string | null;
    eventTitle?: string | null;
}

interface ExpenseList {
    expenses: Expense[];
    summary: {
        total: number;
        count: number;
        byCategory: Array<{ category: string; total: number; count: number }>;
        byMonth: Array<{ month: string; total: number }>;
        thisMonth: number;
        lastMonth: number;
        thisYear: number;
        pendingApproval?: { total: number; count: number };
        approvalEnabled?: boolean;
    };
    categories: string[];
    paymentMethods: string[];
}

type Preset = 'this_month' | 'last_month' | 'this_year' | 'all' | 'custom';

const PRESETS: Array<{ value: Preset; label: string }> = [
    { value: 'this_month', label: 'This month' },
    { value: 'last_month', label: 'Last month' },
    { value: 'this_year', label: 'This year' },
    { value: 'all', label: 'All time' },
    { value: 'custom', label: 'Custom' },
];

const PAGE_SIZE = 10;
const BAR_COLOR = '#6366F1';
const pad = (n: number) => String(n).padStart(2, '0');

/** From/to dates of a preset, on the viewer's calendar. */
function presetRange(preset: Preset): { from: string; to: string } {
    const today = localToday();
    const [y, m] = today.split('-').map(Number);
    if (preset === 'this_month') return { from: `${y}-${pad(m)}-01`, to: today };
    if (preset === 'last_month') {
        const py = m === 1 ? y - 1 : y;
        const pm = m === 1 ? 12 : m - 1;
        const last = new Date(Date.UTC(py, pm, 0)).getUTCDate();
        return { from: `${py}-${pad(pm)}-01`, to: `${py}-${pad(pm)}-${pad(last)}` };
    }
    if (preset === 'this_year') return { from: `${y}-01-01`, to: today };
    return { from: '', to: '' };
}

/** True for a real calendar date written as YYYY-MM-DD. */
function isRealDate(value: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [y, m, d] = value.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

const monthLabel = (ym: string) => {
    const [y, m] = ym.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(undefined, { month: 'short', year: '2-digit', timeZone: 'UTC' });
};

interface ExpenseForm {
    expenseId: string | null;
    category: string;
    title: string;
    amount: string;
    expenseDate: string;
    paymentMethod: string;
    vendor: string;
    reference: string;
    notes: string;
    branchId: string;
    /** Link to the receipt / bill (an uploaded file's address) */
    attachmentUrl: string;
    /** Typed name when the category is "Other" (QA B-08) */
    customCategory: string;
}

type FormErrors = Partial<Record<keyof ExpenseForm, string>>;

/** Same rules as POST/PUT /expenses. */
/** 'YYYY-MM-DD' moved by whole years (29 Feb → 1 Mar in a non-leap year), as the API does. */
function shiftYears(date: string, years: number): string {
    const d = new Date(`${date}T00:00:00Z`);
    d.setUTCFullYear(d.getUTCFullYear() + years);
    return d.toISOString().slice(0, 10);
}

function validateExpense(f: ExpenseForm, categories: string[], methods: string[]): FormErrors {
    const e: FormErrors = {};
    if (!categories.includes(f.category)) e.category = 'Choose a category.';
    const typed = f.category === 'Other' ? f.customCategory.trim() : '';
    if (typed && (typed.length < 2 || typed.length > 60)) e.customCategory = 'The category name must be 2–60 characters.';
    const title = f.title.trim();
    if (title.length < 2 || title.length > 160) e.title = 'Description must be 2–160 characters.';
    const amountText = f.amount.replace(/,/g, '').trim();
    const amount = Number(amountText);
    if (!amountText || !Number.isFinite(amount)) e.amount = 'Enter the amount.';
    else if (amount < 0.01 || amount > 99_999_999) e.amount = 'Amount must be between 0.01 and 99,999,999.';
    else if (!/^\+?(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(amountText)) e.amount = 'Amount can have at most 2 decimal places.';
    const today = localToday();
    if (!isRealDate(f.expenseDate)) e.expenseDate = 'Enter a valid date.';
    else if (f.expenseDate > today) e.expenseDate = 'Expense date cannot be in the future.';
    else if (f.expenseDate < shiftYears(today, -5)) e.expenseDate = 'Expense date cannot be more than 5 years ago.';
    if (!methods.includes(f.paymentMethod)) e.paymentMethod = 'Choose a payment method.';
    if (f.vendor.trim().length > 120) e.vendor = 'Paid to can be at most 120 characters.';
    if (f.reference.trim().length > 80) e.reference = 'Reference can be at most 80 characters.';
    if (f.attachmentUrl.trim() && !/^https?:\/\/\S+$/i.test(f.attachmentUrl.trim())) e.attachmentUrl = 'Receipt link must be an http(s) address.';
    if (f.notes.trim().length > 1000) e.notes = 'Notes can be at most 1000 characters.';
    return e;
}

function downloadCsv(filename: string, columns: string[], rows: Array<Array<string | number>>) {
    const esc = (v: string | number) => {
        let s = String(v ?? '');
        if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
        return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [columns.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

interface TooltipProps { active?: boolean; payload?: Array<{ value: number; payload: { label: string; count?: number } }>; currency: string }

function MoneyTooltip({ active, payload, currency }: TooltipProps) {
    if (!active || !payload?.length) return null;
    const p = payload[0];
    return (
        <div style={{ background: 'var(--cs-surface)', border: '1px solid var(--cs-border)', borderRadius: '10px', padding: '8px 12px', fontSize: '12.5px' }}>
            <div style={{ color: 'var(--cs-text-muted)', marginBottom: '2px' }}>{p.payload.label}</div>
            <strong style={{ color: 'var(--cs-text-primary)' }}>{formatMoney(p.value, currency, 2)}</strong>
            {p.payload.count !== undefined && <span style={{ color: 'var(--cs-text-muted)' }}> · {p.payload.count} expense{p.payload.count === 1 ? '' : 's'}</span>}
        </div>
    );
}

export default function ExpensesPage() {
    const session = useSession();
    const { workspace, currency } = useWorkspace();
    const canWrite = can(session, 'expenses.write');
    const branchRestricted = Boolean(session?.session?.branchId);
    const branches = workspace?.branches ?? [];

    const [preset, setPreset] = useState<Preset>('this_month');
    const [customFrom, setCustomFrom] = useState('');
    const [customTo, setCustomTo] = useState('');
    const [category, setCategory] = useState('all');
    const [branchId, setBranchId] = useState('all');
    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [showVoid, setShowVoid] = useState(false);
    const [page, setPage] = useState(1);

    useEffect(() => {
        const t = setTimeout(() => setDebouncedSearch(search.trim()), 350);
        return () => clearTimeout(t);
    }, [search]);

    const range = preset === 'custom' ? { from: customFrom, to: customTo } : presetRange(preset);
    const rangeError = preset === 'custom' && range.from && range.to && range.to < range.from ? 'To date must be on or after the from date.' : null;

    const path = useMemo(() => {
        if (rangeError) return null;
        const p = new URLSearchParams();
        if (range.from) p.set('from', range.from);
        if (range.to) p.set('to', range.to);
        if (category !== 'all') p.set('category', category);
        if (!branchRestricted && branchId !== 'all') p.set('branchId', branchId);
        if (debouncedSearch) p.set('search', debouncedSearch.slice(0, 80));
        if (showVoid) p.set('includeVoid', 'true');
        const qs = p.toString();
        return `/expenses${qs ? `?${qs}` : ''}`;
    }, [range.from, range.to, category, branchId, branchRestricted, debouncedSearch, showVoid, rangeError]);

    const { data, error, reload } = useApi<ExpenseList>(path);
    const money = (v: number) => formatMoney(v, currency, 2);

    const categories = data?.categories ?? [];
    const methods = data?.paymentMethods ?? [];
    const expenses = data?.expenses ?? [];
    const totalPages = Math.max(1, Math.ceil(expenses.length / PAGE_SIZE));
    const currentPage = Math.min(page, totalPages);
    const pageRows = expenses.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

    // ---- Add / edit modal ----
    const emptyForm = (): ExpenseForm => ({
        expenseId: null, category: '', title: '', amount: '', expenseDate: localToday(),
        paymentMethod: methods.includes('Cash') ? 'Cash' : (methods[0] ?? ''), vendor: '', reference: '', notes: '', branchId: '', customCategory: '', attachmentUrl: '',
    });
    const [form, setForm] = useState<ExpenseForm | null>(null);
    const [formErrors, setFormErrors] = useState<FormErrors>({});
    const [formError, setFormError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [voiding, setVoiding] = useState<string | null>(null);

    const openAdd = () => { setForm(emptyForm()); setFormErrors({}); setFormError(null); };
    const openEdit = (e: Expense) => {
        setForm({
            expenseId: e.expenseId, category: e.category, title: e.title, amount: String(e.amount), expenseDate: e.expenseDate.slice(0, 10),
            paymentMethod: e.paymentMethod, vendor: e.vendor ?? '', reference: e.reference ?? '', notes: e.notes ?? '', branchId: e.branchId ?? '', customCategory: '', attachmentUrl: e.attachmentUrl ?? '',
        });
        setFormErrors({});
        setFormError(null);
    };
    const closeForm = () => { if (!saving) setForm(null); };
    const setField = <K extends keyof ExpenseForm>(key: K, value: ExpenseForm[K]) => {
        setForm(f => (f ? { ...f, [key]: value } : f));
        setFormErrors(e => ({ ...e, [key]: undefined }));
    };

    const save = async () => {
        if (!form || saving) return;
        const errs = validateExpense(form, categories, methods);
        setFormErrors(errs);
        if (Object.values(errs).some(Boolean)) return;
        setSaving(true);
        setFormError(null);
        const payload = {
            // "Other" with a typed name is saved under that name, e.g. "Piano tuning" (QA B-08)
            category: form.category === 'Other' && form.customCategory.trim() ? form.customCategory.trim() : form.category, title: form.title.trim(), amount: Number(form.amount.replace(/,/g, '').trim()), expenseDate: form.expenseDate,
            paymentMethod: form.paymentMethod, vendor: form.vendor.trim() || null, reference: form.reference.trim() || null,
            notes: form.notes.trim() || null, ...(branchRestricted ? {} : { branchId: form.branchId || null }),
            attachmentUrl: form.attachmentUrl.trim() || null,
        };
        try {
            let result: { approvalStatus?: string } | null = null;
            if (form.expenseId) await api('/expenses', { method: 'PUT', body: JSON.stringify({ expenseId: form.expenseId, ...payload }) });
            else {
                try {
                    result = await api('/expenses', { method: 'POST', body: JSON.stringify(payload) });
                } catch (err) {
                    // The same expense is already recorded: save it again only when the user says it is a separate one
                    if (!/already recorded/.test((err as Error).message)) throw err;
                    if (!(await confirmDialog('Record this expense again?', (err as Error).message, 'Yes, it is separate', { icon: 'warning' }))) return;
                    result = await api('/expenses', { method: 'POST', body: JSON.stringify({ ...payload, allowDuplicate: true }) });
                }
            }
            const edited = Boolean(form.expenseId);
            setForm(null);
            reload();
            const waits = result?.approvalStatus === 'pending' || (edited && data?.summary.approvalEnabled && session?.session.role !== 'TenantAdmin');
            void successDialog(edited ? 'Expense updated' : 'Expense recorded', waits ? 'It counts in the totals once an academy admin or Finance approves it (Finance Overview → Approvals).' : undefined);
        } catch (err) {
            setFormError((err as Error).message);
        } finally {
            setSaving(false);
        }
    };

    /** Deletes a manual expense permanently (a copy is kept in the audit log). Salary payments are changed in Staff Salaries. */
    const deleteExpense = async (e: Expense) => {
        if (voiding) return;
        const ok = await confirmDialog(`Delete "${e.title}"?`,
            `${money(e.amount)} · ${e.category} · ${formatDate(e.expenseDate)}${e.vendor ? ` · paid to ${e.vendor}` : ''}. It is removed from the expense list and all totals. This can't be undone.`,
            'Delete', { icon: 'warning', cancelText: 'Keep it' });
        if (!ok) return;
        setVoiding(e.expenseId);
        try {
            await api(`/expenses?expenseId=${encodeURIComponent(e.expenseId)}&permanent=true`, { method: 'DELETE' });
            reload();
            void successDialog('Expense deleted');
        } catch (err) {
            await errorDialog((err as Error).message, 'Could not delete the expense');
        } finally {
            setVoiding(null);
        }
    };

    const exportCsv = async () => {
        if (expenses.length === 0) { await errorDialog('There are no expenses in the current filter to export.', 'Nothing to export'); return; }
        if (expenses.length >= 1000 && !(await confirmDialog('Export the first 1,000 expenses?', 'The list shows at most 1,000 expenses. Narrow the date range to export the rest.', 'Export'))) return;
        downloadCsv(
            `expenses-${range.from || 'all'}-to-${range.to || localToday()}.csv`,
            ['Date', 'Category', 'Description', 'Amount', 'Payment method', 'Paid to', 'Reference', 'Branch', 'Source', 'Status', 'Void / rejection reason', 'Notes', 'Recorded by'],
            expenses.map(e => [
                e.expenseDate.slice(0, 10), e.category, e.title, e.amount.toFixed(2), e.paymentMethod, e.vendor ?? '', e.reference ?? '',
                // Status says what happened to it: voided, waiting for approval, rejected or approved (QA O-11: a rejected one exported as Active)
                e.branchName ?? 'Academy-wide', e.source === 'payroll' ? 'Salary' : 'Manual',
                e.isVoid ? 'Void' : e.approvalStatus === 'pending' ? 'Waiting for approval' : e.approvalStatus === 'rejected' ? 'Rejected' : 'Approved',
                e.isVoid ? (e.voidReason ?? '') : e.approvalStatus === 'rejected' ? (e.rejectionReason ?? '') : '',
                e.notes ?? '', e.createdByName ?? '',
            ]),
        );
    };

    // ---- Summary cards ----
    const s = data?.summary;
    const change = s && s.lastMonth > 0 ? ((s.thisMonth - s.lastMonth) / s.lastMonth) * 100 : null;
    const cards = s ? [
        { label: 'This month', value: money(s.thisMonth), sub: change === null ? 'No spend last month to compare' : `${change >= 0 ? '+' : ''}${change.toFixed(1)}% vs last month`, icon: CalendarDays, color: '#6366F1' },
        { label: 'Last month', value: money(s.lastMonth), sub: change === null ? '—' : `This month is ${change >= 0 ? 'up' : 'down'} ${Math.abs(change).toFixed(1)}%`, icon: change !== null && change < 0 ? TrendingDown : TrendingUp, color: '#0EA5E9' },
        { label: 'This year', value: money(s.thisYear), sub: `Since 1 Jan ${localToday().slice(0, 4)}`, icon: Wallet, color: '#10B981' },
        { label: 'Current filter', value: money(s.total), sub: `${s.count} expense${s.count === 1 ? '' : 's'} (voided excluded)`, icon: Receipt, color: '#F59E0B' },
    ] : [];

    const categoryChart = (s?.byCategory ?? []).map(c => ({ label: c.category, total: c.total, count: c.count }));
    const monthChart = (s?.byMonth ?? []).map(m => ({ label: monthLabel(m.month), total: m.total }));
    const inputStyle = { height: '38px', fontSize: '13px' };

    return (
        <>
            <Topbar title="Expense Tracker" subtitle="What the academy spends, by category, branch and month" />
            <div className="page-body">
                {!data ? <PageState error={rangeError ?? error} /> : (
                    <>
                        {error && (
                            <div className="cs-card" style={{ padding: '12px 16px', marginBottom: '16px', color: 'var(--cs-danger)', fontSize: '13px' }}>
                                Unable to refresh: {error}
                            </div>
                        )}

                        {!rangeError && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '20px' }}>
                            {cards.map(c => {
                                const Icon = c.icon;
                                return (
                                    <div key={c.label} className="cs-card" style={{ padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '16px', borderRadius: '16px' }}>
                                        <div style={{ width: 44, height: 44, borderRadius: '12px', background: `${c.color}1A`, border: `1px solid ${c.color}40`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                            <Icon size={21} color={c.color} />
                                        </div>
                                        <div style={{ minWidth: 0 }}>
                                            <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--cs-text-primary)', lineHeight: 1.15 }}>{c.value}</div>
                                            <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)', fontWeight: 600, marginTop: '3px' }}>{c.label}</div>
                                            <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)', marginTop: '2px' }}>{c.sub}</div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>}

                        {/* Filters */}
                        <div className="cs-card" style={{ padding: '14px 18px', marginBottom: '20px', display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
                            <Filter size={15} color="var(--cs-text-muted)" />
                            <div className="tab-list" style={{ flexWrap: 'wrap' }}>
                                {PRESETS.map(p => (
                                    <button key={p.value} type="button" className={`tab-trigger${preset === p.value ? ' active' : ''}`}
                                        onClick={() => {
                                            if (p.value === 'custom' && preset !== 'custom') {
                                                const r = preset === 'all' ? presetRange('this_month') : presetRange(preset);
                                                setCustomFrom(r.from);
                                                setCustomTo(r.to);
                                            }
                                            setPreset(p.value);
                                            setPage(1);
                                        }}>
                                        {p.label}
                                    </button>
                                ))}
                            </div>
                            {preset === 'custom' && (
                                <>
                                    <input type="date" className="cs-input" aria-label="From" style={{ ...inputStyle, width: 150 }} value={customFrom} max={localToday()} onChange={e => { setCustomFrom(e.target.value); setPage(1); }} />
                                    <span style={{ color: 'var(--cs-text-muted)', fontSize: '12px' }}>to</span>
                                    <input type="date" className="cs-input" aria-label="To" style={{ ...inputStyle, width: 150 }} value={customTo} onChange={e => { setCustomTo(e.target.value); setPage(1); }} />
                                </>
                            )}
                            {/* Styled menus: they always open below the field (a native select may open upwards) */}
                            <div style={{ width: 180 }}>
                                <SelectMenu label="Category" placeholder="All categories" value={category === 'all' ? '' : category}
                                    options={categories.map(c => ({ value: c, label: c }))}
                                    onChange={v => { setCategory(v || 'all'); setPage(1); }} />
                            </div>
                            {!branchRestricted && branches.length > 0 && (
                                <div style={{ width: 190 }}>
                                    <SelectMenu label="Branch" placeholder="All branches" value={branchId === 'all' ? '' : branchId}
                                        options={branches.map(b => ({ value: b.branchId, label: b.name }))}
                                        onChange={v => { setBranchId(v || 'all'); setPage(1); }} />
                                </div>
                            )}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)', borderRadius: '10px', padding: '0 10px', height: 38, flex: '1 1 280px', minWidth: 230 }}>
                                <Search size={14} color="var(--cs-text-muted)" />
                                <input className="cs-input" placeholder="Search description, paid to, reference" maxLength={80}
                                    style={{ background: 'none', border: 'none', padding: 0, boxShadow: 'none', fontSize: '13px', width: '100%' }}
                                    value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
                            </div>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: 'var(--cs-text-secondary)', cursor: 'pointer' }}>
                                <input type="checkbox" checked={showVoid} onChange={e => { setShowVoid(e.target.checked); setPage(1); }} /> Show voided
                            </label>
                            <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px' }}>
                                <button type="button" className="btn-secondary" onClick={() => void exportCsv()}><Download size={14} /> Export CSV</button>
                                {canWrite && <button type="button" className="btn-primary" onClick={openAdd} disabled={categories.length === 0}><Plus size={14} /> Add expense</button>}
                            </div>
                            {rangeError && <div style={{ width: '100%', color: 'var(--cs-danger)', fontSize: '12.5px' }}>{rangeError}</div>}
                        </div>

                        {rangeError ? (
                            <div className="cs-card" style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--cs-text-muted)', fontSize: '13px' }}>
                                Fix the date range above to see expenses.
                            </div>
                        ) : <>
                        {/* Charts */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px', marginBottom: '20px' }}>
                            <div className="cs-card" style={{ padding: '20px' }}>
                                <div className="section-title">Spend by category</div>
                                <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', marginBottom: '12px' }}>Current filter, voided excluded</div>
                                {categoryChart.length === 0 ? <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--cs-text-muted)', fontSize: '13px' }}>No expenses in this period.</div> : (
                                    <ResponsiveContainer width="100%" height={Math.max(160, categoryChart.length * 34 + 30)}>
                                        <BarChart data={categoryChart} layout="vertical" margin={{ left: 8, right: 16 }}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="var(--cs-border)" horizontal={false} />
                                            <XAxis type="number" tick={{ fill: 'var(--cs-text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => formatMoney(v, currency)} />
                                            <YAxis type="category" dataKey="label" width={100} tick={{ fill: 'var(--cs-text-secondary)', fontSize: 12 }} axisLine={false} tickLine={false} />
                                            <Tooltip cursor={{ fill: 'rgba(99,102,241,0.06)' }} content={<MoneyTooltip currency={currency} />} />
                                            <Bar isAnimationActive={false} dataKey="total" name="Spend" fill={BAR_COLOR} radius={[0, 4, 4, 0]} barSize={18} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                )}
                            </div>
                            <div className="cs-card" style={{ padding: '20px' }}>
                                <div className="section-title">Spend by month</div>
                                <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', marginBottom: '12px' }}>Current filter, voided excluded</div>
                                {monthChart.length === 0 ? <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--cs-text-muted)', fontSize: '13px' }}>No expenses in this period.</div> : (
                                    <ResponsiveContainer width="100%" height={240}>
                                        <BarChart data={monthChart}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="var(--cs-border)" vertical={false} />
                                            <XAxis dataKey="label" tick={{ fill: 'var(--cs-text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                                            <YAxis tick={{ fill: 'var(--cs-text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => formatMoney(v, currency)} width={80} />
                                            <Tooltip cursor={{ fill: 'rgba(99,102,241,0.06)' }} content={<MoneyTooltip currency={currency} />} />
                                            <Bar isAnimationActive={false} dataKey="total" name="Spend" fill={BAR_COLOR} radius={[4, 4, 0, 0]} maxBarSize={36} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                )}
                            </div>
                        </div>

                        {/* Table */}
                        <div className="cs-card" style={{ overflow: 'hidden', borderRadius: '16px' }}>
                            <div style={{ overflowX: 'auto' }}>
                                <table className="cs-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                                    <thead>
                                        <tr>
                                            <th>Date</th>
                                            <th>Description</th>
                                            <th>Category</th>
                                            <th>Paid to</th>
                                            <th>Method</th>
                                            {!branchRestricted && <th>Branch</th>}
                                            <th style={{ textAlign: 'right' }}>Amount</th>
                                            <th style={{ textAlign: 'right' }}>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {pageRows.length === 0 && (
                                            <tr><td colSpan={branchRestricted ? 7 : 8} style={{ textAlign: 'center', padding: '32px', color: 'var(--cs-text-muted)' }}>
                                                No expenses match these filters.
                                            </td></tr>
                                        )}
                                        {pageRows.map(e => (
                                            <tr key={e.expenseId} data-focus-id={e.expenseId} style={e.isVoid ? { opacity: 0.55 } : undefined}>
                                                <td style={{ whiteSpace: 'nowrap' }}>{formatDate(e.expenseDate)}</td>
                                                <td>
                                                    <div style={{ fontWeight: 600, textDecoration: e.isVoid ? 'line-through' : undefined }}>{e.title}</div>
                                                    {e.reference && <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)' }}>Ref: {e.reference}</div>}
                                                    {e.isVoid && <div style={{ fontSize: '11.5px', color: 'var(--cs-danger)' }}>Voided{e.voidReason ? `: ${e.voidReason}` : ''}</div>}
                                                    {!e.isVoid && e.approvalStatus === 'pending' && <div><span className="badge badge-warning">Awaiting approval</span></div>}
                                                    {!e.isVoid && e.approvalStatus === 'rejected' && <div style={{ fontSize: '11.5px', color: 'var(--cs-danger)' }}>Rejected{e.rejectionReason ? `: ${e.rejectionReason}` : ''}</div>}
                                                    {e.eventTitle && <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)' }}>For: {e.eventTitle}</div>}
                                                    {e.attachmentUrl && <a href={e.attachmentUrl} target="_blank" rel="noreferrer" style={{ fontSize: '11.5px' }}>Receipt</a>}
                                                </td>
                                                <td>
                                                    <span className="badge badge-secondary">{e.category}</span>
                                                    {e.source === 'payroll' && <span className="badge badge-info" style={{ marginLeft: 6 }}>Salary</span>}
                                                </td>
                                                <td>{e.vendor || '—'}</td>
                                                <td>{e.paymentMethod}</td>
                                                {!branchRestricted && <td>{e.branchName ?? 'Academy-wide'}</td>}
                                                <td style={{ textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap' }}>{money(e.amount)}</td>
                                                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                    {e.source === 'payroll' ? (e.isVoid ? <span className="badge badge-danger">Void</span> : '—') : canWrite ? (
                                                            <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                                                                {e.isVoid ? <span className="badge badge-danger">Void</span> : (
                                                                    <button type="button" className="btn-ghost" title="Edit expense" aria-label="Edit expense" onClick={() => openEdit(e)} disabled={voiding !== null}
                                                                        style={{ width: 32, height: 32, padding: 0, color: 'var(--cs-primary)', background: 'rgba(108,99,255,0.08)', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                                                                        <Pencil size={15} />
                                                                    </button>
                                                                )}
                                                                <button type="button" className="btn-ghost" title="Delete expense" aria-label="Delete expense" onClick={() => void deleteExpense(e)} disabled={voiding !== null}
                                                                    style={{ width: 32, height: 32, padding: 0, color: '#DC2626', background: 'rgba(239,68,68,0.08)', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                                                                    {voiding === e.expenseId ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                                                                </button>
                                                            </div>
                                                        ) : (e.isVoid ? <span className="badge badge-danger">Void</span> : '—')}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <Pagination currentPage={currentPage} totalItems={expenses.length} pageSize={PAGE_SIZE} onPageChange={setPage} recordLabel="expenses" />
                        </div>
                        </>}
                    </>
                )}
            </div>

            {form && (
                <Modal title={form.expenseId ? 'Edit expense' : 'Add expense'} onClose={closeForm} maxWidth={620}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                        <div>
                            <label className="cs-label">Category *</label>
                            <div style={invalidStyle(formErrors.category) ? { borderRadius: 10, boxShadow: '0 0 0 1px var(--cs-danger)' } : undefined}>
                                <SelectMenu label="Category" placeholder="Choose…" required value={form.category}
                                    options={categories.map(c => ({ value: c, label: c }))} onChange={v => setField('category', v)} />
                            </div>
                            <FieldError message={formErrors.category} />
                            {form.category === 'Other' && (
                                <div style={{ marginTop: '8px' }}>
                                    <input className="cs-input" maxLength={60} aria-label="Type the category"
                                        placeholder="Type the category, e.g. Piano tuning (optional)" value={form.customCategory}
                                        style={invalidStyle(formErrors.customCategory)} onChange={e => setField('customCategory', e.target.value)} />
                                    <FieldError message={formErrors.customCategory} />
                                </div>
                            )}
                        </div>
                        <div>
                            <label className="cs-label">Amount ({currency}) *</label>
                            <input className="cs-input" inputMode="decimal" placeholder="0.00" value={form.amount} style={invalidStyle(formErrors.amount)} onChange={e => setField('amount', e.target.value)} />
                            <FieldError message={formErrors.amount} />
                        </div>
                        <div style={{ gridColumn: '1 / -1' }}>
                            <label className="cs-label">Description *</label>
                            <input className="cs-input" maxLength={160} placeholder="e.g. Hall rent for December" value={form.title} style={invalidStyle(formErrors.title)} onChange={e => setField('title', e.target.value)} />
                            <FieldError message={formErrors.title} />
                        </div>
                        <div>
                            <label className="cs-label">Expense date *</label>
                            <input type="date" className="cs-input" max={localToday()} value={form.expenseDate} style={invalidStyle(formErrors.expenseDate)} onChange={e => setField('expenseDate', e.target.value)} />
                            <FieldError message={formErrors.expenseDate} />
                        </div>
                        <div>
                            <label className="cs-label">Payment method *</label>
                            <select className="cs-input" value={form.paymentMethod} style={invalidStyle(formErrors.paymentMethod)} onChange={e => setField('paymentMethod', e.target.value)}>
                                <option value="">Choose…</option>
                                {methods.map(m => <option key={m} value={m}>{m}</option>)}
                            </select>
                            <FieldError message={formErrors.paymentMethod} />
                        </div>
                        <div>
                            <label className="cs-label">Paid to</label>
                            <input className="cs-input" maxLength={120} placeholder="Vendor or person" value={form.vendor} style={invalidStyle(formErrors.vendor)} onChange={e => setField('vendor', e.target.value)} />
                            <FieldError message={formErrors.vendor} />
                        </div>
                        <div>
                            <label className="cs-label">Reference</label>
                            <input className="cs-input" maxLength={80} placeholder="Bill / transaction no." value={form.reference} style={invalidStyle(formErrors.reference)} onChange={e => setField('reference', e.target.value)} />
                            <FieldError message={formErrors.reference} />
                        </div>
                        <div style={{ gridColumn: '1 / -1' }}>
                            <label className="cs-label">Receipt link</label>
                            <input className="cs-input" maxLength={1000} placeholder="https://… (scan or photo of the bill)" value={form.attachmentUrl} style={invalidStyle(formErrors.attachmentUrl)} onChange={e => setField('attachmentUrl', e.target.value)} />
                            <FieldError message={formErrors.attachmentUrl} />
                        </div>
                        {!branchRestricted && (
                            <div style={{ gridColumn: '1 / -1' }}>
                                <label className="cs-label">Branch</label>
                                <select className="cs-input" value={form.branchId} onChange={e => setField('branchId', e.target.value)}>
                                    <option value="">All branches / academy-wide</option>
                                    {branches.map(b => <option key={b.branchId} value={b.branchId}>{b.name}</option>)}
                                </select>
                            </div>
                        )}
                        <div style={{ gridColumn: '1 / -1' }}>
                            <label className="cs-label">Notes</label>
                            <textarea className="cs-input" rows={3} maxLength={1000} value={form.notes} style={{ resize: 'vertical', ...invalidStyle(formErrors.notes) }} onChange={e => setField('notes', e.target.value)} />
                            <FieldError message={formErrors.notes} />
                        </div>
                    </div>
                    {formError && (
                        <div style={{ marginTop: '14px', padding: '10px 12px', borderRadius: '10px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', color: 'var(--cs-danger)', fontSize: '13px' }}>
                            {formError}
                        </div>
                    )}
                    <div className="cs-modal-actions" style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '18px', flexWrap: 'wrap' }}>
                        <button type="button" className="btn-secondary" onClick={closeForm} disabled={saving}>Cancel</button>
                        <button type="button" className="btn-primary" onClick={() => void save()} disabled={saving}>
                            {saving && <Loader2 size={14} className="animate-spin" />} {form.expenseId ? 'Save changes' : 'Add expense'}
                        </button>
                    </div>
                </Modal>
            )}
        </>
    );
}
