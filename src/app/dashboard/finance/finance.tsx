'use client';
import { Children, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { TrendingUp, AlertTriangle, Clock, Receipt, Undo2, Landmark, Users, Trophy, Building, BadgeCheck, Bell, BellRing, Mail, FileDown, FileSpreadsheet, FileText, Download,
    LayoutDashboard, CreditCard, CalendarClock, ClipboardCheck, Coins, BarChart3, ArrowUpRight, ArrowDownRight, ChevronLeft, ChevronRight } from 'lucide-react';
import Pagination from '@/components/Pagination';
import Topbar from '@/components/Topbar';
import PageState from '@/components/PageState';
import Modal from '@/components/Modal';
import SelectMenu from '@/components/SelectMenu';
import { api, useApi, formatMoney, formatDate } from '@/lib/api';
import { can, useSession } from '@/lib/session';
import { useWorkspace } from '@/lib/workspace';
import { mapAcademyTypeToCategory } from '@/academy-categories/config';
import { confirmDialog, errorDialog, promptDialog, successDialog } from '@/lib/dialogs';
import { downloadCsv, downloadPdf } from '@/app/dashboard/reports/reports';

/**
 * Finance Panel: one place for the money of the academy, read from the records each module already keeps (fees,
 * payments, memberships, tournaments and events, rentals, bookings, expenses, salaries, refunds, credits). Filters: the
 * financial year or a date range here, and the branch from the branch switcher in the top bar.
 */

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Tab = 'overview' | 'revenue' | 'payments' | 'installments' | 'approvals' | 'refunds' | 'credits' | 'reports';
type IconType = React.ComponentType<{ size?: number; color?: string }>;
const TABS: Array<[Tab, string, IconType]> = [['overview', 'Overview', LayoutDashboard], ['revenue', 'Fees & revenue', FileText], ['payments', 'Payments', CreditCard],
    ['installments', 'Installments', CalendarClock], ['approvals', 'Approvals', ClipboardCheck], ['refunds', 'Refunds', Undo2], ['credits', 'Credits', Coins], ['reports', 'Reports', BarChart3]];

/** Page styles: toolbar tabs, stat cards and tables of the Finance page */
const FINANCE_CSS = `
.fin-tabs { display: flex; flex-wrap: wrap; gap: 2px; padding: 0 12px; border-top: 1px solid var(--cs-border); }
.fin-tab { display: inline-flex; align-items: center; gap: 7px; padding: 12px 14px; border: none; background: none; cursor: pointer;
  font-size: 13.5px; font-weight: 600; color: var(--cs-text-muted); border-bottom: 2px solid transparent; margin-bottom: -1px; }
.fin-tab:hover { color: var(--cs-text); }
.fin-tab.active { color: #4F46E5; border-bottom-color: #4F46E5; }
.fin-count { min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: #EF4444; color: #fff; font-size: 11px; display: inline-grid; place-items: center; }
.fin-seg { display: inline-flex; background: var(--cs-surface-2, #F1F5F9); border-radius: 10px; padding: 3px; }
.fin-seg button { border: none; background: none; padding: 6px 12px; border-radius: 8px; font-size: 12.5px; font-weight: 600; color: var(--cs-text-muted); cursor: pointer; }
.fin-seg button.on { background: #fff; color: #4F46E5; box-shadow: 0 1px 3px rgba(15, 23, 42, .12); }
.fin-stat { transition: transform .12s ease, box-shadow .12s ease; }
.fin-stat[role=button]:hover { transform: translateY(-1px); box-shadow: 0 6px 18px -10px rgba(15, 23, 42, .35); }
.fin-table th, .fin-table td { padding: 10px 12px; font-size: 13px; }
.fin-table tbody tr:hover td { background: var(--cs-surface-2, #F8FAFC); }
.fin-table td.num, .fin-table th.num { text-align: right !important; white-space: nowrap; }
.fin-pager { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: auto; padding-top: 12px; font-size: 12.5px; color: var(--cs-text-muted); white-space: nowrap; }
.fin-pager b { color: var(--cs-text); }
.fin-pager .pages { display: flex; align-items: center; gap: 4px; }
.fin-pager button { min-width: 30px; height: 30px; padding: 0 8px; border-radius: 8px; border: 1px solid var(--cs-border); background: #fff; color: var(--cs-text); font-size: 12.5px; font-weight: 600; cursor: pointer; display: inline-grid; place-items: center; }
.fin-pager button.on { background: #4F46E5; border-color: #4F46E5; color: #fff; }
.fin-pager button:disabled { opacity: .45; cursor: default; }
.fin-sub { font-size: 11.5px; color: var(--cs-text-muted); margin-top: 2px; }
.fin-clamp { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.fin-table td.wrap { overflow-wrap: anywhere; }
.fin-table td.nowrap { white-space: nowrap; }
.fin-actions { display: inline-flex; gap: 2px; }
.fin-act { display: inline-flex; flex-direction: column; gap: 4px; align-items: stretch; min-width: 82px; }
.fin-act button { display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 9px; border-radius: 7px; border: 1px solid var(--cs-border); background: #fff; font-size: 11.5px; font-weight: 600; color: var(--cs-text); cursor: pointer; white-space: nowrap; justify-content: flex-start; }
.fin-act button:hover { background: var(--cs-surface-2, #F8FAFC); }
.fin-act button.mail { color: #1D4ED8; border-color: #BFDBFE; }
.fin-act button.mail:hover { background: #EFF6FF; }
.fin-act button.remind { color: #B45309; border-color: #FDE68A; }
.fin-act button.remind:hover { background: #FFFBEB; }
`;

const ENTRY_WORD: Record<string, string> = { music: 'Performance & show entry', dance: 'Performance entry', creative: 'Exhibition entry', karate: 'Event / grading entry', sports: 'Event entry', tuition: 'Event entry' };
const sourceLabel = (source: string, category: string) => ({
    program: 'Program / course fee', tournament_entry: 'Tournament entry', event_entry: ENTRY_WORD[category] ?? 'Event entry',
    rental: category === 'music' ? 'Instrument rental' : 'Rental charge', welcome_kit: 'Welcome kit', other: 'Other fee',
} as Record<string, string>)[source] ?? source;
const STATUS_BADGE: Record<string, string> = {
    paid: 'badge-success', successful: 'badge-success', processed: 'badge-success', approved: 'badge-info', on_track: 'badge-info',
    partially_paid: 'badge-warning', pending: 'badge-warning', pending_verification: 'badge-warning', requested: 'badge-warning',
    overdue: 'badge-danger', rejected: 'badge-danger', failed: 'badge-danger', cancelled: 'badge-secondary', waived: 'badge-secondary',
};
const words = (s: string) => s.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
const Badge = ({ status, label }: { status: string; label?: string }) => <span className={`badge ${STATUS_BADGE[status] ?? 'badge-secondary'}`}>{label ?? words(status)}</span>;
/** An invoice's status in the Invoices page's words: a voided invoice is "Voided" (QA O-20) */
const invoiceStatusLabel = (s: string) => (s === 'cancelled' ? 'Voided' : words(s));

function financialYears(today: string) {
    const [y, m] = today.split('-').map(Number);
    const start = m >= 4 ? y : y - 1;
    return Array.from({ length: 5 }, (_, i) => start - i).map(s => ({ value: `${s}-${String((s + 1) % 100).padStart(2, '0')}`, label: `FY ${s}-${String((s + 1) % 100).padStart(2, '0')}` }));
}
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Excel (SpreadsheetML 2003): opens in Excel, LibreOffice and Google Sheets without any library. Saved as .xml (its real
 * format): named .xls, Excel warned that the format and the extension do not match (QA O-12). */
function downloadExcel(filename: string, title: string, columns: Array<{ label: string; type: string }>, rows: Array<Array<string | number>>) {
    const esc = (s: unknown) => String(s ?? '').replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!);
    const cell = (v: string | number, type: string) => (type === 'money' || type === 'number') && v !== '' && Number.isFinite(Number(v))
        ? `<Cell><Data ss:Type="Number">${Number(v)}</Data></Cell>` : `<Cell><Data ss:Type="String">${esc(v)}</Data></Cell>`;
    const xml = `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Styles><Style ss:ID="h"><Font ss:Bold="1"/></Style></Styles>
<Worksheet ss:Name="${esc(title.slice(0, 30)).replace(/[\\/?*[\]:]/g, ' ')}"><Table>
<Row>${columns.map(c => `<Cell ss:StyleID="h"><Data ss:Type="String">${esc(c.label)}</Data></Cell>`).join('')}</Row>
${rows.map(r => `<Row>${r.map((v, i) => cell(v, columns[i]?.type ?? 'text')).join('')}</Row>`).join('\n')}
</Table></Worksheet></Workbook>`;
    const url = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }));
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

