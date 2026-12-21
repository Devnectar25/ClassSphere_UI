'use client';

import { useState } from 'react';
import { Plus, CalendarDays, MapPin, Users, Trophy, XCircle, Pencil, Search, Trash2 } from 'lucide-react';
import Modal from '@/components/Modal';
import { useApi, formatDate } from '@/lib/api';
import { confirmDialog, promptDialog, successDialog } from '@/lib/dialogs';
import { useAcademyCategory } from '../CategoryContext';
import {
    Empty, Field, FormError, LoadError, Loading, ModalActions, Pill, PrimaryButton, Tabs,
    BranchField, check, firstError, localDate, studentName, useActiveStudents, useCan, useDefaultBranch, useMoney, useSubmit,
} from './shared';

export type EventKind = 'match' | 'tournament' | 'performance' | 'recital' | 'exhibition' | 'grading';

interface Participant { studentId: string; name: string; enrollmentNumber: string; entryCategory: string | null; result: string | null }
export interface EventRow {
    eventId: string; kind: EventKind; title: string; discipline: string | null; eventDate: string; endDate: string | null;
    startTime: string | null; venue: string | null; teamId: string | null; teamName: string | null; opponent: string | null;
    homeAway: 'home' | 'away' | 'neutral' | null; capacity: number | null; entryFee: number; registrationDeadline: string | null;
    status: 'scheduled' | 'completed' | 'cancelled'; ourScore: string | null; opponentScore: string | null;
    result: 'won' | 'lost' | 'draw' | null; notes: string | null; participants: Participant[];
    branchId?: string | null; canEdit?: boolean;
}
export interface TeamOption { teamId: string; name: string }

const NOUN: Record<EventKind, string> = {
    match: 'Match', tournament: 'Tournament', performance: 'Performance', recital: 'Recital', exhibition: 'Exhibition', grading: 'Grading',
};
const PLURAL: Record<EventKind, string> = {
    match: 'matches', tournament: 'tournaments', performance: 'performances', recital: 'recitals', exhibition: 'exhibitions', grading: 'gradings',
};
const RESULT_TONE = { won: 'green', lost: 'red', draw: 'slate' } as const;

