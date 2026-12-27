'use client';

import { useState } from 'react';
import { Plus, Pencil, XCircle, Trash2, Users, Trophy, CheckCircle2, MapPin, Clock, ArrowRight } from 'lucide-react';
import Modal from '@/components/Modal';
import { api, useApi } from '@/lib/api';
import { confirmDialog, errorDialog, successDialog } from '@/lib/dialogs';
import { useAcademyCategory } from '../../CategoryContext';
import { Empty, Field, FormError, ModalActions, Pill, useCan, useSubmit } from '../shared';
import { IconBtn } from './TournamentList';
import MatchTypeField from './MatchTypeField';
import { SegmentedFilter, Toolbar, ToolbarButton } from './Toolbar';
import { dateLabel, matchTypeLabel, time12, useTournamentManager, type Entry, type Match, type TournamentDetail } from './types';

interface TeamRow { teamId: string; name: string }

/** Matches of one tournament: add, edit / reschedule, cancel, players, results (draft, then confirmed by a manager). */
export default function MatchesTab({ t, matches, onChanged }: { t: TournamentDetail; matches: Match[]; onChanged: () => void }) {
    const canManage = useTournamentManager() && t.canEdit;
    const canRecord = useCan('attendance.write');
    const open = t.status === 'scheduled';
    const [editing, setEditing] = useState<Match | 'new' | null>(null);
    const [playersOf, setPlayersOf] = useState<Match | null>(null);
    const [resultOf, setResultOf] = useState<Match | null>(null);
    const [view, setView] = useState<'upcoming' | 'awaiting' | 'completed' | 'cancelled'>('upcoming');

    const groups = {
        upcoming: matches.filter(m => m.status === 'scheduled'),
        // Results saved as a draft, waiting for a manager to confirm them
        awaiting: matches.filter(m => m.status !== 'cancelled' && m.resultStatus === 'draft'),
        completed: matches.filter(m => m.status === 'completed' && m.resultStatus !== 'draft'),
        cancelled: matches.filter(m => m.status === 'cancelled'),
    };
    const run = async (body: Record<string, unknown>, done: string) => {
        try {
            const res = await api<{ progressedTo?: string | null }>('/tournaments/matches', { method: 'PUT', body: JSON.stringify({ tournamentId: t.tournamentId, ...body }) });
            onChanged();
            void successDialog(done, res?.progressedTo ? `The winner moves on to "${res.progressedTo}".` : undefined);
        } catch (err) { void errorDialog((err as Error).message, 'Not saved'); }
    };
    const cancel = async (m: Match) => {
        if (!(await confirmDialog(`Cancel "${m.title}"?`, 'Its facility booking is released and the players\' parents are told.', 'Cancel match', { icon: 'warning', cancelText: 'Keep it' }))) return;
        await run({ matchId: m.matchId, action: 'cancel' }, 'Match cancelled');
    };
    const remove = async (m: Match) => {
        if (!(await confirmDialog(`Delete "${m.title}"?`, 'The match and its player list are removed permanently.', 'Delete', { icon: 'warning', cancelText: 'Keep it' }))) return;
        try {
            await api(`/tournaments/matches?tournamentId=${t.tournamentId}&matchId=${m.matchId}`, { method: 'DELETE' });
            onChanged();
            void successDialog('Match deleted');
        } catch (err) { void errorDialog((err as Error).message, 'Not deleted'); }
    };
    const confirmResult = async (m: Match) => {
        if (!(await confirmDialog(`Confirm the result of "${m.title}"?`, 'A confirmed result counts in the standings, moves the winner on and is published to parents. It cannot be changed afterwards.', 'Confirm result'))) return;
        await run({ matchId: m.matchId, action: 'confirm' }, 'Result confirmed');
    };

    const sideName = (m: Match, side: 'a' | 'b') => t.tournamentType === 'team'
        ? (side === 'a' ? m.teamAName : m.teamBName) ?? `TBD (${side.toUpperCase()})`
        : `Side ${side.toUpperCase()}`;
    const winnerText = (m: Match) => m.winnerStudentName ?? (m.winnerSide === 'draw' ? 'Draw' : m.winnerSide ? sideName(m, m.winnerSide) : null);

    return (
        <div className="space-y-3">
            <Toolbar action={canManage && open ? <ToolbarButton icon={<Plus size={15} />} onClick={() => setEditing('new')}>Add match</ToolbarButton> : undefined}>
                <SegmentedFilter label="Match filter" value={view} onChange={setView}
                    options={[
                        { id: 'upcoming' as const, label: 'Upcoming', count: groups.upcoming.length },
                        ...(groups.awaiting.length > 0 || view === 'awaiting' ? [{ id: 'awaiting' as const, label: 'To confirm', count: groups.awaiting.length, highlight: true }] : []),
                        { id: 'completed' as const, label: 'Completed', count: groups.completed.length },
                        { id: 'cancelled' as const, label: 'Cancelled', count: groups.cancelled.length },
                    ]} />
            </Toolbar>

            {groups[view].length === 0 ? (
                <Empty title={view === 'upcoming' ? 'No upcoming matches' : view === 'awaiting' ? 'No results waiting' : view === 'completed' ? 'No completed matches yet' : 'No cancelled matches'}
                    text={view === 'upcoming' ? 'Add the matches of this tournament: league games, knockout rounds and the final.' : 'Matches with a result appear here.'} />
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {groups[view].map(m => (
                        <div key={m.matchId} data-focus-id={m.matchId} className="cs-card p-4 space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="font-extrabold text-slate-900 truncate">{m.title}</div>
                                    <div className="text-xs text-slate-500">{matchTypeLabel(m.matchType)}</div>
                                </div>
                                {m.status === 'cancelled' ? <Pill tone="slate">Cancelled</Pill>
                                    : m.status === 'completed' ? (m.resultStatus === 'draft' ? <Pill tone="amber">Result to confirm</Pill> : <Pill tone="green">Result confirmed</Pill>)
                                        : <Pill tone="blue">Scheduled</Pill>}
                            </div>
                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                                <span className="inline-flex items-center gap-1"><Clock size={12} /> {dateLabel(m.matchDate)} · {time12(m.startTime)}–{time12(m.endTime)}</span>
                                {(m.facilityName || m.venue) && <span className="inline-flex items-center gap-1"><MapPin size={12} /> {m.facilityName ?? m.venue}</span>}
                            </div>
                            {t.tournamentType === 'team' && (
                                <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm font-semibold">
                                    <span className="flex-1 truncate">{sideName(m, 'a')}</span>
                                    <span className="text-slate-900">{m.status === 'completed' ? `${m.scoreA ?? '–'} : ${m.scoreB ?? '–'}` : 'vs'}</span>
                                    <span className="flex-1 truncate text-right">{sideName(m, 'b')}</span>
                                </div>
                            )}
                            {t.tournamentType === 'individual' && m.status === 'completed' && (m.scoreA || m.scoreB) && (
                                <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm font-semibold">Score: {m.scoreB ? `${m.scoreA ?? '–'} : ${m.scoreB}` : m.scoreA}</div>
                            )}
                            {winnerText(m) && <div className="inline-flex items-center gap-1.5 text-sm font-bold"><Trophy size={14} className="text-amber-500" /> Winner: {winnerText(m)}</div>}
                            <div className="text-xs text-slate-600">
                                <Users size={12} className="inline mr-1" />
                                {m.participants.length ? m.participants.map(p => `${p.name}${p.side ? ` (${p.side.toUpperCase()})` : ''}${p.participationStatus === 'absent' ? ' – absent' : ''}`).join(', ') : 'No players yet'}
                            </div>
                            {m.nextMatchTitle && <div className="text-[11px] text-slate-500 inline-flex items-center gap-1"><ArrowRight size={11} /> Winner goes to {m.nextMatchTitle} (slot {m.nextSlot?.toUpperCase()})</div>}
                            {open && m.status !== 'cancelled' && (
                                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                                    <div className="flex flex-wrap gap-1.5">
                                        {canManage && m.status === 'scheduled' && <button type="button" className="btn-secondary text-xs" onClick={() => setPlayersOf(m)}><Users size={13} className="inline mr-1" />Players</button>}
                                        {canRecord && (m.status === 'scheduled' || m.resultStatus === 'draft') && <button type="button" className="btn-secondary text-xs" onClick={() => setResultOf(m)}><Trophy size={13} className="inline mr-1" />{m.resultStatus === 'draft' ? 'Edit result' : 'Record result'}</button>}
                                        {canManage && m.resultStatus === 'draft' && <button type="button" className="btn-primary text-xs" onClick={() => confirmResult(m)}><CheckCircle2 size={13} className="inline mr-1" />Confirm result</button>}
                                    </div>
                                    {canManage && m.status === 'scheduled' && (
                                        <div className="flex gap-1.5">
                                            <IconBtn title="Edit / reschedule" onClick={() => setEditing(m)}><Pencil size={13} /></IconBtn>
                                            <IconBtn title="Cancel match" tone="amber" onClick={() => cancel(m)}><XCircle size={13} /></IconBtn>
                                            <IconBtn title="Delete match" tone="red" onClick={() => remove(m)}><Trash2 size={13} /></IconBtn>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}

            {editing && <MatchForm t={t} match={editing === 'new' ? undefined : editing} matches={matches} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); onChanged(); void successDialog('Match saved'); }} />}
            {playersOf && <PlayersForm t={t} match={playersOf} onClose={() => setPlayersOf(null)} onSaved={() => { setPlayersOf(null); onChanged(); void successDialog('Players saved'); }} />}
            {resultOf && <ResultForm t={t} match={resultOf} onClose={() => setResultOf(null)} onSaved={() => { setResultOf(null); setView('awaiting'); onChanged(); void successDialog('Result saved', 'A manager confirms it before it counts.'); }} />}
        </div>
    );
}

function MatchForm({ t, match, matches, onClose, onSaved }: { t: TournamentDetail; match?: Match; matches: Match[]; onClose: () => void; onSaved: () => void }) {
    const action = useSubmit();
    const { data: facilities } = useApi<Array<{ facilityId: string; name: string; branchId: string | null; isActive: boolean; openTime?: string; closeTime?: string }>>('/facilities');
    const { data: teamData } = useApi<{ teams: TeamRow[] }>(t.tournamentType === 'team' ? `/tournaments/teams?tournamentId=${t.tournamentId}` : null);
    const [f, setF] = useState({
        title: match?.title ?? `Match ${matches.filter(m => m.status !== 'cancelled').length + 1}`, matchType: match?.matchType ?? 'league',
        eventDate: match?.matchDate ?? (t.today >= t.startDate && t.today <= t.endDate ? t.today : t.startDate), startTime: match?.startTime ?? '10:00', endTime: match?.endTime ?? '11:00',
        facilityId: match?.facilityId ?? '', venue: match?.venue ?? t.venue ?? '', teamAId: match?.teamAId ?? '', teamBId: match?.teamBId ?? '',
        nextMatchId: match?.nextMatchId ?? '', nextSlot: match?.nextSlot ?? '', description: match?.description ?? '',
    });
    const set = (k: keyof typeof f, v: string) => setF(p => ({ ...p, [k]: v }));
    const usable = (facilities ?? []).filter(x => x.isActive && (!t.branchId || !x.branchId || x.branchId === t.branchId));
    const nextOptions = matches.filter(m => m.status === 'scheduled' && m.matchId !== match?.matchId);
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!f.matchType.trim()) { action.setError('Match type is required.'); return; }
        if (f.endTime <= f.startTime) { action.setError('End time must be after the start time.'); return; }
        if (f.eventDate < t.startDate || f.eventDate > t.endDate) { action.setError(`The match must be played between ${dateLabel(t.startDate)} and ${dateLabel(t.endDate)}.`); return; }
        const body = {
            tournamentId: t.tournamentId, ...(match ? { matchId: match.matchId } : {}), title: f.title.trim(), matchType: f.matchType, eventDate: f.eventDate,
            startTime: f.startTime, endTime: f.endTime, facilityId: f.facilityId || null, venue: f.venue.trim() || null, description: f.description.trim() || null,
            ...(t.tournamentType === 'team' ? { teamAId: f.teamAId || null, teamBId: f.teamBId || null } : {}),
            nextMatchId: f.nextMatchId || null, nextSlot: f.nextMatchId ? f.nextSlot || null : null,
        };
        if (await action.run('/tournaments/matches', match ? 'PUT' : 'POST', body)) onSaved();
    };
    return (
        <Modal title={match ? `Edit ${match.title}` : 'Add Match'} onClose={onClose} maxWidth="680px">
            <form onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2"><FormError error={action.error} /></div>
                <Field label="Match name / number" required><input className="cs-input" maxLength={160} value={f.title} onChange={e => set('title', e.target.value)} /></Field>
                <Field label="Match type" required><MatchTypeField value={f.matchType} onChange={v => set('matchType', v)} /></Field>
                <Field label="Match date" required hint={`${dateLabel(t.startDate)} – ${dateLabel(t.endDate)}`}><input type="date" className="cs-input" min={t.startDate} max={t.endDate} value={f.eventDate} onChange={e => set('eventDate', e.target.value)} /></Field>
                <div className="grid grid-cols-2 gap-2">
                    <Field label="Start" required><input type="time" className="cs-input" value={f.startTime} onChange={e => set('startTime', e.target.value)} /></Field>
                    <Field label="End" required><input type="time" className="cs-input" value={f.endTime} onChange={e => set('endTime', e.target.value)} /></Field>
                </div>
                <Field label="Facility" hint="Booked for this time; clashes with other bookings are refused.">
                    <select className="cs-input" value={f.facilityId} onChange={e => set('facilityId', e.target.value)}>
                        <option value="">No facility (venue only)</option>
                        {usable.map(x => <option key={x.facilityId} value={x.facilityId}>{x.name}{x.openTime ? ` (${x.openTime.slice(0, 5)}–${x.closeTime?.slice(0, 5)})` : ''}</option>)}
                    </select>
                </Field>
                <Field label="Venue"><input className="cs-input" maxLength={160} value={f.venue} onChange={e => set('venue', e.target.value)} /></Field>
                {t.tournamentType === 'team' && (
                    <>
                        <Field label="Team A" hint="Knockout matches can wait for an earlier winner.">
                            <select className="cs-input" value={f.teamAId} onChange={e => set('teamAId', e.target.value)}>
                                <option value="">To be decided</option>
                                {(teamData?.teams ?? []).map(x => <option key={x.teamId} value={x.teamId}>{x.name}</option>)}
                            </select>
                        </Field>
                        <Field label="Team B">
                            <select className="cs-input" value={f.teamBId} onChange={e => set('teamBId', e.target.value)}>
                                <option value="">To be decided</option>
                                {(teamData?.teams ?? []).filter(x => x.teamId !== f.teamAId).map(x => <option key={x.teamId} value={x.teamId}>{x.name}</option>)}
                            </select>
                        </Field>
                    </>
                )}
                <Field label="Winner goes to" hint="Knockout: the winner fills a slot of a later match.">
                    <select className="cs-input" value={f.nextMatchId} onChange={e => set('nextMatchId', e.target.value)}>
                        <option value="">— (no next match)</option>
                        {nextOptions.map(m => <option key={m.matchId} value={m.matchId}>{m.title} · {dateLabel(m.matchDate)}</option>)}
                    </select>
                </Field>
                {f.nextMatchId && (
                    <Field label="Slot in the next match" required>
                        <select className="cs-input" value={f.nextSlot} onChange={e => set('nextSlot', e.target.value)}>
                            <option value="">Choose…</option><option value="a">{t.tournamentType === 'team' ? 'Team A' : 'Side A'}</option><option value="b">{t.tournamentType === 'team' ? 'Team B' : 'Side B'}</option>
                        </select>
                    </Field>
                )}
                <div className="sm:col-span-2"><Field label="Description"><textarea className="cs-input" rows={2} maxLength={2000} value={f.description} onChange={e => set('description', e.target.value)} /></Field></div>
                <div className="sm:col-span-2"><ModalActions busy={action.busy} onCancel={onClose} submitLabel={match ? 'Save match' : 'Add match'} /></div>
            </form>
        </Modal>
    );
}

function PlayersForm({ t, match, onClose, onSaved }: { t: TournamentDetail; match: Match; onClose: () => void; onSaved: () => void }) {
    const { config } = useAcademyCategory();
    const action = useSubmit();
    const { data: entries } = useApi<Entry[]>(`/tournaments/entries?tournamentId=${t.tournamentId}`);
    const [picked, setPicked] = useState<Record<string, 'a' | 'b' | ''>>(Object.fromEntries(match.participants.map(p => [p.studentId, p.side ?? ''])));
    const [search, setSearch] = useState('');
    const approved = (entries ?? []).filter(e => e.entryStatus === 'approved')
        .filter(e => t.tournamentType !== 'team' || (e.teamId && (e.teamId === match.teamAId || e.teamId === match.teamBId)))
        .filter(e => !search.trim() || `${e.name} ${e.enrollmentNumber}`.toLowerCase().includes(search.trim().toLowerCase()));
    // A team player plays for their own team; individual players need no side
    const defaultSide = (e: Entry): 'a' | 'b' | '' => (t.tournamentType === 'team' ? (e.teamId === match.teamAId ? 'a' : 'b') : '');
    const toggle = (e: Entry) => setPicked(p => {
        const next = { ...p };
        if (e.studentId in next) delete next[e.studentId]; else next[e.studentId] = defaultSide(e);
        return next;
    });
    const submit = async (ev: React.FormEvent) => {
        ev.preventDefault();
        const participants = Object.entries(picked).map(([studentId, side]) => ({ studentId, side: side || null }));
        if (await action.run('/tournaments/matches', 'PUT', { tournamentId: t.tournamentId, matchId: match.matchId, action: 'participants', participants })) onSaved();
    };
    return (
        <Modal title={`Players — ${match.title}`} onClose={onClose} maxWidth="620px">
            <form onSubmit={submit} className="space-y-3">
                <FormError error={action.error} />
                <p className="text-xs text-slate-500">Only approved entries of this tournament can play.{t.tournamentType === 'team' ? ` Players of ${match.teamAName ?? 'Team A'} and ${match.teamBName ?? 'Team B'} play for their own team.` : ' Tick the players taking part in this match.'}</p>
                <input className="cs-input text-sm" placeholder="Search name or ID…" value={search} onChange={e => setSearch(e.target.value)} />
                <div className="max-h-[340px] overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                    {!entries ? <div className="p-4 text-sm text-slate-500">Loading entries…</div> : approved.length === 0 ? <div className="p-4 text-sm text-slate-500">No approved entries yet. Approve registrations in the Entries tab first.</div> : approved.map(e => {
                        const on = e.studentId in picked;
                        return (
                            <div key={e.studentId} className={`flex items-center gap-3 px-3 py-2 ${on ? 'bg-indigo-50/40' : ''}`}>
                                <input type="checkbox" checked={on} onChange={() => toggle(e)} aria-label={`Select ${e.name}`} />
                                <div className="flex-1 min-w-0">
                                    <div className="text-sm font-semibold truncate">{e.name}</div>
                                    <div className="text-[11px] text-slate-500">{e.enrollmentNumber}{e.teamName ? ` · ${e.teamName}` : ''}</div>
                                </div>
                            </div>
                        );
                    })}
                </div>
                <div className="text-xs font-semibold" style={{ color: config.accentColor }}>{Object.keys(picked).length} selected</div>
                <ModalActions busy={action.busy} onCancel={onClose} submitLabel="Save players" />
            </form>
        </Modal>
    );
}

