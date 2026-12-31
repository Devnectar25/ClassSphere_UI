'use client';

import { useState } from 'react';
import { Plus, Pencil, Trash2, Search, X, History } from 'lucide-react';
import Modal from '@/components/Modal';
import SelectMenu from '@/components/SelectMenu';
import { useApi, formatDate } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useWorkspace } from '@/lib/workspace';
import { confirmDialog, successDialog } from '@/lib/dialogs';
import { useAcademyCategory } from '../CategoryContext';
import {
    Empty, Field, FormError, LoadError, Loading, ModalActions, Pill, PrimaryButton, Tabs,
    StudentPicker, check, firstError, localDate, useCan, useSubmit, useOpenBatches,
} from './shared';

export type AssessmentKind = 'skill' | 'belt-grading' | 'grade-exam' | 'practice' | 'video' | 'portfolio';
type Result = 'pending' | 'pass' | 'fail' | 'reviewed';
interface Assessment {
    assessmentId: string; kind: AssessmentKind; studentId: string; studentName: string; enrollmentNumber: string; title: string;
    assessedOn: string; assessorName: string | null; scores: Array<{ skill: string; score: number }>; overallScore: number | null;
    currentLevel: string | null; targetLevel: string | null; result: Result; remarks: string | null;
    /** For the filters: home branch, current batches, and every branch the student trains in */
    branchId?: string | null; batchIds?: string[]; branchIds?: string[];
}

const LABEL: Record<AssessmentKind, string> = {
    skill: 'Assessment', 'belt-grading': 'Grading', 'grade-exam': 'Exam', practice: 'Practice Review', video: 'Performance Review', portfolio: 'Portfolio Entry',
};
/** Placeholders for the title and the current → target level, in each academy type's own words (QA BUG-C09) */
const HINTS: Record<AssessmentKind, { title: string; from: string; to: string }> = {
    skill: { title: 'e.g. Monthly batting review', from: 'e.g. Intermediate', to: 'e.g. Competitive' },
    'belt-grading': { title: 'e.g. Kyu grading – March', from: 'e.g. White Belt', to: 'e.g. Yellow Belt' },
    'grade-exam': { title: 'e.g. Trinity Grade 1 Piano', from: 'e.g. Initial', to: 'e.g. Grade 1' },
    practice: { title: 'e.g. Weekly practice review', from: 'e.g. Grade 1', to: 'e.g. Grade 2' },
    video: { title: 'e.g. Performance review – March', from: 'e.g. Beginner', to: 'e.g. Intermediate' },
    portfolio: { title: 'e.g. Term portfolio review', from: 'e.g. Beginner', to: 'e.g. Intermediate' },
};
/** A grade exam can be booked up to a year ahead; it stays Pending until it has taken place (QA BUG-C03) */
const BOOK_AHEAD_DAYS = 365;
/** Suggested skills per kind; any skill can be typed instead */
const SUGGESTED: Partial<Record<AssessmentKind, string[]>> = {
    skill: ['Technique', 'Fitness', 'Speed', 'Agility', 'Game Sense', 'Teamwork', 'Discipline'],
    'belt-grading': ['Kihon', 'Kata', 'Kumite', 'Discipline'],
    'grade-exam': ['Theory', 'Practical', 'Expression'],
    practice: ['Scales', 'Pieces', 'Sight-reading', 'Rhythm'],
};
const RESULT_TONE: Record<Result, 'green' | 'red' | 'blue' | 'slate'> = { pass: 'green', fail: 'red', reviewed: 'blue', pending: 'slate' };
const PAGE_SIZE = 5;

export default function Assessments({ kind }: { kind: AssessmentKind }) {
    const [view, setView] = useState<'reviews' | 'home'>('reviews');
    // Practice Log: the instructors' reviews, and the home practice parents log in the portal (QA BUG-C02)
    if (kind !== 'practice') return <AssessmentList kind={kind} />;
    return (
        <div className="space-y-4">
            <Tabs value={view} onChange={setView} options={[
                { id: 'reviews', label: 'Instructor reviews' },
                { id: 'home', label: 'Home practice (from parents)' },
            ]} />
            {view === 'reviews' ? <AssessmentList kind={kind} /> : <HomePractice />}
        </div>
    );
}

