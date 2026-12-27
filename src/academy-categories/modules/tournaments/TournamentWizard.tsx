'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Pencil, Plus, Swords, Trash2, Users } from 'lucide-react';
import Modal from '@/components/Modal';
import { api, useApi } from '@/lib/api';
import { confirmDialog } from '@/lib/dialogs';
import { useAcademyCategory } from '../../CategoryContext';
import { Field, FormError, Pill, localDate } from '../shared';
import TournamentForm, { type TournamentValues } from './TournamentForm';
import MatchTypeField from './MatchTypeField';
import StudentPicker from './StudentPicker';
import { dateLabel, matchTypeLabel, time12, type Candidate } from './types';

/** A student chosen in the wizard */
interface Person { studentId: string; name: string }
/** A team planned in step 2: an academy team (teamId) or a new one (name only) */
interface PlanTeam { key: string; teamId: string | null; name: string; players: Person[] }
/** A match planned in step 3 */
interface PlanMatch {
    key: string; title: string; matchType: string; eventDate: string; startTime: string; endTime: string; facilityId: string; venue: string;
    teamAKey: string; teamBKey: string; players: Array<Person & { side: 'a' | 'b' | '' }>;
}
interface AcademyTeam { teamId: string; name: string; branchId: string | null; isActive: boolean; members?: Array<{ studentId: string; name: string }> }
interface Facility { facilityId: string; name: string; branchId: string | null; isActive: boolean; openTime?: string; closeTime?: string }
type Plan = { teams?: PlanTeam[]; participants?: Person[]; matches?: PlanMatch[] };

let seq = 0;
const newKey = () => `k${Date.now().toString(36)}${(++seq).toString(36)}`;

/**
 * Create Tournament in three steps: 1 the tournament, 2 its teams with their players (or its participants), 3 its matches
 * with their players. Everything stays in this dialog until "Create tournament": the server then saves it all together
 * (POST /tournaments/setup), or nothing if any part is refused. Each step is checked by the server before the next opens.
 */
