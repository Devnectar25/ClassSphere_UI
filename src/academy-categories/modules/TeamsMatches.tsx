'use client';

import { useState } from 'react';
import { Plus, Users, Pencil, Trash2, Crown } from 'lucide-react';
import Modal from '@/components/Modal';
import { useApi } from '@/lib/api';
import { confirmDialog, successDialog } from '@/lib/dialogs';
import { useAcademyCategory } from '../CategoryContext';
import Events from './Events';
import {
    Empty, Field, FormError, LoadError, Loading, ModalActions, Pill, PrimaryButton, Tabs,
    BranchField, check, firstError, studentName, useActiveStudents, useCan, useDefaultBranch, useSubmit, type StaffOption,
} from './shared';

interface Member { studentId: string; name: string; enrollmentNumber: string; position: string | null; jerseyNumber: number | null; isCaptain: boolean }
interface Team {
    teamId: string; name: string; discipline: string | null; ageGroup: string | null; coachUserId: string | null; coachName: string | null;
    members: Member[]; played: number; won: number; lost: number; drawn: number;
    branchId?: string | null; canEdit?: boolean;
}

export default function TeamsMatches() {
    const [tab, setTab] = useState<'teams' | 'matches'>('teams');
    const { data: teams, error, reload } = useApi<Team[]>('/teams');
    if (error) return <LoadError error={`Could not load teams: ${error}`} />;
    if (!teams) return <Loading />;
    return (
        <div className="space-y-4">
            <Tabs value={tab} onChange={setTab} options={[{ id: 'teams', label: 'Teams', count: teams.length }, { id: 'matches', label: 'Matches' }]} />
            {tab === 'teams' ? <TeamsTab teams={teams} reload={reload} /> : <Events kind="match" teams={teams.map(t => ({ teamId: t.teamId, name: t.name }))} />}
        </div>
    );
}