interface HomeLog {
    logId: string; studentId: string; studentName: string; studentCode: string; branchId: string | null;
    date: string; hours: number; piece: string | null; notes: string | null; loggedBy: string | null;
}

/** Home practice logged by parents (last 90 days), read-only: per learner totals and every entry. */
function HomePractice() {
    const { t } = useAcademyCategory();
    const { data, error } = useApi<HomeLog[]>('/practice-logs');
    const [studentId, setStudentId] = useState('');
    const [search, setSearch] = useState('');
    if (error) return <LoadError error={`Could not load home practice: ${error}`} />;
    if (!data) return <Loading />;
    if (data.length === 0) {
        return <Empty title="No home practice logged yet" text={`Parents log their child's daily practice in the parent portal; the last 90 days appear here.`} />;
    }
    const learners = [...new Map(data.map(l => [l.studentId, `${l.studentName} (${l.studentCode})`])).entries()]
        .sort((x, y) => x[1].localeCompare(y[1])).map(([value, label]) => ({ value, label }));
    const q = search.trim().toLowerCase();
    const rows = data.filter(l => (!studentId || l.studentId === studentId)
        && (!q || `${l.studentName} ${l.studentCode} ${l.piece ?? ''} ${l.notes ?? ''}`.toLowerCase().includes(q)));
    const totalHours = Math.round(rows.reduce((s, l) => s + l.hours, 0) * 10) / 10;
    const days = new Set(rows.map(l => `${l.studentId}|${l.date}`)).size;
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="w-64">
                    <SelectMenu label={t('student')} placeholder={`All ${t('studentPlural').toLowerCase()}`} value={studentId} options={learners} onChange={setStudentId} />
                </div>
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input className="cs-input pl-8 text-xs w-full" placeholder={`Search ${t('student').toLowerCase()}, piece or notes…`} value={search} onChange={e => setSearch(e.target.value)} />
                </div>
            </div>
            <div className="text-xs text-slate-600">
                <strong className="text-slate-900">{totalHours} h</strong> over <strong className="text-slate-900">{days}</strong> practice day{days === 1 ? '' : 's'} · last 90 days · logged by parents in the portal
            </div>
            {rows.length === 0 ? (
                <div className="cs-card px-4 py-10 text-center text-sm text-slate-500">Nothing matches this filter.</div>
            ) : (
                <div className="cs-card overflow-x-auto">
                    <table className="cs-table w-full text-xs">
                        <thead><tr><th>Date</th><th>{t('student')}</th><th><div className="text-right">Hours</div></th><th>Piece / exercise</th><th>Notes</th><th>Logged by</th></tr></thead>
                        <tbody>
                            {rows.map(l => (
                                <tr key={l.logId}>
                                    <td className="whitespace-nowrap">{formatDate(l.date)}</td>
                                    <td><div className="font-semibold text-slate-900">{l.studentName}</div><div className="text-[11px] text-slate-500">{l.studentCode}</div></td>
                                    <td className="text-right font-bold text-slate-900">{l.hours}</td>
                                    <td>{l.piece || '—'}</td>
                                    <td className="max-w-[260px] break-words text-slate-600">{l.notes || '—'}</td>
                                    <td className="text-slate-600">{l.loggedBy || 'Parent'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}

function AssessmentList({ kind }: { kind: AssessmentKind }) {
    const { t } = useAcademyCategory();
    const label = LABEL[kind];
    const canWrite = useCan('tests.write');
    const { data, error, reload } = useApi<Assessment[]>(`/assessments?kind=${kind}`);
    const [filter, setFilter] = useState<'all' | Result>('all');
    const [search, setSearch] = useState('');
    const [where, setWhere] = useState({ branchId: '', batchId: '', studentId: '' });
    const session = useSession();
    const { workspace } = useWorkspace();
    const branches = (workspace?.branches ?? []).filter(b => b.isActive !== false);
    const showBranch = !session?.session?.branchId && branches.length > 1;
    const batches = useOpenBatches(where.branchId || null);
    const [page, setPage] = useState(1);
    const [editing, setEditing] = useState<Assessment | 'new' | null>(null);
    const [historyOf, setHistoryOf] = useState<Assessment | null>(null);
    const action = useSubmit();

    if (error) return <LoadError error={`Could not load ${label.toLowerCase()}s: ${error}`} />;
    if (!data) return <Loading />;

    const inPlace = (a: Assessment) => (!where.branchId || (a.branchIds ?? [a.branchId]).includes(where.branchId))
        && (!where.batchId || (a.batchIds ?? []).includes(where.batchId));
    const placed = data.filter(inPlace);
    const studentOptions = [...new Map(placed.map(a => [a.studentId, `${a.studentName} (${a.enrollmentNumber})`])).entries()]
        .sort((x, y) => x[1].localeCompare(y[1])).map(([value, label]) => ({ value, label }));
    const narrowed = placed.filter(a => !where.studentId || a.studentId === where.studentId);
    const filtered = where.branchId || where.batchId || where.studentId;
    const setPlace = (next: Partial<typeof where>) => { setWhere(w => ({ ...w, ...next })); setPage(1); };
    const rows = narrowed.filter(a => filter === 'all' || a.result === filter)
        .filter(a => !search.trim() || `${a.studentName} ${a.enrollmentNumber} ${a.title}`.toLowerCase().includes(search.trim().toLowerCase()));
    const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    const currentPage = Math.min(page, totalPages);
    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const pagedRows = rows.slice(startIdx, startIdx + PAGE_SIZE);
    const remove = async (a: Assessment) => {
        if (!(await confirmDialog(`Delete "${a.title}" for ${a.studentName}?`, 'This cannot be undone.', 'Delete', { icon: 'warning' }))) return;
        if (await action.run(`/assessments?assessmentId=${a.assessmentId}`, 'DELETE')) {
            reload();
            void successDialog(`${label} deleted`);
        }
    };

    return (
        <div className="space-y-4">
            {data.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                        {showBranch && (
                            <div className="w-48">
                                <SelectMenu label="Branch" placeholder="All branches" value={where.branchId} options={branches.map(b => ({ value: b.branchId, label: b.name }))}
                                    onChange={branchId => setPlace({ branchId, batchId: '', studentId: '' })} />
                            </div>
                        )}
                        <div className="w-56">
                            <SelectMenu label="Batch" placeholder={batches && batches.length === 0 ? 'No open batches' : 'All batches'} value={where.batchId}
                                options={(batches ?? []).map(b => ({ value: b.batchId, label: b.courseTitle ? `${b.name} · ${b.courseTitle.trim()}` : b.name }))}
                                onChange={batchId => setPlace({ batchId, studentId: '' })} />
                        </div>
                        <div className="w-60">
                            <SelectMenu label={t('student')} placeholder={`All ${t('studentPlural').toLowerCase()}`} value={where.studentId} options={studentOptions}
                                onChange={studentId => setPlace({ studentId })} />
                        </div>
                        {filtered && (
                            <button type="button" className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer" onClick={() => setPlace({ branchId: '', batchId: '', studentId: '' })}>
                                Clear filters
                            </button>
                        )}
                    </div>
                    <div className="flex flex-1 items-center justify-end gap-2.5 min-w-[240px]">
                        <div className="relative flex-1 min-w-[180px]">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input className="cs-input pl-8 text-xs w-full" placeholder={`Search ${t('studentPlural').toLowerCase()}…`} value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
                        </div>
                        {canWrite && <PrimaryButton onClick={() => setEditing('new')}><Plus size={14} /> New {label}</PrimaryButton>}
                    </div>
                </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Tabs value={filter} onChange={v => { setFilter(v); setPage(1); }} options={[
                    { id: 'all', label: 'All', count: narrowed.length },
                    { id: 'pending', label: 'Pending', count: narrowed.filter(a => a.result === 'pending').length },
                    { id: 'pass', label: 'Passed', count: narrowed.filter(a => a.result === 'pass').length },
                    { id: 'fail', label: 'Needs work', count: narrowed.filter(a => a.result === 'fail').length },
                    { id: 'reviewed', label: 'Reviewed', count: narrowed.filter(a => a.result === 'reviewed').length },
                ]} />
                {data.length === 0 && canWrite && (
                    <PrimaryButton onClick={() => setEditing('new')}><Plus size={14} /> New {label}</PrimaryButton>
                )}
            </div>
            <FormError error={action.error} />

            {data.length === 0 ? (
                <Empty title={`No ${label.toLowerCase()}s yet`} text={`Record ${label.toLowerCase()}s to track each ${t('student').toLowerCase()}'s progress over time.`} />
            ) : rows.length === 0 ? (
                <div className="cs-card px-4 py-10 text-center text-sm text-slate-500">Nothing matches this filter.</div>
            ) : (
                <div className="space-y-3">
                    {pagedRows.map(a => (
                        <div key={a.assessmentId} data-focus-id={a.assessmentId} className="cs-card p-4 flex flex-wrap items-start justify-between gap-4">
                            <div className="min-w-0 space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2">
                                    <button type="button" className="inline-flex items-center gap-1 font-bold text-slate-900 hover:text-indigo-600" onClick={() => setHistoryOf(a)} title={`All ${label.toLowerCase()}s of ${a.studentName}`}>
                                        {a.studentName} <History size={12} className="text-slate-400" />
                                    </button>
                                    <span className="text-xs text-slate-500">{a.title} · {formatDate(a.assessedOn)}{a.assessorName ? ` · by ${a.assessorName}` : ''}</span>
                                </div>
                                {(a.currentLevel || a.targetLevel) && (
                                    <div className="text-xs font-semibold text-slate-600">{a.currentLevel ?? '—'} → {a.targetLevel ?? '—'}</div>
                                )}
                                {a.scores.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5">
                                        {a.scores.map(s => (
                                            <span key={s.skill} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">{s.skill}: {Number(s.score)}/10</span>
                                        ))}
                                    </div>
                                )}
                                {a.remarks && <div className="text-xs text-slate-500">{a.remarks}</div>}
                            </div>
                            <div className="flex items-center gap-2">
                                {a.overallScore !== null && <span className="text-lg font-extrabold text-slate-900">{Number(a.overallScore)}<span className="text-xs text-slate-400">/10</span></span>}
                                <Pill tone={RESULT_TONE[a.result]}>{a.result === 'fail' ? 'Needs work' : a.result}</Pill>
                                {canWrite && (
                                    <>
                                        <button type="button" className="btn-secondary text-xs" onClick={() => setEditing(a)} title="Edit"><Pencil size={13} /></button>
                                        <button type="button" className="btn-secondary text-xs text-red-600" onClick={() => remove(a)} disabled={action.busy} title="Delete"><Trash2 size={13} /></button>
                                    </>
                                )}
                            </div>
                        </div>
                    ))}
                    <div className="cs-card flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-slate-600">
                        <span>
                            Showing <strong className="text-slate-900">{startIdx + 1}</strong>–<strong className="text-slate-900">{Math.min(startIdx + PAGE_SIZE, rows.length)}</strong> of <strong className="text-slate-900">{rows.length}</strong> records
                        </span>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                disabled={currentPage <= 1}
                                onClick={() => setPage(p => Math.max(1, p - 1))}
                                className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                Previous
                            </button>
                            {Array.from({ length: totalPages }, (_, i) => i + 1).map(n => (
                                <button
                                    key={n}
                                    type="button"
                                    onClick={() => setPage(n)}
                                    className={`min-w-[30px] rounded-lg px-2 py-1.5 font-semibold transition-colors ${n === currentPage ? 'bg-indigo-600 text-white' : 'border border-slate-200 text-slate-700 hover:bg-slate-50'}`}
                                >
                                    {n}
                                </button>
                            ))}
                            <button
                                type="button"
                                disabled={currentPage >= totalPages}
                                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                Next
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {historyOf && <HistoryModal student={historyOf} rows={data.filter(a => a.studentId === historyOf.studentId)} label={label} onClose={() => setHistoryOf(null)} />}
            {editing && <AssessmentModal kind={kind} assessment={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
        </div>
    );
}

/** One student's assessments, newest first, with the change in overall score since the one before. */
function HistoryModal({ student, rows, label, onClose }: { student: Assessment; rows: Assessment[]; label: string; onClose: () => void }) {
    const list = [...rows].sort((x, y) => y.assessedOn.localeCompare(x.assessedOn));
    return (
        <Modal title={`${label} history`} onClose={onClose} maxWidth="560px">
            <p className="text-xs text-slate-600 mb-3">{student.studentName} ({student.enrollmentNumber}) · {list.length} {label.toLowerCase()}{list.length === 1 ? '' : 's'}</p>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {list.map((a, i) => {
                    const previous = list.slice(i + 1).find(x => x.overallScore !== null);
                    const change = a.overallScore !== null && previous ? Math.round((Number(a.overallScore) - Number(previous.overallScore)) * 10) / 10 : 0;
                    return (
                        <div key={a.assessmentId} className="flex items-start justify-between gap-3 px-3 py-2.5 text-xs">
                            <div className="min-w-0">
                                <div className="font-bold text-slate-900 break-words">{a.title}</div>
                                <div className="text-slate-500">{formatDate(a.assessedOn)}{a.assessorName ? ` · by ${a.assessorName}` : ''}</div>
                                {a.scores.length > 0 && <div className="mt-0.5 text-slate-500">{a.scores.map(s => `${s.skill} ${Number(s.score)}`).join(' · ')}</div>}
                                {a.remarks && <div className="mt-0.5 text-slate-500 break-words">{a.remarks}</div>}
                            </div>
                            <div className="shrink-0 text-right space-y-1">
                                {a.overallScore !== null && (
                                    <div className="text-sm font-extrabold text-slate-900">
                                        {Number(a.overallScore)}/10
                                        {change !== 0 && <span className={`ml-1 text-[11px] ${change > 0 ? 'text-emerald-600' : 'text-red-600'}`}>{change > 0 ? '+' : ''}{change}</span>}
                                    </div>
                                )}
                                <Pill tone={RESULT_TONE[a.result]}>{a.result === 'fail' ? 'Needs work' : a.result}</Pill>
                            </div>
                        </div>
                    );
                })}
            </div>
        </Modal>
    );
}

function AssessmentModal({ kind, assessment, onClose, onSaved }: { kind: AssessmentKind; assessment: Assessment | null; onClose: () => void; onSaved: () => void }) {
    const { t } = useAcademyCategory();
    const label = LABEL[kind];
    const submit = useSubmit();
    const [f, setF] = useState({
        studentId: assessment?.studentId ?? '', title: assessment?.title ?? '', assessedOn: assessment?.assessedOn ?? localDate(),
        currentLevel: assessment?.currentLevel ?? '', targetLevel: assessment?.targetLevel ?? '', result: assessment?.result ?? 'pending', remarks: assessment?.remarks ?? '',
    });
    const [scores, setScores] = useState<Array<{ skill: string; score: string }>>(
        assessment ? assessment.scores.map(s => ({ skill: s.skill, score: String(Number(s.score)) }))
            : (SUGGESTED[kind] ?? []).slice(0, 4).map(skill => ({ skill, score: '' })),
    );
    const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF(v => ({ ...v, [k]: e.target.value }));
    // A suggested skill left without a score is simply ignored (QA S-012)
    const filled = scores.filter(s => s.score.trim());
    const valid = filled.filter(s => /^(10|[1-9])(\.\d)?$/.test(s.score.trim()) && Number(s.score) <= 10);
    const average = valid.length ? Math.round((valid.reduce((sum, s) => sum + Number(s.score), 0) / valid.length) * 10) / 10 : null;

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const names = filled.map(s => s.skill.trim().toLowerCase());
        const err = firstError(
            f.studentId ? '' : `Choose a ${t('student').toLowerCase()}.`,
            check.text(f.title, 'Title', 2, 160),
            !f.assessedOn ? 'Date is required.'
                : f.assessedOn > localDate() && kind !== 'grade-exam' ? 'Date cannot be in the future.'
                    : f.assessedOn > localDate(BOOK_AHEAD_DAYS) ? 'An exam can be booked at most one year ahead.'
                        : f.assessedOn > localDate() && f.result !== 'pending' ? 'An upcoming exam stays Pending. Record the result once it has taken place.' : '',
            filled.some(s => !s.skill.trim()) ? 'Each score needs a skill name.' : '',
            filled.length !== valid.length ? `Score for ${filled.find(s => !valid.includes(s))?.skill.trim() || 'a skill'} must be 1–10 (one decimal allowed).` : '',
            new Set(names).size !== names.length ? 'A skill is scored twice.' : '',
            kind === 'skill' && filled.length === 0 ? 'Score at least one skill.' : '',
        );
        if (err) { submit.setError(err); return; }
        const body = { ...f, kind, scores: filled.map(s => ({ skill: s.skill.trim(), score: s.score.trim() })), ...(assessment ? { assessmentId: assessment.assessmentId } : {}) };
        if (await submit.run('/assessments', assessment ? 'PUT' : 'POST', body)) {
            void successDialog(assessment ? `${label} updated` : `${label} saved`);
            onSaved();
        }
    };

    return (
        <Modal title={assessment ? `Edit ${label}` : `New ${label}`} onClose={onClose} maxWidth="580px">
            <form className="space-y-3" onSubmit={save} noValidate>
                {!assessment && <StudentPicker value={f.studentId} onChange={studentId => setF(v => ({ ...v, studentId }))} />}
                <div className={assessment ? 'grid grid-cols-2 gap-3' : undefined}>
                    {assessment && <Field label={t('student')} required><input className="cs-input" value={assessment.studentName} disabled /></Field>}
                    <Field label={kind === 'grade-exam' ? 'Exam date' : 'Date'} required><input type="date" className="cs-input" max={kind === 'grade-exam' ? localDate(BOOK_AHEAD_DAYS) : localDate()} value={f.assessedOn} onChange={set('assessedOn')} /></Field>
                </div>
                <Field label="Title" required>
                    <input className="cs-input" maxLength={160} placeholder={HINTS[kind].title} value={f.title} onChange={set('title')} />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Current level"><input className="cs-input" maxLength={60} placeholder={HINTS[kind].from} value={f.currentLevel} onChange={set('currentLevel')} /></Field>
                    <Field label="Target level"><input className="cs-input" maxLength={60} placeholder={HINTS[kind].to} value={f.targetLevel} onChange={set('targetLevel')} /></Field>
                </div>
                <Field label={`Skill scores (1–10)${kind === 'skill' ? '' : ' — optional'}`} required={kind === 'skill'}>
                    <div className="space-y-2">
                        {scores.map((s, i) => (
                            <div key={i} className="flex items-center gap-2">
                                <input className="cs-input text-xs flex-1" maxLength={60} placeholder="Skill" list={`skills-${kind}`} value={s.skill}
                                    onChange={e => setScores(list => list.map((x, j) => j === i ? { ...x, skill: e.target.value } : x))} />
                                <input className="cs-input text-xs w-20" inputMode="decimal" placeholder="1–10" value={s.score}
                                    onChange={e => setScores(list => list.map((x, j) => j === i ? { ...x, score: e.target.value.replace(/[^\d.]/g, '').slice(0, 4) } : x))} />
                                <button type="button" className="text-slate-400 hover:text-red-500" onClick={() => setScores(list => list.filter((_, j) => j !== i))} title="Remove skill"><X size={14} /></button>
                            </div>
                        ))}
                        <datalist id={`skills-${kind}`}>{(SUGGESTED[kind] ?? []).map(sk => <option key={sk} value={sk} />)}</datalist>
                        <div className="flex items-center justify-between">
                            <button type="button" className="text-xs font-bold text-indigo-600 disabled:text-slate-300" disabled={scores.length >= 20}
                                onClick={() => setScores(list => [...list, { skill: '', score: '' }])}>+ Add skill</button>
                            {average !== null && <span className="text-xs font-bold text-slate-700">Overall: {average}/10</span>}
                        </div>
                    </div>
                </Field>
                <div className="grid grid-cols-3 gap-3">
                    <Field label="Result">
                        <SelectMenu
                            label="Result"
                            placeholder="Select result"
                            required
                            value={f.result}
                            options={[
                                { value: 'pending', label: 'Pending' },
                                { value: 'pass', label: 'Pass' },
                                { value: 'fail', label: 'Needs work' },
                                { value: 'reviewed', label: 'Reviewed' },
                            ]}
                            onChange={result => setF(v => ({ ...v, result: result as Result }))}
                        />
                    </Field>
                    <div className="col-span-2">
                        <Field label="Remarks"><input className="cs-input" maxLength={500} value={f.remarks} onChange={set('remarks')} /></Field>
                    </div>
                </div>
                <FormError error={submit.error} />
                <ModalActions busy={submit.busy} onCancel={onClose} submitLabel={assessment ? 'Save Changes' : `Save ${label}`} />
            </form>
        </Modal>
    );
}
