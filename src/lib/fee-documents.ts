/**
 * Invoices and receipts, built only from recorded billing data. The Finance panel, Guardian portal and Invoices page
 * all use this, so one payment can never be shown three different ways.
 */
import { formatDate, formatMoney } from '@/lib/api';
import type { CategoryLabels } from '@/academy-categories/labels';
import { amountInWords, card, cards, chip, esc, field, fieldHtml, hero, note, openPrint, printShell, section, summary, type PrintBrand, type Tone } from '@/lib/print-theme';

/**
 * Academy-type wording for documents (a sports academy has Programs, Training Batches and a Training Fee).
 * Pass `useLabels()` from the caller; without it the tuition wording is used.
 */
export type DocLabels = Pick<CategoryLabels, 'course' | 'courseLower' | 'batch' | 'student' | 'tuitionFee'>;
const DEFAULT_LABELS: DocLabels = { course: 'Course', courseLower: 'course', batch: 'Batch', student: 'Student', tuitionFee: 'Tuition Fee' };

/** The fee word without "Fee": Tuition, Training, Lesson, Class… */
const feeWord = (l: DocLabels) => l.tuitionFee.replace(/\s*fee$/i, '') || 'Tuition';

/** Stored designations say "Tuition" (e.g. "Installment 1 of 3: Swimming Tuition"); show the academy's own fee word. */
export function docDesignation(designation: string, labels?: DocLabels): string {
    const l = labels ?? DEFAULT_LABELS;
    if (feeWord(l).toLowerCase() === 'tuition') return designation;
    return designation.replace(/\bTuition\s+Fee\b/gi, l.tuitionFee).replace(/\bTuition\b/gi, feeWord(l));
}

export interface DocPayment { paymentId: string; receiptNumber: string; amount: number; paymentMethod: string; reference: string; status: string; createdAt: string; recordedBy?: string | null }

export interface DocInstallment {
    invoiceId: string; invoiceNumber: string; installmentNumber: number; designation: string; dueDate: string; issuedAt: string;
    scheduledAmount: number; scheduledDueDate: string; amount: number; originalAmount: number; creditApplied: number; carriedIn: number; carriedOut: number;
    scheduleAdjustment: number; lateFeeAmount: number; paidAmount: number; balanceAmount: number; status: string; payments: DocPayment[];
}

export interface DocCourse {
    courseTitle: string; courseCode: string; batchName?: string; branchName?: string; totalFee: number; creditApplied: number; paidAmount: number; balanceAmount: number;
    installments: DocInstallment[];
}

export interface DocAcademy { name: string; logoUrl: string | null; address: string | null; phone: string | null; email: string | null }
export interface DocContext { academy: DocAcademy; studentName: string; studentCode: string; branchName: string | null; guardianName: string | null; currency: string }

const RECEIVED = ['posted', 'reconciled', 'verified'];
const paise = (v: number) => Math.round((Number(v) || 0) * 100);

export const STATUS_LABEL: Record<string, string> = {
    paid: 'Paid', partially_paid: 'Partially Paid', overdue: 'Overdue', verification_pending: 'Verification Pending', failed: 'Failed', pending: 'Pending',
};

/** Received payments, oldest first. Declared or rejected ones are not receipts. */
export const receivedPayments = (payments: DocPayment[] | undefined) =>
    (payments ?? []).filter(p => RECEIVED.includes(p.status)).sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

export interface InvoiceFigures {
    lines: Array<{ label: string; amount: number }>;
    total: number; paid: number; movedToLater: number; balance: number; statusLabel: string; settled: boolean; payments: DocPayment[]; awaiting: number;
}