export default function Events({ kind, teams }: { kind: EventKind; teams?: TeamOption[] }) {
    const noun = NOUN[kind];
    const plural = PLURAL[kind];
    const money = useMoney();
    const canManage = useCan('students.write');
    const canRecord = useCan('attendance.write');
    const { data, error, reload } = useApi<EventRow[]>(`/events?kind=${kind}`);
    const [tab, setTab] = useState<'scheduled' | 'completed' | 'cancelled'>('scheduled');
    const [search, setSearch] = useState('');
    const [editing, setEditing] = useState<EventRow | 'new' | null>(null);
    const [entries, setEntries] = useState<EventRow | null>(null);
    const [completing, setCompleting] = useState<EventRow | null>(null);
    const action = useSubmit();

    if (error) return <LoadError error={`Could not load ${plural}: ${error}`} />;
    if (!data) return <Loading />;

    const today = localDate();
    const rows = data.filter(e => e.status === tab)
        .filter(e => !search.trim() || `${e.title} ${e.venue ?? ''} ${e.opponent ?? ''} ${e.teamName ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()));
    const count = (s: string) => data.filter(e => e.status === s).length;

    const cancel = async (ev: EventRow) => {
        const reason = await promptDialog(`Cancel "${ev.title}"?`, 'Reason (e.g. rain, venue unavailable)', 'Cancel event');
        if (reason === null) return;
        if (await action.run('/events', 'PUT', { eventId: ev.eventId, action: 'cancel', reason })) {
            reload();
            void successDialog(`${noun} cancelled`);
        }
    };

    const remove = async (ev: EventRow) => {
        const upcoming = ev.status === 'scheduled';
        const ok = await confirmDialog(`Delete "${ev.title}"?`,
            `This ${noun.toLowerCase()}${kind !== 'match' && ev.participants.length > 0 ? ` and its ${ev.participants.length} entr${ev.participants.length === 1 ? 'y' : 'ies'}` : ''}${ev.status === 'completed' ? ', including its results,' : ''} will be removed permanently.${upcoming ? ' Parents of entered students are told. To keep a record instead, use Cancel.' : ''}`,
            'Delete', { icon: 'warning', cancelText: 'Keep it' });
        if (!ok) return;
        if (await action.run(`/events?eventId=${encodeURIComponent(ev.eventId)}`, 'DELETE')) {
            reload();
            void successDialog(`${noun} deleted`);
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Tabs value={tab} onChange={setTab} options={[
                    { id: 'scheduled', label: 'Upcoming', count: count('scheduled') },
                    { id: 'completed', label: 'Completed', count: count('completed') },
                    { id: 'cancelled', label: 'Cancelled', count: count('cancelled') },
                ]} />
                <div className="flex items-center gap-2">
                    <div className="relative w-52">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input className="cs-input pl-8 text-xs" placeholder="Search…" value={search} onChange={e => setSearch(e.target.value)} />
                    </div>
                    {canManage && (
                        <PrimaryButton
                            onClick={() => setEditing('new')}
                            disabled={kind === 'match' && (teams?.length ?? 0) === 0}
                            title={kind === 'match' && !teams?.length ? 'Create a team first' : undefined}
                        >
                            <Plus size={14} /> Schedule {noun}
                        </PrimaryButton>
                    )}
                </div>
            </div>
            <FormError error={action.error} />

            {rows.length === 0 ? (
                <Empty
                    title={data.length === 0 ? `No ${plural} yet` : `No ${tab === 'scheduled' ? 'upcoming' : tab} ${plural}`}
                    text={kind === 'match' && !teams?.length ? 'Create a team in the Teams tab, then schedule its matches here.' : `Scheduled ${plural} appear here with their entries and results.`}
                />
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {rows.map(ev => (
                        <div key={ev.eventId} className="cs-card p-5 space-y-3">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <div className="text-base font-extrabold text-slate-900 truncate">{ev.title}</div>
                                    {kind === 'match' && (
                                        <div className="text-xs font-semibold text-slate-600">
                                            {ev.teamName ?? 'Team removed'} vs {ev.opponent}{ev.homeAway ? ` · ${ev.homeAway}` : ''}
                                        </div>
                                    )}
                                </div>
                                {ev.result ? <Pill tone={RESULT_TONE[ev.result]}>{ev.result}</Pill>
                                    : <Pill tone={ev.status === 'cancelled' ? 'slate' : ev.status === 'completed' ? 'green' : ev.eventDate <= today ? 'amber' : 'accent'}>
                                        {ev.status === 'scheduled' && ev.eventDate <= today ? 'Result due' : ev.status}
                                    </Pill>}
                            </div>
                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                                <span className="inline-flex items-center gap-1"><CalendarDays size={13} />
                                    {formatDate(ev.eventDate)}{ev.endDate && ev.endDate !== ev.eventDate ? ` – ${formatDate(ev.endDate)}` : ''}{ev.startTime ? ` · ${ev.startTime.slice(0, 5)}` : ''}
                                </span>
                                {ev.venue && <span className="inline-flex items-center gap-1"><MapPin size={13} /> {ev.venue}</span>}
                                {kind !== 'match' && (
                                    <span className="inline-flex items-center gap-1"><Users size={13} /> {ev.participants.length}{ev.capacity ? `/${ev.capacity}` : ''} entered</span>
                                )}
                                {Number(ev.entryFee) > 0 && <span>Entry {money(ev.entryFee)}</span>}
                                {ev.registrationDeadline && ev.status === 'scheduled' && <span>Entries close {formatDate(ev.registrationDeadline)}</span>}
                            </div>
                            {ev.status === 'completed' && kind === 'match' && (
                                <div className="text-sm font-extrabold text-slate-900">Score: {ev.ourScore} – {ev.opponentScore}</div>
                            )}
                            {kind !== 'match' && ev.participants.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                    {ev.participants.map(p => (
                                        <span key={p.studentId} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                            {p.name}{p.entryCategory ? ` · ${p.entryCategory}` : ''}{p.result ? ` · ${p.result}` : ''}
                                        </span>
                                    ))}
                                </div>
                            )}
                            {ev.notes && <div className="text-xs text-slate-500">{ev.notes}</div>}
                            {ev.status === 'scheduled' && ev.canEdit === false && (
                                <p className="pt-2 border-t border-slate-100 text-[11px] text-slate-400">Academy-wide: an administrator manages it.</p>
                            )}
                            {ev.status === 'scheduled' && ev.canEdit !== false && (
                                <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2 justify-end">
                                    {canManage && kind !== 'match' && (
                                        <button type="button" className="btn-secondary text-xs" onClick={() => setEntries(ev)}><Users size={13} /> Entries</button>
                                    )}
                                    {canManage && (
                                        <button type="button" className="btn-secondary text-xs" onClick={() => setEditing(ev)}><Pencil size={13} /> Edit</button>
                                    )}
                                    {canRecord && (
                                        <PrimaryButton
                                            onClick={() => setCompleting(ev)}
                                            disabled={ev.eventDate > today}
                                            title={ev.eventDate > today ? 'Results can be recorded once it has taken place' : undefined}
                                        >
                                            <Trophy size={13} /> {kind === 'match' ? 'Enter Score' : 'Record Results'}
                                        </PrimaryButton>
                                    )}
                                    {canManage && (
                                        <button type="button" className="btn-secondary text-xs" style={{ color: '#B45309', padding: '6px 10px' }} onClick={() => cancel(ev)} disabled={action.busy} title={`Cancel ${noun.toLowerCase()} (keeps a record)`}>
                                            <XCircle size={13} /> Cancel
                                        </button>
                                    )}
                                    {canManage && (
                                        <button type="button" className="btn-secondary text-xs" style={{ color: '#DC2626', borderColor: 'rgba(220,38,38,0.35)', padding: '6px 9px' }} onClick={() => void remove(ev)} disabled={action.busy}
                                            title={`Delete ${noun.toLowerCase()}`} aria-label={`Delete ${noun.toLowerCase()}`}>
                                            <Trash2 size={14} />
                                        </button>
                                    )}
                                </div>
                            )}
                            {ev.status !== 'scheduled' && canManage && ev.canEdit !== false && (
                                <div className="pt-2 border-t border-slate-100 flex justify-end">
                                    <button type="button" className="btn-secondary text-xs" style={{ color: '#DC2626', borderColor: 'rgba(220,38,38,0.35)', padding: '6px 10px' }} onClick={() => void remove(ev)} disabled={action.busy} title={`Delete ${noun.toLowerCase()}`}>
                                        <Trash2 size={13} /> Delete
                                    </button>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}

            {editing && (
                <EventModal kind={kind} event={editing === 'new' ? null : editing} teams={teams ?? []}
                    onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
            )}
            {entries && <EntriesModal event={entries} onClose={() => setEntries(null)} onSaved={() => { setEntries(null); reload(); }} />}
            {completing && <ResultModal event={completing} onClose={() => setCompleting(null)} onSaved={() => { setCompleting(null); reload(); }} />}
        </div>
    );
}

function EventModal({ kind, event, teams, onClose, onSaved }: { kind: EventKind; event: EventRow | null; teams: TeamOption[]; onClose: () => void; onSaved: () => void }) {
    const noun = NOUN[kind];
    const submit = useSubmit();
    const defaultBranch = useDefaultBranch();
    const [f, setF] = useState({
        title: event?.title ?? '', discipline: event?.discipline ?? '', eventDate: event?.eventDate ?? '', endDate: event?.endDate ?? '',
        startTime: event?.startTime?.slice(0, 5) ?? '', venue: event?.venue ?? '', teamId: event?.teamId ?? '', opponent: event?.opponent ?? '',
        homeAway: event?.homeAway ?? 'home', capacity: event?.capacity ? String(event.capacity) : '', entryFee: event && Number(event.entryFee) ? String(event.entryFee) : '',
        registrationDeadline: event?.registrationDeadline ?? '', notes: event?.notes ?? '',
        branchId: event ? (event.branchId ?? '') : defaultBranch,
    });
    const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF(v => ({ ...v, [k]: e.target.value }));
    const today = localDate();

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const err = firstError(
            check.text(f.title, 'Title', 3, 160),
            !f.eventDate ? 'Date is required.' : (f.eventDate < today && f.eventDate !== event?.eventDate ? 'Date cannot be in the past.' : ''),
            f.endDate && f.endDate < f.eventDate ? 'End date must be on or after the start date.' : '',
            kind === 'match' && !f.teamId ? 'Choose the team playing.' : '',
            kind === 'match' ? check.text(f.opponent, 'Opponent', 2, 120) : '',
            check.int(f.capacity, 'Capacity', 1, 10000, false),
            check.money(f.entryFee, 'Entry fee', 1000000),
            f.registrationDeadline && f.eventDate && f.registrationDeadline > f.eventDate ? 'Entries must close on or before the event date.' : '',
            kind === 'match' || !event || !f.capacity || Number(f.capacity) >= event.participants.length ? '' : `${event.participants.length} are already entered; capacity cannot be lower.`,
        );
        if (err) { submit.setError(err); return; }
        const body = { kind, ...f, branchId: f.branchId || null, ...(event ? { eventId: event.eventId } : {}), teamId: kind === 'match' ? f.teamId : null, opponent: kind === 'match' ? f.opponent : null, homeAway: kind === 'match' ? f.homeAway : null };
        if (await submit.run('/events', event ? 'PUT' : 'POST', body)) {
            void successDialog(event ? `${noun} updated` : `${noun} scheduled`);
            onSaved();
        }
    };

    return (
        <Modal title={event ? `Edit ${noun}` : `Schedule ${noun}`} onClose={onClose} maxWidth="560px">
            <form className="space-y-3" onSubmit={save} noValidate>
                <Field label="Title" required>
                    <input className="cs-input" maxLength={160} placeholder={kind === 'match' ? 'e.g. District League – Round 3' : `e.g. State ${noun} 2027`} value={f.title} onChange={set('title')} />
                </Field>
                {kind === 'match' && (
                    <div className="grid grid-cols-2 gap-3">
                        <Field label="Our team" required>
                            <select className="cs-input" value={f.teamId} onChange={set('teamId')}>
                                <option value="">Select team</option>
                                {teams.map(t => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}
                            </select>
                        </Field>
                        <Field label="Opponent" required>
                            <input className="cs-input" maxLength={120} placeholder="e.g. City Strikers" value={f.opponent} onChange={set('opponent')} />
                        </Field>
                    </div>
                )}
                <div className="grid grid-cols-3 gap-3">
                    <Field label="Date" required>
                        <input type="date" className="cs-input" min={event ? undefined : today} value={f.eventDate} onChange={set('eventDate')} />
                    </Field>
                    {kind === 'match' ? (
                        <Field label="Home / Away">
                            <select className="cs-input" value={f.homeAway} onChange={set('homeAway')}>
                                <option value="home">Home</option><option value="away">Away</option><option value="neutral">Neutral</option>
                            </select>
                        </Field>
                    ) : (
                        <Field label="End date">
                            <input type="date" className="cs-input" min={f.eventDate || today} value={f.endDate} onChange={set('endDate')} />
                        </Field>
                    )}
                    <Field label="Start time">
                        <input type="time" className="cs-input" value={f.startTime} onChange={set('startTime')} />
                    </Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <BranchField value={f.branchId} onChange={branchId => setF(v => ({ ...v, branchId }))} hint={kind === 'match' ? 'A match is saved under its team\'s branch.' : undefined} />
                    <Field label="Venue">
                        <input className="cs-input" maxLength={160} value={f.venue} onChange={set('venue')} />
                    </Field>
                    <Field label="Sport / discipline">
                        <input className="cs-input" maxLength={80} value={f.discipline} onChange={set('discipline')} />
                    </Field>
                </div>
                {kind !== 'match' && (
                    <div className="grid grid-cols-3 gap-3">
                        <Field label="Places">
                            <input className="cs-input" inputMode="numeric" placeholder="No limit" value={f.capacity} onChange={e => setF(v => ({ ...v, capacity: e.target.value.replace(/\D/g, '') }))} />
                        </Field>
                        <Field label="Entry fee (₹)">
                            <input className="cs-input" inputMode="decimal" placeholder="0" value={f.entryFee} onChange={e => setF(v => ({ ...v, entryFee: e.target.value.replace(/[^\d.]/g, '') }))} />
                        </Field>
                        <Field label="Entries close">
                            <input type="date" className="cs-input" max={f.eventDate || undefined} value={f.registrationDeadline} onChange={set('registrationDeadline')} />
                        </Field>
                    </div>
                )}
                <Field label="Notes">
                    <textarea className="cs-input" rows={2} maxLength={1000} value={f.notes} onChange={set('notes')} />
                </Field>
                <FormError error={submit.error} />
                <ModalActions busy={submit.busy} onCancel={onClose} submitLabel={event ? 'Save Changes' : `Schedule ${noun}`} />
            </form>
        </Modal>
    );
}

function EntriesModal({ event, onClose, onSaved }: { event: EventRow; onClose: () => void; onSaved: () => void }) {
    const { t } = useAcademyCategory();
    const { students, loading } = useActiveStudents();
    const submit = useSubmit();
    const [picked, setPicked] = useState<Record<string, string>>(Object.fromEntries(event.participants.map(p => [p.studentId, p.entryCategory ?? ''])));
    const [search, setSearch] = useState('');
    const full = event.capacity !== null && Object.keys(picked).length >= event.capacity;
    // Enter a whole team at once: its players are added with the team's name as their category (QA S-011)
    const { data: teamList } = useApi<Array<{ teamId: string; name: string; members: Array<{ studentId: string }> }>>('/teams');
    const enterTeam = (teamId: string) => {
        const team = (teamList ?? []).find(t => t.teamId === teamId);
        if (!team) return;
        const missing = team.members.filter(m => !(m.studentId in picked)).length;
        const room = event.capacity === null ? Infinity : event.capacity - Object.keys(picked).length;
        submit.setError(missing > room ? `Only ${Math.max(room, 0)} place${room === 1 ? '' : 's'} left: ${Math.max(room, 0)} of ${missing} ${team.name} players added.` : null);
        setPicked(p => {
            const next = { ...p };
            for (const m of team.members) {
                if (event.capacity !== null && Object.keys(next).length >= event.capacity) break; // places limit (QA S-031)
                if (!(m.studentId in next)) next[m.studentId] = team.name;
            }
            return next;
        });
    };

    const toggle = (id: string) => setPicked(p => {
        const next = { ...p };
        if (id in next) delete next[id]; else next[id] = '';
        return next;
    });
    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (event.capacity !== null && Object.keys(picked).length > event.capacity) { submit.setError(`Only ${event.capacity} places are available.`); return; }
        const participants = Object.entries(picked).map(([studentId, entryCategory]) => ({ studentId, entryCategory }));
        if (await submit.run('/events', 'PUT', { eventId: event.eventId, action: 'participants', participants })) {
            void successDialog('Entries saved');
            onSaved();
        }
    };
    const shown = students.filter(s => !search.trim() || studentName(s).toLowerCase().includes(search.trim().toLowerCase()));

    return (
        <Modal title={`Entries · ${event.title}`} onClose={onClose} maxWidth="560px">
            <form className="space-y-3" onSubmit={save}>
                {(teamList ?? []).some(t => t.members.length > 0) && (
                    <div className="flex items-center gap-2">
                        <select className="cs-input text-xs" value="" onChange={e => enterTeam(e.target.value)} aria-label="Enter a team">
                            <option value="">+ Enter a whole team…</option>
                            {(teamList ?? []).filter(t => t.members.length > 0).map(t => <option key={t.teamId} value={t.teamId}>{t.name} ({t.members.length})</option>)}
                        </select>
                    </div>
                )}
                <div className="flex items-center justify-between gap-3">
                    <input className="cs-input text-xs" placeholder={`Search ${t('studentPlural').toLowerCase()}…`} value={search} onChange={e => setSearch(e.target.value)} />
                    <span className="text-xs font-bold text-slate-600 whitespace-nowrap">{Object.keys(picked).length}{event.capacity ? ` / ${event.capacity}` : ''} selected</span>
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {loading && <div className="p-4 text-xs text-slate-400">Loading…</div>}
                    {!loading && shown.length === 0 && <div className="p-4 text-xs text-slate-400">No {t('studentPlural').toLowerCase()} found.</div>}
                    {shown.map(s => {
                        const on = s.studentId in picked;
                        return (
                            <div key={s.studentId} className="flex items-center gap-3 px-3 py-2">
                                <input type="checkbox" checked={on} disabled={!on && full} onChange={() => toggle(s.studentId)} />
                                <div className="flex-1 min-w-0 text-xs">
                                    <div className="font-bold text-slate-900 truncate">{studentName(s)}</div>
                                    <div className="text-slate-400">{s.enrollmentNumber}</div>
                                </div>
                                {on && (
                                    <input className="cs-input text-xs w-40" maxLength={80} placeholder="Category (optional)" value={picked[s.studentId]}
                                        onChange={e => setPicked(p => ({ ...p, [s.studentId]: e.target.value }))} />
                                )}
                            </div>
                        );
                    })}
                </div>
                <FormError error={submit.error} />
                <ModalActions busy={submit.busy} onCancel={onClose} submitLabel="Save Entries" />
            </form>
        </Modal>
    );
}

function ResultModal({ event, onClose, onSaved }: { event: EventRow; onClose: () => void; onSaved: () => void }) {
    const submit = useSubmit();
    const [ours, setOurs] = useState('');
    const [theirs, setTheirs] = useState('');
    const [result, setResult] = useState('');
    const [notes, setNotes] = useState('');
    const [results, setResults] = useState<Record<string, string>>(Object.fromEntries(event.participants.map(p => [p.studentId, p.result ?? ''])));
    const numeric = /^\d+$/.test(ours.trim()) && /^\d+$/.test(theirs.trim());
    const derived = numeric ? (Number(ours) > Number(theirs) ? 'won' : Number(ours) < Number(theirs) ? 'lost' : 'draw') : '';

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (event.kind === 'match') {
            const err = firstError(
                ours.trim() && theirs.trim() ? '' : 'Enter both scores.',
                numeric || result ? '' : 'Choose whether the match was won, lost or drawn.',
            );
            if (err) { submit.setError(err); return; }
        }
        if (!(await confirmDialog('Save the result?', 'The event is marked completed and can no longer be edited.', 'Save result'))) return;
        const body = event.kind === 'match'
            ? { eventId: event.eventId, action: 'complete', ourScore: ours.trim(), opponentScore: theirs.trim(), result: derived || result, notes }
            : { eventId: event.eventId, action: 'complete', notes, results: Object.entries(results).map(([studentId, r]) => ({ studentId, result: r })) };
        if (await submit.run('/events', 'PUT', body)) {
            void successDialog('Result saved');
            onSaved();
        }
    };

    return (
        <Modal title={`${event.kind === 'match' ? 'Score' : 'Results'} · ${event.title}`} onClose={onClose} maxWidth="500px">
            <form className="space-y-3" onSubmit={save} noValidate>
                {event.kind === 'match' ? (
                    <>
                        <div className="grid grid-cols-2 gap-3">
                            <Field label={event.teamName ?? 'Our score'} required hint="e.g. 3 or 182/6">
                                <input className="cs-input" maxLength={40} value={ours} onChange={e => setOurs(e.target.value)} />
                            </Field>
                            <Field label={event.opponent ?? 'Opponent'} required>
                                <input className="cs-input" maxLength={40} value={theirs} onChange={e => setTheirs(e.target.value)} />
                            </Field>
                        </div>
                        {numeric ? (
                            <p className="text-xs font-semibold text-slate-600">Result: <span className="capitalize">{derived}</span></p>
                        ) : (
                            <Field label="Result" required hint="Needed when scores are not plain numbers">
                                <select className="cs-input" value={result} onChange={e => setResult(e.target.value)}>
                                    <option value="">Select</option><option value="won">Won</option><option value="lost">Lost</option><option value="draw">Draw</option>
                                </select>
                            </Field>
                        )}
                    </>
                ) : event.participants.length === 0 ? (
                    <p className="text-xs text-slate-500">No one was entered. The event will be marked completed.</p>
                ) : (
                    <div className="space-y-2">
                        {event.participants.map(p => (
                            <div key={p.studentId} className="flex items-center gap-3">
                                <div className="flex-1 text-xs font-bold text-slate-900">{p.name}{p.entryCategory ? ` · ${p.entryCategory}` : ''}</div>
                                <input className="cs-input text-xs w-44" maxLength={40} list="result-options" placeholder="e.g. Gold, 4th" value={results[p.studentId]}
                                    onChange={e => setResults(r => ({ ...r, [p.studentId]: e.target.value }))} />
                            </div>
                        ))}
                        <datalist id="result-options">
                            {['Gold', 'Silver', 'Bronze', 'Winner', 'Runner-up', 'Participated'].map(o => <option key={o} value={o} />)}
                        </datalist>
                    </div>
                )}
                <Field label="Notes">
                    <textarea className="cs-input" rows={2} maxLength={1000} value={notes} onChange={e => setNotes(e.target.value)} />
                </Field>
                <FormError error={submit.error} />
                <ModalActions busy={submit.busy} onCancel={onClose} submitLabel="Save Result" />
            </form>
        </Modal>
    );
}
