'use client';

/**
 * Building blocks shared by the category modules (memberships, teams, events, facilities,
 * assessments, inventory). Every module reads and writes through the API; nothing here is sample data.
 */
import { useEffect, useState } from 'react';
import { AlertCircle, Inbox } from 'lucide-react';
import { api, useApi, formatMoney } from '@/lib/api';
import { can, useSession } from '@/lib/session';
import { useWorkspace } from '@/lib/workspace';
import SelectMenu from '@/components/SelectMenu';
import { useAcademyCategory } from '../CategoryContext';

export type Json = Record<string, unknown>;

export interface StudentOption { studentId: string; firstName: string; lastName: string; enrollmentNumber: string; status: string }
export interface StaffOption { userId: string; fullName: string; role: string; isActive?: boolean }
export interface BatchOption { batchId: string; name: string }
export interface BranchOption { branchId: string; name: string }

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
    // Paise are shown when there are any: 999.50 must not read as 1,000
    return (v: number | string | null | undefined) => formatMoney(Number(v ?? 0), currency, Number.isInteger(Number(v ?? 0)) ? 0 : 2);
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

const CLOSED_BATCH = ['completed', 'cancelled', 'inactive'];

const STUDENT_LIMIT = 200;
const isActiveStudent = (s: StudentOption) => s.status !== 'withdrawn' && s.status !== 'completed';
export interface StudentFilter { branchId: string; batchId: string; search: string }

