'use client';

/**
 * Building blocks shared by the category modules (memberships, teams, events, facilities,
 * assessments, inventory). Every module reads and writes through the API; nothing here is sample data.
 */
import { useState } from 'react';
import { AlertCircle, Inbox } from 'lucide-react';
import { api, useApi, formatMoney } from '@/lib/api';
import { can, useSession } from '@/lib/session';
import { useWorkspace } from '@/lib/workspace';
import { useAcademyCategory } from '../CategoryContext';

export type Json = Record<string, unknown>;

export interface StudentOption { studentId: string; firstName: string; lastName: string; enrollmentNumber: string; status: string }
export interface StaffOption { userId: string; fullName: string; role: string; isActive?: boolean }
export interface BatchOption { batchId: string; name: string }
export interface BranchOption { branchId: string; name: string }

/** Students who can still take part (not withdrawn or completed), for pickers. */
export function useActiveStudents(enabled = true) {
    const { data, error } = useApi<{ students: StudentOption[] }>(enabled ? '/students?limit=200' : null);
    const students = (data?.students ?? []).filter(s => s.status !== 'withdrawn' && s.status !== 'completed');
    return { students, loading: enabled && !data && !error, error };
}

export function studentName(s: StudentOption) {
    return `${s.firstName} ${s.lastName}`;
}

/** Local calendar date (YYYY-MM-DD) offset by a number of days. */
export function localDate(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function useMoney() {
    const { workspace } = useWorkspace();
    const currency = workspace?.organization?.currency || 'INR';
    return (v: number | string | null | undefined) => formatMoney(Number(v ?? 0), currency);
}

/** Whether the signed-in user holds a permission (UI hint only; the API enforces it). */
export function useCan(permission: string) {
    const session = useSession();
    return can(session, permission);
}

/** Sends a request and keeps its error for display; resolves true on success. */
export function useSubmit() {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const run = async (path: string, method: string, body?: unknown) => {
        setBusy(true);
        setError(null);
        try {
            const res = await api(path, { method, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
            return res ?? true;
        } catch (err) {
            setError((err as Error).message);
            return null;
        } finally {
            setBusy(false);
        }
    };
    return { busy, error, setError, run };
}

export function FormError({ error }: { error: string | null }) {
    if (!error) return null;
    return (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700" role="alert">
            <AlertCircle size={14} className="mt-0.5 shrink-0" /> <span>{error}</span>
        </div>
    );
}

export function LoadError({ error }: { error: string }) {
    return <div className="cs-card p-5 flex items-center gap-2 text-sm text-red-600"><AlertCircle size={16} /> {error}</div>;
}

export function Loading() {
    return <div className="h-48 rounded-2xl bg-slate-200/70 animate-pulse" />;
}

export function Empty({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
    const { config } = useAcademyCategory();
    return (
        <div className="cs-card p-10 flex flex-col items-center text-center gap-2">
            <div className="h-11 w-11 rounded-2xl flex items-center justify-center" style={{ backgroundColor: config.accentSoft, color: config.accentColor }}>
                <Inbox size={20} />
            </div>
            <div className="text-sm font-extrabold text-slate-900">{title}</div>
            <p className="text-xs text-slate-500 max-w-sm">{text}</p>
            {action}
        </div>
    );
}

export function Field({ label, required, hint, children }: { label: string; required?: boolean; hint?: string; children: React.ReactNode }) {
    return (
        <div>
            <label className="cs-label">{label}{required && <span className="text-red-500"> *</span>}</label>
            {children}
            {hint && <p className="mt-1 text-[11px] text-slate-400">{hint}</p>}
        </div>
    );
}

/**
 * Branch a record belongs to (QA S-006). Branch-restricted users don't choose: the server always saves their own
 * branch, so the field is hidden for them. Others default to the branch view selected in the sidebar.
 */
export function useDefaultBranch(): string {
    const session = useSession();
    return session?.session?.branchId ? '' : (session?.selectedBranchId ?? '');
}

export function BranchField({ value, onChange, hint }: { value: string; onChange: (branchId: string) => void; hint?: string }) {
    const session = useSession();
    const { workspace } = useWorkspace();
    if (session?.session?.branchId) return null;
    return (
        <Field label="Branch" hint={hint ?? 'All branches makes it visible academy-wide; only admins can then change it.'}>
            <select className="cs-input" value={value} onChange={e => onChange(e.target.value)}>
                <option value="">All branches</option>
                {(workspace?.branches ?? []).map(b => <option key={b.branchId} value={b.branchId}>{b.name}</option>)}
            </select>
        </Field>
    );
}

export function Pill({ tone, children }: { tone: 'green' | 'amber' | 'red' | 'slate' | 'blue' | 'accent'; children: React.ReactNode }) {
    const { config } = useAcademyCategory();
    const cls: Record<string, string> = {
        green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        amber: 'bg-amber-50 text-amber-700 border-amber-200',
        red: 'bg-red-50 text-red-700 border-red-200',
        slate: 'bg-slate-100 text-slate-600 border-slate-200',
        blue: 'bg-blue-50 text-blue-700 border-blue-200',
        accent: '',
    };
    return (
        <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold capitalize whitespace-nowrap ${cls[tone]}`}
            style={tone === 'accent' ? { backgroundColor: config.accentSoft, color: config.accentColor, borderColor: config.accentSoft } : undefined}
        >
            {children}
        </span>
    );
}

export function PrimaryButton(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
    const { config } = useAcademyCategory();
    return <button type="button" {...props} className={`btn-primary text-xs ${props.className ?? ''}`} style={{ backgroundColor: config.accentColor, borderColor: config.accentColor, ...props.style }} />;
}

export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: Array<{ id: T; label: string; count?: number }>; onChange: (v: T) => void }) {
    const { config } = useAcademyCategory();
    return (
        <div className="flex flex-wrap gap-2">
            {options.map(o => (
                <button
                    key={o.id}
                    type="button"
                    onClick={() => onChange(o.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold ${value === o.id ? 'text-white' : 'bg-white border border-slate-200 text-slate-600'}`}
                    style={value === o.id ? { backgroundColor: config.accentColor } : undefined}
                >
                    {o.label}{o.count !== undefined && ` (${o.count})`}
                </button>
            ))}
        </div>
    );
}

