'use client';

import { useState } from 'react';
import { Plus, Users, Pencil, Trash2, Crown, Search, Shield } from 'lucide-react';
import Modal from '@/components/Modal';
import SelectMenu from '@/components/SelectMenu';
import { useApi } from '@/lib/api';
import { confirmDialog, successDialog } from '@/lib/dialogs';
import { useWorkspace } from '@/lib/workspace';
import { useAcademyCategory } from '../CategoryContext';
import Events from './Events';

/** Team age groups as sports name them ("under 14" = U-14); a team saved earlier with another value keeps it. */
const AGE_GROUPS = ['U-8', 'U-10', 'U-12', 'U-14', 'U-16', 'U-19', 'Senior (Open)'];
import {
    Empty, Field, FormError, LoadError, Loading, ModalActions, Pill, PrimaryButton, Tabs,
    BranchField, check, firstError, useCan, useDefaultBranch, useStudentChecklist, useSubmit, type ListedStudent, type StaffOption,
} from './shared';

interface Member { studentId: string; name: string; enrollmentNumber: string; position: string | null; jerseyNumber: number | null; isCaptain: boolean }
interface Team {
    teamId: string; name: string; discipline: string | null; ageGroup: string | null; coachUserId: string | null; coachName: string | null;
    members: Member[]; played: number; won: number; lost: number; drawn: number;
    branchId?: string | null; canEdit?: boolean;
}

export default function TeamsMatches({ initialTab = 'teams' }: { initialTab?: 'teams' | 'matches' } = {}) {
    const [tab, setTab] = useState<'teams' | 'matches'>(initialTab);
    const [search, setSearch] = useState('');
    const [matchSearch, setMatchSearch] = useState('');
    const [openNewMatchSignal, setOpenNewMatchSignal] = useState(0);
    const [editing, setEditing] = useState<Team | 'new' | null>(null);
    const canWrite = useCan('students.write');
    const { data: teams, error, reload } = useApi<Team[]>('/teams');
    if (error) return <LoadError error={`Could not load teams: ${error}`} />;
    if (!teams) return <Loading />;
    return (
        <div className="space-y-4">
            <div className="cs-card p-3.5 flex flex-wrap items-center justify-between gap-3">
                <Tabs value={tab} onChange={setTab} options={[{ id: 'teams', label: 'Teams', count: teams.length }, { id: 'matches', label: 'Matches' }]} />
                <div className="flex flex-1 items-center justify-end gap-2.5 min-w-[260px]">
                    <div className="relative flex-1 min-w-[220px]">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            className="cs-input pl-8 text-xs w-full"
                            style={{ height: '36px' }}
                            placeholder={tab === 'teams' ? 'Search team, sport, coach or player…' : 'Search matches, venue, or opponent…'}
                            aria-label={tab === 'teams' ? 'Search teams' : 'Search matches'}
                            value={tab === 'teams' ? search : matchSearch}
                            onChange={e => (tab === 'teams' ? setSearch(e.target.value) : setMatchSearch(e.target.value))}
                        />
                    </div>
                    {canWrite && (
                        tab === 'teams' ? (
                            <PrimaryButton onClick={() => setEditing('new')}>
                                <Plus size={14} /> New Team
                            </PrimaryButton>
                        ) : (
                            <PrimaryButton
                                onClick={() => setOpenNewMatchSignal(s => s + 1)}
                                disabled={teams.length === 0}
                                title={teams.length === 0 ? 'Create a team first' : undefined}
                            >
                                <Plus size={14} /> Schedule Match
                            </PrimaryButton>
                        )
                    )}
                </div>
            </div>
            {tab === 'teams' ? (
                <TeamsTab
                    teams={teams}
                    reload={reload}
                    search={search}
                    editing={editing}
                    setEditing={setEditing}
                />
            ) : (
                <Events
                    kind="match"
                    teams={teams.map(t => ({ teamId: t.teamId, name: t.name, branchId: t.branchId ?? null }))}
                    onChanged={reload}
                    externalSearch={matchSearch}
                    hideToolbarSearchAndAdd
                    openNewSignal={openNewMatchSignal}
                />
            )}
        </div>
    );
}

