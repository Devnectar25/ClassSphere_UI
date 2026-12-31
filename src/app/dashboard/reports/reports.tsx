'use client';
import { useState } from 'react';
import { jsPDF } from 'jspdf';
import { can, getSession, useSession } from '@/lib/session';
import Topbar from '@/components/Topbar';
import PageState from '@/components/PageState';
import Modal from '@/components/Modal';
import { api, useApi, formatMoney, formatDate } from '@/lib/api';
import { useWorkspace } from '@/lib/workspace';
import ActivityAnalytics from '@/academy-categories/modules/ActivityAnalytics';
import { useLabels } from '@/academy-categories/labels';
import {
    BarChart3, TrendingUp, Download, Filter,
    CreditCard, Users, BookOpen, ClipboardList, Bell, FileText, Search, Loader2
} from 'lucide-react';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
    ResponsiveContainer, LineChart, Line, Legend
} from 'recharts';

interface CollectionReport {
    monthlyCollection: Array<{ month: string; online: number; offline: number; refunds: number }>;
    enrollmentTrend: Array<{ month: string; active: number; inquiry: number }>;
    summary: { totalCollected: number; collectedLast6Months: number; totalRefunds: number; collectionRate: number };
}

type ReportKey =
    | 'collection'
    | 'aging'
    | 'fee_heads'
    | 'courses'
    | 'subjects'
    | 'branches'
    | 'installments'
    | 'enrollment'
    | 'capacity'
    | 'attendance'
    | 'notifications'
    | 'usage'
    | 'audit';

interface ReportMeta {
    key: ReportKey;
    title: string;
    desc: string;
    icon: React.ElementType;
    color: string;
}

interface LoadedReportData {
    meta: ReportMeta;
    summary: Array<{ label: string; value: string }>;
    columns: string[];
    rows: Array<Array<string | number>>;
}

interface TooltipPayloadItem {
    name: string;
    value: number;
    color: string;
}

interface CustomTooltipProps {
    active?: boolean;
    payload?: TooltipPayloadItem[];
    label?: string;
    currency: string;
}

const CustomTooltip = ({ active, payload, label, currency }: CustomTooltipProps) => {
    if (active && payload && payload.length) {
        return (
            <div style={{ background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)', borderRadius: '10px', padding: '10px 14px' }}>
                <p style={{ color: 'var(--cs-text-muted)', fontSize: '12px', marginBottom: '6px' }}>{label}</p>
                {payload.map((p) => (
                    <div key={p.name} style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '13px', marginBottom: '3px' }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: p.color, display: 'inline-block' }} />
                        <span style={{ color: 'var(--cs-text-secondary)' }}>{p.name}:</span>
                        <strong style={{ color: 'var(--cs-text-primary)' }}>{formatMoney(p.value, currency)}</strong>
                    </div>
                ))}
            </div>
        );
    }
    return null;
};