export default function FinancePage() {
    const router = useRouter();
    const params = useSearchParams();
    const session = useSession();
    const { workspace } = useWorkspace();
    const currency = workspace?.organization.currency ?? 'INR';
    const category = mapAcademyTypeToCategory(workspace?.organization.academyType ?? session?.memberships?.find(m => m.tenantId === session?.session.tenantId)?.academyType);
    const money = (v: number | null | undefined) => formatMoney(Number(v ?? 0), currency, 2);
    const role = session?.session.role ?? '';
    const perms = {
        write: can(session, 'billing.write'),
        approve: Boolean(session?.user?.isPlatformAdmin) || role === 'TenantAdmin' || role === 'Finance',
        payroll: can(session, 'payroll.read'),
        expenses: can(session, 'expenses.read'),
        me: session?.user?.userId ?? '',
        admin: Boolean(session?.user?.isPlatformAdmin) || role === 'TenantAdmin',
    };
    const initialTab = (TABS.find(t => t[0] === params.get('tab'))?.[0] ?? 'overview') as Tab;
    const [tab, setTabState] = useState<Tab>(initialTab);
    const setTab = (t: Tab) => { setTabState(t); router.replace(`/dashboard/finance?tab=${t}`, { scroll: false }); };
    const today = localToday();
    const years = useMemo(() => financialYears(today), [today]);
    const [mode, setMode] = useState<'fy' | 'range'>('fy');
    const [fy, setFy] = useState(years[0].value);
    const [range, setRange] = useState({ from: years[0].value.slice(0, 4) + '-04-01', to: today });
    const rangeError = mode === 'range' && (!range.from || !range.to ? 'Choose both dates.' : range.from > range.to ? 'The start date must be on or before the end date.' : null);
    const period = mode === 'fy' ? `fy=${fy}` : `from=${range.from}&to=${range.to}`;
    const ctx = { money, period: rangeError ? null : period, perms, category, setTab, currency };
    // Waiting approvals for the badge on the Approvals tab (the overview asks for the same figures, so it is one request)
    const summary = useApi<Json>(rangeError ? null : `/finance?view=summary&${period}`);
    const ap = summary.data?.approvals;
    const awaiting = ap ? ap.paymentVerification.count + ap.expenses.count + ap.refunds.count : 0;

    return (
        <>
            <Topbar title="Finance" subtitle="Revenue, dues, payments, expenses, salaries, refunds and credits of the academy in one place" />
            {/* The app's page wrapper (padding, column, gap) like every other dashboard page */}
            <div className="page-body">
                <style>{FINANCE_CSS}</style>
                <div className="cs-card" style={{ padding: 0, overflow: 'hidden' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px', padding: '14px 18px' }}>
                        <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--cs-text)' }}>{workspace?.organization.name ?? 'Academy'}</div>
                            <div style={{ fontSize: '12px', color: rangeError ? '#B91C1C' : 'var(--cs-text-muted)' }}>
                                {rangeError ?? `${workspace?.organization.academyType ? `${workspace.organization.academyType} · ` : ''}${mode === 'fy' ? `FY ${fy} (April–March)` : `${formatDate(range.from)} – ${formatDate(range.to)}`} · branch as chosen in the top bar`}
                            </div>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
                            <div className="fin-seg" role="group" aria-label="Period">
                                {(['fy', 'range'] as const).map(m => (
                                    <button key={m} type="button" className={mode === m ? 'on' : ''} aria-pressed={mode === m} onClick={() => setMode(m)}>{m === 'fy' ? 'Financial year' : 'Date range'}</button>
                                ))}
                            </div>
                            {mode === 'fy' ? (
                                <div style={{ minWidth: '160px' }}><SelectMenu label="Financial year" value={fy} options={years} onChange={setFy} placeholder="Financial year" required /></div>
                            ) : (
                                <>
                                    <input className="cs-input" type="date" aria-label="From" value={range.from} max={range.to || undefined} onChange={e => setRange(r => ({ ...r, from: e.target.value }))} style={{ width: 'auto' }} />
                                    <span style={{ color: 'var(--cs-text-muted)', fontSize: 13 }}>to</span>
                                    <input className="cs-input" type="date" aria-label="To" value={range.to} min={range.from || undefined} onChange={e => setRange(r => ({ ...r, to: e.target.value }))} style={{ width: 'auto' }} />
                                </>
                            )}
                        </div>
                    </div>
                    <div role="tablist" aria-label="Finance sections" className="fin-tabs">
                        {TABS.map(([id, label, Icon]) => (
                            <button key={id} role="tab" type="button" aria-selected={tab === id} onClick={() => setTab(id)} className={`fin-tab${tab === id ? ' active' : ''}`}>
                                <Icon size={15} /> {label}
                                {id === 'approvals' && awaiting > 0 && <span className="fin-count" aria-label={`${awaiting} waiting`}>{awaiting}</span>}
                            </button>
                        ))}
                    </div>
                </div>

                {tab === 'overview' && <Overview {...ctx} />}
                {tab === 'revenue' && <Revenue {...ctx} />}
                {tab === 'payments' && <Payments {...ctx} />}
                {tab === 'installments' && <Installments {...ctx} />}
                {tab === 'approvals' && <Approvals {...ctx} />}
                {tab === 'refunds' && <Refunds {...ctx} />}
                {tab === 'credits' && <Credits {...ctx} />}
                {tab === 'reports' && <Reports {...ctx} />}
            </div>
        </>
    );
}

type Ctx = { money: (v: number | null | undefined) => string; period: string | null; perms: { write: boolean; approve: boolean; payroll: boolean; expenses: boolean; me: string; admin: boolean }; category: string; setTab: (t: Tab) => void; currency: string };

function Stat({ label, value, hint, icon: Icon, tone = '#4F46E5', onClick }: { label: string; value: string; hint?: string; icon: IconType; tone?: string; onClick?: () => void }) {
    return (
        <div className="cs-card fin-stat" onClick={onClick} onKeyDown={e => { if (onClick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onClick(); } }}
            role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined}
            style={{ padding: '14px 16px', borderTop: `3px solid ${tone}`, cursor: onClick ? 'pointer' : 'default', minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: '12px', color: 'var(--cs-text-muted)', fontWeight: 600 }}>{label}</span>
                <span style={{ width: 30, height: 30, borderRadius: 9, background: `${tone}14`, display: 'grid', placeItems: 'center', flexShrink: 0 }}><Icon size={16} color={tone} /></span>
            </div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--cs-text)', overflowWrap: 'anywhere', marginTop: 2 }}>{value}</div>
            {hint && <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)', marginTop: 2 }}>{hint}</div>}
        </div>
    );
}