export default function TournamentWizard({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
    const { config } = useAcademyCategory();
    const [step, setStep] = useState(0);
    const [details, setDetails] = useState<TournamentValues | null>(null);
    const [teams, setTeams] = useState<PlanTeam[]>([]);
    const [participants, setParticipants] = useState<Person[]>([]);
    const [matches, setMatches] = useState<PlanMatch[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    /** A team filled in on step 2 but not yet added (its name), so Next can ask before it is lost */
    const teamDraft = useRef<string | null>(null);
    const team = details?.tournamentType === 'team';

    // Players are entered only when the tournament is published and its registration is open
    const today = localDate();
    const entryBlock = !details ? null : details.status === 'draft' ? 'This tournament will be saved as a draft, so players cannot be entered yet.'
        : details.registrationStart && today < details.registrationStart ? `Registration opens on ${dateLabel(details.registrationStart)}, so players cannot be entered yet.`
            : today > (details.registrationDeadline ?? details.startDate) ? 'Registration has closed, so players cannot be entered.' : null;

    const payload = (d: TournamentValues, plan: Plan = {}) => {
        const isTeam = d.tournamentType === 'team';
        const ts = plan.teams ?? teams, ps = plan.participants ?? participants, ms = plan.matches ?? matches;
        return {
            tournament: d,
            ...(isTeam
                ? { teams: ts.map(x => ({ key: x.key, ...(x.teamId ? { teamId: x.teamId } : { name: x.name }), studentIds: x.players.map(p => p.studentId) })) }
                : { participants: ps.map(p => p.studentId) }),
            matches: ms.map(m => ({
                title: m.title, matchType: m.matchType, eventDate: m.eventDate, startTime: m.startTime, endTime: m.endTime, facilityId: m.facilityId || null, venue: m.venue.trim() || null,
                ...(isTeam ? { teamAKey: m.teamAKey || null, teamBKey: m.teamBKey || null } : { players: m.players.map(p => ({ studentId: p.studentId, side: p.side || null })) }),
            })),
        };
    };
    /** Asks the server to check the plan without saving; returns its message, or null when everything is fine */
    const check = async (d: TournamentValues, plan?: Plan) => {
        try { await api('/tournaments/setup', { method: 'POST', body: JSON.stringify({ ...payload(d, plan), dryRun: true }) }); return null; }
        catch (err) { return (err as Error).message; }
    };

    const nextFromDetails = async (values: TournamentValues) => {
        // A different type, sport, age group or branch makes the teams, players and matches chosen so far invalid
        const changed = Boolean(details) && (['tournamentType', 'discipline', 'ageGroup', 'branchId'] as const).some(k => details![k] !== values[k]);
        const planned = teams.length + participants.length + matches.length > 0;
        const problem = await check(values, changed ? { teams: [], participants: [], matches: [] } : undefined);
        if (problem) return problem;
        if (changed && planned) {
            if (!(await confirmDialog('Start teams and matches again?', 'The type, sport, age group or branch changed, so the teams, players and matches chosen so far will be cleared.', 'Continue', { icon: 'warning', cancelText: 'Go back' }))) return null;
            setTeams([]); setParticipants([]); setMatches([]);
        }
        setDetails(values);
        setError(null);
        setStep(1);
        return null;
    };
    const nextFromPlayers = async () => {
        if (!details) return;
        if (team && teamDraft.current && !(await confirmDialog(`"${teamDraft.current}" is not added yet`, 'Press Create team to add it, or continue without it.', 'Continue without it', { icon: 'warning', cancelText: 'Go back' }))) return;
        setBusy(true);
        const problem = await check(details);
        setBusy(false);
        setError(problem);
        if (!problem) setStep(2);
    };
    const create = async () => {
        if (!details) return;
        setBusy(true); setError(null);
        try {
            const res = await api<{ tournamentId: string }>('/tournaments/setup', { method: 'POST', body: JSON.stringify(payload(details)) });
            onDone(res.tournamentId);
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setBusy(false);
        }
    };
    const close = async () => {
        if (step > 0 && !(await confirmDialog('Discard this tournament?', 'Nothing has been saved yet. Closing now discards the tournament, its teams and its matches.', 'Discard', { icon: 'warning', cancelText: 'Keep editing' }))) return;
        onClose();
    };

    const labels = ['Tournament details', team ? 'Teams' : details ? 'Participants' : 'Teams / Participants', 'Matches'];
    const entryCount = entryBlock ? 0 : team ? teams.reduce((n, x) => n + x.players.length, 0) : participants.length;

    return (
        <Modal title={details ? `Create Tournament: ${details.title}` : 'Create Tournament'} onClose={close} maxWidth="780px">
            <div className="space-y-4">
                <div className="flex gap-2">
                    {labels.map((label, i) => {
                        const done = i < step, current = i === step;
                        return (
                            <button key={i} type="button" disabled={!done || busy} onClick={() => { setError(null); setStep(i); }}
                                className="flex-1 flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition disabled:cursor-default"
                                style={{ background: current ? config.accentSoft : done ? '#ECFDF5' : '#F8FAFC', borderColor: current ? config.accentColor : done ? '#A7F3D0' : '#E2E8F0', color: current ? config.accentColor : done ? '#059669' : '#64748B' }}>
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ background: done ? '#059669' : current ? config.accentColor : '#94A3B8' }}>
                                    {done ? <Check size={12} /> : i + 1}
                                </span>
                                <span className="truncate">{label}</span>
                            </button>
                        );
                    })}
                </div>

                {/* Kept mounted, so going back shows what was typed */}
                <div hidden={step !== 0}>
                    <TournamentForm bare submitLabel="Next" onClose={close} onSaved={() => undefined} onValues={nextFromDetails} />
                </div>
                {step === 1 && details && (team
                    ? <TeamsStep d={details} teams={teams} setTeams={setTeams} matches={matches} entryBlock={entryBlock} onDraft={v => { teamDraft.current = v; }} onChange={() => setError(null)} />
                    : <ParticipantsStep d={details} participants={participants} setParticipants={p => { setParticipants(p); setError(null); }} entryBlock={entryBlock} matches={matches} />)}
                {step === 2 && details && (
                    <MatchesStep d={details} teams={teams} participants={entryBlock ? [] : participants} matches={matches} entryBlock={entryBlock}
                        onSave={async m => {
                            const next = matches.some(x => x.key === m.key) ? matches.map(x => (x.key === m.key ? m : x)) : [...matches, m];
                            const problem = await check(details, { matches: next });
                            if (!problem) { setMatches(next); setError(null); }
                            return problem;
                        }}
                        onRemove={key => { setMatches(ms => ms.filter(m => m.key !== key)); setError(null); }} />
                )}

                {step > 0 && details && (
                    <>
                        <FormError error={error} />
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                            <button type="button" className="btn-secondary text-xs" disabled={busy} onClick={() => { setError(null); setStep(step - 1); }}>Back</button>
                            {step === 2 && (
                                <span className="text-[11px] text-slate-500">
                                    Saves the tournament{team ? `, ${teams.length} team${teams.length === 1 ? '' : 's'}` : ''}, {entryCount} entr{entryCount === 1 ? 'y' : 'ies'} and {matches.length} match{matches.length === 1 ? '' : 'es'} together.
                                </span>
                            )}
                            <button type="button" className="btn-primary text-xs" disabled={busy} style={{ backgroundColor: config.accentColor, borderColor: config.accentColor }}
                                onClick={() => (step === 1 ? nextFromPlayers() : create())}>
                                {busy ? (step === 2 ? 'Creating…' : 'Checking…') : step === 1 ? 'Next: Matches' : 'Create tournament'}
                            </button>
                        </div>
                    </>
                )}
            </div>
        </Modal>
    );
}

