'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Plus, CalendarDays, MapPin, Users, Trophy, XCircle, Pencil, Search, Trash2 } from 'lucide-react';
import Modal from '@/components/Modal';
import Pagination from '@/components/Pagination';
import SelectMenu from '@/components/SelectMenu';
import { useApi, formatDate } from '@/lib/api';
import { confirmDialog, promptDialog, successDialog } from '@/lib/dialogs';
import { useAcademyCategory } from '../CategoryContext';
import { useLabels } from '../labels';
import {
    Empty, Field, FormError, LoadError, Loading, ModalActions, Pill, PrimaryButton, Tabs,
    BranchField, check, firstError, localDate, useCan, useDefaultBranch, useMoney, useStudentChecklist, useSubmit, type ListedStudent,
} from './shared';

export type EventKind = 'match' | 'tournament' | 'performance' | 'recital' | 'exhibition' | 'grading';

interface Participant { studentId: string; name: string; enrollmentNumber: string; entryCategory: string | null; result: string | null }
interface Fixture {
    eventId: string; title: string; eventDate: string; startTime: string | null; teamName: string | null; opponent: string | null;
    status: EventRow['status']; ourScore: string | null; opponentScore: string | null; result: EventRow['result'];
}
export interface EventRow {
    eventId: string; kind: EventKind; title: string; discipline: string | null; eventDate: string; endDate: string | null;
    startTime: string | null; venue: string | null; teamId: string | null; teamName: string | null; opponent: string | null;
    homeAway: 'home' | 'away' | 'neutral' | null; capacity: number | null; entryFee: number; registrationDeadline: string | null;
    status: 'scheduled' | 'completed' | 'cancelled'; ourScore: string | null; opponentScore: string | null;
    result: 'won' | 'lost' | 'draw' | null; notes: string | null; participants: Participant[];
    branchId?: string | null; courseId?: string | null; courseTitle?: string | null; batchId?: string | null; batchName?: string | null; canEdit?: boolean;
    /** Tournament Management (migration 043): drafts are hidden from dashboards */
    isDraft?: boolean; code?: string | null;
    /** Belongs to a tournament of Tournament Management: changed only on its page */
    managed?: boolean;
    /** Missing until database migration 038 */
    fixtures?: Fixture[]; winner?: string | null; tournamentId?: string | null; tournamentTitle?: string | null;
}
export interface TeamOption { teamId: string; name: string; branchId?: string | null }

/** Wording per kind of event (QA BUG-C08: recitals showed "Sport / discipline", "opponent" and medal suggestions) */
const DISCIPLINE_LABEL: Partial<Record<EventKind, string>> = { recital: 'Instrument / discipline', performance: 'Dance style', exhibition: 'Medium / discipline', grading: 'Discipline' };
const RESULT_OPTIONS: Partial<Record<EventKind, string[]>> = {
    recital: ['Distinction', 'Merit', 'Pass', 'Commended', 'Participated'],
    performance: ['Distinction', 'Merit', 'Pass', 'Commended', 'Participated'],
    exhibition: ['Best in Show', 'Highly Commended', 'Commended', 'Participated'],
};
const SPORT_RESULTS = ['Gold', 'Silver', 'Bronze', 'Winner', 'Runner-up', 'Participated'];

const NOUN: Record<EventKind, string> = {
    match: 'Match', tournament: 'Tournament', // A music academy's recitals are called Performances (owner's request: simple names)
    performance: 'Performance', recital: 'Performance', exhibition: 'Exhibition', grading: 'Grading',
};
const PLURAL: Record<EventKind, string> = {
    match: 'matches', tournament: 'tournaments', performance: 'performances', recital: 'performances', exhibition: 'exhibitions', grading: 'gradings',
};
const RESULT_TONE = { won: 'green', lost: 'red', draw: 'slate' } as const;