/** The four headline figures of the period on one band */
function Headline({ items }: { items: Array<{ label: string; value: string; hint: string; up?: boolean }> }) {
    return (
        <div style={{ borderRadius: 16, padding: '18px 22px', color: '#fff', background: 'linear-gradient(120deg, #1E3A8A 0%, #4F46E5 55%, #0EA5E9 100%)',
            display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '16px', boxShadow: '0 12px 30px -18px rgba(30, 58, 138, .8)' }}>
            {items.map(i => (
                <div key={i.label} style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, opacity: .85, display: 'flex', alignItems: 'center', gap: 4 }}>
                        {i.up === true && <ArrowUpRight size={14} />}{i.up === false && <ArrowDownRight size={14} />}{i.label}
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.01em', overflowWrap: 'anywhere' }}>{i.value}</div>
                    <div style={{ fontSize: 11.5, opacity: .8 }}>{i.hint}</div>
                </div>
            ))}
        </div>
    );
}

/**
 * A table of the page, paginated (`pageSize` rows per page, page numbers below once there is more than one page).
 * `fit`: always fits its card (no horizontal scrollbar), for the narrow overview tables. `footer`: a totals row shown on every page.
 */
/** One-line pager for the narrow overview cards: "1–5 of 10 installments" and page buttons */
function MiniPager({ page, pages, total, size, label, onChange }: { page: number; pages: number; total: number; size: number; label: string; onChange: (p: number) => void }) {
    const first = Math.max(1, Math.min(page - 1, pages - 2));
    const nums = Array.from({ length: Math.min(3, pages) }, (_, i) => first + i);
    return (
        <div className="fin-pager">
            <span><b>{(page - 1) * size + 1}–{Math.min(page * size, total)}</b> of <b>{total}</b> {label}</span>
            <div className="pages">
                <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => onChange(page - 1)}><ChevronLeft size={14} /></button>
                {nums.map(n => <button key={n} type="button" className={n === page ? 'on' : ''} aria-current={n === page ? 'page' : undefined} onClick={() => onChange(n)}>{n}</button>)}
                <button type="button" aria-label="Next page" disabled={page >= pages} onClick={() => onChange(page + 1)}><ChevronRight size={14} /></button>
            </div>
        </div>
    );
}

function Table({ head, children, empty, fit, pageSize = 10, label = 'records', footer, numeric = [] }: {
    head: string[]; children: React.ReactNode; empty?: boolean; fit?: boolean; pageSize?: number; label?: string; footer?: React.ReactNode;
    /** Indexes of the columns holding amounts or counts: right-aligned */
    numeric?: number[];
}) {
    const rows = Children.toArray(children);
    const [page, setPage] = useState(1);
    const pages = Math.max(1, Math.ceil(rows.length / pageSize));
    const current = Math.min(page, pages); // a filter that shortens the list never leaves an empty page
    const shown = rows.slice((current - 1) * pageSize, current * pageSize);
    return (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
            <div style={{ overflowX: fit ? 'hidden' : 'auto', border: '1px solid var(--cs-border)', borderRadius: 12 }}>
                <table className="cs-table fin-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead style={{ background: 'var(--cs-surface-2, #F8FAFC)' }}><tr>{head.map((h, i) => <th key={`${h}-${i}`} className={numeric.includes(i) ? 'num' : undefined} style={{ textAlign: 'left', whiteSpace: 'nowrap' }}>{h}</th>)}</tr></thead>
                    <tbody>
                        {empty || rows.length === 0
                            ? <tr><td colSpan={head.length} style={{ textAlign: 'center', color: 'var(--cs-text-muted)', padding: '22px' }}>Nothing to show for this period.</td></tr>
                            : shown}
                        {!empty && footer}
                    </tbody>
                </table>
            </div>
            {!empty && rows.length > pageSize && (fit
                ? <MiniPager page={current} pages={pages} total={rows.length} size={pageSize} label={label} onChange={setPage} />
                : <div style={{ marginTop: 12 }}><Pagination currentPage={current} totalItems={rows.length} pageSize={pageSize} onPageChange={setPage} recordLabel={label} /></div>)}
        </div>
    );
}