/** Lines that add up to the installment, what was received, what moved to later installments and what is due now. */
export function invoiceFigures(inst: DocInstallment, labels?: DocLabels): InvoiceFigures {
    const difference = paise(inst.paidAmount) + paise(inst.balanceAmount) - paise(inst.amount);
    const lateFee = Math.max(0, difference);
    const waived = Math.max(0, -difference);
    const payable = paise(inst.amount) + paise(inst.carriedOut);
    // Credit is either part of the first schedule or applied later; both are shown as one deduction
    const tuition = payable + paise(inst.creditApplied) - paise(inst.carriedIn) - paise(inst.scheduleAdjustment);
    const lines = [
        { label: `${feeWord(labels ?? DEFAULT_LABELS)} for this installment`, amount: tuition },
        { label: 'Credit applied', amount: -paise(inst.creditApplied) },
        { label: 'Balance carried from earlier installments', amount: paise(inst.carriedIn) },
        { label: 'Schedule adjustment', amount: paise(inst.scheduleAdjustment) },
        { label: 'Late fee', amount: lateFee },
        { label: 'Waived by the academy', amount: -waived },
    ].filter((l, i) => i === 0 || l.amount !== 0).map(l => ({ ...l, amount: l.amount / 100 }));
    const settled = inst.status === 'paid';
    return {
        lines, total: (payable + lateFee - waived) / 100, paid: inst.paidAmount, movedToLater: inst.carriedOut, balance: inst.balanceAmount, settled,
        statusLabel: settled && inst.paidAmount === 0 ? (inst.creditApplied > 0 ? 'Covered by Credit' : 'Settled') : STATUS_LABEL[inst.status] ?? inst.status,
        payments: receivedPayments(inst.payments),
        awaiting: (inst.payments ?? []).filter(p => p.status === 'verification_pending').reduce((sum, p) => sum + p.amount, 0),
    };
}

export const installmentLabel = (inst: DocInstallment, course: DocCourse) =>
    (course.installments.length > 1 ? `${inst.installmentNumber} of ${course.installments.length}` : 'One-time payment');

/** Date the course was fully settled: its last received payment. */
export function settledOn(course: DocCourse): string | null {
    return receivedPayments(course.installments.flatMap(i => i.payments)).at(-1)?.createdAt ?? null;
}

const docBrand = (ctx: DocContext): PrintBrand => ({ ...ctx.academy });

/** Status chip tone for an installment status label. */
const toneOf = (status: string): Tone => (status === 'paid' ? 'ok' : status === 'overdue' || status === 'failed' ? 'bad' : status === 'verification_pending' ? 'info' : 'due');

const billedTo = (ctx: DocContext, l: DocLabels, branch?: string | null) => card('Billed to',
    field(l.student, ctx.studentName, 'big') + field(`${l.student} ID`, ctx.studentCode, 'mono') + field('Guardian', ctx.guardianName) + field('Branch', branch ?? ctx.branchName));

function paymentsTable(payments: DocPayment[], money: (v: number) => string) {
    if (payments.length === 0) return '<div class="empty">No payment received yet.</div>';
    return `<table class="tbl"><thead><tr><th>Receipt</th><th>Date</th><th>Method</th><th>Reference</th><th class="n">Amount</th></tr></thead><tbody>${payments.map(p =>
        `<tr><td class="mono">${esc(p.receiptNumber)}</td><td class="nw">${esc(formatDate(p.createdAt))}</td><td>${esc(p.paymentMethod)}</td><td class="mono">${esc(p.reference || '—')}</td><td class="n ok"><b>${esc(money(p.amount))}</b></td></tr>`).join('')}</tbody></table>`;
}

const courseSummary = (course: DocCourse, l: DocLabels, money: (v: number) => string) => summary([
    [`${l.course} fee`, money(course.totalFee)],
    ...(course.creditApplied > 0 ? [['Credit applied', `−${money(course.creditApplied)}`] as [string, string]] : []),
    [`Paid to date`, money(course.paidAmount), 'ok'],
    [`${l.course} balance`, money(course.balanceAmount), course.balanceAmount > 0 ? 'bad' : 'ok'],
]);

