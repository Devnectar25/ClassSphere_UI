'use client';

import { useMemo, useState } from 'react';
import { Plus, RefreshCw, Pause, Play, XCircle, Search } from 'lucide-react';
import Modal from '@/components/Modal';
import { useApi, formatDate } from '@/lib/api';
import { confirmDialog, successDialog } from '@/lib/dialogs';
import { useAcademyCategory } from '../CategoryContext';
import {
    Empty, Field, FormError, LoadError, Loading, ModalActions, Pill, PrimaryButton, Tabs,
    check, firstError, localDate, studentName, useActiveStudents, useCan, useMoney, useSubmit,
} from './shared';

type State = 'active' | 'expiring' | 'expired' | 'upcoming' | 'paused' | 'cancelled';
interface Membership {
    membershipId: string; studentId: string; studentName: string; enrollmentNumber: string;
    planName: string; amount: number; startDate: string; endDate: string; state: State; daysLeft: number; pausedOn: string | null; notes: string | null;
}

const TONE: Record<State, 'green' | 'amber' | 'red' | 'slate' | 'blue'> = {
    active: 'green', expiring: 'amber', expired: 'red', upcoming: 'blue', paused: 'slate', cancelled: 'slate',
};
const DURATIONS = [1, 3, 6, 12];

export default function Memberships() {
    const { t } = useAcademyCategory();
    const money = useMoney();
    const canWrite = useCan('students.write');
    const { data, error, reload } = useApi<Membership[]>('/memberships');
    const [tab, setTab] = useState<'all' | State>('all');
    const [search, setSearch] = useState('');
    const [adding, setAdding] = useState(false);
    const [renewing, setRenewing] = useState<Membership | null>(null);
    const action = useSubmit();

    const counts = useMemo(() => {
        const c: Record<string, number> = {};
        for (const m of data ?? []) c[m.state] = (c[m.state] ?? 0) + 1;
        return c;
    }, [data]);

    if (error) return <LoadError error={`Could not load memberships: ${error}`} />;
    if (!data) return <Loading />;

    const rows = data
        .filter(m => tab === 'all' || m.state === tab)
        .filter(m => !search.trim() || `${m.studentName} ${m.planName} ${m.enrollmentNumber}`.toLowerCase().includes(search.trim().toLowerCase()));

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
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Tabs
                    value={tab}
                    onChange={setTab}
                    options={[
                        { id: 'all', label: 'All', count: data.length },
                        { id: 'active', label: 'Active', count: counts.active ?? 0 },
                        { id: 'expiring', label: 'Expiring (7 days)', count: counts.expiring ?? 0 },
                        { id: 'expired', label: 'Expired', count: counts.expired ?? 0 },
                        { id: 'paused', label: 'Paused', count: counts.paused ?? 0 },
                        { id: 'cancelled', label: 'Cancelled', count: counts.cancelled ?? 0 },
                    ]}
                />
                <div className="flex items-center gap-2">
                    <div className="relative w-56">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input className="cs-input pl-8 text-xs" placeholder="Search member or plan…" value={search} onChange={e => setSearch(e.target.value)} />
                    </div>
                    {canWrite && <PrimaryButton onClick={() => setAdding(true)}><Plus size={14} /> New Membership</PrimaryButton>}
                </div>
            </div>
            <FormError error={action.error} />

            {data.length === 0 ? (
                <Empty title="No memberships yet" text={`Create a membership plan for each ${t('student').toLowerCase()} to track renewals and expiry.`} />
            ) : (
                <div className="cs-card divide-y divide-slate-100">
                    {rows.length === 0 && <div className="px-4 py-10 text-center text-sm text-slate-500">No memberships match this filter.</div>}
                    {rows.map(m => (
                        <div key={m.membershipId} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <span className="font-bold text-slate-900 text-sm">{m.studentName}</span>
                                    <span className="text-[11px] text-slate-400">{m.enrollmentNumber}</span>
                                </div>
                                <div className="text-xs text-slate-500">
                                    {m.planName} · {money(m.amount)} · {formatDate(m.startDate)} → {formatDate(m.endDate)}
                                    {m.state === 'active' || m.state === 'expiring' ? ` · ${m.daysLeft} day${m.daysLeft === 1 ? '' : 's'} left` : ''}
                                    {m.state === 'paused' && m.pausedOn ? ` · paused since ${formatDate(m.pausedOn)}` : ''}
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <Pill tone={TONE[m.state]}>{m.state}</Pill>
                                {canWrite && m.state !== 'cancelled' && (
                                    <>
                                        {m.state !== 'paused' && (
                                            <PrimaryButton onClick={() => setRenewing(m)} disabled={action.busy}><RefreshCw size={13} /> Renew</PrimaryButton>
                                        )}
                                        {(m.state === 'active' || m.state === 'expiring') && (
                                            <button type="button" className="btn-secondary text-xs" disabled={action.busy} onClick={() => act(m, 'pause')}><Pause size={13} /> Pause</button>
                                        )}
                                        {m.state === 'paused' && (
                                            <button type="button" className="btn-secondary text-xs" disabled={action.busy} onClick={() => act(m, 'resume')}><Play size={13} /> Resume</button>
                                        )}
                                        <button type="button" className="btn-secondary text-xs text-red-600" disabled={action.busy} onClick={() => act(m, 'cancel')} title="Cancel membership">
                                            <XCircle size={13} />
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {adding && <NewMembershipModal onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
            {renewing && <RenewModal membership={renewing} onClose={() => setRenewing(null)} onSaved={() => { setRenewing(null); reload(); }} />}
        </div>
    );
}

function NewMembershipModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
    const { t } = useAcademyCategory();
    const { students, loading } = useActiveStudents();
    const submit = useSubmit();
    const [f, setF] = useState({ studentId: '', planName: '', amount: '', startDate: localDate(), durationMonths: '1', endDate: '', notes: '', custom: false });
    const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF(v => ({ ...v, [k]: e.target.value }));

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const err = firstError(
            f.studentId ? '' : `Select a ${t('student').toLowerCase()}.`,
            check.text(f.planName, 'Plan name', 2, 120),
            check.money(f.amount, 'Amount'),
            f.startDate ? '' : 'Start date is required.',
            f.custom ? (f.endDate ? (f.endDate < f.startDate ? 'End date must be on or after the start date.' : '') : 'End date is required.') : '',
        );
        if (err) { submit.setError(err); return; }
        const body = {
            studentId: f.studentId, planName: f.planName.trim(), amount: f.amount || 0, startDate: f.startDate, notes: f.notes,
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
                <Field label={t('student')} required>
                    <select className="cs-input" value={f.studentId} onChange={set('studentId')} disabled={loading}>
                        <option value="">{loading ? 'Loading…' : `Select ${t('student').toLowerCase()}`}</option>
                        {students.map(s => <option key={s.studentId} value={s.studentId}>{studentName(s)} ({s.enrollmentNumber})</option>)}
                    </select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Plan name" required>
                        <input className="cs-input" maxLength={120} placeholder="e.g. Cricket Quarterly" value={f.planName} onChange={set('planName')} />
                    </Field>
                    <Field label="Amount (₹)">
                        <input className="cs-input" inputMode="decimal" placeholder="0" value={f.amount} onChange={e => setF(v => ({ ...v, amount: e.target.value.replace(/[^\d.]/g, '') }))} />
                    </Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Start date" required>
                        <input type="date" className="cs-input" value={f.startDate} onChange={set('startDate')} />
                    </Field>
                    {f.custom ? (
                        <Field label="End date" required>
                            <input type="date" className="cs-input" min={f.startDate} value={f.endDate} onChange={set('endDate')} />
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
                <Field label="Notes">
                    <textarea className="cs-input" rows={2} maxLength={500} value={f.notes} onChange={set('notes')} />
                </Field>
                <FormError error={submit.error} />
                <ModalActions busy={submit.busy} onCancel={onClose} submitLabel="Create Membership" />
            </form>
        </Modal>
    );
}

function RenewModal({ membership, onClose, onSaved }: { membership: Membership; onClose: () => void; onSaved: () => void }) {
    const submit = useSubmit();
    const [months, setMonths] = useState('1');
    const expired = membership.state === 'expired';
    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (await submit.run('/memberships', 'PUT', { membershipId: membership.membershipId, action: 'renew', months: Number(months) })) {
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
                <FormError error={submit.error} />
                <ModalActions busy={submit.busy} onCancel={onClose} submitLabel="Renew" />
            </form>
        </Modal>
    );
}