export function downloadCsv(filename: string, columns: string[], rows: Array<Array<string | number>>, money?: (v: number) => string) {
    const esc = (v: string | number) => {
        let s = String(v ?? '');
        // A formatted amount ("₹6,612.25") is written as a plain number with paise (6612.25) that a spreadsheet can add
        // up; only a cell that is exactly the page's money format of its own number counts as money (QA B-21)
        if (money && typeof v === 'string' && s) {
            const n = Number(s.replace(/[^\d.-]/g, ''));
            if (Number.isFinite(n) && money(n) === s) s = n.toFixed(2);
        }
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [columns.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\n');
    // The byte-order mark tells Excel the file is UTF-8, so ₹, – and Indian names open correctly instead of as "â‚¹"
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

/**
 * Text the PDF's built-in font (Helvetica, Latin-1 only) can draw. "₹" has no glyph there: it printed as a stray mark and
 * spread the digits after it apart ("'3 5 , 0 0 0"). Amounts read "Rs. 35,000", as on the invoice PDF; dashes, quotes,
 * arrows and other symbols outside the font become their plain equivalents.
 */
export function pdfText(value: unknown): string {
    return String(value ?? '')
        .replace(/₹\s*/g, 'Rs. ')
        .replace(/[\u2012-\u2015\u2212]/g, '-')
        .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
        .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
        .replace(/\u2026/g, '...')
        .replace(/[\u2192\u279D\u27A4]/g, '->')
        .replace(/\u2190/g, '<-')
        .replace(/[\u2022\u25CF]/g, '·')
        .replace(/[\u00A0\u2009\u202F]/g, ' ')
        .replace(/[^\x00-\xFF]/g, '');
}

export function downloadPdf(
    filename: string,
    title: string,
    columns: string[],
    rows: Array<Array<string | number>>,
    summary?: Array<{ label: string; value: string }>,
) {
    // Everything drawn goes through pdfText (see above)
    columns = columns.map(pdfText);
    rows = rows.map(r => r.map(c => (typeof c === 'number' ? c : pdfText(c))));
    summary = summary?.map(s => ({ label: pdfText(s.label), value: pdfText(s.value) }));
    title = pdfText(title);
    const landscape = columns.length > 5;
    const pdf = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const margin = 12;
    const usableW = pageW - margin * 2;
    const colCount = Math.max(1, columns.length);
    const colW = usableW / colCount;
    const rowH = 7;
    // Amount, count and percentage columns are right-aligned so the figures line up
    const isFigure = (v: string | number) => typeof v === 'number' || /^(Rs\. |[A-Z]{3} )?-?[\d,]+(\.\d+)?%?$/.test(String(v).trim());
    const numericCol = columns.map((_, i) => rows.length > 0 && rows.every(r => String(r[i] ?? '').trim() === '' || isFigure(r[i])) && rows.some(r => String(r[i] ?? '').trim() !== ''));

    // Header in the shared document look (lib/print-theme): colour band, academy, report badge
    const band: Array<[number, number, number]> = [[30, 58, 138], [79, 70, 229], [14, 165, 233]];
    band.forEach((c, i) => { pdf.setFillColor(...c); pdf.rect((pageW / 3) * i, 0, pageW / 3 + 0.5, 2.5, 'F'); });
    const academy = pdfText(getSession()?.session?.tenantName ?? '');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.setTextColor(79, 70, 229);
    if (academy) pdf.text(academy.toUpperCase(), margin, 11);
    pdf.setFontSize(15);
    pdf.setTextColor(30, 58, 138);
    pdf.text(title, margin, 18);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text(`Generated on ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`, margin, 23.5);
    pdf.setFillColor(238, 242, 255);
    pdf.roundedRect(pageW - margin - 24, 9, 24, 6.5, 3.2, 3.2, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7);
    pdf.setTextColor(55, 48, 163);
    pdf.text('REPORT', pageW - margin - 12, 13.3, { align: 'center' });
    pdf.setDrawColor(226, 232, 240);
    pdf.line(margin, 27, pageW - margin, 27);

    let y = 31;

    // Optional summary strip
    if (summary && summary.length > 0) {
        const boxCount = Math.min(4, summary.length);
        const boxW = (usableW - (boxCount - 1) * 3) / boxCount;
        summary.slice(0, 4).forEach((s, idx) => {
            const x = margin + idx * (boxW + 3);
            pdf.setFillColor(248, 250, 252);
            pdf.setDrawColor(226, 232, 240);
            pdf.roundedRect(x, y, boxW, 13, 2.5, 2.5, 'FD');
            pdf.setFillColor(79, 70, 229);
            pdf.rect(x, y + 2, 0.9, 9, 'F');
            pdf.setFont('helvetica', 'normal');
            pdf.setFontSize(7.5);
            pdf.setTextColor(100, 116, 139);
            pdf.text(String(s.label).slice(0, 26), x + 2.5, y + 4.5);
            pdf.setFont('helvetica', 'bold');
            pdf.setFontSize(10);
            pdf.setTextColor(30, 58, 138);
            pdf.text(String(s.value).slice(0, 24), x + 2.5, y + 10.5);
        });
        y += 17;
    }

    const drawTableHeader = (startY: number) => {
        pdf.setFillColor(30, 58, 138);
        pdf.rect(margin, startY, usableW, rowH, 'F');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8);
        pdf.setTextColor(255, 255, 255);
        columns.forEach((col, i) => {
            const text = pdf.splitTextToSize(String(col ?? ''), colW - 4)[0] || '';
            if (numericCol[i]) pdf.text(text, margin + (i + 1) * colW - 2, startY + 4.8, { align: 'right' });
            else pdf.text(text, margin + i * colW + 2, startY + 4.8);
        });
        return startY + rowH;
    };

    y = drawTableHeader(y);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);

    if (rows.length === 0) {
        pdf.setTextColor(100, 116, 139);
        pdf.text('No records found.', margin + 2, y + 6);
    } else {
        rows.forEach((row, rIdx) => {
            if (y + rowH > pageH - margin) {
                pdf.addPage();
                y = drawTableHeader(margin);
                pdf.setFont('helvetica', 'normal');
                pdf.setFontSize(8);
            }
            if (rIdx % 2 === 1) {
                pdf.setFillColor(248, 250, 252);
                pdf.rect(margin, y, usableW, rowH, 'F');
            }
            pdf.setDrawColor(226, 232, 240);
            pdf.line(margin, y + rowH, margin + usableW, y + rowH);
            pdf.setTextColor(30, 41, 59);
            columns.forEach((_, cIdx) => {
                const val = String(row[cIdx] ?? '');
                const text = pdf.splitTextToSize(val, colW - 4)[0] || '';
                if (numericCol[cIdx]) pdf.text(text, margin + (cIdx + 1) * colW - 2, y + 4.8, { align: 'right' });
                else pdf.text(text, margin + cIdx * colW + 2, y + 4.8);
            });
            y += rowH;
        });
    }

    // Footer on every page
    const pages = pdf.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
        pdf.setPage(p);
        pdf.setDrawColor(226, 232, 240);
        pdf.line(margin, pageH - 9, pageW - margin, pageH - 9);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7.5);
        pdf.setTextColor(148, 163, 184);
        pdf.text(`${academy ? `${academy} · ` : ''}${title}`, margin, pageH - 5);
        pdf.text(`Page ${p} of ${pages}`, pageW - margin, pageH - 5, { align: 'right' });
    }
    pdf.save(filename);
}