function TeamsTab({ teams, reload }: { teams: Team[]; reload: () => void }) {
    const { t } = useAcademyCategory();
    const canWrite = useCan('students.write');
    const [editing, setEditing] = useState<Team | 'new' | null>(null);
    const [roster, setRoster] = useState<Team | null>(null);
    const action = useSubmit();

    const remove = async (team: Team) => {
        if (!(await confirmDialog(`Delete ${team.name}?`, 'The roster is removed. Past match results are kept.', 'Delete team', { icon: 'warning' }))) return;
        if (await action.run(`/teams?teamId=${team.teamId}`, 'DELETE')) {
            reload();
            void successDialog('Team deleted');
        }
    };

    return (
        <>
            <div className="flex justify-end">
                {canWrite && <PrimaryButton onClick={() => setEditing('new')}><Plus size={14} /> New Team</PrimaryButton>}
            </div>
            <FormError error={action.error} />
            {teams.length === 0 ? (
                <Empty title="No teams yet" text={`Create a team, add ${t('studentPlural').toLowerCase()} to its roster, then schedule matches.`} />
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {teams.map(team => (
                        <div key={team.teamId} className="cs-card p-5 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <div className="text-base font-extrabold text-slate-900">{team.name}</div>
                                    <div className="text-xs text-slate-500">
                                        {[team.discipline, team.ageGroup].filter(Boolean).join(' · ') || 'No sport set'}
                                        {team.coachName ? ` · Coach ${team.coachName}` : ''}
                                    </div>
                                </div>
                                <Pill tone="accent">{team.members.length} players</Pill>
                            </div>
                            <div className="flex gap-3 text-xs font-bold">
                                <span className="text-slate-600">P {team.played}</span>
                                <span className="text-emerald-600">W {team.won}</span>
                                <span className="text-red-600">L {team.lost}</span>
                                <span className="text-slate-500">D {team.drawn}</span>
                            </div>
                            {team.members.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                    {team.members.map(m => (
                                        <span key={m.studentId} className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                            {m.isCaptain && <Crown size={11} className="text-amber-500" />}
                                            {m.jerseyNumber !== null && `#${m.jerseyNumber} `}{m.name}{m.position ? ` · ${m.position}` : ''}
                                        </span>
                                    ))}
                                </div>
                            )}
                            {canWrite && team.canEdit === false && (
                                <p className="pt-2 border-t border-slate-100 text-[11px] text-slate-400">Academy-wide team: an administrator manages it.</p>
                            )}
                            {canWrite && team.canEdit !== false && (
                                <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                                    <button type="button" className="btn-secondary text-xs" onClick={() => setRoster(team)}><Users size={13} /> Roster</button>
                                    <button type="button" className="btn-secondary text-xs" onClick={() => setEditing(team)}><Pencil size={13} /> Edit</button>
                                    <button type="button" className="btn-secondary text-xs text-red-600" onClick={() => remove(team)} disabled={action.busy} title="Delete team"><Trash2 size={13} /></button>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
            {editing && <TeamModal team={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
            {roster && <RosterModal team={roster} onClose={() => setRoster(null)} onSaved={() => { setRoster(null); reload(); }} />}
        </>
    );
}

function TeamModal({ team, onClose, onSaved }: { team: Team | null; onClose: () => void; onSaved: () => void }) {
    const defaultBranch = useDefaultBranch();
    const submit = useSubmit();
    const [f, setF] = useState({
        name: team?.name ?? '', discipline: team?.discipline ?? '', ageGroup: team?.ageGroup ?? '', coachUserId: team?.coachUserId ?? '',
        branchId: team ? (team.branchId ?? '') : defaultBranch,
    });
    const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF(v => ({ ...v, [k]: e.target.value }));
    // Coaches (Instructors) of the team's branch; readable by every role that manages teams (QA S-009, S-017)
    const { data: coachList } = useApi<StaffOption[]>(`/teams?action=coaches${f.branchId ? `&branchId=${f.branchId}` : ''}`);
    const coaches = (coachList ?? []).filter(s => s.userId);

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const err = firstError(check.text(f.name, 'Team name', 2, 120), check.text(f.discipline, 'Sport', 1, 80, false), check.text(f.ageGroup, 'Age group', 1, 40, false));
        if (err) { submit.setError(err); return; }
        const body = { ...f, coachUserId: f.coachUserId || null, branchId: f.branchId || null, ...(team ? { teamId: team.teamId } : {}) };
        if (await submit.run('/teams', team ? 'PUT' : 'POST', body)) {
            void successDialog(team ? 'Team updated' : 'Team created');
            onSaved();
        }
    };
    return (
        <Modal title={team ? 'Edit Team' : 'New Team'} onClose={onClose} maxWidth="480px">
            <form className="space-y-3" onSubmit={save} noValidate>
                <Field label="Team name" required><input className="cs-input" maxLength={120} placeholder="e.g. U-16 XI" value={f.name} onChange={set('name')} /></Field>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Sport"><input className="cs-input" maxLength={80} placeholder="e.g. Cricket" value={f.discipline} onChange={set('discipline')} /></Field>
                    <Field label="Age group"><input className="cs-input" maxLength={40} placeholder="e.g. U-16" value={f.ageGroup} onChange={set('ageGroup')} /></Field>
                </div>
                <BranchField value={f.branchId} onChange={branchId => setF(v => ({ ...v, branchId, coachUserId: '' }))} />
                <Field label="Coach">
                    <select className="cs-input" value={f.coachUserId} onChange={set('coachUserId')}>
                        <option value="">No coach</option>
                        {coaches.map(c => <option key={c.userId} value={c.userId}>{c.fullName}{c.role === 'TenantAdmin' ? ' (Academy admin)' : ''}</option>)}
                    </select>
                </Field>
                <FormError error={submit.error} />
                <ModalActions busy={submit.busy} onCancel={onClose} submitLabel={team ? 'Save Changes' : 'Create Team'} />
            </form>
        </Modal>
    );
}

interface RosterEntry { position: string; jerseyNumber: string; isCaptain: boolean }

function RosterModal({ team, onClose, onSaved }: { team: Team; onClose: () => void; onSaved: () => void }) {
    const { t } = useAcademyCategory();
    const { students, loading } = useActiveStudents();
    const submit = useSubmit();
    const [search, setSearch] = useState('');
    const [picked, setPicked] = useState<Record<string, RosterEntry>>(Object.fromEntries(team.members.map(m => [m.studentId, {
        position: m.position ?? '', jerseyNumber: m.jerseyNumber === null ? '' : String(m.jerseyNumber), isCaptain: m.isCaptain,
    }])));
    const update = (id: string, patch: Partial<RosterEntry>) => setPicked(p => ({ ...p, [id]: { ...p[id], ...patch } }));
    const toggle = (id: string) => setPicked(p => {
        const next = { ...p };
        if (id in next) delete next[id]; else next[id] = { position: '', jerseyNumber: '', isCaptain: false };
        return next;
    });
    const makeCaptain = (id: string) => setPicked(p => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, { ...v, isCaptain: k === id ? !v.isCaptain : false }])));

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const entries = Object.entries(picked);
        const jerseys = entries.map(([, v]) => v.jerseyNumber.trim()).filter(Boolean);
        const err = firstError(
            entries.length > 100 ? 'A team can have at most 100 members.' : '',
            jerseys.some(j => !/^\d{1,3}$/.test(j)) ? 'Jersey numbers must be 0–999.' : '',
            new Set(jerseys.map(Number)).size !== jerseys.length ? 'Two members cannot share a jersey number.' : '',
        );
        if (err) { submit.setError(err); return; }
        const members = entries.map(([studentId, v]) => ({ studentId, position: v.position, jerseyNumber: v.jerseyNumber, isCaptain: v.isCaptain }));
        if (await submit.run('/teams', 'PUT', { teamId: team.teamId, action: 'members', members })) {
            void successDialog('Roster saved');
            onSaved();
        }
    };
    const shown = students.filter(s => s.studentId in picked || !search.trim() || studentName(s).toLowerCase().includes(search.trim().toLowerCase()));

    return (
        <Modal title={`Roster · ${team.name}`} onClose={onClose} maxWidth="640px">
            <form className="space-y-3" onSubmit={save}>
                <div className="flex items-center justify-between gap-3">
                    <input className="cs-input text-xs" placeholder={`Search ${t('studentPlural').toLowerCase()}…`} value={search} onChange={e => setSearch(e.target.value)} />
                    <span className="text-xs font-bold text-slate-600 whitespace-nowrap">{Object.keys(picked).length} selected</span>
                </div>
                <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {loading && <div className="p-4 text-xs text-slate-400">Loading…</div>}
                    {!loading && students.length === 0 && <div className="p-4 text-xs text-slate-400">Add {t('studentPlural').toLowerCase()} first.</div>}
                    {shown.map(s => {
                        const on = s.studentId in picked;
                        const v = picked[s.studentId];
                        return (
                            <div key={s.studentId} className="flex flex-wrap items-center gap-2 px-3 py-2">
                                <input type="checkbox" checked={on} onChange={() => toggle(s.studentId)} aria-label={`Select ${studentName(s)}`} />
                                <div className="flex-1 min-w-[140px] text-xs">
                                    <div className="font-bold text-slate-900">{studentName(s)}</div>
                                    <div className="text-slate-400">{s.enrollmentNumber}</div>
                                </div>
                                {on && (
                                    <>
                                        <input className="cs-input text-xs w-16" inputMode="numeric" maxLength={3} placeholder="#" value={v.jerseyNumber}
                                            onChange={e => update(s.studentId, { jerseyNumber: e.target.value.replace(/\D/g, '') })} aria-label="Jersey number" />
                                        <input className="cs-input text-xs w-32" maxLength={60} placeholder="Position" value={v.position}
                                            onChange={e => update(s.studentId, { position: e.target.value })} />
                                        <button type="button" onClick={() => makeCaptain(s.studentId)} title="Captain"
                                            className={`rounded-lg border px-2 py-1 text-[11px] font-bold ${v.isCaptain ? 'border-amber-300 bg-amber-50 text-amber-700' : 'border-slate-200 text-slate-400'}`}>
                                            <Crown size={12} className="inline" /> C
                                        </button>
                                    </>
                                )}
                            </div>
                        );
                    })}
                </div>
                <FormError error={submit.error} />
                <ModalActions busy={submit.busy} onCancel={onClose} submitLabel="Save Roster" />
            </form>
        </Modal>
    );
}
