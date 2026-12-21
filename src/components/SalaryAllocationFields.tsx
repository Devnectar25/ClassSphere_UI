'use client';
import { Plus, Trash2, Wallet } from 'lucide-react';
import { formatMoney } from '@/lib/api';
import { localToday } from '@/lib/installments';

/**
 * "Allocate salary" section for creating a staff member (and the salary structure editor shape).
 * Mirrors the API rules of PUT /salaries action=set_salary (src/lib/finance/payroll.ts).
 */
export type PayType = 'monthly' | 'hourly' | 'per_session';
export interface SalaryLine { name: string; amount: string }
export interface SalaryDraft {
    enabled: boolean; payType: PayType; baseAmount: string; allowances: SalaryLine[]; deductions: SalaryLine[];
    effectiveFrom: string; paymentMethod: string; notes: string;
}

export const PAYMENT_METHODS = ['Bank Transfer', 'Cash', 'UPI', 'Cheque', 'Card', 'Other'];

export function emptySalary(): SalaryDraft {
    return { enabled: false, payType: 'monthly', baseAmount: '', allowances: [], deductions: [], effectiveFrom: localToday(), paymentMethod: 'Bank Transfer', notes: '' };
}

/** 'YYYY-MM-DD' moved by whole years, as the API does. */
function shiftYears(date: string, years: number): string {
    const d = new Date(`${date}T00:00:00Z`);
    d.setUTCFullYear(d.getUTCFullYear() + years);
    return d.toISOString().slice(0, 10);
}

const MONEY = /^\+?(\d{1,8}(\.\d{0,2})?|\.\d{1,2})$/;
const total = (lines: SalaryLine[]) => lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);

/** First validation problem, or null. */
export function salaryError(d: SalaryDraft): string | null {
    if (!d.enabled) return null;
    const baseLabel = d.payType === 'monthly' ? 'Monthly salary' : d.payType === 'hourly' ? 'Hourly rate' : 'Rate per session';
    if (!MONEY.test(d.baseAmount.trim()) || Number(d.baseAmount) <= 0) return `${baseLabel} must be a positive amount with at most 2 decimals.`;
    for (const [lines, label] of [[d.allowances, 'Allowance'], [d.deductions, 'Deduction']] as const) {
        if (lines.length > 20) return `At most 20 ${label.toLowerCase()}s.`;
        for (const [i, l] of lines.entries()) {
            if (!l.name.trim() || l.name.trim().length > 60) return `${label} ${i + 1} needs a name (up to 60 characters).`;
            if (!MONEY.test(l.amount.trim()) || Number(l.amount) <= 0) return `${label} ${i + 1} amount must be positive with at most 2 decimals.`;
        }
    }
    if (d.payType === 'monthly' && total(d.deductions) > Number(d.baseAmount) + total(d.allowances)) return 'Deductions cannot be more than the salary plus allowances.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.effectiveFrom) || Number.isNaN(Date.parse(`${d.effectiveFrom}T00:00:00Z`))) return 'Choose the date the salary starts.';
    const today = localToday();
    if (d.effectiveFrom < shiftYears(today, -2)) return 'Effective from cannot be more than 2 years ago.';
    if (d.effectiveFrom > shiftYears(today, 1)) return 'Effective from cannot be more than a year ahead.';
    if (d.notes.length > 500) return 'Salary notes must be at most 500 characters.';
    return null;
}

/** Payload for the API (POST /staff `salary`, PUT /salaries set_salary). */
export function salaryPayload(d: SalaryDraft) {
    return {
        payType: d.payType, baseAmount: Number(d.baseAmount), effectiveFrom: d.effectiveFrom, paymentMethod: d.paymentMethod,
        notes: d.notes.trim() || null,
        allowances: d.allowances.map(l => ({ name: l.name.trim(), amount: Number(l.amount) })),
        deductions: d.deductions.map(l => ({ name: l.name.trim(), amount: Number(l.amount) })),
    };
}