const Section = ({ title, subtitle, icon: Icon, action, children }: { title: string; subtitle?: string; icon?: IconType; action?: React.ReactNode; children: React.ReactNode }) => (
    <div className="cs-card" style={{ padding: '16px 18px', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                {Icon && <span style={{ width: 32, height: 32, borderRadius: 9, background: '#EEF2FF', display: 'grid', placeItems: 'center', flexShrink: 0 }}><Icon size={16} color="#4F46E5" /></span>}
                <div style={{ minWidth: 0 }}>
                    <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>{title}</h3>
                    {subtitle && <div style={{ fontSize: 12, color: 'var(--cs-text-muted)' }}>{subtitle}</div>}
                </div>
            </div>
            {action}
        </div>
        {children}
    </div>
);

async function run<T>(fn: () => Promise<T>, done?: string) {
    try { const r = await fn(); if (done) await successDialog(done); return r; } catch (e) { await errorDialog((e as Error).message); return null; }
}

function Overview({ money, period, perms, setTab, category }: Ctx) {
    const { data, error, reload } = useApi<Json>(period ? `/finance?view=summary&${period}` : null);
    if (!data) return <PageState error={error} />;
    const r = data.revenue, ap = data.approvals;
    const remind = async () => {
        const res = await run(() => api<Json>('/finance', { method: 'POST', body: JSON.stringify({ action: 'send_reminders', kind: 'due_soon' }) }));
        if (!res) return;
        if (res.notified > 0) await successDialog('Reminders sent', `${res.notified} parent reminder(s) for ${res.invoices} invoice(s) due in the next 7 days.`);
        else await errorDialog(res.invoices ? 'Their parents have no portal sign-in yet, or were already reminded today.' : 'No invoice is due in the next 7 days.', 'No reminder was sent');
        reload();
    };
    return (
        <>
            <Headline items={[
                { label: 'Total revenue', value: money(r.total), hint: 'Fees collected + memberships + bookings', up: true },
                { label: 'Fees collected', value: money(r.feesCollected), hint: 'Successful, verified payments' },
                { label: 'Outstanding fees', value: money(data.dues.pending + data.dues.overdue), hint: `${data.dues.pendingCount + data.dues.overdueCount} open invoice(s) · today` },
                { label: 'Net income', value: money(data.netIncome), hint: 'Net revenue − expenses', up: data.netIncome >= 0 },
            ]} />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                <Stat label="Pending fees" value={money(data.dues.pending)} hint={`${data.dues.pendingCount} invoice(s), not yet due`} icon={Clock} tone="#D97706" onClick={() => setTab('revenue')} />
                <Stat label="Overdue fees" value={money(data.dues.overdue)} hint={`${data.dues.overdueCount} invoice(s) past due`} icon={AlertTriangle} tone="#DC2626" onClick={() => setTab('installments')} />
                <Stat
                    label="Total expenses"
                    value={money(data.expenses.total)}
                    hint={[
                        data.expenses.salaries !== null ? `Salaries ${money(data.expenses.salaries)}` : '',
                        (category === 'sports' || category === 'karate')
                            ? `Tournaments ${money(data.expenses.tournament)}`
                            : `Events ${money(data.expenses.events)}`,
                    ].filter(Boolean).join(' · ')}
                    icon={Receipt}
                    tone="#B45309"
                />
                <Stat label="Refunds" value={money(r.refunds)} hint={`Net revenue ${money(r.net)}`} icon={Undo2} tone="#059669" onClick={() => setTab('refunds')} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '12px' }}>
                <Section title="Revenue by source" subtitle="Where the money came from" icon={TrendingUp}>
                    <Table fit pageSize={6} label="sources" numeric={[1, 2]} head={['Source', 'Payments', 'Amount']} empty={Object.keys(r.bySource).length === 0 && !r.memberships && !r.facilityBookings}>
                        {Object.entries(r.bySource as Record<string, { amount: number; count: number }>).map(([k, v]) => (
                            <tr key={k}><td>{sourceLabel(k, category)}</td><td className="num">{v.count}</td><td className="num">{money(v.amount)}</td></tr>
                        ))}
                        {r.memberships > 0 && <tr><td>Memberships</td><td className="num">—</td><td className="num">{money(r.memberships)}</td></tr>}
                        {r.facilityBookings > 0 && <tr><td>Facility bookings</td><td className="num">—</td><td className="num">{money(r.facilityBookings)}</td></tr>}
                    </Table>
                    <p style={{ fontSize: '12px', color: 'var(--cs-text-muted)', margin: '8px 0 0' }}>
                        Credits are kept apart and never counted as revenue: {money(data.credits.available)} available, {money(data.credits.generated)} generated and {money(data.credits.consumed)} used in this period.
                    </p>
                </Section>
                <Section title="Pending approvals" subtitle="Waiting for a decision" icon={ClipboardCheck} action={<button type="button" className="btn-secondary" onClick={() => setTab('approvals')}>Open approvals</button>}>
                    <Table fit numeric={[1, 2]} head={['What', 'Count', 'Amount']}>
                        <tr><td>Payments awaiting verification</td><td className="num">{ap.paymentVerification.count}</td><td className="num">{money(ap.paymentVerification.amount)}</td></tr>
                        <tr><td>Expenses awaiting approval</td><td className="num">{ap.expenses.count}</td><td className="num">{money(ap.expenses.amount)}</td></tr>
                        <tr><td>Refunds to approve or pay</td><td className="num">{ap.refunds.count}</td><td className="num">{money(ap.refunds.amount)}</td></tr>
                        {ap.salaries && <tr><td>Salaries not yet paid</td><td className="num">{ap.salaries.count}</td><td className="num">{money(ap.salaries.amount)}</td></tr>}
                    </Table>
                    {!data.schema.refunds && <p style={{ fontSize: '12px', color: '#B45309', margin: '8px 0 0' }}>Refunds, expense approval and booking payments need the finance database update.</p>}
                </Section>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '12px' }}>
                <Section title="Recent transactions" subtitle="Latest payments, refunds and expenses" icon={Receipt}>
                    <Table fit pageSize={5} label="transactions" numeric={[2]} head={['When', 'Transaction', 'Amount', 'Status']} empty={data.recent.length === 0}>
                        {data.recent.map((t: Json, i: number) => (
                            <tr key={`${t.kind}-${t.reference}-${i}`}>
                                <td style={{ whiteSpace: 'nowrap' }}>{formatDate(t.at)}</td>
                                <td style={{ overflowWrap: 'anywhere' }}>{t.party ?? '—'}<div style={{ fontSize: 11.5, color: 'var(--cs-text-muted)' }}>{words(t.kind)}{t.method ? ` · ${t.method}` : ''}</div></td>
                                <td className="num" style={{ color: t.kind === 'payment' ? '#047857' : '#B91C1C', fontWeight: 600 }}>{t.kind === 'payment' ? '+' : '−'}{money(t.amount)}</td>
                                <td><Badge status={t.kind === 'payment' && ['posted', 'reconciled'].includes(t.status) ? 'successful' : t.status === 'verification_pending' ? 'pending_verification' : t.status} /></td>
                            </tr>
                        ))}
                    </Table>
                </Section>
                <Section title="Upcoming installments" subtitle="Open fees due in the next 30 days" icon={CalendarClock} action={perms.write ? <button type="button" className="btn-secondary" onClick={remind}><Bell size={14} /> Remind parents</button> : undefined}>
                    <Table fit pageSize={5} label="installments" numeric={[2]} head={['Due', 'Student', 'Outstanding']} empty={data.upcoming.length === 0}>
                        {data.upcoming.map((u: Json) => (
                            <tr key={u.invoice_id}><td style={{ whiteSpace: 'nowrap' }}>{formatDate(u.due_date)}</td><td style={{ overflowWrap: 'anywhere' }} title={u.designation}>{u.student}<div style={{ fontSize: 11.5, color: 'var(--cs-text-muted)' }}>{u.invoice_number}</div></td><td className="num" style={{ fontWeight: 600 }}>{money(u.balance)}</td></tr>
                        ))}
                    </Table>
                </Section>
            </div>
        </>
    );
}

/** The search box applies itself a moment after typing stops (no Search button); Enter applies it at once. */
function useLiveSearch(search: string, setQuery: (q: string) => void) {
    useEffect(() => {
        const timer = setTimeout(() => setQuery(search.trim()), 400);
        return () => clearTimeout(timer);
    }, [search, setQuery]);
}