/** Students who may enter a tournament with these details (before it exists) */
function useCandidates(d: TournamentValues) {
    const qs = new URLSearchParams({ candidates: '1', discipline: d.discipline, startDate: d.startDate, ...(d.ageGroup ? { ageGroup: d.ageGroup } : {}), ...(d.branchId ? { branchId: d.branchId } : {}) });
    return useApi<Candidate[]>(`/tournaments/setup?${qs.toString()}`);
}

const toggled = (s: Set<string>, id: string) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; };

/** Step 2 (team tournament): plan new teams with their players, or academy teams. */
function TeamsStep({ d, teams, setTeams, matches, entryBlock, onDraft, onChange }: {
    d: TournamentValues; teams: PlanTeam[]; setTeams: React.Dispatch<React.SetStateAction<PlanTeam[]>>; matches: PlanMatch[]; entryBlock: string | null;
    onDraft: (name: string | null) => void; onChange: () => void;
}) {
    const { data: candidates } = useCandidates(d);
    const { data: academyTeams } = useApi<AcademyTeam[]>('/teams');
    const [mode, setMode] = useState<'new' | 'existing'>('new');
    const [name, setName] = useState('');
    const [existing, setExisting] = useState('');
    const [picked, setPicked] = useState<Set<string>>(new Set());
    const [error, setError] = useState<string | null>(null);
    const [editingKey, setEditingKey] = useState<string | null>(null);
    const [nameError, setNameError] = useState<string | null>(null);
    const { config } = useAcademyCategory();
    useEffect(() => {
        const pending = editingKey || name.trim() || existing || picked.size > 0;
        onDraft(pending ? (name.trim() || teams.find(x => x.key === editingKey)?.name || 'The team you started') : null);
        return () => onDraft(null);
    });
    const names = useMemo(() => new Map([...teams.flatMap(x => x.players.map(p => [p.studentId, p.name] as const)), ...(candidates ?? []).map(c => [c.studentId, c.name] as const)]), [candidates, teams]);
    // Students in another planned team (the team being edited keeps its own players selectable)
    const taken = useMemo(() => new Map(teams.filter(x => x.key !== editingKey).flatMap(x => x.players.map(p => [p.studentId, x.name] as const))), [teams, editingKey]);
    const available = (academyTeams ?? []).filter(x => x.isActive && (!d.branchId || !x.branchId || x.branchId === d.branchId) && !teams.some(p => p.teamId === x.teamId && p.key !== editingKey));
    const full = Boolean(d.capacity && teams.length >= d.capacity) && !editingKey;
    // Academy teams bring players only when they can be entered; new teams always keep theirs on the roster
    const canPick = mode === 'new' || !entryBlock;
    const inMatch = new Set(matches.flatMap(m => [m.teamAKey, m.teamBKey]).filter(Boolean));

    const chooseExisting = (teamId: string) => {
        setExisting(teamId); setError(null);
        // Its roster players who may enter, ticked ready
        const eligible = new Set((candidates ?? []).filter(c => c.eligible).map(c => c.studentId));
        const roster = (academyTeams ?? []).find(x => x.teamId === teamId)?.members ?? [];
        setPicked(entryBlock ? new Set() : new Set(roster.map(m => m.studentId).filter(id => eligible.has(id) && !taken.has(id))));
    };
    const add = (e: React.FormEvent) => {
        e.preventDefault();
        const teamName = mode === 'new' ? name.trim() : available.find(x => x.teamId === existing)?.name ?? '';
        if (mode === 'new' && teamName.length < 2) { setNameError(teamName ? 'Team name must be at least 2 characters.' : 'Enter a team name.'); return; }
        if (mode === 'existing' && !existing) { setNameError('Choose an academy team.'); return; }
        if (teams.some(x => x.key !== editingKey && x.name.toLowerCase() === teamName.toLowerCase())) { setNameError(`A team called "${teamName}" is already added.`); return; }
        if (mode === 'new' && (academyTeams ?? []).some(x => x.name.toLowerCase() === teamName.toLowerCase() && (!d.branchId || !x.branchId || x.branchId === d.branchId))) {
            setNameError(`The academy already has a team called "${teamName}". Switch to Academy team to use it, or choose another name.`); return;
        }
        const players = [...picked].map(studentId => ({ studentId, name: names.get(studentId) ?? 'Student' }));
        const saved = { key: editingKey ?? newKey(), teamId: mode === 'existing' ? existing : null, name: teamName, players };
        setTeams(ts => (editingKey ? ts.map(x => (x.key === editingKey ? saved : x)) : [...ts, saved]));
        reset(); onChange();
    };
    const reset = () => { setEditingKey(null); setName(''); setExisting(''); setPicked(new Set()); setError(null); setNameError(null); };
    const startEdit = (x: PlanTeam) => {
        setEditingKey(x.key); setMode(x.teamId ? 'existing' : 'new'); setName(x.teamId ? '' : x.name); setExisting(x.teamId ?? '');
        setPicked(new Set(x.players.map(p => p.studentId))); setError(null); setNameError(null);
    };

    return (
        <div className="space-y-4">
            {entryBlock && <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">{entryBlock} Players chosen for a new team go on its roster; enter them from the Entries tab once registration is open.</p>}
            <div>
                <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Teams ({teams.length}{d.capacity ? ` of ${d.capacity}` : ''})</div>
                {teams.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">No teams yet. Add the first team below.</div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {teams.map(x => (
                            <div key={x.key} className={`rounded-xl border p-3 ${editingKey === x.key ? 'border-indigo-300 bg-indigo-50/40' : 'border-slate-200 bg-white'}`}>
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <div className="font-bold text-sm truncate">{x.name}</div>
                                        <div className="text-[11px] text-slate-500">{x.teamId ? 'Academy team' : 'New team'} · {x.players.length} player{x.players.length === 1 ? '' : 's'}</div>
                                    </div>
                                    <div className="flex shrink-0 gap-1.5">
                                        <button type="button" title="Edit team" aria-label={`Edit ${x.name}`} onClick={() => startEdit(x)}
                                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"><Pencil size={13} /></button>
                                        <button type="button" title={inMatch.has(x.key) ? 'Remove its matches first' : 'Remove team'} aria-label={`Remove ${x.name}`} disabled={inMatch.has(x.key)}
                                            onClick={() => { setTeams(ts => ts.filter(t => t.key !== x.key)); if (editingKey === x.key) reset(); onChange(); }}
                                            className="rounded-lg border border-red-100 p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-40"><Trash2 size={13} /></button>
                                    </div>
                                </div>
                                <div className="mt-1 text-xs text-slate-700 line-clamp-2">{x.players.map(p => p.name).join(', ') || 'No players chosen'}</div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {full ? <p className="text-xs text-slate-500">The maximum of {d.capacity} teams is reached.</p> : (
                <form onSubmit={add} noValidate className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-4 py-3">
                        <div>
                            <div className="text-sm font-extrabold text-slate-900">{editingKey ? 'Edit team' : 'Add a team'}</div>
                            <div className="text-[11px] text-slate-500">{mode === 'new' ? 'A new team is created with the tournament.' : 'Use a team that already exists in the academy.'}</div>
                        </div>
                        <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5" role="tablist" aria-label="Team source">
                            {(['new', 'existing'] as const).map(m => (
                                <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(null); setNameError(null); setPicked(new Set()); setExisting(''); }}
                                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${mode === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>
                                    {m === 'new' ? 'New team' : 'Academy team'}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="space-y-4 p-4">
                        <FormError error={error} />
                        {mode === 'new' ? (
                            <Field label="Team name" required>
                                <input className="cs-input" maxLength={120} value={name} aria-invalid={Boolean(nameError)} style={nameError ? { borderColor: '#FCA5A5' } : undefined}
                                    onChange={e => { setName(e.target.value); setNameError(null); setError(null); }} placeholder="e.g. Pune Tigers U-14" />
                                {nameError && <div className="mt-1 text-xs font-semibold text-red-600">{nameError}</div>}
                            </Field>
                        ) : (
                            <Field label="Academy team" required hint={entryBlock ? undefined : 'Its roster players who may enter are ticked for you.'}>
                                <select className="cs-input" value={existing} onChange={e => { chooseExisting(e.target.value); setNameError(null); }} style={nameError ? { borderColor: '#FCA5A5' } : undefined}>
                                    <option value="">{!academyTeams ? 'Loading…' : available.length ? 'Choose a team…' : 'No other academy teams'}</option>
                                    {available.map(x => <option key={x.teamId} value={x.teamId}>{x.name}</option>)}
                                </select>
                                {nameError && <div className="mt-1 text-xs font-semibold text-red-600">{nameError}</div>}
                            </Field>
                        )}
                        <div>
                            <div className="mb-1.5 text-xs font-semibold text-slate-700">Players <span className="font-normal text-slate-500">{entryBlock ? '(team roster only)' : '(entered and approved when the tournament is created)'}</span></div>
                            {canPick ? <StudentPicker candidates={candidates} picked={picked} taken={taken} branchId={d.branchId} showCount={false} onToggle={c => setPicked(s => toggled(s, c.studentId))} />
                                : <p className="text-xs text-slate-500">Players of an academy team can be entered once registration is open.</p>}
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3">
                        <span className="text-xs text-slate-500">{picked.size ? `${picked.size} player${picked.size === 1 ? '' : 's'} selected` : 'You can add players now or later.'}</span>
                        <div className="flex gap-2">
                            {(editingKey || name || existing || picked.size > 0) && <button type="button" className="btn-secondary text-xs" onClick={reset}>{editingKey ? 'Cancel edit' : 'Clear'}</button>}
                            <button type="submit" className="btn-primary text-xs inline-flex items-center gap-1.5" style={{ backgroundColor: config.accentColor, borderColor: config.accentColor }}>
                                {editingKey ? <><Check size={14} /> Save team</> : <><Plus size={14} /> {mode === 'new' ? 'Create team' : 'Add team'}</>}
                            </button>
                        </div>
                    </div>
                </form>
            )}
        </div>
    );
}

/** Step 2 (individual tournament): choose the participants. */
function ParticipantsStep({ d, participants, setParticipants, entryBlock, matches }: { d: TournamentValues; participants: Person[]; setParticipants: (p: Person[]) => void; entryBlock: string | null; matches: PlanMatch[] }) {
    const { data: candidates } = useCandidates(d);
    const picked = new Set(participants.map(p => p.studentId));
    const inMatch = new Set(matches.flatMap(m => m.players.map(p => p.studentId)));
    const full = Boolean(d.capacity && participants.length >= d.capacity);
    const toggle = (c: Candidate) => {
        if (picked.has(c.studentId)) {
            if (inMatch.has(c.studentId)) return; // in a match: remove the match first
            setParticipants(participants.filter(p => p.studentId !== c.studentId));
        } else if (!full) {
            setParticipants([...participants, { studentId: c.studentId, name: c.name }]);
        }
    };
    if (entryBlock) return <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">{entryBlock} Register participants from the Entries tab once registration is open. You can still plan matches in the next step.</p>;
    return (
        <div className="space-y-3">
            <div className="text-xs text-slate-500">
                Tick the students taking part{d.capacity ? ` (up to ${d.capacity})` : ''}. They are entered and approved when the tournament is created{d.entryFee > 0 ? ', each with the entry fee invoice' : ''}.
                {inMatch.size > 0 && ' Players already in a match stay ticked; remove the match first to take them out.'}
            </div>
            <StudentPicker candidates={candidates} picked={picked} onToggle={toggle} branchId={d.branchId} />
            {full && <div className="text-xs font-semibold text-amber-700">All {d.capacity} places are filled.</div>}
        </div>
    );
}

/** Step 3: plan matches. Team matches take each team's players; individual matches take chosen participants with optional sides. */
function MatchesStep({ d, teams, participants, matches, entryBlock, onSave, onRemove }: {
    d: TournamentValues; teams: PlanTeam[]; participants: Person[]; matches: PlanMatch[]; entryBlock: string | null;
    onSave: (m: PlanMatch) => Promise<string | null>; onRemove: (key: string) => void;
}) {
    const team = d.tournamentType === 'team';
    const { data: facilities } = useApi<Facility[]>('/facilities');
    const today = localDate();
    const firstDay = today >= d.startDate && today <= d.endDate ? today : d.startDate;
    const blank = (n: number, keep?: Partial<PlanMatch>): PlanMatch => ({
        key: newKey(), title: `Match ${n}`, matchType: team ? 'league' : 'round', eventDate: firstDay, startTime: '10:00', endTime: '11:00', facilityId: '', venue: d.venue ?? '',
        teamAKey: '', teamBKey: '', players: [], ...keep,
    });
    const [f, setF] = useState<PlanMatch>(() => blank(matches.length + 1));
    const [editingKey, setEditingKey] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const set = <K extends keyof PlanMatch>(k: K, value: PlanMatch[K]) => { setError(null); setF(p => ({ ...p, [k]: value })); };
    const usable = (facilities ?? []).filter(x => x.isActive && (!d.branchId || !x.branchId || x.branchId === d.branchId));
    const teamName = (key: string) => teams.find(x => x.key === key)?.name ?? 'To be decided';
    const playersOf = (key: string) => (entryBlock ? 0 : teams.find(x => x.key === key)?.players.length ?? 0);
    const sideOf = (id: string) => f.players.find(p => p.studentId === id);

    const add = async (e: React.FormEvent) => {
        e.preventDefault();
        if (f.title.trim().length < 3) { setError('Match name must be at least 3 characters.'); return; }
        if (!f.matchType.trim()) { setError('Match type is required.'); return; }
        if (matches.some(m => m.key !== editingKey && m.title.trim().toLowerCase() === f.title.trim().toLowerCase())) { setError(`There is already a match called "${f.title.trim()}".`); return; }
        if (f.endTime <= f.startTime) { setError('End time must be after the start time.'); return; }
        if (f.eventDate < d.startDate || f.eventDate > d.endDate) { setError(`The match must be played between ${dateLabel(d.startDate)} and ${dateLabel(d.endDate)}.`); return; }
        if (team && (f.matchType === 'league' || f.matchType === 'friendly') && (!f.teamAKey || !f.teamBKey)) { setError('Choose Team A and Team B for a league or friendly match.'); return; }
        setBusy(true);
        const problem = await onSave({ ...f, title: f.title.trim() });
        setBusy(false);
        if (problem) { setError(problem); return; }
        const count = editingKey ? matches.length : matches.length + 1;
        setEditingKey(null);
        setF(blank(count + 1, { eventDate: f.eventDate, facilityId: f.facilityId, venue: f.venue, matchType: f.matchType }));
    };
    const startEdit = (m: PlanMatch) => { setEditingKey(m.key); setF({ ...m }); setError(null); };
    const cancelEdit = () => { setEditingKey(null); setF(blank(matches.length + 1)); setError(null); };

    return (
        <div className="space-y-4">
            <div>
                <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Matches ({matches.length})</div>
                {matches.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">No matches yet. Add them below, or create the tournament now and add matches later.</div>
                ) : (
                    <div className="max-h-[180px] overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                        {matches.map(m => {
                            const count = team ? playersOf(m.teamAKey) + playersOf(m.teamBKey) : m.players.length;
                            return (
                                <div key={m.key} className="flex items-center gap-3 px-3 py-2 text-sm">
                                    <Swords size={14} className="text-slate-400 shrink-0" />
                                    <div className="flex-1 min-w-0">
                                        <div className="font-semibold truncate">{m.title} <span className="text-[11px] font-normal text-slate-500">· {matchTypeLabel(m.matchType)}</span></div>
                                        <div className="text-[11px] text-slate-500 truncate">
                                            {dateLabel(m.eventDate)} · {time12(m.startTime)}–{time12(m.endTime)}{m.facilityId ? ` · ${usable.find(x => x.facilityId === m.facilityId)?.name ?? 'Facility'}` : m.venue ? ` · ${m.venue}` : ''}
                                            {team ? ` · ${teamName(m.teamAKey)} vs ${teamName(m.teamBKey)}` : ''}
                                        </div>
                                    </div>
                                    <Pill tone={count ? 'green' : 'slate'}>{count} player{count === 1 ? '' : 's'}</Pill>
                                    <button type="button" title="Edit match" aria-label={`Edit ${m.title}`} onClick={() => startEdit(m)} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"><Pencil size={13} /></button>
                                    <button type="button" title="Remove match" aria-label={`Remove ${m.title}`} onClick={() => { onRemove(m.key); if (editingKey === m.key) cancelEdit(); }} className="rounded-lg border border-red-100 p-1.5 text-red-600 hover:bg-red-50"><Trash2 size={13} /></button>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            <form onSubmit={add} noValidate className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2 text-xs font-bold text-slate-700">{editingKey ? `Edit ${matches.find(m => m.key === editingKey)?.title ?? 'match'}` : 'Add a match'}</div>
                <div className="sm:col-span-2"><FormError error={error} /></div>
                <Field label="Match name / number" required><input className="cs-input" maxLength={160} value={f.title} onChange={e => set('title', e.target.value)} /></Field>
                <Field label="Match type" required><MatchTypeField value={f.matchType} onChange={v => set('matchType', v)} /></Field>
                <Field label="Match date" required hint={`${dateLabel(d.startDate)} – ${dateLabel(d.endDate)}`}><input type="date" className="cs-input" min={d.startDate} max={d.endDate} value={f.eventDate} onChange={e => set('eventDate', e.target.value)} /></Field>
                <div className="grid grid-cols-2 gap-2">
                    <Field label="Start" required><input type="time" className="cs-input" value={f.startTime} onChange={e => set('startTime', e.target.value)} /></Field>
                    <Field label="End" required><input type="time" className="cs-input" value={f.endTime} onChange={e => set('endTime', e.target.value)} /></Field>
                </div>
                <Field label="Facility" hint="Booked for this time; clashes are refused.">
                    <select className="cs-input" value={f.facilityId} onChange={e => set('facilityId', e.target.value)}>
                        <option value="">No facility (venue only)</option>
                        {usable.map(x => <option key={x.facilityId} value={x.facilityId}>{x.name}{x.openTime ? ` (${x.openTime.slice(0, 5)}–${x.closeTime?.slice(0, 5)})` : ''}</option>)}
                    </select>
                </Field>
                <Field label="Venue"><input className="cs-input" maxLength={160} value={f.venue} onChange={e => set('venue', e.target.value)} /></Field>
                {team ? (
                    <>
                        {(['teamAKey', 'teamBKey'] as const).map((k, i) => (
                            <Field key={k} label={i === 0 ? 'Team A' : 'Team B'} hint={f[k] ? `${playersOf(f[k])} player(s) go into the match` : 'Empty: to be decided (knockout rounds).'}>
                                <select className="cs-input" value={f[k]} onChange={e => set(k, e.target.value)} aria-label={i === 0 ? 'Team A' : 'Team B'}>
                                    <option value="">To be decided</option>
                                    {teams.filter(x => x.key !== (i === 0 ? f.teamBKey : f.teamAKey)).map(x => <option key={x.key} value={x.key}>{x.name}</option>)}
                                </select>
                            </Field>
                        ))}
                        {teams.length < 2 && <p className="sm:col-span-2 text-[11px] text-slate-500 flex items-center gap-1"><Users size={12} /> Add at least two teams in step 2 to pair them here.</p>}
                    </>
                ) : (
                    <div className="sm:col-span-2">
                        <div className="mb-1 text-xs font-semibold text-slate-700">Players in this match</div>
                        <div className="max-h-[200px] overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                            {participants.length === 0 ? <div className="p-3 text-sm text-slate-500">{entryBlock ? 'Players can be added from the Matches tab once participants are registered.' : 'No participants chosen in step 2.'}</div> : participants.map(p => {
                                const on = sideOf(p.studentId);
                                return (
                                    <div key={p.studentId} className={`flex items-center gap-3 px-3 py-2 ${on ? 'bg-indigo-50/40' : ''}`}>
                                        <input type="checkbox" checked={Boolean(on)} aria-label={`Select ${p.name}`}
                                            onChange={() => set('players', on ? f.players.filter(x => x.studentId !== p.studentId) : [...f.players, { ...p, side: '' }])} />
                                        <div className="flex-1 min-w-0 text-sm font-semibold truncate">{p.name}</div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
                <div className="sm:col-span-2 flex justify-end">
                    {editingKey && <button type="button" className="btn-secondary text-xs mr-2" onClick={cancelEdit} disabled={busy}>Cancel edit</button>}
                    <button type="submit" className="btn-secondary text-xs inline-flex items-center gap-1.5" disabled={busy}>{busy ? 'Checking…' : editingKey ? <><Check size={13} /> Save match</> : <><Plus size={13} /> Add match</>}</button>
                </div>
            </form>
        </div>
    );
}