export function ModalActions({ busy, onCancel, submitLabel }: { busy: boolean; onCancel: () => void; submitLabel: string }) {
    const { config } = useAcademyCategory();
    return (
        <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary text-xs" onClick={onCancel} disabled={busy}>Cancel</button>
            <button type="submit" className="btn-primary text-xs" disabled={busy} style={{ backgroundColor: config.accentColor, borderColor: config.accentColor }}>
                {busy ? 'Saving…' : submitLabel}
            </button>
        </div>
    );
}

/** Client-side checks mirroring the API rules; each returns an error message or ''. */
export const check = {
    text(value: string, label: string, min: number, max: number, required = true) {
        const v = value.trim();
        if (!v) return required ? `${label} is required.` : '';
        if (v.length < min || v.length > max) return `${label} must be ${min}–${max} characters.`;
        return '';
    },
    int(value: string, label: string, min: number, max: number, required = true) {
        if (!value.trim()) return required ? `${label} is required.` : '';
        if (!/^\d+$/.test(value.trim())) return `${label} must be a whole number.`;
        const n = Number(value);
        return n < min || n > max ? `${label} must be ${min.toLocaleString('en-IN')}–${max.toLocaleString('en-IN')}.` : '';
    },
    money(value: string, label: string, max = 10000000) {
        if (!value.trim()) return '';
        if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) return `${label} must be a positive amount.`;
        return Number(value) > max ? `${label} is too large.` : '';
    },
};

export function firstError(...errors: string[]) {
    return errors.find(Boolean) ?? null;
}