function Revenue({ money, period, perms, category }: Ctx) {
    const [status, setStatus] = useState('');
    const [source, setSource] = useState('');
    const [search, setSearch] = useState('');
    const [query, setQuery] = useState('');
    useLiveSearch(search, setQuery);
    // "Other fee" chosen: a second search for the fee's name (exam fee, late fee, …), with the period's other-fee names suggested
    const [feeSearch, setFeeSearch] = useState('');
    const [feeName, setFeeName] = useState('');
    useLiveSearch(feeSearch, setFeeName);
    const chooseSource = (value: string) => { setSource(value); if (value !== 'other') { setFeeSearch(''); setFeeName(''); } };
    const qs = `&status=${status}&source=${source}&search=${encodeURIComponent(query)}&feeName=${source === 'other' ? encodeURIComponent(feeName) : ''}`.replace(/&[a-zA-Z]+=(?=&|$)/g, '');
    const { data, error } = useApi<Json>(period ? `/finance?view=fees&${period}${qs}` : null);
    const emailInvoice = async (inv: Json) => {
        if (!(await confirmDialog('Email this invoice?', `${inv.invoice_number} goes to the parents of ${inv.student}.`, 'Send email'))) return;
        await run(() => api('/finance', { method: 'POST', body: JSON.stringify({ action: 'email_invoice', invoiceId: inv.invoice_id, portalUrl: `${window.location.origin}/login` }) }), 'Invoice emailed');
    };
    const remind = async (inv: Json) => {
        const res = await run(() => api<Json>('/finance', { method: 'POST', body: JSON.stringify({ action: 'send_reminders', invoiceIds: [inv.invoice_id] }) }));
        if (!res) return;
        // "Reminder sent" only when a parent was actually reminded (QA O-8)
        if (res.notified > 0) await successDialog('Reminder sent to the parent portal');
        else await errorDialog('No parent of this student has a portal sign-in yet, or this invoice was already reminded today.', 'No reminder was sent');
    };
    return (
        <Section title="Fee and revenue records" subtitle="Every invoice of the period: program fees and one-off charges" icon={FileText} action={<Link href="/dashboard/invoices" className="btn-secondary"><FileDown size={14} /> Invoices (PDF, void)</Link>}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '12px', alignItems: 'flex-end' }}>
                <div style={{ minWidth: 170 }}><SelectMenu label="Status" value={status} onChange={setStatus} placeholder="All statuses" options={['pending', 'partially_paid', 'overdue', 'paid', 'waived', 'cancelled'].map(s => ({ value: s, label: invoiceStatusLabel(s) }))} /></div>
                <div style={{ minWidth: 210 }}><SelectMenu label="Fee source" value={source} onChange={chooseSource} placeholder="All sources" options={['program', 'tournament_entry', 'event_entry', 'rental', 'welcome_kit', 'other'].filter(s => s !== 'tournament_entry' || category === 'sports' || category === 'karate').map(s => ({ value: s, label: sourceLabel(s, category) }))} /></div>
                {source === 'other' && (
                    <form onSubmit={e => { e.preventDefault(); setFeeName(feeSearch.trim()); }} style={{ display: 'flex', flex: '0 1 260px', minWidth: 220 }}>
                        <input className="cs-input" type="search" list="other-fee-names" placeholder="Search other fees (e.g. exam fee)" value={feeSearch} maxLength={100}
                            onChange={e => setFeeSearch(e.target.value)} aria-label="Search other fees" style={{ width: '100%' }} autoFocus />
                        <datalist id="other-fee-names">{(data?.otherFeeNames ?? []).map((n: string) => <option key={n} value={n} />)}</datalist>
                    </form>
                )}
                <form onSubmit={e => { e.preventDefault(); setQuery(search.trim()); }} style={{ display: 'flex', flex: '1 1 380px', minWidth: 280 }}>
                    <input className="cs-input" type="search" placeholder="Search student, parent, invoice or fee" value={search} maxLength={100} onChange={e => setSearch(e.target.value)} aria-label="Search" style={{ width: '100%' }} />
                </form>
            </div>
            {!data ? <PageState error={error} /> : (
                <>
                    <p style={{ fontSize: '12.5px', color: 'var(--cs-text-muted)', margin: '0 0 8px' }}>
                        Invoices due in the period · total {money(data.totals.total)} · paid {money(data.totals.paid)} · outstanding {money(data.totals.balance)} · {data.totals.count} record(s){data.truncated ? ' (first 1,000)' : ''}
                    </p>
                    <Table label="invoices" fit numeric={[3, 4, 5]} head={['Invoice', 'Student', 'Program / fee', 'Total', 'Paid', 'Outstanding', 'Due', 'Status', perms.write ? 'Actions' : '']} empty={data.rows.length === 0}>
                        {data.rows.map((r: Json) => (
                            <tr key={r.invoice_id}>
                                <td className="nowrap"><div style={{ fontWeight: 600 }}>{r.invoice_number}</div><div className="fin-sub">{formatDate(r.invoice_date)}</div></td>
                                <td className="wrap">{r.student}<div className="fin-sub">{[r.guardian, r.branch].filter(Boolean).join(' · ') || '—'}</div></td>
                                <td className="wrap" title={`${r.designation}\n${r.fee_head}`}>
                                    <div className="fin-clamp">{r.course ?? sourceLabel(r.source, category)}</div>
                                    <div className="fin-sub fin-clamp">{r.course ? [r.batch, r.fee_head].filter(Boolean).join(' · ') : r.designation}</div>
                                </td>
                                <td className="num">{money(r.total)}{(r.discount > 0 || r.tax > 0) && <div className="fin-sub">{r.discount > 0 ? `− ${money(r.discount)} off` : ''}{r.discount > 0 && r.tax > 0 ? ' · ' : ''}{r.tax > 0 ? `+ ${money(r.tax)} tax` : ''}</div>}</td>
                                <td className="num">{money(r.paid)}</td>
                                <td className="num" style={{ fontWeight: 700 }}>{money(r.balance)}</td>
                                <td className="nowrap">{formatDate(r.due_date)}</td>
                                <td><Badge status={r.status} label={invoiceStatusLabel(r.status)} /></td>
                                <td className="nowrap">
                                    {/* Words next to the icons, so it is clear what each does: email the invoice, remind about the unpaid amount */}
                                    {perms.write && r.status !== 'cancelled' && (
                                        <div className="fin-act">
                                            <button type="button" className="mail" title="Email this invoice to the parents" aria-label={`Email ${r.invoice_number} to the parents`} onClick={() => emailInvoice(r)}><Mail size={13} /> Email</button>
                                            {r.balance > 0 && <button type="button" className="remind" title="Send a fee reminder to the parent portal" aria-label={`Send a reminder about ${r.invoice_number}`} onClick={() => remind(r)}><BellRing size={13} /> Remind</button>}
                                        </div>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </Table>
                </>
            )}
        </Section>
    );
}

function Payments({ money, period, perms }: Ctx) {
    const [search, setSearch] = useState('');
    const [query, setQuery] = useState('');
    useLiveSearch(search, setQuery);
    const { data, error, reload } = useApi<Json>(period ? `/finance?view=payments&${period}${query ? `&search=${encodeURIComponent(query)}` : ''}` : null);
    const [refund, setRefund] = useState<Json | null>(null);
    return (
        <>
            <Section title="Payment transactions" subtitle="Offline and online payments of every status" icon={CreditCard} action={
                <form onSubmit={e => { e.preventDefault(); setQuery(search.trim()); }} style={{ display: 'flex', gap: '6px' }}>
                    <input className="cs-input" type="search" placeholder="Search student, invoice, receipt or reference" value={search} maxLength={100} onChange={e => setSearch(e.target.value)} aria-label="Search payments" style={{ width: 'min(440px, 70vw)' }} />
                </form>}>
                {!data ? <PageState error={error} /> : (
                    <>
                        <p style={{ fontSize: '12.5px', color: 'var(--cs-text-muted)', margin: '0 0 8px' }}>
                            Collected {money(data.totals.successful)} · awaiting verification {money(data.totals.pendingVerification)} · rejected {money(data.totals.rejected)} · refunded {money(data.totals.refunded)}
                            {data.totals.advanceCredit > 0 ? ` · held as credit ${money(data.totals.advanceCredit)}` : ''}
                        </p>
                        <Table label="payments" fit numeric={[5]} head={['Transaction', 'Student', 'Branch', 'Date', 'Method', 'Amount', 'Status', 'Received by', '']} empty={data.rows.length === 0}>
                            {data.rows.map((p: Json) => {
                                const left = Math.round((p.amount - p.refunded) * 100) / 100;
                                return (
                                    <tr key={p.payment_id}>
                                        <td>
                                            <div style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{p.transaction_id}</div>
                                            <div style={{ fontSize: 11, color: 'var(--cs-text-muted)', whiteSpace: 'nowrap' }}>{p.invoice_number}</div>
                                        </td>
                                        <td>{p.student}</td>
                                        <td>{p.branch ?? '—'}</td>
                                        <td style={{ whiteSpace: 'nowrap' }}>{formatDate(p.paid_at)}</td>
                                        <td>
                                            <div>{p.method}</div>
                                            {p.reference && <div style={{ fontSize: 11, color: 'var(--cs-text-muted)', maxWidth: 150, overflowWrap: 'anywhere' }}>{p.reference}</div>}
                                        </td>
                                        <td className="num" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{money(p.amount)}{p.refunded > 0 && <div style={{ fontSize: 11, color: '#B91C1C' }}>refunded {money(p.refunded)}</div>}</td>
                                        <td><Badge status={p.status} />{p.advance && <div style={{ fontSize: 11, color: 'var(--cs-text-muted)' }}>held as credit</div>}</td>
                                        <td>{p.received_by ?? '—'}</td>
                                        <td style={{ whiteSpace: 'nowrap' }}>{perms.write && p.status === 'successful' && !p.advance && left > 0 && (
                                            <button type="button" className="btn-ghost" onClick={() => setRefund({ ...p, left })} aria-label={`Refund ${p.transaction_id}`}><Undo2 size={14} /> Refund</button>
                                        )}</td>
                                    </tr>
                                );
                            })}
                        </Table>
                    </>
                )}
            </Section>
            {data && (
                <Section title="Online payment attempts that did not complete" subtitle="Pending or failed gateway payments" icon={AlertTriangle}>
                    <Table label="attempts" fit numeric={[2]} head={['Order', 'Student', 'Amount', 'Started', 'Status', 'Reason']} empty={data.attempts.length === 0}>
                        {data.attempts.map((a: Json) => (
                            <tr key={a.order_id}><td className="wrap">{a.order_id}</td><td className="wrap">{a.student}<div className="fin-sub">{a.invoice_number ?? '—'}</div></td><td className="num">{money(a.amount)}</td>
                                <td className="nowrap">{formatDate(a.created_at)}</td><td><Badge status={a.status} /></td><td className="wrap">{a.error ?? '—'}</td></tr>
                        ))}
                    </Table>
                </Section>
            )}
            {refund && <RefundRequest payment={refund} money={money} onClose={() => setRefund(null)} onDone={() => { setRefund(null); reload(); }} />}
        </>
    );
}

function RefundRequest({ payment, money, onClose, onDone }: { payment: Json; money: Ctx['money']; onClose: () => void; onDone: () => void }) {
    const [amount, setAmount] = useState(String(payment.left));
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const value = Number(amount);
    const problem = !(value > 0) ? 'Enter an amount above 0.' : value > payment.left ? `At most ${money(payment.left)} can be refunded.` : !/^\d+(\.\d{1,2})?$/.test(amount) ? 'At most 2 decimal places.' : reason.trim().length < 5 ? 'Give a reason (at least 5 characters).' : null;
    const submit = async () => {
        setBusy(true);
        const r = await run(() => api<Json>('/finance', { method: 'POST', body: JSON.stringify({ action: 'refund_request', paymentId: payment.payment_id, amount: value, reason: reason.trim() }) }));
        setBusy(false);
        if (r) { await successDialog('Refund requested', `${r.refundNumber} now needs approval by an academy admin or another Finance user.`); onDone(); }
    };
    return (
        <Modal title="Request a refund" onClose={onClose} maxWidth="460px">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--cs-text-secondary)' }}>{payment.transaction_id} · {payment.student} · {money(payment.amount)} by {payment.method}. The payment stays on record; the refund is recorded against it once approved and paid back.</p>
                <label className="cs-label">Refund amount<input className="cs-input" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} /></label>
                <label className="cs-label">Reason<textarea className="cs-input" rows={3} maxLength={300} value={reason} onChange={e => setReason(e.target.value)} /></label>
                {problem && <span style={{ fontSize: '12px', color: '#B91C1C' }}>{problem}</span>}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                    <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn-primary" disabled={Boolean(problem) || busy} onClick={submit}>{busy ? 'Sending…' : 'Request refund'}</button>
                </div>
            </div>
        </Modal>
    );
}

function Installments({ money, period, perms }: Ctx) {
    const [status, setStatus] = useState('');
    const { data, error, reload } = useApi<Json>(period ? `/finance?view=installments&${period}${status ? `&status=${status}` : ''}` : null);
    const remindOverdue = async () => {
        const res = await run(() => api<Json>('/finance', { method: 'POST', body: JSON.stringify({ action: 'send_reminders', kind: 'overdue' }) }));
        if (res) { await successDialog('Reminders sent', `${res.notified} parent reminder(s) for ${res.invoices} overdue invoice(s).`); reload(); }
    };
    return (
        <Section title="Installment plans" subtitle="Schedule progress and what is still owed" icon={CalendarClock} action={
            <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div style={{ minWidth: 160 }}><SelectMenu label="Status" value={status} onChange={setStatus} placeholder="All plans" options={[{ value: 'overdue', label: 'Overdue' }, { value: 'on_track', label: 'On track' }, { value: 'paid', label: 'Paid' }]} /></div>
                {perms.write && <button type="button" className="btn-secondary" onClick={remindOverdue}><Bell size={14} /> Remind overdue</button>}
                <Link href="/dashboard/fees" className="btn-secondary">Record a payment</Link>
            </div>}>
            {!data ? <PageState error={error} /> : (
                <>
                    <p style={{ fontSize: '12.5px', color: 'var(--cs-text-muted)', margin: '0 0 8px' }}>Outstanding {money(data.totals.outstanding)} · {data.totals.overdue} plan(s) overdue · {data.totals.count} plan(s). Payments are recorded in Dues and update these plans at once.</p>
                    <Table label="plans" fit numeric={[3, 4, 5]} head={['Student', 'Program / batch', 'Installments', 'Total fee', 'Paid', 'Outstanding', 'Next due', 'Status']} empty={data.rows.length === 0}>
                        {data.rows.map((r: Json) => (
                            <tr key={r.enrollment_id}>
                                <td className="wrap">{r.student}<div className="fin-sub">{r.branch ?? '—'}</div></td>
                                <td className="wrap"><div className="fin-clamp">{r.course ?? '—'}</div><div className="fin-sub fin-clamp">{r.batch ?? ''}</div></td>
                                <td className="nowrap">{r.paid_count} of {r.installments} paid<div className="fin-sub">{r.pending_count} pending</div></td>
                                <td className="num">{money(r.total_fee)}</td><td className="num">{money(r.paid)}</td>
                                <td className="num" style={{ fontWeight: 700 }}>{money(r.outstanding)}</td>
                                <td className="nowrap">{formatDate(r.next_due)}</td><td><Badge status={r.status} /></td>
                            </tr>
                        ))}
                    </Table>
                </>
            )}
        </Section>
    );
}

function Approvals({ money, period, perms }: Ctx) {
    const pays = useApi<Json>(period ? `/finance?view=payments&${period}` : null);
    const refunds = useApi<Json>(period ? `/finance?view=refunds&${period}&status=requested` : null);
    const expenses = useApi<Json>(perms.expenses ? '/expenses' : null);
    const pendingPays = (pays.data?.rows ?? []).filter((p: Json) => p.status === 'pending_verification');
    const pendingExpenses = (expenses.data?.expenses ?? []).filter((e: Json) => e.approvalStatus === 'pending' && !e.isVoid);
    const verify = async (p: Json, decision: 'verify' | 'reject') => {
        const reason = decision === 'reject' ? await promptDialog('Why is this payment rejected?', 'e.g. No such transfer in the bank statement', 'Reject') : null;
        if (decision === 'reject' && !reason) return;
        if (await run(() => api('/payments/verify', { method: 'POST', body: JSON.stringify({ paymentId: p.payment_id, decision, reason }) }), decision === 'verify' ? 'Payment verified' : 'Payment rejected')) pays.reload();
    };
    const decideExpense = async (e: Json, decision: 'approve' | 'reject') => {
        const reason = decision === 'reject' ? await promptDialog('Why is this expense rejected?', 'At least 5 characters', 'Reject', 300) : null;
        if (decision === 'reject' && !reason) return;
        if (await run(() => api('/finance', { method: 'POST', body: JSON.stringify({ action: 'expense_decide', expenseId: e.expenseId, decision, reason }) }), decision === 'approve' ? 'Expense approved' : 'Expense rejected')) expenses.reload();
    };
    return (
        <>
            <Section title="Payments awaiting verification" subtitle="Bank transfers and other payments parents declared" icon={CreditCard}>
                {!pays.data ? <PageState error={pays.error} /> : (
                    <Table label="payments" fit numeric={[3]} head={['Declared', 'Student', 'Method', 'Amount', '']} empty={pendingPays.length === 0}>
                        {pendingPays.map((p: Json) => (
                            <tr key={p.payment_id}><td className="nowrap">{formatDate(p.paid_at)}</td><td className="wrap">{p.student}<div className="fin-sub">{p.invoice_number}</div></td>
                                <td className="wrap">{p.method}<div className="fin-sub">{p.reference ?? '—'}</div></td><td className="num" style={{ fontWeight: 700 }}>{money(p.amount)}</td>
                                <td className="nowrap" style={{ textAlign: 'right' }}>{perms.write && <><button type="button" className="btn-primary" onClick={() => verify(p, 'verify')}>Verify</button> <button type="button" className="btn-secondary" onClick={() => verify(p, 'reject')}>Reject</button></>}</td></tr>
                        ))}
                    </Table>
                )}
            </Section>
            {perms.expenses && (
                <Section title="Expenses awaiting approval" subtitle="Count as costs once approved" icon={Receipt} action={<Link href="/dashboard/expenses" className="btn-secondary">Expenses</Link>}>
                    {!expenses.data ? <PageState error={expenses.error} /> : (
                        <Table label="expenses" fit numeric={[3]} head={['Date', 'Expense', 'Branch / added by', 'Amount', '']} empty={pendingExpenses.length === 0}>
                            {pendingExpenses.map((e: Json) => (
                                <tr key={e.expenseId}><td className="nowrap">{formatDate(e.expenseDate)}</td>
                                    <td className="wrap">{e.title}<div className="fin-sub">{e.category}{e.vendor ? ` · paid to ${e.vendor}` : ''}{e.attachmentUrl && <> · <a href={e.attachmentUrl} target="_blank" rel="noreferrer">receipt</a></>}</div></td>
                                    <td className="wrap">{e.branchName ?? 'All branches'}<div className="fin-sub">{e.createdByName ?? '—'}</div></td>
                                    <td className="num" style={{ fontWeight: 700 }}>{money(e.amount)}</td>
                                    <td className="nowrap" style={{ textAlign: 'right' }}>{perms.approve && (e.createdBy !== perms.me || perms.admin)
                                        ? <><button type="button" className="btn-primary" onClick={() => decideExpense(e, 'approve')}>Approve</button> <button type="button" className="btn-secondary" onClick={() => decideExpense(e, 'reject')}>Reject</button></>
                                        : <span style={{ fontSize: 12, color: 'var(--cs-text-muted)' }}>Needs another approver</span>}</td></tr>
                            ))}
                        </Table>
                    )}
                </Section>
            )}
            <Section title="Refunds awaiting approval" subtitle="Approved by a second person" icon={Undo2}>
                {!refunds.data ? <PageState error={refunds.error} /> : <RefundTable rows={refunds.data.rows} money={money} perms={perms} reload={refunds.reload} />}
            </Section>
            {perms.payroll && <Section title="Salaries" icon={Users} action={<Link href="/dashboard/salaries" className="btn-secondary">Staff Salaries</Link>}><p style={{ margin: 0, fontSize: 13, color: 'var(--cs-text-secondary)' }}>Generate monthly payslips and record salary payments in Staff Salaries. A salary counts as an expense once its payment is recorded.</p></Section>}
        </>
    );
}

function RefundTable({ rows, money, perms, reload }: { rows: Json[]; money: Ctx['money']; perms: Ctx['perms']; reload: () => void }) {
    const [paying, setPaying] = useState<Json | null>(null);
    const decide = async (r: Json, decision: 'approve' | 'reject') => {
        const note = decision === 'reject' ? await promptDialog('Why is this refund rejected?', 'At least 5 characters', 'Reject', 300) : null;
        if (decision === 'reject' && !note) return;
        if (await run(() => api('/finance', { method: 'POST', body: JSON.stringify({ action: 'refund_decide', refundId: r.refund_id, decision, note }) }), decision === 'approve' ? 'Refund approved' : 'Refund rejected')) reload();
    };
    return (
        <>
            <Table label="refunds" fit numeric={[2]} head={['Refund', 'Student', 'Amount', 'Reason', 'Requested', 'Status', 'Paid back', '']} empty={rows.length === 0}>
                {rows.map(r => (
                    <tr key={r.refund_id}>
                        <td className="nowrap"><div style={{ fontWeight: 600 }}>{r.refund_number}</div><div className="fin-sub">{r.transaction_id}</div></td>
                        <td className="wrap">{r.student}<div className="fin-sub">{r.invoice_number}</div></td>
                        <td className="num" style={{ fontWeight: 700 }}>{money(r.amount)}</td>
                        <td className="wrap">{r.reason}{r.decision_note && <div className="fin-sub">{r.decided_by}: {r.decision_note}</div>}</td>
                        <td className="nowrap">{formatDate(r.requested_at)}<div className="fin-sub">{r.requested_by}</div></td>
                        <td><Badge status={r.status} /></td>
                        <td className="wrap">{r.processed_on ? <>{formatDate(r.processed_on)}<div className="fin-sub">{r.refund_method}{r.refund_reference ? ` · ${r.refund_reference}` : ''}</div></> : '—'}</td>
                        <td className="nowrap" style={{ textAlign: 'right' }}>
                            {perms.approve && r.status === 'requested' && (r.requested_by_id !== perms.me || perms.admin) && <><button type="button" className="btn-primary" onClick={() => decide(r, 'approve')}>Approve</button> <button type="button" className="btn-secondary" onClick={() => decide(r, 'reject')}>Reject</button></>}
                            {perms.approve && r.status === 'requested' && r.requested_by_id === perms.me && !perms.admin && <span style={{ fontSize: 12, color: 'var(--cs-text-muted)' }}>Needs another approver</span>}
                            {perms.approve && r.status === 'approved' && <button type="button" className="btn-primary" onClick={() => setPaying(r)}>Record payout</button>}
                        </td>
                    </tr>
                ))}
            </Table>
            {paying && <RefundPayout refund={paying} money={money} onClose={() => setPaying(null)} onDone={() => { setPaying(null); reload(); }} />}
        </>
    );
}

function RefundPayout({ refund, money, onClose, onDone }: { refund: Json; money: Ctx['money']; onClose: () => void; onDone: () => void }) {
    const today = localToday();
    const [method, setMethod] = useState('Bank Transfer');
    const [reference, setReference] = useState('');
    const [on, setOn] = useState(today);
    const [busy, setBusy] = useState(false);
    const submit = async () => {
        setBusy(true);
        const r = await run(() => api('/finance', { method: 'POST', body: JSON.stringify({ action: 'refund_process', refundId: refund.refund_id, method, reference: reference.trim() || null, processedOn: on }) }), 'Refund recorded as paid');
        setBusy(false);
        if (r) onDone();
    };
    return (
        <Modal title={`Record payout of ${refund.refund_number}`} onClose={onClose} maxWidth="440px">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--cs-text-secondary)' }}>{money(refund.amount)} to {refund.student}. The parent is told in the portal.</p>
                <SelectMenu label="Paid back by" value={method} onChange={setMethod} placeholder="Method" required options={['Bank Transfer', 'UPI', 'Cash', 'Cheque', 'Card', 'Original payment method', 'Other'].map(m => ({ value: m, label: m }))} />
                <label className="cs-label">Reference (UTR, cheque no.)<input className="cs-input" maxLength={100} value={reference} onChange={e => setReference(e.target.value)} /></label>
                <label className="cs-label">Paid on<input className="cs-input" type="date" max={today} value={on} onChange={e => setOn(e.target.value)} /></label>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                    <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn-primary" disabled={busy || !on || on > today} onClick={submit}>{busy ? 'Saving…' : 'Record payout'}</button>
                </div>
            </div>
        </Modal>
    );
}