/** Cards per page, and how much of a long list a card shows before "+N more" */
const PAGE_SIZE = 4;
const SHOW_ENTRIES = 4;
/** One row of compact buttons: text for the main steps, square icons for edit / cancel / delete */
const ACTION: React.CSSProperties = { height: 30, padding: '0 11px', whiteSpace: 'nowrap' };
const ICON: React.CSSProperties = { width: 30, height: 30, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' };

/** The last day of an event, and whether its result can be entered yet (a match: once it has started). */
const lastDay = (ev: EventRow) => ev.endDate || ev.eventDate;
function resultWait(ev: EventRow): string | null {
    const today = localDate();
    if (lastDay(ev) > today) return ev.eventDate <= today ? `Results can be recorded from the last day (${formatDate(lastDay(ev))})` : 'Results can be recorded once it has taken place';
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return ev.kind === 'match' && ev.eventDate === today && ev.startTime && ev.startTime.slice(0, 5) > time ? `Starts at ${ev.startTime.slice(0, 5)}` : null;
}

export default function Events({
    kind,
    teams,
    onChanged,
    externalSearch,
    hideToolbarSearchAndAdd = false,
    openNewSignal,
}: {
    kind: EventKind;
    teams?: TeamOption[];
    onChanged?: () => void;
    externalSearch?: string;
    hideToolbarSearchAndAdd?: boolean;
    openNewSignal?: number;
}) {
    const noun = NOUN[kind];
    const plural = PLURAL[kind];
    const money = useMoney();
    const canManage = useCan('students.write');
    const canRecord = useCan('attendance.write');
    // Fixtures are played by teams: only for academy types that have them (not Karate)
    const { config } = useAcademyCategory();
    const hasTeams = config.sidebar.some(g => g.items.some(i => i.section === 'teams-matches'));
    const { data, error, reload: reloadEvents } = useApi<EventRow[]>(`/events?kind=${kind}`);
    // The teams' win/loss record follows the results saved here
    const reload = () => { reloadEvents(); onChanged?.(); };
    const [tab, setTab] = useState<'scheduled' | 'completed' | 'cancelled'>('scheduled');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [editing, setEditing] = useState<EventRow | 'new' | null>(null);
    const [entries, setEntries] = useState<EventRow | null>(null);
    const [completing, setCompleting] = useState<EventRow | null>(null);
    const [fixtureOf, setFixtureOf] = useState<EventRow | null>(null);
    const action = useSubmit();
    // Opened with ?focus=<eventId> (dashboard "View Details", a notification): show that event's tab and page
    const focusId = useSearchParams().get('focus');
    const [focusShown, setFocusShown] = useState<string | null>(null);
    if (data && focusId && focusShown !== focusId) {
        setFocusShown(focusId);
        const target = data.find(e => e.eventId === focusId);
        if (target) {
            const list = data.filter(e => e.status === target.status);
            setTab(target.status);
            setSearch('');
            setPage(Math.floor(list.findIndex(e => e.eventId === focusId) / PAGE_SIZE) + 1);
        }
    }

    useEffect(() => {
        if (openNewSignal && openNewSignal > 0) {
            setEditing('new');
        }
    }, [openNewSignal]);

    if (error) return <LoadError error={`Could not load ${plural}: ${error}`} />;
    if (!data) return <Loading />;

    const today = localDate();
    const effectiveSearch = (externalSearch !== undefined ? externalSearch : search).trim().toLowerCase();
    const rows = data.filter(e => e.status === tab)
        .filter(e => !effectiveSearch || `${e.title} ${e.venue ?? ''} ${e.opponent ?? ''} ${e.teamName ?? ''} ${e.discipline ?? ''} ${e.tournamentTitle ?? ''} ${e.participants.map(p => p.name).join(' ')}`.toLowerCase().includes(effectiveSearch));
    const count = (s: string) => data.filter(e => e.status === s).length;
    const currentPage = Math.min(page, Math.max(1, Math.ceil(rows.length / PAGE_SIZE)));

    const cancel = async (ev: EventRow) => {
        const open = (ev.fixtures ?? []).filter(x => x.status === 'scheduled').length;
        const reason = await promptDialog(`Cancel "${ev.title}"?`, open > 0 ? `Its ${open} upcoming match${open === 1 ? ' is' : 'es are'} cancelled too. Reason:` : 'Reason (e.g. rain, venue unavailable)', 'Cancel event');
        if (reason === null) return;
        if (await action.run('/events', 'PUT', { eventId: ev.eventId, action: 'cancel', reason })) {
            reload();
            void successDialog(`${noun} cancelled`);
        }
    };

    const remove = async (ev: EventRow) => {
        const upcoming = ev.status === 'scheduled';
        const ok = await confirmDialog(`Delete "${ev.title}"?`,
            `This ${noun.toLowerCase()}${kind !== 'match' && ev.participants.length > 0 ? ` and its ${ev.participants.length} entr${ev.participants.length === 1 ? 'y' : 'ies'}` : ''}${ev.status === 'completed' ? ', including its results,' : ''} will be removed permanently.${(ev.fixtures ?? []).some(x => x.status === 'scheduled') ? ' Its upcoming matches are cancelled.' : ''}${upcoming ? ' Parents of entered students are told. To keep a record instead, use Cancel.' : ''}`,
            'Delete', { icon: 'warning', cancelText: 'Keep it' });
        if (!ok) return;
        if (await action.run(`/events?eventId=${encodeURIComponent(ev.eventId)}`, 'DELETE')) {
            reload();
            void successDialog(`${noun} deleted`);
        }
    };

    return (
        // With 4 cards per page the list fits the screen, so the page scrollbar is hidden (it still scrolls on very small screens)
        <div className="space-y-3 hide-page-scrollbar">
            {hideToolbarSearchAndAdd ? (
                <div className="flex flex-wrap items-center gap-3">
                    <Tabs value={tab} onChange={t => { setTab(t); setPage(1); }} options={[
                        { id: 'scheduled', label: 'Upcoming', count: count('scheduled') },
                        { id: 'completed', label: 'Completed', count: count('completed') },
                        { id: 'cancelled', label: 'Cancelled', count: count('cancelled') },
                    ]} />
                </div>
            ) : (
                <div className="cs-card px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
                    <Tabs value={tab} onChange={t => { setTab(t); setPage(1); }} options={[
                        { id: 'scheduled', label: 'Upcoming', count: count('scheduled') },
                        { id: 'completed', label: 'Completed', count: count('completed') },
                        { id: 'cancelled', label: 'Cancelled', count: count('cancelled') },
                    ]} />
                    <div className="flex flex-1 items-center justify-end gap-2.5 min-w-[260px]">
                        <div className="relative flex-1 min-w-[200px]">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                className="cs-input pl-8 text-xs w-full"
                                style={{ height: '36px' }}
                                placeholder={kind === 'match' || kind === 'tournament' ? `Search ${plural}, venue, or opponent…` : `Search ${plural} or venue…`}
                                value={search}
                                onChange={e => { setSearch(e.target.value); setPage(1); }}
                            />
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
            )}
            <FormError error={action.error} />

            {rows.length === 0 ? (
                <Empty
                    title={data.length === 0 ? `No ${plural} yet` : `No ${tab === 'scheduled' ? 'upcoming' : tab} ${plural}`}
                    text={kind === 'match' && !teams?.length ? 'Create a team in the Teams tab, then schedule its matches here.' : `Scheduled ${plural} appear here with their entries and results.`}
                />
            ) : (
                <>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE).map(ev => (
                        <div key={ev.eventId} data-focus-id={ev.eventId} className="cs-card px-4 py-3.5 flex flex-col gap-2.5">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <div className="text-[15px] leading-snug font-extrabold text-slate-900 truncate">{ev.title}</div>
                                    {kind !== 'match' && (ev.courseTitle || ev.batchName) && (
                                        <div className="text-xs font-semibold text-indigo-600 truncate">
                                            {[ev.courseTitle, ev.batchName].filter(Boolean).join(' · ')}
                                        </div>
                                    )}
                                    {kind === 'match' && (
                                        <div className="text-xs font-semibold text-slate-600">
                                            {ev.teamName ?? 'Team removed'} vs {ev.opponent}{ev.homeAway ? ` · ${ev.homeAway}` : ''}
                                            {ev.tournamentTitle ? ` · ${ev.tournamentTitle}` : ''}
                                        </div>
                                    )}
                                </div>
                                {ev.result ? <Pill tone={RESULT_TONE[ev.result]}>{ev.result}</Pill>
                                    : <Pill tone={ev.status === 'cancelled' ? 'slate' : ev.status === 'completed' ? 'green' : ev.eventDate <= today ? 'amber' : 'accent'}>
                                        {ev.status === 'scheduled' && ev.eventDate <= today ? (resultWait(ev) ? 'In progress' : 'Result due') : ev.status}
                                    </Pill>}
                            </div>
                            {/* One line: a long venue is shortened (full details on hover), so every card keeps the same height */}
                            <div className="flex items-center gap-x-3 text-xs text-slate-600 whitespace-nowrap min-w-0"
                                title={[ev.venue, Number(ev.entryFee) > 0 ? `Entry ${money(ev.entryFee)}` : '', ev.registrationDeadline ? `Entries close ${formatDate(ev.registrationDeadline)}` : ''].filter(Boolean).join(' · ') || undefined}>
                                <span className="inline-flex items-center gap-1 shrink-0"><CalendarDays size={13} />
                                    {formatDate(ev.eventDate)}{ev.endDate && ev.endDate !== ev.eventDate ? ` – ${formatDate(ev.endDate)}` : ''}{ev.startTime ? ` · ${ev.startTime.slice(0, 5)}` : ''}
                                </span>
                                {/* Same order on every card: dates, then venue; fee and closing date are on the Entries row */}
                                <span className="inline-flex items-center gap-1 min-w-0 flex-1">{ev.venue && <><MapPin size={13} className="shrink-0" /> <span className="truncate">{ev.venue}</span></>}</span>
                            </div>
                            {ev.status === 'completed' && kind === 'match' && (
                                <div className="text-sm font-extrabold text-slate-900">Score: {ev.ourScore} – {ev.opponentScore}</div>
                            )}
                            {/* Every card has the same rows (one line each), so cards line up without blank space */}
                            {kind !== 'match' && (
                                <div className="rounded-lg border border-slate-100 bg-slate-50/60 divide-y divide-slate-100 text-xs">
                                    <div className="flex items-center gap-2 px-3 py-1.5 min-w-0">
                                        <span className="w-[60px] shrink-0 text-[10.5px] font-bold uppercase text-slate-400">Entries</span>
                                        <span className="shrink-0 inline-flex items-center gap-1 rounded-md bg-white border border-slate-200 px-1.5 text-[11px] font-semibold text-slate-600" title="Entered / places"><Users size={11} /> {ev.participants.length}{ev.capacity ? `/${ev.capacity}` : ''}</span>
                                        {ev.participants.length === 0 ? <span className="text-slate-400">No entries yet</span> : (
                                            <span className="truncate text-slate-700" title={ev.participants.map(p => [p.name, p.entryCategory, p.result].filter(Boolean).join(' · ')).join('\n')}>
                                                {ev.participants.slice(0, SHOW_ENTRIES).map(p => (p.result ? `${p.name} (${p.result})` : p.name)).join(', ')}
                                            </span>
                                        )}
                                        {ev.participants.length > SHOW_ENTRIES && (
                                            <button type="button" className="shrink-0 rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700"
                                                title={ev.participants.slice(SHOW_ENTRIES).map(p => p.name).join(', ')}
                                                onClick={() => canManage && ev.status === 'scheduled' && ev.canEdit !== false && setEntries(ev)}>
                                                +{ev.participants.length - SHOW_ENTRIES} more
                                            </button>
                                        )}
                                        {(Number(ev.entryFee) > 0 || (ev.registrationDeadline && ev.status === 'scheduled')) && (
                                            <span className="ml-auto shrink-0 pl-2 text-[11px] text-slate-500">
                                                {[Number(ev.entryFee) > 0 ? `Fee ${money(ev.entryFee)}` : '', ev.registrationDeadline && ev.status === 'scheduled' ? `Closes ${formatDate(ev.registrationDeadline)}` : ''].filter(Boolean).join(' · ')}
                                            </span>
                                        )}
                                    </div>
                                    {kind === 'tournament' && hasTeams && ev.fixtures && (() => {
                                        // The next match to play, else the last one played
                                        const next = ev.fixtures.find(x => x.status === 'scheduled') ?? ev.fixtures[ev.fixtures.length - 1];
                                        return (
                                            <div className="flex items-center gap-2 px-3 py-1.5 min-w-0">
                                                <span className="w-[60px] shrink-0 text-[10.5px] font-bold uppercase text-slate-400">Matches</span>
                                                {!next ? <span className="text-slate-400">No matches yet</span> : (
                                                    <span className="truncate text-slate-700" title={ev.fixtures.map(x => `${x.title} · vs ${x.opponent} · ${x.status === 'completed' ? `${x.ourScore} – ${x.opponentScore}` : formatDate(x.eventDate)}`).join('\n')}>
                                                        <b>{next.title}</b> · vs {next.opponent} · {next.status === 'completed' ? `${next.ourScore} – ${next.opponentScore}${next.result ? ` (${next.result})` : ''}` : `${formatDate(next.eventDate)}${next.startTime ? ` · ${next.startTime.slice(0, 5)}` : ''}`}
                                                    </span>
                                                )}
                                                {ev.fixtures.length > 1 && <span className="ml-auto shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600" title="All matches are under Teams & Matches">+{ev.fixtures.length - 1} more</span>}
                                            </div>
                                        );
                                    })()}
                                </div>
                            )}
                            {ev.winner && <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-slate-900"><Trophy size={15} className="text-amber-500" /> Winner: {ev.winner}</div>}
                            {ev.notes && <div className="text-xs text-slate-500 line-clamp-2" title={ev.notes}>{ev.notes}</div>}
                            {ev.managed && (
                                <p className="mt-auto pt-2 border-t border-slate-100 text-[11px] text-slate-500">Managed in <a className="font-semibold text-indigo-700 hover:underline" href={`/dashboard/tournaments/details?id=${ev.tournamentId ?? ev.eventId}&tab=matches`}>Tournaments</a>{ev.tournamentTitle ? ` · ${ev.tournamentTitle}` : ''}.</p>
                            )}
                            {!ev.managed && ev.status === 'scheduled' && ev.canEdit === false && (
                                <p className="mt-auto pt-2 border-t border-slate-100 text-[11px] text-slate-400">Academy-wide: an administrator manages it.</p>
                            )}
                            {!ev.managed && ev.status === 'scheduled' && ev.canEdit !== false && (
                                <div className="mt-auto pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {canManage && kind !== 'match' && (
                                            <button type="button" className="btn-secondary text-xs" style={ACTION} onClick={() => setEntries(ev)}><Users size={13} /> Entries</button>
                                        )}
                                        {canManage && hasTeams && kind === 'tournament' && ev.fixtures && (
                                            <button type="button" className="btn-secondary text-xs" style={ACTION} onClick={() => setFixtureOf(ev)}><Plus size={13} /> Match</button>
                                        )}
                                        {canRecord && (
                                            <PrimaryButton
                                                style={ACTION}
                                                onClick={() => setCompleting(ev)}
                                                disabled={resultWait(ev) !== null}
                                                title={resultWait(ev) ?? undefined}
                                            >
                                                <Trophy size={13} /> {kind === 'match' ? 'Enter Score' : 'Record Results'}
                                            </PrimaryButton>
                                        )}
                                    </div>
                                    {canManage && (
                                        <div className="flex items-center gap-1.5 ml-auto">
                                            <button type="button" className="btn-secondary text-xs" style={ICON} onClick={() => setEditing(ev)} title={`Edit ${noun.toLowerCase()}`} aria-label={`Edit ${noun.toLowerCase()}`}><Pencil size={14} /></button>
                                            <button type="button" className="btn-secondary text-xs" style={{ ...ICON, color: '#B45309' }} onClick={() => cancel(ev)} disabled={action.busy} title={`Cancel ${noun.toLowerCase()} (keeps a record)`} aria-label={`Cancel ${noun.toLowerCase()}`}>
                                                <XCircle size={14} />
                                            </button>
                                            <button type="button" className="btn-secondary text-xs" style={{ ...ICON, color: '#DC2626', borderColor: 'rgba(220,38,38,0.35)' }} onClick={() => void remove(ev)} disabled={action.busy}
                                                title={`Delete ${noun.toLowerCase()}`} aria-label={`Delete ${noun.toLowerCase()}`}>
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                            {ev.status !== 'scheduled' && canManage && ev.canEdit !== false && (
                                <div className="mt-auto pt-2 border-t border-slate-100 flex justify-end gap-2">
                                    {ev.status === 'completed' && ev.fixtures && (
                                        <button type="button" className="btn-secondary text-xs" onClick={() => setCompleting(ev)}><Pencil size={13} /> Correct result</button>
                                    )}
                                    <button type="button" className="btn-secondary text-xs" style={{ color: '#DC2626', borderColor: 'rgba(220,38,38,0.35)', padding: '6px 10px' }} onClick={() => void remove(ev)} disabled={action.busy} title={`Delete ${noun.toLowerCase()}`}>
                                        <Trash2 size={13} /> Delete
                                    </button>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
                <Pagination currentPage={currentPage} totalItems={rows.length} pageSize={PAGE_SIZE} onPageChange={setPage} recordLabel={plural} />
                </>
            )}

            {editing && (
                <EventModal kind={kind} event={editing === 'new' ? null : editing} teams={teams ?? []}
                    onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
            )}
            {fixtureOf && <FixtureModal tournament={fixtureOf} onClose={() => setFixtureOf(null)} onSaved={() => { setFixtureOf(null); reload(); }} />}
            {entries && <EntriesModal event={entries} onClose={() => setEntries(null)} onSaved={() => { setEntries(null); reload(); }} />}
            {completing && <ResultModal event={completing} onClose={() => setCompleting(null)} onSaved={() => { setCompleting(null); reload(); }} />}
        </div>
    );
}

/** A match of our teams inside a tournament; it also appears under Teams & Matches, where its score is entered. */
function FixtureModal({ tournament, onClose, onSaved }: { tournament: EventRow; onClose: () => void; onSaved: () => void }) {
    const { data: teams, error } = useApi<TeamOption[]>('/teams');
    if (!teams || teams.length === 0) {
        return (
            <Modal title={`Add match · ${tournament.title}`} onClose={onClose} maxWidth="420px">
                <p className="text-sm text-slate-600">{error ? `Could not load teams: ${error}` : teams ? 'Create a team in Teams & Matches first, then add its matches here.' : 'Loading…'}</p>
            </Modal>
        );
    }
    return <EventModal kind="match" event={null} teams={teams} tournament={tournament} onClose={onClose} onSaved={onSaved} />;
}

function EventModal({ kind, event, teams, tournament, onClose, onSaved }: {
    kind: EventKind; event: EventRow | null; teams: TeamOption[]; tournament?: EventRow; onClose: () => void; onSaved: () => void;
}) {
    const L = useLabels();
    const noun = NOUN[kind];
    const submit = useSubmit();
    const defaultBranch = useDefaultBranch();
    const [f, setF] = useState({
        title: event?.title ?? '', discipline: event?.discipline ?? tournament?.discipline ?? '', eventDate: event?.eventDate ?? (tournament && lastDay(tournament) === tournament.eventDate ? tournament.eventDate : ''), endDate: event?.endDate ?? '',
        startTime: event?.startTime?.slice(0, 5) ?? '', venue: event?.venue ?? tournament?.venue ?? '', teamId: event?.teamId ?? '', opponent: event?.opponent ?? '',
        homeAway: event?.homeAway ?? 'home', capacity: event?.capacity ? String(event.capacity) : '', entryFee: event && Number(event.entryFee) ? String(event.entryFee) : '',
        registrationDeadline: event?.registrationDeadline ?? '', notes: event?.notes ?? '',
        branchId: event ? (event.branchId ?? '') : defaultBranch,
        courseId: event?.courseId ?? '',
        batchId: event?.batchId ?? '',
        tournamentId: event?.tournamentId ?? tournament?.eventId ?? '',
    });
    // A match of a branch's team belongs to that branch; only an academy-wide team leaves the choice open
    const teamBranch = kind === 'match' ? teams.find(t => t.teamId === f.teamId)?.branchId ?? null : null;
    const { data: courses } = useApi<Array<{ courseId: string; title: string; branchId?: string | null }>>(kind !== 'match' ? '/courses' : null);
    const { data: batches } = useApi<Array<{ batchId: string; name: string; courseId: string; branchId?: string | null }>>(kind !== 'match' ? '/batches?branchId=all' : null);
    const availableCourses = (courses ?? []).filter(c => !f.branchId || !c.branchId || c.branchId === f.branchId);
    const availableBatches = (batches ?? []).filter(b =>
        (!f.branchId || !b.branchId || b.branchId === f.branchId)
        && (!f.courseId || b.courseId === f.courseId)
    );
    // Upcoming tournaments this match can be a fixture of (offered once the database supports it)
    const { data: cups } = useApi<EventRow[]>(kind === 'match' ? '/events?kind=tournament' : null);
    const cupOptions = (cups ?? []).filter(c => c.fixtures && (c.status === 'scheduled' || c.eventId === event?.tournamentId) && (!teamBranch || !c.branchId || c.branchId === teamBranch));
    const cup = cupOptions.find(c => c.eventId === f.tournamentId) ?? (tournament?.eventId === f.tournamentId ? tournament : undefined);
    const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF(v => ({ ...v, [k]: e.target.value }));
    const today = localDate();

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const err = firstError(
            check.text(f.title, 'Title', 3, 160),
            !f.eventDate ? 'Date is required.' : (f.eventDate < today && f.eventDate !== event?.eventDate ? 'Date cannot be in the past.' : ''),
            f.endDate && f.endDate < f.eventDate ? 'End date must be on or after the start date.' : '',
            cup && f.eventDate && (f.eventDate < cup.eventDate || f.eventDate > lastDay(cup)) ? `${cup.title} runs from ${formatDate(cup.eventDate)} to ${formatDate(lastDay(cup))}: choose a date in between.` : '',
            kind === 'match' && !f.teamId ? 'Choose the team playing.' : '',
            kind === 'match' ? check.text(f.opponent, 'Opponent', 2, 120) : '',
            check.int(f.capacity, 'Capacity', 1, 10000, false),
            check.money(f.entryFee, 'Entry fee', 1000000),
            f.registrationDeadline && f.eventDate && f.registrationDeadline > f.eventDate ? 'Entries must close on or before the event date.' : '',
            kind === 'match' || !event || !f.capacity || Number(f.capacity) >= event.participants.length ? '' : `${event.participants.length} are already entered; capacity cannot be lower.`,
        );
        if (err) { submit.setError(err); return; }
        const { tournamentId, courseId, batchId, ...fields } = f;
        const body = {
            kind, ...fields, branchId: teamBranch || f.branchId || null,
            ...(kind !== 'match' ? { courseId: courseId || null, batchId: batchId || null } : {}),
            ...(kind === 'match' && cups?.some(c => c.fixtures) ? { tournamentId: tournamentId || null } : {}),
            ...(event ? { eventId: event.eventId } : {}),
            teamId: kind === 'match' ? f.teamId : null,
            opponent: kind === 'match' ? f.opponent : null,
            homeAway: kind === 'match' ? f.homeAway : null,
        };
        if (await submit.run('/events', event ? 'PUT' : 'POST', body)) {
            void successDialog(event ? `${noun} updated` : `${noun} scheduled`);
            onSaved();
        }
    };

    return (
        <Modal title={event ? `Edit ${noun}` : tournament ? `Add match · ${tournament.title}` : `Schedule ${noun}`} onClose={onClose} maxWidth="560px">
            <form className="space-y-3" onSubmit={save} noValidate>
                <Field label="Title" required>
                    <input className="cs-input" maxLength={160} placeholder={kind === 'match' ? 'e.g. District League – Round 3' : `e.g. State ${noun} 2027`} value={f.title} onChange={set('title')} />
                </Field>
                {kind === 'match' && !tournament && (cupOptions.length > 0 || f.tournamentId) && (
                    <Field label="Tournament">
                        <select className="cs-input" aria-label="Tournament" value={f.tournamentId} onChange={set('tournamentId')}>
                            <option value="">Not part of a tournament</option>
                            {cupOptions.map(c => <option key={c.eventId} value={c.eventId}>{c.title} ({formatDate(c.eventDate)})</option>)}
                        </select>
                    </Field>
                )}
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
                        <input type="date" className="cs-input" min={cup ? cup.eventDate : event ? undefined : today} max={cup ? lastDay(cup) : localDate(730)} value={f.eventDate} onChange={set('eventDate')} />
                    </Field>
                    {kind === 'match' ? (
                        <Field label="Home / Away">
                            <select className="cs-input" value={f.homeAway} onChange={set('homeAway')}>
                                <option value="home">Home</option><option value="away">Away</option><option value="neutral">Neutral</option>
                            </select>
                        </Field>
                    ) : (
                        <Field label="End date">
                            <input type="date" className="cs-input" min={f.eventDate || today} max={f.eventDate ? new Date(Date.parse(f.eventDate) + 60 * 86400000).toISOString().slice(0, 10) : undefined} value={f.endDate} onChange={set('endDate')} />
                        </Field>
                    )}
                    <Field label="Start time">
                        <input type="time" className="cs-input" value={f.startTime} onChange={set('startTime')} />
                    </Field>
                </div>
                {(event?.fixtures ?? []).some(x => x.status === 'scheduled') && (
                    <p className="text-[11px] text-slate-500">If you move the tournament, upcoming matches that no longer fit its dates move by the same number of days.</p>
                )}
                {!teamBranch && <BranchField value={f.branchId} onChange={branchId => setF(v => {
                    const nextCourses = (courses ?? []).filter(c => !branchId || !c.branchId || c.branchId === branchId);
                    const keepCourse = !v.courseId || nextCourses.some(c => c.courseId === v.courseId);
                    const nextCourseId = keepCourse ? v.courseId : '';
                    const nextBatches = (batches ?? []).filter(b => (!branchId || !b.branchId || b.branchId === branchId) && (!nextCourseId || b.courseId === nextCourseId));
                    const keepBatch = !v.batchId || nextBatches.some(b => b.batchId === v.batchId);
                    return { ...v, branchId, courseId: nextCourseId, batchId: keepBatch ? v.batchId : '' };
                })} hint={kind === 'match' ? 'A match is saved under its team\'s branch.' : undefined} />}
                {kind !== 'match' && (
                    <div className="grid grid-cols-2 gap-3">
                        <Field label={`${L.course} (Optional)`}>
                            <SelectMenu
                                label={L.course}
                                placeholder={`All ${L.courses}`}
                                value={f.courseId}
                                options={availableCourses.map(c => ({ value: c.courseId, label: c.title }))}
                                onChange={courseId => setF(v => {
                                    const nextBatches = (batches ?? []).filter(b => (!v.branchId || !b.branchId || b.branchId === v.branchId) && (!courseId || b.courseId === courseId));
                                    const keepBatch = !v.batchId || nextBatches.some(b => b.batchId === v.batchId);
                                    return { ...v, courseId, batchId: keepBatch ? v.batchId : '' };
                                })}
                            />
                        </Field>
                        <Field label={`${L.batch} (Optional)`}>
                            <SelectMenu
                                label={L.batch}
                                placeholder={`All ${L.batches}`}
                                value={f.batchId}
                                options={availableBatches.map(b => ({ value: b.batchId, label: b.name }))}
                                onChange={batchId => setF(v => ({ ...v, batchId }))}
                            />
                        </Field>
                    </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Venue">
                        <input className="cs-input" maxLength={160} value={f.venue} onChange={set('venue')} />
                    </Field>
                    <Field label={DISCIPLINE_LABEL[kind] ?? 'Sport / discipline'}>
                        <input className="cs-input" maxLength={80} value={f.discipline} onChange={set('discipline')} />
                    </Field>
                </div>
                {kind !== 'match' && (
                    <div className="grid grid-cols-3 gap-3">
                        <Field label="Places">
                            <input className="cs-input" inputMode="numeric" placeholder="No limit" value={f.capacity} onChange={e => setF(v => ({ ...v, capacity: e.target.value.replace(/\D/g, '') }))} />
                        </Field>
                        <Field label="Entry fee (₹)" hint="Invoiced to each entrant">
                            <input className="cs-input" inputMode="decimal" placeholder="0" value={f.entryFee} onChange={e => setF(v => ({ ...v, entryFee: e.target.value.replace(/[^\d.]/g, '') }))} />
                        </Field>
                        <Field label="Entries close">
                            <input type="date" className="cs-input" min={event ? undefined : today} max={f.eventDate || undefined} value={f.registrationDeadline} onChange={set('registrationDeadline')} />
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
    const submit = useSubmit();
    // Everyone ticked since the pop-up opened, starting with the saved entries: they keep their row whatever the filters show
    const [listed, setListed] = useState<ListedStudent[]>(event.participants.map(p => ({ studentId: p.studentId, name: p.name, enrollmentNumber: p.enrollmentNumber })));
    const keep = (people: ListedStudent[]) => setListed(l => [...l, ...people.filter(p => !l.some(x => x.studentId === p.studentId))]);
    const [picked, setPicked] = useState<Record<string, string>>(Object.fromEntries(event.participants.map(p => [p.studentId, p.entryCategory ?? ''])));
    // An event of one branch takes only that branch's athletes (the API refuses others too)
    const { controls, others, note } = useStudentChecklist(listed, event.branchId, `${Object.keys(picked).length}${event.capacity ? ` / ${event.capacity}` : ''} selected`, { lockBranch: true });
    const full = event.capacity !== null && Object.keys(picked).length >= event.capacity;
    // Enter a whole team at once: its players are added with the team's name as their category (QA S-011)
    const { data: allTeams } = useApi<Array<{ teamId: string; name: string; branchId?: string | null; members: ListedStudent[] }>>('/teams');
    // For a branch event, a team is offered when some of its players belong to that branch (home branch or a batch
    // there), whatever branch the team itself was saved under; only those players are added
    const { data: branchStudents } = useApi<{ students: Array<{ studentId: string; status: string }> }>(event.branchId ? `/students?limit=200&branchId=${event.branchId}` : null);
    const inBranch = (id: string) => !event.branchId || Boolean(branchStudents?.students.some(s => s.studentId === id && s.status !== 'withdrawn' && s.status !== 'completed'));
    const teamList = allTeams?.filter(t => !event.branchId || t.members.some(m => inBranch(m.studentId)));
    const enterTeam = (teamId: string) => {
        const found = (teamList ?? []).find(t => t.teamId === teamId);
        if (!found) return;
        const skipped = found.members.filter(m => !inBranch(m.studentId)).length;
        const team = { ...found, members: found.members.filter(m => inBranch(m.studentId)) };
        const missing = team.members.filter(m => !(m.studentId in picked)).length;
        const room = event.capacity === null ? Infinity : event.capacity - Object.keys(picked).length;
        const notes = [
            missing > room ? `Only ${Math.max(room, 0)} place${room === 1 ? '' : 's'} left: ${Math.max(room, 0)} of ${missing} ${team.name} players added.` : '',
            skipped > 0 ? `${skipped} ${team.name} player${skipped === 1 ? ' is' : 's are'} not in this tournament's branch and ${skipped === 1 ? 'was' : 'were'} not added.` : '',
        ].filter(Boolean);
        submit.setError(notes.length ? notes.join(' ') : null);
        keep(team.members.map(m => ({ studentId: m.studentId, name: m.name, enrollmentNumber: m.enrollmentNumber })));
        setPicked(p => {
            const next = { ...p };
            for (const m of team.members) {
                if (event.capacity !== null && Object.keys(next).length >= event.capacity) break; // places limit (QA S-031)
                if (!(m.studentId in next)) next[m.studentId] = team.name;
            }
            return next;
        });
    };

    const toggle = (s: ListedStudent) => {
        keep([s]);
        setPicked(p => {
            const next = { ...p };
            if (s.studentId in next) delete next[s.studentId]; else next[s.studentId] = '';
            return next;
        });
    };
    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (event.capacity !== null && Object.keys(picked).length > event.capacity) { submit.setError(`Only ${event.capacity} places are available.`); return; }
        const participants = Object.entries(picked).map(([studentId, entryCategory]) => ({ studentId, entryCategory }));
        if (await submit.run('/events', 'PUT', { eventId: event.eventId, action: 'participants', participants })) {
            void successDialog(event.kind === 'tournament' && Number(event.entryFee) > 0 ? 'Entries saved & fee invoices generated' : 'Entries saved');
            onSaved();
        }
    };

    return (
        <Modal title={`Entries · ${event.title}`} onClose={onClose} maxWidth="640px">
            <form className="space-y-3.5" onSubmit={save}>
                {(teamList ?? []).some(t => t.members.length > 0) && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-1.5">
                        <label className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                            Quick-Add Team
                        </label>
                        <select
                            className="cs-input text-xs bg-white"
                            // Back to "+ Enter a whole team…" after each team, ready for the next
                            value=""
                            onChange={e => enterTeam(e.target.value)}
                            aria-label="Enter a team"
                        >
                            <option value="">+ Enter a whole team…</option>
                            {(teamList ?? []).filter(t => t.members.length > 0).map(t => <option key={t.teamId} value={t.teamId}>{t.name} ({(() => { const here = t.members.filter(m => inBranch(m.studentId)).length; return here === t.members.length ? `${here} player${here === 1 ? '' : 's'}` : `${here} of ${t.members.length} players in this branch`; })()})</option>)}
                        </select>
                    </div>
                )}
                <div className="space-y-2.5">
                    {controls}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                    {[...listed, ...others].map(s => {
                        const on = s.studentId in picked;
                        const initials = s.name
                            .split(/\s+/)
                            .filter(Boolean)
                            .slice(0, 2)
                            .map(p => p[0]?.toUpperCase() || '')
                            .join('');
                        return (
                            <label
                                key={s.studentId}
                                className={`flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2 px-3.5 py-2.5 cursor-pointer transition-colors ${on ? 'bg-indigo-50/40' : 'hover:bg-slate-50'}`}
                            >
                                <input
                                    type="checkbox"
                                    checked={on}
                                    disabled={!on && full}
                                    onChange={() => toggle(s)}
                                    aria-label={`Enter ${s.name}`}
                                    style={{ accentColor: 'var(--cs-primary)' }}
                                />
                                <div
                                    className="h-8 w-8 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0"
                                    style={{
                                        background: on ? 'var(--cs-primary)' : 'var(--cs-surface-container-low)',
                                        color: on ? '#FFFFFF' : 'var(--cs-primary)',
                                    }}
                                >
                                    {initials || 'S'}
                                </div>
                                <div className="flex-1 min-w-0 text-xs">
                                    <div className="font-bold text-slate-900 truncate">{s.name}</div>
                                    <div className="text-[11px] font-mono text-slate-400">{s.enrollmentNumber}</div>
                                </div>
                                {on && (
                                    <input
                                        className="cs-input text-xs w-full sm:w-56 shrink-0 bg-white"
                                        style={{ height: '32px' }}
                                        maxLength={80}
                                        placeholder="Category (optional)"
                                        aria-label={`Category for ${s.name}`}
                                        title={picked[s.studentId] || undefined}
                                        value={picked[s.studentId]}
                                        onClick={e => e.stopPropagation()}
                                        onChange={e => setPicked(p => ({ ...p, [s.studentId]: e.target.value }))}
                                    />
                                )}
                            </label>
                        );
                    })}
                    {note && <div className="p-4 text-xs text-slate-400 text-center">{note}</div>}
                </div>
                <FormError error={submit.error} />
                <ModalActions busy={submit.busy} onCancel={onClose} submitLabel="Save Entries" />
            </form>
        </Modal>
    );
}

function ResultModal({ event, onClose, onSaved }: { event: EventRow; onClose: () => void; onSaved: () => void }) {
    const submit = useSubmit();
    // A completed event is opened again only to correct a mistake
    const correct = event.status === 'completed';
    const [ours, setOurs] = useState(event.ourScore ?? '');
    const [theirs, setTheirs] = useState(event.opponentScore ?? '');
    const [result, setResult] = useState<string>(event.result ?? '');
    const [notes, setNotes] = useState(correct ? event.notes ?? '' : '');
    const [winner, setWinner] = useState(event.winner ?? '');
    const askWinner = event.kind === 'tournament' && event.fixtures !== undefined;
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
        const open = (event.fixtures ?? []).filter(x => x.status === 'scheduled').length;
        if (open > 0 && !(await confirmDialog(`${open} match${open === 1 ? ' has' : 'es have'} no result yet`, 'Finish the tournament anyway? You can still enter the scores under Teams & Matches.', 'Finish anyway', { icon: 'warning', cancelText: 'Go back' }))) return;
        const body = event.kind === 'match'
            ? { eventId: event.eventId, action: 'complete', ...(correct ? { correct } : {}), ourScore: ours.trim(), opponentScore: theirs.trim(), result: derived || result, notes }
            : { eventId: event.eventId, action: 'complete', ...(correct ? { correct } : {}), ...(askWinner ? { winner: winner.trim() } : {}), notes, results: Object.entries(results).map(([studentId, r]) => ({ studentId, result: r })) };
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
                                <input className="cs-input text-xs w-44" maxLength={40} list="result-options" placeholder={`e.g. ${(RESULT_OPTIONS[event.kind] ?? SPORT_RESULTS)[0]}`} value={results[p.studentId]}
                                    onChange={e => setResults(r => ({ ...r, [p.studentId]: e.target.value }))} />
                            </div>
                        ))}
                        <datalist id="result-options">
                            {(RESULT_OPTIONS[event.kind] ?? SPORT_RESULTS).map(o => <option key={o} value={o} />)}
                        </datalist>
                    </div>
                )}
                {askWinner && (
                    <Field label="Winner" hint="Pick one of ours or type another team's name. It is shown on the tournament.">
                        <input className="cs-input" maxLength={120} list="winner-options" aria-label="Winner" placeholder="e.g. U-16 XI" value={winner} onChange={e => setWinner(e.target.value)} />
                        <datalist id="winner-options">
                            {Array.from(new Set([...event.fixtures!.flatMap(x => [x.teamName, x.opponent]), ...event.participants.flatMap(p => [p.entryCategory, p.name])].filter((v): v is string => Boolean(v))))
                                .map(o => <option key={o} value={o} />)}
                        </datalist>
                    </Field>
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
