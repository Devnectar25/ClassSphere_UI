'use client';

import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import Modal from '@/components/Modal';
import SelectMenu from '@/components/SelectMenu';
import { useApi } from '@/lib/api';
import { useAcademyCategory } from '../../CategoryContext';
import { BranchField, Field, FormError, localDate, useDefaultBranch, useSubmit } from '../shared';
import type { Tournament } from './types';

const STEPS = ['Basics', 'Dates & Registration', 'Venue, Fees & Rules'] as const;

/** The tournament fields as sent to the API */
export interface TournamentValues {
    title: string; code?: string; branchId: string | null; discipline: string; tournamentType: 'individual' | 'team'; ageGroup: string | null; skillLevel: string | null;
    startDate: string; endDate: string; registrationStart: string | null; registrationDeadline: string | null; venue: string | null; capacity: number | null;
    entryFee: number; description: string | null; status?: string;
}

/**
 * Create or edit a tournament in three short steps (like Add Student): what it is, when it runs and registration opens,
 * then where, how many, the fee and the rules. Each step is checked before the next opens; the server checks everything again.
 */
export default function TournamentForm({ tournament, onClose, onSaved, bare, submitLabel, onValues }: { tournament?: Tournament; onClose: () => void; onSaved: (id: string) => void; /** Inside the Create Tournament wizard: no dialog of its own */ bare?: boolean; submitLabel?: string;
    /** Wizard: hands the checked values over instead of saving; returns an error message to show, or null */ onValues?: (values: TournamentValues) => Promise<string | null> }) {
    const { config } = useAcademyCategory();
    const defaultBranch = useDefaultBranch();
    const editing = Boolean(tournament);
    const action = useSubmit();
    const { data: courses } = useApi<Array<{ category?: string }>>('/courses');
    const sportOptions = useMemo(() => [...new Set((courses ?? []).flatMap(c => String(c.category ?? '').split(',').map(s => s.trim()).filter(Boolean)))].sort(), [courses]);
    const [step, setStep] = useState(0);
    const [stepError, setStepError] = useState<string | null>(null);
    const [checking, setChecking] = useState(false);
    const [f, setF] = useState({
        title: tournament?.title ?? '', code: tournament?.code ?? '', branchId: tournament ? tournament.branchId ?? '' : defaultBranch,
        discipline: tournament?.discipline ?? '', tournamentType: tournament?.tournamentType ?? 'individual',
        ageGroup: tournament?.ageGroup ?? '', skillLevel: tournament?.skillLevel ?? '',
        startDate: tournament?.startDate ?? '', endDate: tournament?.endDate ?? '',
        registrationStart: tournament?.registrationStart ?? '', registrationDeadline: tournament?.registrationDeadline ?? '',
        venue: tournament?.venue ?? '', capacity: tournament?.capacity ? String(tournament.capacity) : '', entryFee: tournament ? String(tournament.entryFee ?? 0) : '0',
        description: tournament?.description ?? '', status: tournament?.isDraft ? 'draft' : 'published',
    });
    // A field changed: the message about the earlier value no longer applies
    const set = (k: keyof typeof f, value: string) => { setStepError(null); setF(prev => ({ ...prev, [k]: value })); };
    // Sport: the academy's sports in the app's own dropdown (stays inside the dialog), plus Other for a sport typed in
    const [sportOther, setSportOther] = useState(false);
    const showOther = sportOther || Boolean(f.discipline && courses && !sportOptions.includes(f.discipline));
    const today = localDate();

    const stepProblem = (s: number): string | null => {
        if (s === 0) {
            if (f.title.trim().length < 3) return 'Tournament name must be at least 3 characters.';
            if (f.code && !/^[A-Za-z0-9][A-Za-z0-9-]{1,29}$/.test(f.code.trim())) return 'Tournament code: 2–30 letters, numbers or hyphens.';
            if (f.discipline.trim().length < 2) return 'Choose the sport.';
        }
        if (s === 1) {
            if (!f.startDate || !f.endDate) return 'Start date and end date are required.';
            if (f.endDate < f.startDate) return 'End date must be on or after the start date.';
            if ((Date.parse(`${f.endDate}T00:00:00Z`) - Date.parse(`${f.startDate}T00:00:00Z`)) / 86_400_000 > 60) return 'A tournament cannot last more than 60 days.';
            if ((Date.parse(`${f.startDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000 > 730) return 'Start date cannot be more than 2 years ahead.';
            if (!editing && f.startDate < today) return 'Start date cannot be in the past.';
            if (f.registrationStart && f.registrationStart > f.startDate) return 'Registration must open on or before the start date.';
            if (f.registrationDeadline && f.registrationDeadline > f.startDate) return 'Registration must close on or before the start date.';
            if (f.registrationStart && f.registrationDeadline && f.registrationDeadline < f.registrationStart) return 'Registration must close on or after it opens.';
            if (!editing && f.registrationDeadline && f.registrationDeadline < today) return 'Registration closing date cannot be in the past.';
        }
        if (s === 2) {
            if (f.capacity && !(Number.isInteger(Number(f.capacity)) && Number(f.capacity) >= 2)) return 'Maximum must be a whole number of at least 2.';
            if (!(Number(f.entryFee) >= 0)) return 'Entry fee cannot be negative.';
            if (f.description.length > 4000) return 'Description and rules must be 4,000 characters or fewer.';
        }
        return null;
    };
    const goTo = (target: number) => {
        for (let s = 0; s < target; s++) {
            const p = stepProblem(s);
            if (p) { setStep(s); setStepError(p); return; }
        }
        setStepError(null);
        setStep(target);
    };

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!bare && step < STEPS.length - 1) { goTo(step + 1); return; }
        for (let s = 0; s < STEPS.length; s++) {
            const p = stepProblem(s);
            if (p) { setStep(s); setStepError(p); return; }
        }
        setStepError(null);
        const payload = {
            ...(editing ? { tournamentId: tournament!.tournamentId } : {}),
            title: f.title.trim(), code: f.code.trim() || undefined, branchId: f.branchId || null, discipline: f.discipline.trim(), tournamentType: f.tournamentType,
            ageGroup: f.ageGroup.trim() || null, skillLevel: f.skillLevel.trim() || null, startDate: f.startDate, endDate: f.endDate,
            registrationStart: f.registrationStart || null, registrationDeadline: f.registrationDeadline || null, venue: f.venue.trim() || null,
            capacity: f.capacity ? Number(f.capacity) : null, entryFee: Number(f.entryFee || 0), description: f.description.trim() || null,
            ...(editing ? {} : { status: f.status }),
        };
        if (onValues) {
            setChecking(true);
            const problem = await onValues(payload as TournamentValues).finally(() => setChecking(false));
            setStepError(problem);
            return;
        }
        const res = await action.run('/tournaments', editing ? 'PUT' : 'POST', payload) as { tournamentId?: string } | null;
        if (res) onSaved(res.tournamentId ?? tournament!.tournamentId);
    };

    const pill = (i: number) => {
        const done = i < step, current = i === step;
        return (
            <button key={i} type="button" onClick={() => goTo(i)}
                className="flex-1 flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition"
                style={{ background: current ? '#EEF2FF' : done ? '#ECFDF5' : '#F8FAFC', borderColor: current ? '#C7D2FE' : done ? '#A7F3D0' : '#E2E8F0', color: current ? '#4F46E5' : done ? '#059669' : '#64748B' }}>
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: done ? '#059669' : current ? '#4F46E5' : '#94A3B8' }}>
                    {done ? <Check size={11} /> : i + 1}
                </span>
                <span className="truncate">{STEPS[i]}</span>
            </button>
        );
    };

    const form = (
            <form onSubmit={save} noValidate className="space-y-4">
                {!bare && <div className="flex gap-2">{STEPS.map((_, i) => pill(i))}</div>}
                {!bare && <FormError error={stepError ?? action.error} />}

                {bare && <div className="text-xs font-bold uppercase tracking-wide text-slate-500 pt-1">Basics</div>}
                {(bare || step === 0) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="sm:col-span-2"><Field label="Tournament name" required><input className="cs-input" maxLength={160} value={f.title} onChange={e => set('title', e.target.value)} placeholder="e.g. Pune Rising Stars Championship 2027" /></Field></div>
                        <Field label="Tournament code" hint="Leave empty to create one (e.g. TRN-2027-001)."><input className="cs-input uppercase" maxLength={30} value={f.code} onChange={e => set('code', e.target.value.toUpperCase())} placeholder="Auto" /></Field>
                        <BranchField value={f.branchId} onChange={v => set('branchId', v)} />
                        <Field label="Sport" required>
                            {showOther ? (
                                <div className="relative">
                                    <input className="cs-input" style={{ paddingRight: '64px' }} maxLength={80} autoFocus={sportOther && !f.discipline} value={f.discipline}
                                        onChange={e => set('discipline', e.target.value)} placeholder="Type the sport" aria-label="Sport" />
                                    <button type="button" onClick={() => { setSportOther(false); set('discipline', ''); }} title="Choose from the list"
                                        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md bg-slate-100 px-2 py-1 text-[11.5px] font-semibold text-indigo-700">List</button>
                                </div>
                            ) : (
                                <SelectMenu label="Sport" placeholder="Select sport" required value={f.discipline}
                                    options={[...sportOptions.map(s => ({ value: s, label: s })), { value: '__other__', label: 'Other' }]}
                                    onChange={v => { if (v === '__other__') { setSportOther(true); set('discipline', ''); } else set('discipline', v); }} />
                            )}
                        </Field>
                        <Field label="Tournament type" required hint={editing ? 'Cannot change once there are entries, teams or matches.' : undefined}>
                            <div className="flex gap-2">
                                {(['individual', 'team'] as const).map(type => (
                                    <label key={type} className="flex-1 cursor-pointer rounded-xl border px-3 py-2 text-sm font-semibold"
                                        style={{ borderColor: f.tournamentType === type ? config.accentColor : '#E2E8F0', background: f.tournamentType === type ? config.accentSoft : '#fff' }}>
                                        <input type="radio" className="mr-2" checked={f.tournamentType === type} onChange={() => set('tournamentType', type)} />
                                        {type === 'individual' ? 'Individual' : 'Team'}
                                    </label>
                                ))}
                            </div>
                        </Field>
                        <Field label="Age group" hint="e.g. U-14 (players must be under 14 on the start date)."><input className="cs-input" maxLength={40} value={f.ageGroup} onChange={e => set('ageGroup', e.target.value)} placeholder="Open" /></Field>
                        <Field label="Skill level"><input className="cs-input" maxLength={60} value={f.skillLevel} onChange={e => set('skillLevel', e.target.value)} placeholder="e.g. Beginner" /></Field>
                    </div>
                )}

                {bare && <div className="text-xs font-bold uppercase tracking-wide text-slate-500 pt-1">Dates &amp; Registration</div>}
                {(bare || step === 1) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Field label="Start date" required><input type="date" className="cs-input" min={editing ? undefined : today} value={f.startDate} onChange={e => set('startDate', e.target.value)} /></Field>
                        <Field label="End date" required><input type="date" className="cs-input" min={f.startDate || undefined} value={f.endDate} onChange={e => set('endDate', e.target.value)} /></Field>
                        <Field label="Registration opens" hint="Leave empty to open now."><input type="date" className="cs-input" max={f.startDate || undefined} value={f.registrationStart} onChange={e => set('registrationStart', e.target.value)} /></Field>
                        <Field label="Registration closes" hint="On or before the start date; empty = the start date."><input type="date" className="cs-input" max={f.startDate || undefined} value={f.registrationDeadline} onChange={e => set('registrationDeadline', e.target.value)} /></Field>
                    </div>
                )}

                {bare && <div className="text-xs font-bold uppercase tracking-wide text-slate-500 pt-1">Venue, Fees &amp; Rules</div>}
                {(bare || step === 2) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="sm:col-span-2"><Field label="Venue"><input className="cs-input" maxLength={160} value={f.venue} onChange={e => set('venue', e.target.value)} placeholder="e.g. Balewadi Sports Complex" /></Field></div>
                        <Field label={f.tournamentType === 'team' ? 'Maximum number of teams' : 'Maximum number of participants'} hint="Empty = no limit."><input type="number" min={2} className="cs-input" value={f.capacity} onChange={e => set('capacity', e.target.value)} /></Field>
                        <Field label="Entry fee (per participant)" hint="An invoice is raised when an entry is approved."><input type="number" min={0} step="0.01" className="cs-input" value={f.entryFee} onChange={e => set('entryFee', e.target.value)} /></Field>
                        <div className="sm:col-span-2"><Field label="Description and rules"><textarea className="cs-input" rows={4} maxLength={4000} value={f.description} onChange={e => set('description', e.target.value)} placeholder="Format, rules, equipment, reporting time…" /></Field></div>
                        {!editing && (
                            <Field label="Status" hint="A draft is hidden from parents and dashboards until it is published.">
                                <select className="cs-input" value={f.status} onChange={e => set('status', e.target.value)}>
                                    <option value="published">Published</option>
                                    <option value="draft">Draft</option>
                                </select>
                            </Field>
                        )}
                    </div>
                )}

                {bare && <FormError error={stepError ?? action.error} />}
                <div className="flex justify-between gap-2 pt-2 border-t border-slate-100">
                    <button type="button" className="btn-secondary text-xs" onClick={() => (bare || step === 0 ? onClose() : goTo(step - 1))} disabled={action.busy}>{bare || step === 0 ? 'Cancel' : 'Back'}</button>
                    <button type="submit" className="btn-primary text-xs" disabled={action.busy || checking} style={{ backgroundColor: config.accentColor, borderColor: config.accentColor }}>
                        {!bare && step < STEPS.length - 1 ? 'Next' : action.busy ? 'Saving…' : checking ? 'Checking…' : submitLabel ?? (editing ? 'Save changes' : 'Create tournament')}
                    </button>
                </div>
            </form>
    );
    if (bare) return form;
    return (
        <Modal title={editing ? `Edit Tournament: ${tournament!.title}` : 'Create Tournament'} onClose={onClose} maxWidth="720px">
            {form}
        </Modal>
    );
}