function Refunds({ money, period, perms }: Ctx) {
    const [status, setStatus] = useState('');
    const { data, error, reload } = useApi<Json>(period ? `/finance?view=refunds&${period}${status ? `&status=${status}` : ''}` : null);
    return (
        <Section title="Refunds" subtitle="Requests, approvals and payouts" icon={Undo2} action={<div style={{ minWidth: 170 }}><SelectMenu label="Status" value={status} onChange={setStatus} placeholder="All refunds" options={['requested', 'approved', 'rejected', 'processed'].map(s => ({ value: s, label: words(s) }))} /></div>}>
            {!data ? <PageState error={error} /> : data.unavailable
                ? <p style={{ margin: 0, color: '#B45309', fontSize: 13 }}>Refunds need the finance database update, which has not been applied yet.</p>
                : (
                    <>
                        <p style={{ fontSize: '12.5px', color: 'var(--cs-text-muted)', margin: '0 0 8px' }}>Paid back {money(data.totals.processed)} · open {money(data.totals.open)}. Request a refund from a payment in the Payments tab. Refunds reduce net revenue; they are not expenses.</p>
                        <RefundTable rows={data.rows} money={money} perms={perms} reload={reload} />
                    </>
                )}
        </Section>
    );
}

function Credits({ money, period }: Ctx) {
    const { data, error } = useApi<Json>(period ? `/finance?view=credits&${period}` : null);
    if (!data) return <PageState error={error} />;
    return (
        <>
            <Section title="Credit balances" subtitle="Not revenue: applied to later fees" icon={Coins}>
                <p style={{ fontSize: '12.5px', color: 'var(--cs-text-muted)', margin: '0 0 8px' }}>Available {money(data.totals.available)} · generated {money(data.totals.generated)} · used {money(data.totals.consumed)}. Credits come from course transfers, withdrawals and payments beyond the dues; they are applied to later fees and are never counted as collected revenue.</p>
                <Table label="students" head={['Student', 'Branch', 'Generated', 'Used', 'Available', 'Entries']} empty={data.rows.length === 0}>
                    {data.rows.map((r: Json) => <tr key={r.student_id}><td>{r.student}</td><td>{r.branch ?? '—'}</td><td>{money(r.generated)}</td><td>{money(r.consumed)}</td><td style={{ fontWeight: 700 }}>{money(r.available)}</td><td>{r.entries}</td></tr>)}
                </Table>
            </Section>
            <Section title="Credit ledger" subtitle="Entries in the period" icon={Coins}>
                <Table label="entries" fit numeric={[3, 4]} head={['When', 'Student', 'Entry', 'Amount', 'Balance after', 'Reason']} empty={data.entries.length === 0}>
                    {data.entries.map((e: Json) => <tr key={e.entry_id}><td className="nowrap">{formatDate(e.at)}</td><td className="wrap">{e.student}</td><td className="wrap">{words(e.entry_type)}<div className="fin-sub">{e.invoice_number ?? ''}</div></td>
                        <td className="num" style={{ color: e.amount < 0 ? '#B91C1C' : '#047857', fontWeight: 600 }}>{money(e.amount)}</td><td className="num">{money(e.balance_after)}</td>
                        <td className="wrap">{e.reason ?? '—'}<div className="fin-sub">{e.actor ?? ''}</div></td></tr>)}
                </Table>
            </Section>
        </>
    );
}