function studentsPath(f: StudentFilter) {
    const q = f.search.trim();
    return `/students?limit=${STUDENT_LIMIT}${f.branchId ? `&branchId=${f.branchId}` : ''}${f.batchId ? `&batchId=${f.batchId}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`;
}

/** The value once it has stopped changing, so typing in a search box doesn't send a request per key. */
function useSettled<T>(value: T, ms = 300) {
    const [settled, setSettled] = useState(value);
    useEffect(() => {
        const timer = setTimeout(() => setSettled(value), ms);
        return () => clearTimeout(timer);
    }, [value, ms]);
    return settled;
}

/** Batches that are still running, of one branch or of all. */
export function useOpenBatches(branchId?: string | null) {
    const { data } = useApi<Array<BatchOption & { branchId: string | null; courseTitle?: string; status?: string }>>('/batches?branchId=all');
    return data?.filter(b => (!branchId || b.branchId === branchId) && !CLOSED_BATCH.includes(b.status ?? '')) ?? null;
}

/** `lockBranch`: the record belongs to this branch, so its branch is shown but can't be changed. */
function StudentFilters({ value, onChange, lockBranch = false }: { value: StudentFilter; onChange: (f: StudentFilter) => void; lockBranch?: boolean }) {
    const session = useSession();
    const { workspace } = useWorkspace();
    // A branch view picked in the header limits what the server returns, so "All branches" is only offered without one
    const viewBranch = useDefaultBranch();
    const batches = useOpenBatches(value.branchId);
    const branches = (workspace?.branches ?? []).filter(b => b.isActive !== false);
    const showBranch = !session?.session?.branchId && branches.length > 1;
    return (
        <div className={showBranch ? 'grid grid-cols-2 gap-3' : undefined}>
            {showBranch && lockBranch && (
                <Field label="Branch">
                    <div className="cs-input flex items-center text-slate-700" title="Only athletes of this branch can be added">
                        {branches.find(b => b.branchId === value.branchId)?.name ?? 'This branch'}
                    </div>
                </Field>
            )}
            {showBranch && !lockBranch && (
                <Field label="Branch">
                    <SelectMenu label="Branch" placeholder="All branches" required={Boolean(viewBranch)} value={value.branchId} options={branches.map(b => ({ value: b.branchId, label: b.name }))}
                        onChange={branchId => onChange({ ...value, branchId, batchId: '' })} />
                </Field>
            )}
            <Field label="Batch">
                <SelectMenu label="Batch" placeholder={batches && batches.length === 0 ? 'No open batches' : 'All batches'} value={value.batchId}
                    options={(batches ?? []).map(b => ({ value: b.batchId, label: b.courseTitle ? `${b.name} · ${b.courseTitle.trim()}` : b.name }))}
                    onChange={batchId => onChange({ ...value, batchId })} />
            </Field>
        </div>
    );
}

/**
 * Student field with branch and batch filters above it. Changing a filter clears the student, so nobody hidden stays chosen.
 * `branchId` is the branch of the record being filled in (a facility, an item): the filter starts there.
 */
export function StudentPicker({ value, onChange, branchId = null }: { value: string; onChange: (studentId: string) => void; branchId?: string | null }) {
    const { t } = useAcademyCategory();
    const { workspace } = useWorkspace();
    const viewBranch = useDefaultBranch();
    const [filter, setFilter] = useState<StudentFilter>({ branchId: branchId || viewBranch, batchId: '', search: '' });
    const search = useSettled(filter.search);
    const settled = { ...filter, search };
    const word = t('studentPlural').toLowerCase();
    // A search box only helps when the list is long
    const many = (workspace?.branches ?? []).reduce((n, b) => n + Number(b.studentCount ?? 0), 0) > 20;
    return (
        <>
            <StudentFilters value={filter} onChange={f => { setFilter(f); onChange(''); }} />
            <Field label={t('student')} required>
                {many && (
                    <input className="cs-input mb-2" placeholder={`Search ${word} by name or ID…`} aria-label={`Search ${word}`} value={filter.search}
                        onChange={e => { setFilter(f => ({ ...f, search: e.target.value })); if (value) onChange(''); }} />
                )}
                {/* A new key per filter: the previous filter's students are never shown while the next list loads */}
                <FilteredStudents key={studentsPath(settled)} filter={settled} value={value} onChange={onChange} />
            </Field>
        </>
    );
}

function FilteredStudents({ filter, value, onChange }: { filter: StudentFilter; value: string; onChange: (studentId: string) => void }) {
    const { t } = useAcademyCategory();
    const word = t('student').toLowerCase();
    const { data, error } = useApi<{ students: StudentOption[]; total?: number }>(studentsPath(filter));
    const students = (data?.students ?? []).filter(isActiveStudent);
    if (data && students.length === 0) {
        const where = filter.search.trim() ? 'match' : filter.batchId ? 'in this batch' : filter.branchId ? 'in this branch' : 'yet';
        return <div className="cs-input flex items-center text-slate-500">No active {word}s {where}.</div>;
    }
    return (
        <>
            <SelectMenu label={t('student')} placeholder={error ? `Could not load ${word}s` : data ? `Select ${word}` : 'Loading…'} value={value} onChange={onChange}
                options={students.map(s => ({ value: s.studentId, label: `${studentName(s)} (${s.enrollmentNumber})` }))} />
            {(data?.total ?? 0) > STUDENT_LIMIT && <p className="mt-1 text-[11px] text-slate-400">Showing the first {STUDENT_LIMIT}. Search, or choose a branch or batch, to find the others.</p>}
        </>
    );
}

export interface ListedStudent { studentId: string; name: string; enrollmentNumber: string }

/**
 * Students to tick in a roster or entry list, with branch, batch and search controls. People already on the list (`kept`)
 * always stay visible, also when a filter hides them or they have left the academy, so they can be removed.
 */
export function useStudentChecklist(kept: ListedStudent[], branchId: string | null | undefined, count: string, options: { lockBranch?: boolean } = {}) {
    const lockBranch = Boolean(options.lockBranch && branchId);
    const { t } = useAcademyCategory();
    const viewBranch = useDefaultBranch();
    const [filter, setFilter] = useState<StudentFilter>({ branchId: branchId || viewBranch, batchId: '', search: '' });
    const search = useSettled(filter.search);
    const { data, error } = useApi<{ students: StudentOption[]; total?: number }>(studentsPath({ ...filter, search }));
    const ids = new Set(kept.map(k => k.studentId));
    const others: ListedStudent[] = (data?.students ?? []).filter(s => isActiveStudent(s) && !ids.has(s.studentId))
        .map(s => ({ studentId: s.studentId, name: studentName(s), enrollmentNumber: s.enrollmentNumber }));
    const word = t('studentPlural').toLowerCase();
    const note = error ? `Could not load ${word}: ${error}`
        : !data ? 'Loading…'
            : others.length === 0 ? `No other ${word} found.`
                : (data.total ?? 0) > STUDENT_LIMIT ? `Showing the first ${STUDENT_LIMIT} ${word}. Search, or choose a branch or batch, to find the others.` : null;
    const controls = (
        <>
            <StudentFilters value={filter} onChange={setFilter} lockBranch={lockBranch} />
            <div className="flex items-center justify-between gap-3">
                <input className="cs-input text-xs flex-1" placeholder={`Search ${word} by name or ID…`} aria-label={`Search ${word}`} value={filter.search} onChange={e => setFilter(f => ({ ...f, search: e.target.value }))} />
                <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[11px] font-bold text-indigo-700 whitespace-nowrap">{count}</span>
            </div>
        </>
    );
    return { controls, others, note };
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