function ResultForm({ t, match, onClose, onSaved }: { t: TournamentDetail; match: Match; onClose: () => void; onSaved: () => void }) {
    const action = useSubmit();
    const [f, setF] = useState({ scoreA: match.scoreA ?? '', scoreB: match.scoreB ?? '', winnerSide: match.winnerSide ?? '', winnerStudentId: match.winnerStudentId ?? '' });
    const set = (k: keyof typeof f, v: string) => setF(p => ({ ...p, [k]: v }));
    const knockout = ['quarter_final', 'semi_final', 'final'].includes(match.matchType ?? '') || Boolean(match.nextMatchId);
    const labelA = t.tournamentType === 'team' ? match.teamAName ?? 'Team A' : 'Side A';
    const labelB = t.tournamentType === 'team' ? match.teamBName ?? 'Team B' : 'Side B';
    // Individual matches whose players have no sides: the result is the winning player, or a draw
    const byPlayer = t.tournamentType === 'individual' && !match.participants.some(p => p.side);
    const [winner, setWinner] = useState(match.winnerStudentId ?? (match.winnerSide === 'draw' ? 'draw' : ''));
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (byPlayer && !winner) { action.setError('Choose the winner, or Draw.'); return; }
        const body = byPlayer
            ? { tournamentId: t.tournamentId, matchId: match.matchId, action: 'result', scoreA: f.scoreA.trim() || null, scoreB: null,
                winnerSide: winner === 'draw' ? 'draw' : null, winnerStudentId: winner && winner !== 'draw' ? winner : null }
            : { tournamentId: t.tournamentId, matchId: match.matchId, action: 'result', scoreA: f.scoreA.trim() || null, scoreB: f.scoreB.trim() || null,
                winnerSide: f.winnerSide || null, winnerStudentId: f.winnerStudentId || null };
        if (await action.run('/tournaments/matches', 'PUT', body)) onSaved();
    };
    return (
        <Modal title={`Result — ${match.title}`} onClose={onClose} maxWidth="560px">
            <form onSubmit={submit} className="grid grid-cols-2 gap-3">
                <div className="col-span-2"><FormError error={action.error} /></div>
                <p className="col-span-2 text-xs text-slate-500">The result is saved as a draft; a manager confirms it before it counts in the standings and moves the winner on.</p>
                {byPlayer ? (
                    <>
                        <Field label="Winner" required>
                            <select className="cs-input" value={winner} onChange={e => { setWinner(e.target.value); action.setError(null); }}>
                                <option value="">Choose…</option>
                                {match.participants.map(p => <option key={p.studentId} value={p.studentId}>{p.name}</option>)}
                                {!knockout && <option value="draw">Draw</option>}
                            </select>
                        </Field>
                        <Field label="Score" hint="Optional, e.g. 21-15, 21-18 or 2:1"><input className="cs-input" maxLength={40} value={f.scoreA} onChange={e => set('scoreA', e.target.value)} /></Field>
                        {match.participants.length === 0 && <p className="col-span-2 text-xs text-amber-700">Add the players to this match first.</p>}
                    </>
                ) : <>
                <Field label={`Score — ${labelA}`}><input className="cs-input" maxLength={40} value={f.scoreA} onChange={e => set('scoreA', e.target.value)} placeholder="e.g. 3" /></Field>
                <Field label={`Score — ${labelB}`}><input className="cs-input" maxLength={40} value={f.scoreB} onChange={e => set('scoreB', e.target.value)} placeholder="e.g. 1" /></Field>
                <Field label="Result" hint="Empty: worked out from whole-number scores.">
                    <select className="cs-input" value={f.winnerSide} onChange={e => set('winnerSide', e.target.value)}>
                        <option value="">From the scores</option>
                        <option value="a">{labelA} won</option>
                        <option value="b">{labelB} won</option>
                        {!knockout && <option value="draw">Draw</option>}
                    </select>
                </Field>
                {t.tournamentType === 'individual' && (
                    <Field label="Winning player">
                        <select className="cs-input" value={f.winnerStudentId} onChange={e => set('winnerStudentId', e.target.value)}>
                            <option value="">—</option>
                            {match.participants.map(p => <option key={p.studentId} value={p.studentId}>{p.name}</option>)}
                        </select>
                    </Field>
                )}
                </>}
                <div className="col-span-2"><ModalActions busy={action.busy} onCancel={onClose} submitLabel="Save result (draft)" /></div>
            </form>
        </Modal>
    );
}