const REPORT_LABELS: Record<string, string> = {
    daily_collection: 'Daily collection', monthly_collection: 'Monthly collection', yearly_revenue: 'Yearly revenue', branch_revenue: 'Branch-wise revenue',
    academy_revenue: 'Academy-wise revenue', program_revenue: 'Course / program-wise revenue', fee_collection: 'Fee collection', pending_fees: 'Pending fees',
    overdue_fees: 'Overdue fees', expenses: 'Expense report', salaries: 'Staff salary report', refunds: 'Refund report', profit_loss: 'Profit and loss summary',
    payment_methods: 'Payment method summary',
};

function Reports({ money, period, perms }: Ctx) {
    const [type, setType] = useState('profit_loss');
    const { data, error } = useApi<Json>(period ? `/finance?view=report&type=${type}&${period}` : null);
    const options = Object.entries(REPORT_LABELS).filter(([k]) => k !== 'salaries' || perms.payroll).map(([value, label]) => ({ value, label }));
    const fmt = (v: unknown, t: string) => (v === null || v === undefined || v === '' ? '' : t === 'money' ? money(Number(v)) : t === 'date' && typeof v === 'string' ? formatDate(v) : String(v));
    const columns: Array<{ key: string; label: string; type: string }> = data?.columns ?? [];
    const rows: Json[] = data?.rows ?? [];
    const plain = (r: Json) => columns.map(c => (c.type === 'money' ? Number(r[c.key] ?? 0).toFixed(2) : String(r[c.key] ?? '')));
    const all = [...rows, ...(data?.totals ? [data.totals] : [])];
    const file = `${type}-${period?.replace(/[^0-9a-z-]+/gi, '_')}`;
    return (
        <Section title={data?.title ?? REPORT_LABELS[type]} subtitle="Totals match the invoices, payments, refunds and expenses of the period" icon={BarChart3} action={
            <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div style={{ minWidth: 240 }}><SelectMenu label="Report" value={type} onChange={setType} placeholder="Report" required options={options} /></div>
                {data && <>
                    <button type="button" className="btn-secondary" onClick={() => downloadCsv(`${file}.csv`, columns.map(c => c.label), all.map(plain))}><Download size={14} /> CSV</button>
                    <button type="button" className="btn-secondary" onClick={() => downloadExcel(`${file}.xml`, data.title, columns, all.map(r => columns.map(c => r[c.key] ?? '')))}><FileSpreadsheet size={14} /> Excel</button>
                    <button type="button" className="btn-secondary" onClick={() => downloadPdf(`${file}.pdf`, data.title, columns.map(c => c.label), all.map(r => columns.map(c => fmt(r[c.key], c.type))))}><FileText size={14} /> PDF</button>
                </>}
            </div>}>
            {!data ? <PageState error={error} /> : (
                <Table label="rows" pageSize={15} head={columns.map(c => c.label)} empty={rows.length === 0}
                    footer={data.totals ? <tr style={{ fontWeight: 700, background: '#EEF2FF' }}>{columns.map(c => <td key={c.key} style={c.type === 'money' ? { whiteSpace: 'nowrap' } : undefined}>{fmt(data.totals[c.key], c.type)}</td>)}</tr> : undefined}>
                    {rows.map((r, i) => (
                        <tr key={i} style={['Total revenue', 'Net revenue', 'Total expenses', 'Net income'].includes(String(r.line)) ? { fontWeight: 700, background: 'var(--cs-surface-2)' } : undefined}>
                            {columns.map(c => <td key={c.key} style={c.type === 'money' ? { whiteSpace: 'nowrap' } : undefined}>{fmt(r[c.key], c.type)}</td>)}
                        </tr>
                    ))}
                </Table>
            )}
        </Section>
    );
}