export function installmentInvoiceHtml(inst: DocInstallment, course: DocCourse, ctx: DocContext, labels?: DocLabels) {
    const l = labels ?? DEFAULT_LABELS;
    const money = (v: number) => formatMoney(v, ctx.currency, 2);
    const f = invoiceFigures(inst, l);
    const dateNote = inst.scheduledDueDate && inst.scheduledDueDate !== inst.dueDate ? ` (was ${formatDate(inst.scheduledDueDate)})` : '';
    const settled = f.settled;
    const top = settled
        ? hero({ label: 'Installment paid', value: money(f.paid || f.total), sub: amountInWords(f.paid || f.total, ctx.currency), tone: 'ok', stamp: { text: 'PAID', sub: f.statusLabel === 'Paid' ? 'IN FULL' : f.statusLabel.toUpperCase() } })
        : hero({ label: 'Balance due', value: money(f.balance), sub: f.balance > 0 ? `Due on ${formatDate(inst.dueDate)}${dateNote}` : null,
            tone: inst.status === 'overdue' ? 'bad' : 'due', stamp: { text: inst.status === 'overdue' ? 'OVER DUE' : 'DUE', sub: f.statusLabel.toUpperCase() } });
    const details = card('Invoice details',
        field(l.course, `${course.courseTitle} (${course.courseCode})`) + field(l.batch, course.batchName) + field('Installment', installmentLabel(inst, course))
        + field('Due date', formatDate(inst.dueDate) + dateNote) + fieldHtml('Status', chip(f.statusLabel, settled ? 'ok' : toneOf(inst.status))));
    const lines = f.lines.map((x, i) => `<tr><td>${i === 0 ? `<b>${esc(docDesignation(inst.designation, l))}</b><div class="sub">${esc(x.label)}</div>` : esc(x.label)}</td>
<td class="n">${x.amount < 0 ? '−' : ''}${esc(money(Math.abs(x.amount)))}</td></tr>`).join('');
    const body = `${top}${cards(billedTo(ctx, l, course.branchName), details)}
<table class="tbl"><thead><tr><th>Description</th><th class="n">Amount</th></tr></thead><tbody>${lines}
<tr class="total"><td>Installment total</td><td class="n">${esc(money(f.total))}</td></tr>
<tr><td>Amount received</td><td class="n ok"><b>${esc(money(f.paid))}</b></td></tr>
${f.movedToLater > 0 ? `<tr><td>Unpaid balance added to later installments</td><td class="n due"><b>${esc(money(f.movedToLater))}</b></td></tr>` : ''}
<tr class="total"><td>Balance due on this installment</td><td class="n ${f.balance > 0 ? 'bad' : 'ok'}">${esc(money(f.balance))}</td></tr></tbody></table>
${section('Payments received')}${paymentsTable(f.payments, money)}
${f.awaiting > 0 ? note(`<b>${esc(money(f.awaiting))}</b> submitted and awaiting verification. It is not counted as received.`, 'info') : ''}
${!settled && f.movedToLater > 0 ? note(`${esc(money(f.movedToLater))} was not paid on this installment and is included in the later ones.`, 'due') : ''}
${section(`${l.course} summary`)}${courseSummary(course, l, money)}`;
    return printShell({ title: `Invoice ${inst.invoiceNumber}`, docType: 'Fee invoice', number: inst.invoiceNumber, date: `Issued ${formatDate(inst.issuedAt)}`, brand: docBrand(ctx), body });
}