export default function ReportsPage() {
    const L = useLabels();
    const feeBaseLower = L.tuitionFee.toLowerCase().replace(/\s*fee$/, '');
    const REPORTS: ReportMeta[] = [
        { key: 'collection', title: 'Fee Collection Summary', desc: 'Opening due, billed, collected, refunds, adjustments and closing due', icon: CreditCard, color: '#6C63FF' },
        { key: 'aging', title: 'Outstanding & Aging', desc: `Current, overdue and configurable aging buckets per ${L.studentLower}`, icon: TrendingUp, color: '#EF4444' },
        { key: 'fee_heads', title: 'Fee Head Collection', desc: 'Billed, collected, and outstanding breakdown per Fee Head', icon: BarChart3, color: '#6366F1' },
        { key: 'courses', title: `${L.course}-wise Collection`, desc: `Enrollments, billed ${feeBaseLower}, collected, and dues per ${L.courseLower}`, icon: BookOpen, color: '#0EA5E9' },
        { key: 'subjects', title: `${L.subject}-wise Collection`, desc: `${L.subject} enrollments, billed, collected, and outstanding fees`, icon: BookOpen, color: '#14B8A6' },
        { key: 'branches', title: 'Branch-wise Collection', desc: `${L.students}, billed, collected, and outstanding per branch`, icon: Users, color: '#F97316' },
        { key: 'installments', title: 'Installment Collection', desc: 'Installment schedules, due dates, paid amounts, and balances', icon: ClipboardList, color: '#8B5CF6' },
        { key: 'enrollment', title: `${L.student} Enrollment`, desc: 'Admissions, active, on hold, completed and withdrawn', icon: Users, color: '#10B981' },
        { key: 'capacity', title: `${L.batch} Capacity`, desc: 'Capacity, enrolled seats, vacancy and utilization percentage', icon: BookOpen, color: '#F59E0B' },
        { key: 'attendance', title: 'Attendance Summary', desc: `Present, absent, late, leave and percentage per ${L.batchLower}/${L.studentLower}`, icon: ClipboardList, color: '#06B6D4' },
        { key: 'notifications', title: 'Notification Delivery', desc: 'Sent, delivered, failed, read where available by channel', icon: Bell, color: '#8B5CF6' },
        { key: 'usage', title: 'Workspace Usage', desc: `${L.students}, staff, branches and ${L.batchesLower} in your academy`, icon: BarChart3, color: '#EC4899' },
        { key: 'audit', title: 'Audit Report', desc: 'Sensitive actions by date, user, module and target record', icon: FileText, color: '#64748B' },
    ];
    const { currency } = useWorkspace();
    const { data, error } = useApi<CollectionReport>('/reports?type=collection');
    const [trendRange, setTrendRange] = useState<'6m' | '3m'>('6m');
    const [activeReport, setActiveReport] = useState<LoadedReportData | null>(null);
    const [loadingKey, setLoadingKey] = useState<ReportKey | null>(null);
    const [reportError, setReportError] = useState<string | null>(null);
    const [modalSearch, setModalSearch] = useState('');

    // Paise are shown when there are any; CSV exports turn these cells back into plain numbers (QA B-21)
    const money = (v: number) => formatMoney(v, currency, Math.round(Number(v || 0) * 100) % 100 === 0 ? 0 : 2);
    // The Audit Report card is shown only to roles that can open it (QA B-22)
    const session = useSession();
    const visibleReports = REPORTS.filter(r => r.key !== 'audit' || can(session, 'audit.read'));
    const summary = data ? [
        { label: 'Total Collected', value: money(data.summary.totalCollected), sub: 'All posted payments', color: '#10B981' },
        { label: 'Avg Monthly Collection', value: money(data.summary.collectedLast6Months / 6), sub: 'Last 6 months', color: '#6C63FF' },
        { label: 'Total Refunds', value: money(data.summary.totalRefunds), sub: data.summary.totalCollected > 0 ? `${((data.summary.totalRefunds / data.summary.totalCollected) * 100).toFixed(1)}% of collections` : '—', color: '#EF4444' },
        { label: 'Collection Rate', value: `${data.summary.collectionRate}%`, sub: 'Paid vs billed (non-void invoices)', color: '#F59E0B' },
    ] : [];

    const displayedTrend = data
        ? (trendRange === '3m' ? data.enrollmentTrend.slice(-3) : data.enrollmentTrend)
        : [];

    const fetchReportData = async (meta: ReportMeta): Promise<LoadedReportData> => {
        switch (meta.key) {
            case 'collection': {
                const res = await api<CollectionReport>('/reports?type=collection');
                return {
                    meta,
                    summary: [
                        { label: 'Total Collected', value: money(res.summary.totalCollected) },
                        { label: 'Last 6 Months', value: money(res.summary.collectedLast6Months) },
                        { label: 'Refunds', value: money(res.summary.totalRefunds) },
                        { label: 'Collection Rate', value: `${res.summary.collectionRate}%` },
                    ],
                    columns: ['Month', 'Online', 'Offline', 'Refunds', 'Net Collected'],
                    rows: res.monthlyCollection.map(m => [
                        m.month,
                        money(m.online),
                        money(m.offline),
                        money(m.refunds),
                        money(m.online + m.offline - m.refunds),
                    ]),
                };
            }
            case 'aging': {
                const res = await api<{
                    current: number;
                    days1To30: number;
                    days31To60: number;
                    days61Plus: number;
                    overdueInvoices: Array<{ invoiceNumber: string; studentName: string; dueDate: string; balanceAmount: number; daysOverdue: number }>;
                }>('/reports?type=aging');
                return {
                    meta,
                    summary: [
                        { label: 'Current', value: money(res.current) },
                        { label: '1–30 Days', value: money(res.days1To30) },
                        { label: '31–60 Days', value: money(res.days31To60) },
                        { label: '61+ Days', value: money(res.days61Plus) },
                    ],
                    columns: ['Invoice #', L.student, 'Due Date', 'Days Overdue', 'Balance Due'],
                    rows: (res.overdueInvoices ?? []).map(inv => [
                        inv.invoiceNumber,
                        inv.studentName,
                        formatDate(inv.dueDate),
                        inv.daysOverdue,
                        money(inv.balanceAmount),
                    ]),
                };
            }
            case 'fee_heads': {
                const rows = await api<Array<{ code: string; name: string; billedAmount: number; collectedAmount: number; outstandingAmount: number; invoiceCount: number }>>('/reports?type=fee_heads');
                const billed = rows.reduce((a, r) => a + r.billedAmount, 0);
                const collected = rows.reduce((a, r) => a + r.collectedAmount, 0);
                const outstanding = rows.reduce((a, r) => a + r.outstandingAmount, 0);
                return {
                    meta,
                    summary: [
                        { label: 'Fee Heads', value: String(rows.length) },
                        { label: 'Total Billed', value: money(billed) },
                        { label: 'Collected', value: money(collected) },
                        { label: 'Outstanding', value: money(outstanding) },
                    ],
                    columns: ['Code', 'Fee Head', 'Invoices', 'Billed', 'Collected', 'Outstanding'],
                    rows: rows.map(r => [r.code, r.name, r.invoiceCount, money(r.billedAmount), money(r.collectedAmount), money(r.outstandingAmount)]),
                };
            }
            case 'courses': {
                const rows = await api<Array<{ title: string; code: string | null; enrollments: number; billedAmount: number; collectedAmount: number; outstandingAmount: number }>>('/reports?type=courses');
                const billed = rows.reduce((a, r) => a + r.billedAmount, 0);
                const collected = rows.reduce((a, r) => a + r.collectedAmount, 0);
                return {
                    meta,
                    summary: [
                        { label: L.courses, value: String(rows.length) },
                        { label: 'Total Billed', value: money(billed) },
                        { label: 'Collected', value: money(collected) },
                        { label: 'Outstanding', value: money(Math.max(0, billed - collected)) },
                    ],
                    columns: [L.course, 'Code', 'Enrollments', 'Billed', 'Collected', 'Outstanding'],
                    rows: rows.map(r => [r.title, r.code || '—', r.enrollments, money(r.billedAmount), money(r.collectedAmount), money(r.outstandingAmount)]),
                };
            }
            case 'subjects': {
                const rows = await api<Array<{ subjectName: string; courseTitle: string; subjectFee: number; activeEnrollments: number; billedAmount: number; collectedAmount: number; outstandingAmount: number }>>('/reports?type=subjects');
                const billed = rows.reduce((a, r) => a + r.billedAmount, 0);
                const collected = rows.reduce((a, r) => a + r.collectedAmount, 0);
                return {
                    meta,
                    summary: [
                        { label: L.subjects, value: String(rows.length) },
                        { label: 'Total Billed', value: money(billed) },
                        { label: 'Collected', value: money(collected) },
                        { label: 'Outstanding', value: money(Math.max(0, billed - collected)) },
                    ],
                    columns: [L.course, L.subject, `${L.subject} Fee`, 'Active', 'Billed', 'Collected', 'Outstanding'],
                    rows: rows.map(r => [r.courseTitle, r.subjectName, money(r.subjectFee), r.activeEnrollments, money(r.billedAmount), money(r.collectedAmount), money(r.outstandingAmount)]),
                };
            }
            case 'branches': {
                const rows = await api<Array<{ name: string; students: number; billedAmount: number; collectedAmount: number; outstandingAmount: number }>>('/reports?type=branches');
                const billed = rows.reduce((a, r) => a + r.billedAmount, 0);
                const collected = rows.reduce((a, r) => a + r.collectedAmount, 0);
                return {
                    meta,
                    summary: [
                        { label: 'Branches', value: String(rows.length) },
                        { label: 'Total Billed', value: money(billed) },
                        { label: 'Collected', value: money(collected) },
                        { label: 'Outstanding', value: money(Math.max(0, billed - collected)) },
                    ],
                    columns: ['Branch', L.students, 'Billed', 'Collected', 'Outstanding'],
                    rows: rows.map(r => [r.name, r.students, money(r.billedAmount), money(r.collectedAmount), money(r.outstandingAmount)]),
                };
            }
            case 'installments': {
                const rows = await api<Array<{ invoiceNumber: string; studentName: string; installmentNumber: number; dueDate: string; totalAmount: number; paidAmount: number; balanceAmount: number; status: string }>>('/reports?type=installments');
                const total = rows.reduce((a, r) => a + r.totalAmount, 0);
                const paid = rows.reduce((a, r) => a + r.paidAmount, 0);
                return {
                    meta,
                    summary: [
                        { label: 'Installments', value: String(rows.length) },
                        { label: 'Total Scheduled', value: money(total) },
                        { label: 'Collected', value: money(paid) },
                        { label: 'Balance', value: money(Math.max(0, total - paid)) },
                    ],
                    columns: ['Invoice #', L.student, 'Inst #', 'Due Date', 'Amount', 'Paid', 'Balance', 'Status'],
                    rows: rows.map(r => [r.invoiceNumber, r.studentName, r.installmentNumber, formatDate(r.dueDate), money(r.totalAmount), money(r.paidAmount), money(r.balanceAmount), r.status]),
                };
            }
            case 'enrollment': {
                const res = await api<{
                    students: Array<{ enrollmentNumber: string; firstName: string; lastName: string; status: string; branchName: string | null; batches: string | null }>;
                    total: number;
                    statusCounts?: Record<string, number>;
                }>('/students?limit=200');
                const counts = res.statusCounts ?? {};
                return {
                    meta,
                    summary: [
                        { label: `Total ${L.students}`, value: String(res.total ?? res.students.length) },
                        { label: 'Active', value: String(counts.active ?? res.students.filter(s => s.status === 'active').length) },
                        { label: 'On Hold', value: String(counts.on_hold ?? res.students.filter(s => s.status === 'on_hold').length) },
                        { label: 'Withdrawn', value: String(counts.withdrawn ?? res.students.filter(s => s.status === 'withdrawn').length) },
                    ],
                    columns: [`${L.student} ID`, 'Name', 'Status', 'Branch', L.batches],
                    rows: res.students.map(s => [
                        s.enrollmentNumber || '—',
                        `${s.firstName} ${s.lastName}`.trim(),
                        s.status,
                        s.branchName || 'All Branches',
                        s.batches || '—',
                    ]),
                };
            }
            case 'capacity': {
                const batches = await api<Array<{ name: string; courseTitle: string; branchName: string | null; capacity: number; enrolledCount: number; status: string }>>('/batches');
                const totalCap = batches.reduce((acc, b) => acc + (b.capacity || 0), 0);
                const totalEnrolled = batches.reduce((acc, b) => acc + (b.enrolledCount || 0), 0);
                const util = totalCap > 0 ? Math.round((totalEnrolled / totalCap) * 100) : 0;
                return {
                    meta,
                    summary: [
                        { label: `Total ${L.batches}`, value: String(batches.length) },
                        { label: 'Total Capacity', value: String(totalCap) },
                        { label: 'Enrolled Seats', value: String(totalEnrolled) },
                        { label: 'Utilization', value: `${util}%` },
                    ],
                    columns: [L.batch, L.course, 'Branch', 'Enrolled / Capacity', 'Vacancy', 'Utilization'],
                    rows: batches.map(b => {
                        const cap = b.capacity || 0;
                        const enr = b.enrolledCount || 0;
                        const vac = Math.max(0, cap - enr);
                        const pct = cap > 0 ? `${Math.round((enr / cap) * 100)}%` : '0%';
                        return [b.name, b.courseTitle, b.branchName || 'Main', `${enr} / ${cap}`, vac, pct];
                    }),
                };
            }
            case 'attendance': {
                const rows = await api<Array<{ batchName: string; courseTitle: string; present: number; absent: number; late: number; excused: number; total: number; rate: number }>>('/reports?type=attendance');
                const totals = rows.reduce((a, r) => ({ present: a.present + r.present, absent: a.absent + r.absent, late: a.late + r.late, total: a.total + r.total }), { present: 0, absent: 0, late: 0, total: 0 });
                const overallRate = totals.total > 0 ? Math.round(((totals.present + totals.late) / totals.total) * 100) : 0;
                return {
                    meta,
                    summary: [
                        { label: 'Total Records', value: String(totals.total) },
                        { label: 'Present', value: String(totals.present) },
                        { label: 'Absent', value: String(totals.absent) },
                        { label: 'Overall Rate', value: `${overallRate}%` },
                    ],
                    columns: [L.batch, L.course, 'Present', 'Late', 'Absent', 'Excused', 'Rate'],
                    rows: rows.map(r => [r.batchName, r.courseTitle, r.present, r.late, r.absent, r.excused, `${r.rate}%`]),
                };
            }
            case 'notifications': {
                const notices = await api<Array<{ title: string; noticeType: string; targetAudience: string; channels: string[]; status: string; publishedAt: string }>>('/notices');
                return {
                    meta,
                    summary: [
                        { label: 'Total Notices', value: String(notices.length) },
                        { label: 'Published', value: String(notices.filter(n => n.status === 'published').length) },
                        { label: 'Scheduled', value: String(notices.filter(n => n.status === 'scheduled').length) },
                        { label: 'Drafts', value: String(notices.filter(n => n.status === 'draft').length) },
                    ],
                    columns: ['Title', 'Type', 'Audience', 'Channels', 'Status', 'Published'],
                    rows: notices.map(n => [
                        n.title,
                        n.noticeType,
                        n.targetAudience,
                        (n.channels || []).join(', ') || 'in-app',
                        n.status,
                        n.publishedAt ? formatDate(n.publishedAt) : '—',
                    ]),
                };
            }
            case 'usage': {
                const [dash, staff, branches, batches] = await Promise.all([
                    api<{ stats: { activeStudents: number; classesToday: number; revenueThisMonth: number; collectionRate: number } }>('/reports?type=dashboard'),
                    api<Array<{ isActive: boolean }>>('/staff').catch(() => []),
                    api<Array<{ branchId: string }>>('/branches').catch(() => []),
                    api<Array<{ batchId: string }>>('/batches').catch(() => []),
                ]);
                return {
                    meta,
                    summary: [
                        { label: `Active ${L.students}`, value: String(dash.stats.activeStudents) },
                        { label: 'Staff Accounts', value: String(staff.length) },
                        { label: 'Branches', value: String(branches.length) },
                        { label: L.batches, value: String(batches.length) },
                    ],
                    columns: ['Resource', 'Current Usage', 'Details'],
                    rows: [
                        [`Active ${L.students}`, dash.stats.activeStudents, `Enrolled ${L.studentsLower}`],
                        [`Staff & ${L.teacher === 'Teacher' ? 'Instructors' : L.teachers}`, staff.length, `${staff.filter(s => s.isActive).length} active accounts`],
                        ['Branches', branches.length, 'Active academy locations'],
                        [L.batches, batches.length, `${dash.stats.classesToday} ${L.sessionsLower} scheduled today`],
                        ['Revenue This Month', money(dash.stats.revenueThisMonth), `Collection rate ${dash.stats.collectionRate}%`],
                    ],
                };
            }
            case 'audit': {
                const res = await api<{
                    logs: Array<{ action: string; actorName: string | null; entityType: string; entityId: string; createdAt: string }>;
                    total: number;
                }>('/reports?type=audit&limit=100');
                return {
                    meta,
                    summary: [
                        { label: 'Total Audit Events', value: String(res.total) },
                        { label: 'Showing', value: String(res.logs.length) },
                    ],
                    columns: ['Timestamp', 'Actor', 'Action', 'Module', 'Target ID'],
                    rows: res.logs.map(l => [
                        formatDate(l.createdAt),
                        l.actorName || 'System',
                        l.action,
                        l.entityType,
                        l.entityId,
                    ]),
                };
            }
        }
    };

    const handleViewReport = async (meta: ReportMeta) => {
        setReportError(null);
        setLoadingKey(meta.key);
        setModalSearch('');
        try {
            const loaded = await fetchReportData(meta);
            setActiveReport(loaded);
        } catch (err) {
            setReportError((err as Error).message || `Failed to load ${meta.title}.`);
        } finally {
            setLoadingKey(null);
        }
    };

    const handleDownloadCsv = async (meta: ReportMeta) => {
        setReportError(null);
        setLoadingKey(meta.key);
        try {
            const loaded = await fetchReportData(meta);
            downloadCsv(`${meta.key}-report.csv`, loaded.columns, loaded.rows, money);
        } catch (err) {
            setReportError((err as Error).message || `Failed to export ${meta.title}.`);
        } finally {
            setLoadingKey(null);
        }
    };

    const handleDownloadPdf = async (meta: ReportMeta) => {
        setReportError(null);
        setLoadingKey(meta.key);
        try {
            const loaded = await fetchReportData(meta);
            downloadPdf(`${meta.key}-report.pdf`, meta.title, loaded.columns, loaded.rows, loaded.summary);
        } catch (err) {
            setReportError((err as Error).message || `Failed to export ${meta.title} PDF.`);
        } finally {
            setLoadingKey(null);
        }
    };

    return (
        <>
            <Topbar title={L.reportsPageTitle} subtitle={L.reportsPageSubtitle} />
            <div className="page-body">
                {reportError && (
                    <div className="cs-card" style={{ padding: '12px 16px', fontSize: '13px', color: 'var(--cs-danger)', borderLeft: '4px solid var(--cs-danger)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>{reportError}</span>
                        <button type="button" className="btn-ghost" style={{ padding: '2px 8px', fontSize: '12px' }} onClick={() => setReportError(null)}>Dismiss</button>
                    </div>
                )}

                {/* Summary stats */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
                    {summary.map(s => (
                        <div key={s.label} className="cs-card" style={{ padding: '20px' }}>
                            <div style={{ fontSize: '22px', fontWeight: 800, color: s.color, fontFamily: "'Plus Jakarta Sans', sans-serif", marginBottom: '4px' }}>{s.value}</div>
                            <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)' }}>{s.label}</div>
                            <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', marginTop: '4px' }}>{s.sub}</div>
                        </div>
                    ))}
                </div>

                {/* Charts */}
                {!data ? <PageState error={error} /> : (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                    <div className="cs-card" style={{ padding: '24px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                            <div>
                                <div className="section-title">Monthly Collection Breakdown</div>
                                <div className="section-subtitle">Online vs offline payments, last 6 months</div>
                            </div>
                            <div style={{ display: 'flex', gap: '8px' }}>
                                <button
                                    type="button"
                                    className="btn-secondary"
                                    style={{ fontSize: '12px' }}
                                    onClick={() => downloadCsv(
                                        'monthly-collection.csv',
                                        ['Month', 'Online', 'Offline', 'Refunds', 'Net'],
                                        data.monthlyCollection.map(m => [m.month, m.online, m.offline, m.refunds, m.online + m.offline - m.refunds])
                                    )}
                                >
                                    <Download size={13} /> CSV
                                </button>
                                <button
                                    type="button"
                                    className="btn-secondary"
                                    style={{ fontSize: '12px' }}
                                    onClick={() => downloadPdf(
                                        'monthly-collection.pdf',
                                        'Monthly Collection Breakdown',
                                        ['Month', 'Online', 'Offline', 'Refunds', 'Net'],
                                        data.monthlyCollection.map(m => [m.month, money(m.online), money(m.offline), money(m.refunds), money(m.online + m.offline - m.refunds)])
                                    )}
                                >
                                    <FileText size={13} /> PDF
                                </button>
                            </div>
                        </div>
                        <ResponsiveContainer width="100%" height={220}>
                            <BarChart data={data.monthlyCollection}>
                                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                                <XAxis dataKey="month" tick={{ fill: 'var(--cs-text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
                                <YAxis tick={{ fill: 'var(--cs-text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} tickFormatter={v => money(v)} width={80} />
                                <Tooltip content={<CustomTooltip currency={currency} />} />
                                <Legend formatter={(v) => <span style={{ color: 'var(--cs-text-secondary)', fontSize: 12 }}>{v}</span>} />
                                <Bar isAnimationActive={false} dataKey="online" name="Online" fill="#6C63FF" radius={[4, 4, 0, 0]} stackId="a" />
                                <Bar isAnimationActive={false} dataKey="offline" name="Offline" fill="#06B6D4" radius={[4, 4, 0, 0]} stackId="a" />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>

                    <div className="cs-card" style={{ padding: '24px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                            <div>
                                <div className="section-title">Enrollment Trend</div>
                                <div className="section-subtitle">Active {L.studentsLower} over time ({trendRange === '6m' ? 'last 6 months' : 'last 3 months'})</div>
                            </div>
                            <button
                                type="button"
                                className="btn-secondary"
                                style={{ fontSize: '12px' }}
                                onClick={() => setTrendRange(r => r === '6m' ? '3m' : '6m')}
                            >
                                <Filter size={13} /> {trendRange === '6m' ? 'Last 3 Months' : 'Last 6 Months'}
                            </button>
                        </div>
                        <ResponsiveContainer width="100%" height={220}>
                            <LineChart data={displayedTrend}>
                                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                                <XAxis dataKey="month" tick={{ fill: 'var(--cs-text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
                                <YAxis tick={{ fill: 'var(--cs-text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
                                <Tooltip contentStyle={{ background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)', borderRadius: '8px' }} />
                                <Legend formatter={(v) => <span style={{ color: 'var(--cs-text-secondary)', fontSize: 12 }}>{v}</span>} />
                                <Line isAnimationActive={false} type="monotone" dataKey="active" name={`Active ${L.students}`} stroke="#10B981" strokeWidth={2.5} dot={{ fill: '#10B981', strokeWidth: 0, r: 4 }} />
                                <Line isAnimationActive={false} type="monotone" dataKey="inquiry" name="Inquiries" stroke="#F59E0B" strokeWidth={2} strokeDasharray="4 2" dot={false} />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                </div>
                )}

                {/* Category modules: memberships, matches, events, facilities, assessments, inventory */}
                <ActivityAnalytics variant="report" />

                {/* Report cards */}
                <div>
                    <div style={{ marginBottom: '16px' }}>
                        <div className="section-title">Available Reports</div>
                        <div className="section-subtitle">Click any report to generate with filters</div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '16px' }}>
                        {visibleReports.map(r => {
                            const isBusy = loadingKey === r.key;
                            return (
                                <div
                                    key={r.title}
                                    className="cs-card"
                                    style={{ padding: '20px', cursor: 'pointer' }}
                                    onClick={() => handleViewReport(r)}
                                >
                                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
                                        <div style={{
                                            width: 44, height: 44, borderRadius: '12px', background: `${r.color}20`,
                                            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                                            border: `1px solid ${r.color}30`
                                        }}>
                                            <r.icon size={20} color={r.color} />
                                        </div>
                                        <div style={{ flex: 1 }}>
                                            <div style={{ fontWeight: 700, fontSize: '14px', color: 'var(--cs-text-primary)', marginBottom: '4px' }}>{r.title}</div>
                                            <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', lineHeight: 1.4 }}>{r.desc}</div>
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', gap: '8px', marginTop: '14px' }} onClick={e => e.stopPropagation()}>
                                        <button
                                            type="button"
                                            className="btn-secondary"
                                            disabled={isBusy}
                                            style={{ fontSize: '11px', padding: '6px 12px', flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
                                            onClick={() => handleViewReport(r)}
                                        >
                                            {isBusy ? <Loader2 size={11} style={{ animation: 'spin 1s linear infinite' }} /> : <Filter size={11} />}
                                            {isBusy ? 'Loading…' : 'Filter & View'}
                                        </button>
                                        <button
                                            type="button"
                                            className="btn-secondary"
                                            disabled={isBusy}
                                            style={{ fontSize: '11px', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                                            onClick={() => handleDownloadCsv(r)}
                                        >
                                            <Download size={11} /> CSV
                                        </button>
                                        <button
                                            type="button"
                                            className="btn-secondary"
                                            disabled={isBusy}
                                            style={{ fontSize: '11px', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                                            onClick={() => handleDownloadPdf(r)}
                                        >
                                            <FileText size={11} /> PDF
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>

            {activeReport && (() => {
                const q = modalSearch.trim().toLowerCase();
                const filteredRows = q
                    ? activeReport.rows.filter(row => row.some(cell => String(cell).toLowerCase().includes(q)))
                    : activeReport.rows;
                return (
                    <Modal title={activeReport.meta.title} onClose={() => setActiveReport(null)} maxWidth="880px">
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(4, Math.max(1, activeReport.summary.length))}, 1fr)`, gap: '10px' }}>
                                {activeReport.summary.map(s => (
                                    <div key={s.label} style={{ background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)', borderRadius: '10px', padding: '12px 14px' }}>
                                        <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', fontWeight: 600 }}>{s.label}</div>
                                        <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--cs-text-primary)', marginTop: '2px' }}>{s.value}</div>
                                    </div>
                                ))}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                                <div style={{ position: 'relative', flex: '1 1 240px' }}>
                                    <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--cs-text-muted)' }} />
                                    <input
                                        className="cs-input"
                                        placeholder="Filter rows..."
                                        value={modalSearch}
                                        onChange={e => setModalSearch(e.target.value)}
                                        style={{ paddingLeft: '34px' }}
                                    />
                                </div>
                                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                    <button
                                        type="button"
                                        className="btn-secondary"
                                        onClick={() => downloadCsv(`${activeReport.meta.key}-report.csv`, activeReport.columns, filteredRows, money)}
                                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                    >
                                        <Download size={14} /> Download CSV ({filteredRows.length})
                                    </button>
                                    <button
                                        type="button"
                                        className="btn-primary"
                                        onClick={() => downloadPdf(`${activeReport.meta.key}-report.pdf`, activeReport.meta.title, activeReport.columns, filteredRows, activeReport.summary)}
                                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                    >
                                        <FileText size={14} /> Download PDF ({filteredRows.length})
                                    </button>
                                </div>
                            </div>
                            <div style={{ maxHeight: '380px', overflow: 'auto', border: '1px solid var(--cs-border)', borderRadius: '10px' }}>
                                <table className="cs-table" style={{ width: '100%' }}>
                                    <thead>
                                        <tr>
                                            {activeReport.columns.map(col => (
                                                <th key={col}>{col}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredRows.length === 0 ? (
                                            <tr>
                                                <td colSpan={activeReport.columns.length} style={{ textAlign: 'center', padding: '28px', color: 'var(--cs-text-muted)' }}>
                                                    No matching records found.
                                                </td>
                                            </tr>
                                        ) : filteredRows.map((row, idx) => (
                                            <tr key={idx}>
                                                {row.map((cell, cIdx) => (
                                                    <td key={cIdx}>{cell}</td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </Modal>
                );
            })()}
        </>
    );
}
