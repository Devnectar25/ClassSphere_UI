/**
 * Printable payslip (print or "Save as PDF" from the browser), built only from the recorded payslip.
 * Uses the shared print look in `@/lib/print-theme`.
 */
import { formatDate, formatMoney } from '@/lib/api';
import { amountInWords, card, cards, chip, esc, field, fieldHtml, hero, note, openPrint, printShell } from '@/lib/print-theme';
import { ROLE_LABELS } from '@/lib/session';

export interface PayslipLine { name: string; amount: number }

export interface PayslipData {
    payoutId: string;
    fullName: string;
    role: string;
    title: string | null;
    branchName: string | null;
    payType: 'monthly' | 'hourly' | 'per_session' | null;
    baseAmount: number | null;
    units: number | null;
    grossAmount: number;
    allowances: PayslipLine[];
    deductions: PayslipLine[];
    netAmount: number;
    status: 'pending' | 'paid';
    paidOn: string | null;
    paymentMethod: string | null;
    reference: string | null;
    notes: string | null;
    month: string;
}

export interface PayslipAcademy { name: string; logoUrl: string | null; address: string | null; phone: string | null; email: string | null; currency: string }


export const monthName = (ym: string) => {
    const [y, m] = ym.split('-').map(Number);
    return y && m ? new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }) : ym;
};

export const PAY_TYPE_LABEL: Record<string, string> = { monthly: 'Monthly', hourly: 'Hourly', per_session: 'Per session' };

/** "Basic salary" for monthly pay; "Hourly rate × 12 hours" for hourly and per-session pay. */
export function earningLabel(p: Pick<PayslipData, 'payType' | 'units' | 'baseAmount'>, currency: string) {
    if (!p.payType || p.payType === 'monthly') return 'Basic salary';
    const unit = p.payType === 'hourly' ? 'hour' : 'session';
    const n = Number(p.units ?? 0);
    return `${formatMoney(p.baseAmount ?? 0, currency, 2)} per ${unit} × ${n} ${unit}${n === 1 ? '' : 's'}`;
}

export function payslipHtml(p: PayslipData, a: PayslipAcademy) {
    const money = (v: number) => formatMoney(v, a.currency, 2);
    const allowTotal = p.allowances.reduce((s, l) => s + Number(l.amount), 0);
    const dedTotal = p.deductions.reduce((s, l) => s + Number(l.amount), 0);
    const earnings = [{ name: earningLabel(p, a.currency), amount: p.grossAmount }, ...p.allowances];
    const height = Math.max(earnings.length, p.deductions.length, 1);
    const cells = Array.from({ length: height }, (_, i) => {
        const e = earnings[i];
        const d = p.deductions[i];
        return `<tr><td>${e ? esc(e.name) : ''}</td><td class="n">${e ? esc(money(Number(e.amount))) : ''}</td><td>${d ? esc(d.name) : (i === 0 ? '<span class="sub">No deductions</span>' : '')}</td><td class="n">${d ? esc(money(Number(d.amount))) : ''}</td></tr>`;
    }).join('');
    const ref = `${p.month}-${p.payoutId.slice(0, 8).toUpperCase()}`;
    const paid = p.status === 'paid';
    const body = `${hero({ label: `Net pay · ${monthName(p.month)}`, value: money(p.netAmount), sub: amountInWords(p.netAmount, a.currency),
        tone: paid ? 'ok' : 'due', stamp: paid ? { text: 'PAID', sub: p.paidOn ? formatDate(p.paidOn).toUpperCase() : undefined } : { text: 'DUE', sub: 'NOT PAID YET' } })}
${cards(card('Employee', field('Name', p.fullName, 'big') + field('Role', ROLE_LABELS[p.role] ?? p.role) + field('Designation', p.title) + field('Branch', p.branchName ?? 'Academy-wide')),
        card('Payment', field('Pay period', monthName(p.month)) + field('Pay type', PAY_TYPE_LABEL[p.payType ?? 'monthly']) + fieldHtml('Status', chip(paid ? 'Paid' : 'Pending', paid ? 'ok' : 'due'))
            + field('Paid on', p.paidOn ? formatDate(p.paidOn) : null) + field('Method', p.paymentMethod) + field('Reference', p.reference, 'mono')))}
<table class="tbl"><thead><tr><th>Earnings</th><th class="n">Amount</th><th>Deductions</th><th class="n">Amount</th></tr></thead><tbody>${cells}
<tr class="total"><td>Total earnings</td><td class="n">${esc(money(p.grossAmount + allowTotal))}</td><td>Total deductions</td><td class="n bad">${esc(money(dedTotal))}</td></tr></tbody></table>
${p.notes ? note(`<b>Notes:</b> ${esc(p.notes)}`, 'muted') : ''}`;
    return printShell({ title: `Payslip ${p.fullName} ${monthName(p.month)}`, docType: 'Salary slip', number: ref, date: `Pay period: ${monthName(p.month)}`,
        brand: a, body, footer: `Computer-generated payslip issued by ${esc(a.name)}. No signature required.` });
}

/** Opens the payslip for printing; false when the browser blocked the window. */
export const printPayslip = (p: PayslipData, a: PayslipAcademy) => openPrint(payslipHtml(p, a));
