'use client';

import { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, UserMinus, UserPlus, Users } from 'lucide-react';
import Modal from '@/components/Modal';
import { api, useApi } from '@/lib/api';
import { confirmDialog, errorDialog, successDialog } from '@/lib/dialogs';
import { useAcademyCategory } from '../../CategoryContext';
import { Empty, Field, FormError, LoadError, Loading, ModalActions, Pill, useSubmit } from '../shared';
import StudentPicker from './StudentPicker';
import { useTournamentManager, type Candidate, type TournamentDetail } from './types';

interface TeamPlayer { studentId: string; name: string; enrollmentNumber: string; entryStatus?: string }
interface Team {
    teamId: string; name: string; discipline: string | null; ageGroup: string | null; branchName: string | null; coachName: string | null; rosterSize: number;
    players: TeamPlayer[]; notEntered: TeamPlayer[];
}
interface TeamsResponse { entriesOpen: boolean; teams: Team[]; available: Array<{ teamId: string; name: string; branchName: string | null }> }

const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('') || 'T';

/**
 * Teams of a team tournament: create a team here or add an academy team, add players to a team at any time (they go on
 * its roster and are entered, approved, while registration is open), enter roster players, rename, remove players and teams.
 */
export default function TeamsTab({ t, onChanged }: { t: TournamentDetail; onChanged: () => void }) {
    const { config } = useAcademyCategory();
    const manage = useTournamentManager() && t.canEdit && t.status === 'scheduled';
    const { data, error, reload } = useApi<TeamsResponse>(t.tournamentType === 'team' ? `/tournaments/teams?tournamentId=${t.tournamentId}` : null);
    const [modal, setModal] = useState<{ kind: 'new' | 'academy' } | { kind: 'players' | 'rename'; team: Team } | null>(null);
    const done = (title?: string, text?: string) => { setModal(null); reload(); onChanged(); if (title) void successDialog(title, text); };

    if (t.tournamentType !== 'team') return <Empty title="Individual tournament" text="Players take part on their own, so there are no teams. Register students in the Participants / Entries tab." />;
    if (error && !data) return <LoadError error={error} />;
    if (!data) return <Loading />;

    const full = Boolean(t.capacity && data.teams.length >= t.capacity);
    const entered = data.teams.reduce((n, x) => n + x.players.length, 0);
    const removePlayer = async (team: Team, p: TeamPlayer) => {
        if (!(await confirmDialog(`Remove ${p.name} from ${team.name}?`, 'Their entry is cancelled: an unpaid entry fee invoice is voided and they are taken off upcoming matches. They stay on the academy team roster.', 'Remove player', { icon: 'warning', cancelText: 'Keep' }))) return;
        try {
            await api('/tournaments/entries', { method: 'PUT', body: JSON.stringify({ tournamentId: t.tournamentId, studentIds: [p.studentId], action: 'cancel' }) });
            done();
        } catch (err) { void errorDialog((err as Error).message, 'Player not removed'); }
    };
    const enterRoster = async (team: Team, players: TeamPlayer[]) => {
        try {
            await api('/tournaments/teams', { method: 'PUT', body: JSON.stringify({ tournamentId: t.tournamentId, teamId: team.teamId, action: 'add_players', studentIds: players.map(p => p.studentId) }) });
            done(players.length === 1 ? 'Player entered' : 'Players entered');
        } catch (err) { void errorDialog((err as Error).message, 'Not entered'); }
    };
    const removeTeam = async (team: Team) => {
        if (!(await confirmDialog(`Remove ${team.name} from this tournament?`, 'Only a team without entered players and matches can be removed. The academy team itself is kept.', 'Remove team', { icon: 'warning', cancelText: 'Keep' }))) return;
        try {
            await api(`/tournaments/teams?tournamentId=${t.tournamentId}&teamId=${team.teamId}`, { method: 'DELETE' });
            done();
        } catch (err) { void errorDialog((err as Error).message, 'Team not removed'); }
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <div className="text-sm font-extrabold text-slate-900">Teams <span className="font-semibold text-slate-500">({data.teams.length}{t.capacity ? ` of ${t.capacity}` : ''})</span></div>
                    <div className="text-xs text-slate-500">{entered} player{entered === 1 ? '' : 's'} entered across all teams</div>
                </div>
                {manage && (
                    <div className="flex flex-wrap gap-2">
                        <button type="button" className="btn-secondary text-xs inline-flex items-center gap-1.5" disabled={full || data.available.length === 0} onClick={() => setModal({ kind: 'academy' })}
                            title={full ? 'The tournament is full' : data.available.length === 0 ? 'No other academy teams' : undefined}><Users size={14} /> Add academy team</button>
                        <button type="button" className="btn-primary text-xs inline-flex items-center gap-1.5" disabled={full} onClick={() => setModal({ kind: 'new' })}
                            style={{ backgroundColor: config.accentColor, borderColor: config.accentColor }} title={full ? 'The tournament is full' : undefined}><Plus size={14} /> New team</button>
                    </div>
                )}
            </div>

            {manage && !data.entriesOpen && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    {t.isDraft ? 'This tournament is a draft.' : 'Registration is not open.'} Players you add now go on the team roster; enter them here once {t.isDraft ? 'the tournament is published' : 'registration opens'}.
                </p>
            )}

            {data.teams.length === 0 ? (
                <Empty title="No teams yet" text={manage ? 'Create a team or add an academy team, then add its players.' : 'No teams have been added to this tournament.'} />
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {data.teams.map(team => (
                        <div key={team.teamId} className="cs-card overflow-hidden" data-focus-id={team.teamId}>
                            <div className="flex items-start gap-3 border-b border-slate-100 p-4">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold text-white" style={{ background: config.accentColor }}>{initialsOf(team.name)}</div>
                                <div className="min-w-0 flex-1">
                                    <div className="truncate font-extrabold text-slate-900">{team.name}</div>
                                    <div className="truncate text-xs text-slate-500">{[team.branchName, team.coachName ? `Coach ${team.coachName}` : null, team.ageGroup].filter(Boolean).join(' · ') || 'Academy team'}</div>
                                </div>
                                {manage && (
                                    <div className="flex shrink-0 gap-1.5">
                                        <IconButton title="Add players" onClick={() => setModal({ kind: 'players', team })}><UserPlus size={14} /></IconButton>
                                        <IconButton title="Rename team" onClick={() => setModal({ kind: 'rename', team })}><Pencil size={14} /></IconButton>
                                        <IconButton title="Remove team" tone="red" onClick={() => removeTeam(team)}><Trash2 size={14} /></IconButton>
                                    </div>
                                )}
                            </div>
                            <div className="p-4 space-y-3">
                                <div>
                                    <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500">
                                        <span>Entered players ({team.players.length})</span>
                                        <span className="normal-case font-semibold">Roster {team.rosterSize}</span>
                                    </div>
                                    {team.players.length === 0 ? (
                                        <div className="rounded-lg border border-dashed border-slate-200 px-3 py-2.5 text-xs text-slate-500">
                                            No players entered yet.{manage && <> <button type="button" className="font-semibold text-indigo-700 hover:underline" onClick={() => setModal({ kind: 'players', team })}>Add players</button></>}
                                        </div>
                                    ) : (
                                        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                                            {team.players.map(p => (
                                                <li key={p.studentId} className="flex items-center gap-2 px-3 py-2">
                                                    <div className="min-w-0 flex-1">
                                                        <div className="truncate text-sm font-semibold text-slate-800">{p.name}</div>
                                                        <div className="font-mono text-[11px] text-slate-500">{p.enrollmentNumber}</div>
                                                    </div>
                                                    {p.entryStatus === 'pending' && <Pill tone="amber">pending</Pill>}
                                                    {manage && <IconButton title={`Remove ${p.name}`} tone="red" onClick={() => removePlayer(team, p)}><UserMinus size={13} /></IconButton>}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                                {team.notEntered.length > 0 && (
                                    <div>
                                        <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500">
                                            <span>On the roster, not entered ({team.notEntered.length})</span>
                                            {manage && data.entriesOpen && team.notEntered.length > 1 && (
                                                <button type="button" className="normal-case text-xs font-semibold text-indigo-700 hover:underline" onClick={() => enterRoster(team, team.notEntered)}>Enter all</button>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap gap-1.5">
                                            {team.notEntered.map(p => (
                                                <span key={p.studentId} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700">
                                                    {p.name}
                                                    {manage && data.entriesOpen && <button type="button" className="font-semibold text-indigo-700 hover:underline" onClick={() => enterRoster(team, [p])} aria-label={`Enter ${p.name}`}>Enter</button>}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {modal?.kind === 'new' && <TeamModal t={t} teams={data.teams} entriesOpen={data.entriesOpen} onClose={() => setModal(null)} onSaved={msg => done('Team created', msg)} />}
            {modal?.kind === 'players' && <TeamModal t={t} teams={data.teams} entriesOpen={data.entriesOpen} team={modal.team} onClose={() => setModal(null)} onSaved={msg => done('Players added', msg)} />}
            {modal?.kind === 'academy' && <AcademyTeamModal t={t} available={data.available} onClose={() => setModal(null)} onSaved={() => done('Team added', 'Its roster players are listed on the card; enter them there.')} />}
            {modal?.kind === 'rename' && <RenameModal t={t} team={modal.team} onClose={() => setModal(null)} onSaved={() => done('Team renamed')} />}
        </div>
    );
}

function IconButton({ title, onClick, children, tone }: { title: string; onClick: () => void; children: React.ReactNode; tone?: 'red' }) {
    return (
        <button type="button" title={title} aria-label={title} onClick={onClick}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${tone === 'red' ? 'border-red-100 text-red-600 hover:bg-red-50' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
            {children}
        </button>
    );
}

/** A new team with its players, or more players for an existing team. */
function TeamModal({ t, teams, team, entriesOpen, onClose, onSaved }: { t: TournamentDetail; teams: Team[]; team?: Team; entriesOpen: boolean; onClose: () => void; onSaved: (message?: string) => void }) {
    const action = useSubmit();
    const [name, setName] = useState('');
    const [picked, setPicked] = useState<Set<string>>(new Set());
    const { data: candidates } = useApi<Candidate[]>(`/tournaments/entries?tournamentId=${t.tournamentId}&candidates=1`);
    // Students already in a team of this tournament (entered or on its roster) cannot be picked again
    const taken = useMemo(() => {
        const m = new Map<string, string>();
        for (const x of teams) for (const p of [...x.players, ...(x.teamId === team?.teamId ? x.notEntered : [])]) m.set(p.studentId, x.name);
        for (const c of candidates ?? []) if (!m.has(c.studentId) && (c.entryStatus === 'pending' || c.entryStatus === 'approved')) m.set(c.studentId, 'this tournament');
        return m;
    }, [teams, team, candidates]);
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!team && name.trim().length < 2) { action.setError('Team name must be at least 2 characters.'); return; }
        if (!team && teams.some(x => x.name.toLowerCase() === name.trim().toLowerCase())) { action.setError(`A team called "${name.trim()}" is already in this tournament.`); return; }
        if (team && picked.size === 0) { action.setError('Choose at least one player.'); return; }
        const body = team
            ? { tournamentId: t.tournamentId, teamId: team.teamId, action: 'add_players', studentIds: [...picked] }
            : { tournamentId: t.tournamentId, name: name.trim(), studentIds: [...picked] };
        const res = await action.run('/tournaments/teams', team ? 'PUT' : 'POST', body) as { entered?: number } | null;
        if (res) onSaved(picked.size ? (res.entered ? `${res.entered} player${res.entered === 1 ? '' : 's'} entered and approved.` : 'The players are on the team roster; enter them once registration is open.') : undefined);
    };
    return (
        <Modal title={team ? `Add players: ${team.name}` : 'New team'} onClose={onClose} maxWidth="720px">
            <form onSubmit={submit} noValidate className="space-y-4">
                <FormError error={action.error} />
                {!team && <Field label="Team name" required><input className="cs-input" maxLength={120} autoFocus value={name} onChange={e => { setName(e.target.value); action.setError(null); }} placeholder="e.g. Pune Tigers U-14" /></Field>}
                <div>
                    <div className="mb-1 text-xs font-semibold text-slate-700">
                        Players {entriesOpen ? '(entered and approved now' : '(team roster only until registration opens'}{entriesOpen && t.entryFee > 0 ? ', each with the entry fee invoice)' : ')'}
                    </div>
                    <StudentPicker candidates={candidates} picked={picked} taken={taken} branchId={t.branchId} onToggle={c => setPicked(s => { const n = new Set(s); if (n.has(c.studentId)) n.delete(c.studentId); else n.add(c.studentId); return n; })} />
                </div>
                <ModalActions busy={action.busy} onCancel={onClose} submitLabel={team ? `Add ${picked.size || ''} player${picked.size === 1 ? '' : 's'}`.replace('  ', ' ') : 'Create team'} />
            </form>
        </Modal>
    );
}

function AcademyTeamModal({ t, available, onClose, onSaved }: { t: TournamentDetail; available: TeamsResponse['available']; onClose: () => void; onSaved: () => void }) {
    const action = useSubmit();
    const [teamId, setTeamId] = useState('');
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!teamId) { action.setError('Choose a team.'); return; }
        if (await action.run('/tournaments/teams', 'POST', { tournamentId: t.tournamentId, teamId })) onSaved();
    };
    return (
        <Modal title="Add academy team" onClose={onClose} maxWidth="520px">
            <form onSubmit={submit} noValidate className="space-y-4">
                <FormError error={action.error} />
                <Field label="Academy team" required hint="Teams of this tournament's branch (or academy-wide) not yet taking part.">
                    <select className="cs-input" value={teamId} onChange={e => { setTeamId(e.target.value); action.setError(null); }}>
                        <option value="">Choose a team…</option>
                        {available.map(x => <option key={x.teamId} value={x.teamId}>{x.name}{x.branchName ? ` · ${x.branchName}` : ''}</option>)}
                    </select>
                </Field>
                <ModalActions busy={action.busy} onCancel={onClose} submitLabel="Add team" />
            </form>
        </Modal>
    );
}

function RenameModal({ t, team, onClose, onSaved }: { t: TournamentDetail; team: Team; onClose: () => void; onSaved: () => void }) {
    const action = useSubmit();
    const [name, setName] = useState(team.name);
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (name.trim().length < 2) { action.setError('Team name must be at least 2 characters.'); return; }
        if (name.trim() === team.name) { onClose(); return; }
        if (await action.run('/tournaments/teams', 'PUT', { tournamentId: t.tournamentId, teamId: team.teamId, action: 'rename', name: name.trim() })) onSaved();
    };
    return (
        <Modal title="Rename team" onClose={onClose} maxWidth="480px">
            <form onSubmit={submit} noValidate className="space-y-4">
                <FormError error={action.error} />
                <Field label="Team name" required hint="Also renames the academy team everywhere it is used."><input className="cs-input" maxLength={120} autoFocus value={name} onChange={e => { setName(e.target.value); action.setError(null); }} /></Field>
                <ModalActions busy={action.busy} onCancel={onClose} submitLabel="Save name" />
            </form>
        </Modal>
    );
}