function TeamsTab({
    teams,
    reload,
    search,
    editing,
    setEditing,
}: {
    teams: Team[];
    reload: () => void;
    search: string;
    editing: Team | 'new' | null;
    setEditing: (v: Team | 'new' | null) => void;
}) {
    const { t } = useAcademyCategory();
    const canWrite = useCan('students.write');
    const [roster, setRoster] = useState<Team | null>(null);
    const { workspace } = useWorkspace();
    const branches = workspace?.branches ?? [];
    const branchName = (id?: string | null) => (branches.length < 2 ? null : id ? branches.find(b => b.branchId === id)?.name : 'All branches');
    const words = search.trim().toLowerCase();
    const shown = teams.filter(team => !words || [team.name, team.discipline, team.ageGroup, team.coachName, ...team.members.map(m => m.name)]
        .some(v => v?.toLowerCase().includes(words)));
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
            <FormError error={action.error} />
            {teams.length === 0 ? (
                <Empty title="No teams yet" text={`Create a team, add ${t('studentPlural').toLowerCase()} to its roster, then schedule matches.`} />
            ) : shown.length === 0 ? (
                <div className="cs-card px-4 py-10 text-center text-sm text-slate-500">No team matches your search.</div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {shown.map(team => (
                        <div key={team.teamId} data-focus-id={team.teamId} className="cs-card p-3.5 flex flex-col gap-2.5 h-full">
                            {/* Header */}
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-start gap-3 min-w-0">
                                    <div
                                        className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
                                        style={{
                                            background: 'var(--cs-surface-container-low)',
                                            border: '1px solid var(--cs-primary-light)',
                                            color: 'var(--cs-primary)',
                                        }}
                                    >
                                        <Shield size={18} />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="text-[15px] font-extrabold text-slate-900 truncate">{team.name}</div>
                                        <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                            <span>{team.discipline || 'No sport set'}</span>
                                            {team.ageGroup && <span>• {team.ageGroup}</span>}
                                            {branchName(team.branchId) && <span>• {branchName(team.branchId)}</span>}
                                            {team.coachName && <span>• Coach {team.coachName}</span>}
                                        </div>
                                    </div>
                                </div>
                                <Pill tone="accent">{team.members.length} player{team.members.length === 1 ? '' : 's'}</Pill>
                            </div>

                            {/* Match Stats Strip */}
                            <div className="grid grid-cols-4 gap-2 rounded-lg border border-slate-200/80 bg-slate-50/80 px-2.5 py-1 text-center">
                                <div>
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Played</div>
                                    <div className="text-sm font-extrabold text-slate-800">{team.played}</div>
                                </div>
                                <div>
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Won</div>
                                    <div className="text-sm font-extrabold text-emerald-600">{team.won}</div>
                                </div>
                                <div>
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Lost</div>
                                    <div className="text-sm font-extrabold text-rose-600">{team.lost}</div>
                                </div>
                                <div>
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Drawn</div>
                                    <div className="text-sm font-extrabold text-slate-500">{team.drawn}</div>
                                </div>
                            </div>

                            {/* Roster Chips */}
                            <div className="flex-1">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                                    Squad Players
                                </div>
                                {team.members.length > 0 ? (
                                    <div className="flex flex-wrap gap-1">
                                        {team.members.map(m => (
                                            <span
                                                key={m.studentId}
                                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                                            >
                                                {m.isCaptain && <Crown size={11} className="text-amber-500 shrink-0" />}
                                                {m.jerseyNumber !== null && (
                                                    <span style={{ color: 'var(--cs-primary)', fontWeight: 700 }}>#{m.jerseyNumber}</span>
                                                )}
                                                <span>{m.name}</span>
                                                {m.position && <span className="text-slate-400 font-medium">• {m.position}</span>}
                                            </span>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="text-xs text-slate-400 italic">No players assigned yet</div>
                                )}
                            </div>

                            {/* Footer Actions */}
                            {canWrite && team.canEdit === false && (
                                <p className="mt-auto pt-2 border-t border-slate-100 text-[11px] text-slate-400">Academy-wide team: an administrator manages it.</p>
                            )}
                            {canWrite && team.canEdit !== false && (
                                <div className="mt-auto pt-2 border-t border-slate-100 flex justify-end items-center gap-2">
                                    <button
                                        type="button"
                                        className="btn-secondary text-xs"
                                        style={{ height: '28px', padding: '0 10px', borderRadius: '7px' }}
                                        onClick={() => setRoster(team)}
                                    >
                                        <Users size={12} /> Squad
                                    </button>
                                    <button
                                        type="button"
                                        className="btn-secondary text-xs"
                                        style={{ height: '28px', padding: '0 10px', borderRadius: '7px' }}
                                        onClick={() => setEditing(team)}
                                    >
                                        <Pencil size={12} /> Edit
                                    </button>
                                    <button
                                        type="button"
                                        className="btn-secondary text-xs text-red-600"
                                        style={{ width: '28px', height: '28px', padding: 0, borderRadius: '7px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                                        onClick={() => remove(team)}
                                        disabled={action.busy}
                                        title="Delete team"
                                        aria-label="Delete team"
                                    >
                                        <Trash2 size={12} />
                                    </button>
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
                    <Field label="Age group">
                        <SelectMenu label="Age group" placeholder="Select age group" value={f.ageGroup}
                            options={AGE_GROUPS.map(a => ({ value: a, label: a }))} onChange={ageGroup => setF(v => ({ ...v, ageGroup }))} />
                    </Field>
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
/** Squad list columns: tick · player · jersey no. · position · captain */
const SQUAD_COLS = 'grid grid-cols-[18px_minmax(0,1fr)_76px_minmax(0,150px)_96px]';

function RosterModal({ team, onClose, onSaved }: { team: Team; onClose: () => void; onSaved: () => void }) {
    const submit = useSubmit();
    // Everyone ticked since the pop-up opened, starting with the saved players: they keep their row whatever the filters show
    const [listed, setListed] = useState<ListedStudent[]>(team.members.map(m => ({ studentId: m.studentId, name: m.name, enrollmentNumber: m.enrollmentNumber })));
    const [picked, setPicked] = useState<Record<string, RosterEntry>>(Object.fromEntries(team.members.map(m => [m.studentId, {
        position: m.position ?? '', jerseyNumber: m.jerseyNumber === null ? '' : String(m.jerseyNumber), isCaptain: m.isCaptain,
    }])));
    const { controls, others, note } = useStudentChecklist(listed, team.branchId, `${Object.keys(picked).length} selected`);
    const update = (id: string, patch: Partial<RosterEntry>) => setPicked(p => ({ ...p, [id]: { ...p[id], ...patch } }));
    const toggle = (s: ListedStudent) => {
        if (!listed.some(l => l.studentId === s.studentId)) setListed(l => [...l, s]);
        setPicked(p => {
            const next = { ...p };
            if (s.studentId in next) delete next[s.studentId]; else next[s.studentId] = { position: '', jerseyNumber: '', isCaptain: false };
            return next;
        });
    };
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
            void successDialog('Squad saved');
            onSaved();
        }
    };

    return (
        <Modal title={`Squad · ${team.name}`} onClose={onClose} maxWidth="640px">
            <form className="space-y-3" onSubmit={save}>
                <p className="rounded-lg bg-indigo-50/70 border border-indigo-100 px-3 py-2 text-xs text-slate-600 leading-relaxed">
                    <b className="text-slate-800">Tick the players</b> who are in this squad. For each ticked player you can add a <b className="text-slate-800">jersey number</b> and
                    {' '}<b className="text-slate-800">playing position</b> (both optional), and choose <b className="text-slate-800">one captain</b>. Use the filters to find players.
                </p>
                {controls}
                <div className="max-h-80 overflow-y-auto rounded-xl border border-slate-200">
                    {/* Column headings, lined up with the boxes of each ticked player */}
                    <div className={`sticky top-0 z-[1] ${SQUAD_COLS} items-center gap-2 bg-slate-50 border-b border-slate-200 px-3 py-2 text-[10.5px] font-bold uppercase tracking-wide text-slate-500`}>
                        <span className="col-span-2">Player</span>
                        <span>Jersey no.</span>
                        <span>Position</span>
                        <span className="text-center">Captain</span>
                    </div>
                    <div className="divide-y divide-slate-100">
                        {[...listed, ...others].map(s => {
                            const on = s.studentId in picked;
                            const v = picked[s.studentId];
                            return (
                                <div key={s.studentId} className={`${SQUAD_COLS} items-center gap-2 px-3 py-2 ${on ? 'bg-indigo-50/30' : ''}`}>
                                    <input type="checkbox" checked={on} onChange={() => toggle(s)} aria-label={`Select ${s.name}`} />
                                    <label className="min-w-0 text-xs cursor-pointer" onClick={() => toggle(s)}>
                                        <div className="font-bold text-slate-900 truncate">{s.name}</div>
                                        <div className="text-slate-400">{s.enrollmentNumber}</div>
                                    </label>
                                    {on ? (
                                        <>
                                            <input className="cs-input text-xs w-full" inputMode="numeric" maxLength={3} placeholder="e.g. 10" value={v.jerseyNumber}
                                                onChange={e => update(s.studentId, { jerseyNumber: e.target.value.replace(/\D/g, '') })} aria-label={`Jersey number of ${s.name}`} title="Shirt number, 0–999 (optional)" />
                                            <input className="cs-input text-xs w-full" maxLength={60} placeholder="e.g. Striker" value={v.position}
                                                onChange={e => update(s.studentId, { position: e.target.value })} aria-label={`Position of ${s.name}`} title="Playing position (optional)" />
                                            <button type="button" onClick={() => makeCaptain(s.studentId)} aria-pressed={v.isCaptain}
                                                title={v.isCaptain ? 'Captain of this squad (click to remove)' : 'Make captain (only one per squad)'}
                                                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold cursor-pointer ${v.isCaptain ? 'border-amber-300 bg-amber-50 text-amber-700' : 'border-slate-200 text-slate-400 hover:text-slate-600 hover:bg-slate-50'}`}>
                                                <Crown size={12} /> {v.isCaptain ? 'Captain' : 'Make'}
                                            </button>
                                        </>
                                    ) : (
                                        <span className="col-span-3 text-[11px] text-slate-300">Tick to add to the squad</span>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                    {note && <div className="p-4 text-xs text-slate-400">{note}</div>}
                </div>
                <p className="text-[11px] text-slate-400">Jersey numbers must be different for each player. Choosing a new captain replaces the old one.</p>
                <FormError error={submit.error} />
                <ModalActions busy={submit.busy} onCancel={onClose} submitLabel="Save Squad" />
            </form>
        </Modal>
    );
}