export function courseInvoiceHtml(course: DocCourse, ctx: DocContext, labels?: DocLabels) {
    const l = labels ?? DEFAULT_LABELS;
    const money = (v: number) => formatMoney(v, ctx.currency, 2);
    const settled = course.balanceAmount <= 0;
    const date = settledOn(course) ?? course.installments.at(-1)?.issuedAt ?? '';
    const rows = course.installments.map(i => {
        const f = invoiceFigures(i, l);
        return `<tr><td class="c">${esc(i.installmentNumber)}</td><td><b>${esc(docDesignation(i.designation, l))}</b><div class="sub mono">${esc(i.invoiceNumber)}</div></td><td class="nw">${esc(formatDate(i.dueDate))}</td>
<td class="n">${esc(money(f.total))}</td><td class="n ok"><b>${esc(money(f.paid))}</b></td><td class="n">${f.movedToLater > 0 ? esc(money(f.movedToLater)) : '—'}</td><td>${chip(f.statusLabel, f.settled ? 'ok' : toneOf(i.status))}</td></tr>`;
    }).join('');
    const payments = receivedPayments(course.installments.flatMap(i => i.payments));
    const top = settled
        ? hero({ label: `${l.course} fee fully paid`, value: money(course.paidAmount), sub: amountInWords(course.paidAmount, ctx.currency), tone: 'ok', stamp: { text: 'PAID', sub: 'IN FULL' } })
        : hero({ label: 'Outstanding balance', value: money(course.balanceAmount), sub: `${money(course.paidAmount)} paid of ${money(course.totalFee - course.creditApplied)}`, tone: 'due', stamp: { text: 'DUE' } });
    const details = card(`${l.course} details`, field(l.course, `${course.courseTitle} (${course.courseCode})`) + field(l.batch, course.batchName)
        + field('Installments', course.installments.length) + fieldHtml('Status', chip(settled ? 'Fully paid' : 'Balance due', settled ? 'ok' : 'due')));
    const body = `${top}${cards(billedTo(ctx, l, course.branchName), details)}
${section('Installments')}<table class="tbl"><thead><tr><th class="c">#</th><th>Installment</th><th>Due</th><th class="n">Total</th><th class="n">Received</th><th class="n">Moved to later</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>
${section('Payments received')}${paymentsTable(payments, money)}
${section(`${l.course} summary`)}${courseSummary(course, l, money)}`;
    return printShell({ title: `${l.course} invoice — ${course.courseTitle}`, docType: `${l.course} fee invoice`, number: `${course.courseCode} / ${ctx.studentCode}`,
        date: date ? formatDate(date) : null, brand: docBrand(ctx), body });
}

/** The payment receipt. The parent portal prints the same receipt. */
export function receiptHtml(p: DocPayment & { designation: string; invoiceNumber?: string; courseTitle?: string }, ctx: DocContext, labels?: DocLabels) {
    const l = labels ?? DEFAULT_LABELS;
    const money = formatMoney(p.amount, ctx.currency, 2);
    const paidAt = new Date(p.createdAt);
    // A back-dated payment has only a date: the API stores it on a whole UTC hour (older ones at midnight UTC, shown as
    // "5:30 am"), so no time is printed for it (QA B-11)
    const dateOnly = paidAt.getUTCMinutes() === 0 && paidAt.getUTCSeconds() === 0 && paidAt.getUTCMilliseconds() === 0;
    const time = Number.isNaN(paidAt.getTime()) || !/T\d/.test(p.createdAt) || dateOnly ? '' : paidAt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
    const verified = p.status === 'reconciled' || p.status === 'verified';
    const when = `${formatDate(p.createdAt)}${time ? `, ${time}` : ''}`;
    const body = `${hero({ label: 'Amount received', value: money, sub: amountInWords(p.amount, ctx.currency), tone: 'ok', stamp: { text: 'PAID', sub: verified ? 'VERIFIED' : 'RECEIVED' } })}
${cards(card('Received from', field(l.student, ctx.studentName, 'big') + field(`${l.student} ID`, ctx.studentCode, 'mono') + field('Guardian', ctx.guardianName) + (ctx.branchName ? field('Branch', ctx.branchName) : '')),
        card('Payment details', field('Payment method', p.paymentMethod) + field('Reference', p.reference, 'mono') + field('Paid on', when) + (p.recordedBy ? field('Recorded by', p.recordedBy) : '')))}
<table class="tbl"><thead><tr><th>Description</th><th>Invoice</th><th class="n">Amount</th></tr></thead><tbody>
<tr><td><b>${esc(docDesignation(p.designation, l))}</b>${p.courseTitle ? `<div class="sub">${esc(l.course)}: ${esc(p.courseTitle)}</div>` : ''}</td><td class="mono">${esc(p.invoiceNumber || '—')}</td><td class="n">${esc(money)}</td></tr>
<tr class="total"><td colspan="2">Total paid</td><td class="n">${esc(money)}</td></tr></tbody></table>
${note('Thank you for your payment. Please keep this receipt for your records.', 'info')}`;
    return printShell({ title: `Receipt ${p.receiptNumber}`, docType: 'Payment receipt', number: p.receiptNumber, date: when, brand: docBrand(ctx), body,
        footer: `Computer-generated receipt issued by ${esc(ctx.academy.name)}. No signature required.` });
}

/** Opens the document for printing or saving as PDF; false when the browser blocked the window. */
export const printDocument = openPrint;