export default function SalaryAllocationFields({ value, onChange, currency }: { value: SalaryDraft; onChange: (v: SalaryDraft) => void; currency: string }) {
    const set = (patch: Partial<SalaryDraft>) => onChange({ ...value, ...patch });
    const lines = (key: 'allowances' | 'deductions') => {
        const list = value[key];
        const isAllowance = key === 'allowances';
        return (
            <div style={{ background: 'var(--cs-surface)', border: '1px solid var(--cs-border)', borderRadius: '8px', padding: '10px 12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: list.length > 0 ? '8px' : '4px' }}>
                    <span className="cs-label" style={{ margin: 0 }}>{isAllowance ? 'Allowances' : 'Deductions'}</span>
                    <button
                        type="button"
                        className="btn-ghost"
                        style={{ fontSize: '12px', padding: '3px 8px', color: 'var(--cs-primary)', fontWeight: 600 }}
                        disabled={list.length >= 20}
                        onClick={() => set({ [key]: [...list, { name: '', amount: '' }] } as Partial<SalaryDraft>)}
                    >
                        <Plus size={12} /> Add
                    </button>
                </div>
                {list.length === 0 ? (
                    <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', padding: '4px 0' }}>
                        No {isAllowance ? 'allowances' : 'deductions'} added
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {list.map((l, i) => (
                            <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 110px 30px', gap: '6px', alignItems: 'center' }}>
                                <input
                                    className="cs-input"
                                    maxLength={60}
                                    placeholder={isAllowance ? 'e.g. Travel' : 'e.g. PF'}
                                    value={l.name}
                                    onChange={e => set({ [key]: list.map((x, j) => j === i ? { ...x, name: e.target.value } : x) } as Partial<SalaryDraft>)}
                                />
                                <input
                                    className="cs-input"
                                    inputMode="decimal"
                                    placeholder="Amount"
                                    style={{ textAlign: 'right' }}
                                    value={l.amount}
                                    onChange={e => set({ [key]: list.map((x, j) => j === i ? { ...x, amount: e.target.value } : x) } as Partial<SalaryDraft>)}
                                />
                                <button
                                    type="button"
                                    className="btn-ghost"
                                    aria-label="Remove"
                                    style={{ width: '30px', height: '30px', padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'var(--cs-text-muted)' }}
                                    onClick={() => set({ [key]: list.filter((_, j) => j !== i) } as Partial<SalaryDraft>)}
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        );
    };
    const base = Number(value.baseAmount) || 0;
    const net = base + total(value.allowances) - total(value.deductions);

    return (
        <div style={{ border: '1px solid var(--cs-border)', borderRadius: '10px', padding: '14px 16px', background: 'var(--cs-surface-2)' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
                <input type="checkbox" checked={value.enabled} onChange={e => set({ enabled: e.target.checked })} />
                <Wallet size={15} color="var(--cs-primary)" /> Allocate salary now
                <span style={{ fontWeight: 400, color: 'var(--cs-text-muted)', fontSize: '12px' }}>(optional; can be set later in Staff Salaries)</span>
            </label>
            {value.enabled && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--cs-border)' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px', alignItems: 'start' }}>
                        <div>
                            <label className="cs-label">Pay type</label>
                            <select className="cs-input" value={value.payType} onChange={e => set({ payType: e.target.value as PayType })}>
                                <option value="monthly">Monthly salary</option>
                                <option value="hourly">Hourly rate</option>
                                <option value="per_session">Per session</option>
                            </select>
                        </div>
                        <div>
                            <label className="cs-label">{value.payType === 'monthly' ? 'Monthly salary' : value.payType === 'hourly' ? 'Rate per hour' : 'Rate per session'} <span style={{ color: '#EF4444' }}>*</span></label>
                            <input className="cs-input" inputMode="decimal" placeholder="e.g. 25000" value={value.baseAmount} onChange={e => set({ baseAmount: e.target.value })} />
                        </div>
                        <div>
                            <label className="cs-label">Effective from</label>
                            <input className="cs-input" type="date" value={value.effectiveFrom} onChange={e => set({ effectiveFrom: e.target.value })} />
                        </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '10px', alignItems: 'start' }}>
                        {lines('allowances')}
                        {lines('deductions')}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '10px', alignItems: 'start' }}>
                        <div>
                            <label className="cs-label">Paid by</label>
                            <select className="cs-input" value={value.paymentMethod} onChange={e => set({ paymentMethod: e.target.value })}>
                                {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="cs-label">Salary notes</label>
                            <input className="cs-input" maxLength={500} placeholder="e.g. Includes weekend coaching" value={value.notes} onChange={e => set({ notes: e.target.value })} />
                        </div>
                    </div>
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        background: 'var(--cs-surface)',
                        border: '1px solid var(--cs-border)',
                        fontSize: '12.5px',
                        color: 'var(--cs-text-secondary)',
                    }}>
                        {value.payType === 'monthly' ? (
                            <>
                                <span style={{ fontWeight: 600 }}>Net monthly pay</span>
                                <strong style={{ fontSize: '14px', color: 'var(--cs-primary)' }}>{formatMoney(net, currency, 2)}</strong>
                            </>
                        ) : (
                            <span>Pay is calculated each month from the {value.payType === 'hourly' ? 'hours' : 'sessions'} entered on the payslip{(total(value.allowances) || total(value.deductions)) ? `, plus allowances ${formatMoney(total(value.allowances), currency, 2)} minus deductions ${formatMoney(total(value.deductions), currency, 2)}` : ''}.</span>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
