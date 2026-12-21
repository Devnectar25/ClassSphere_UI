'use client';

import { useState } from 'react';
import { Plus, Pencil, Trash2, Search, X } from 'lucide-react';
import Modal from '@/components/Modal';
import { useApi, formatDate } from '@/lib/api';
import { confirmDialog, successDialog } from '@/lib/dialogs';
import { useAcademyCategory } from '../CategoryContext';
import {
    Empty, Field, FormError, LoadError, Loading, ModalActions, Pill, PrimaryButton, Tabs,
    check, firstError, localDate, studentName, useActiveStudents, useCan, useSubmit,
} from './shared';

export type AssessmentKind = 'skill' | 'belt-grading' | 'grade-exam' | 'practice' | 'video' | 'portfolio';
type Result = 'pending' | 'pass' | 'fail' | 'reviewed';
interface Assessment {
    assessmentId: string; kind: AssessmentKind; studentId: string; studentName: string; enrollmentNumber: string; title: string;
    assessedOn: string; assessorName: string | null; scores: Array<{ skill: string; score: number }>; overallScore: number | null;
    currentLevel: string | null; targetLevel: string | null; result: Result; remarks: string | null;
}

const LABEL: Record<AssessmentKind, string> = {
    skill: 'Assessment', 'belt-grading': 'Grading', 'grade-exam': 'Exam', practice: 'Practice Log', video: 'Video Review', portfolio: 'Portfolio Entry',
};
/** Suggested skills per kind; any skill can be typed instead */
const SUGGESTED: Partial<Record<AssessmentKind, string[]>> = {
    skill: ['Technique', 'Fitness', 'Speed', 'Agility', 'Game Sense', 'Teamwork', 'Discipline'],
    'belt-grading': ['Kihon', 'Kata', 'Kumite', 'Discipline'],
    'grade-exam': ['Theory', 'Practical', 'Expression'],
};
const RESULT_TONE: Record<Result, 'green' | 'red' | 'blue' | 'slate'> = { pass: 'green', fail: 'red', reviewed: 'blue', pending: 'slate' };

export default function Assessments({ kind }: { kind: AssessmentKind }) {
    const { t } = useAcademyCategory();
    const label = LABEL[kind];
    const canWrite = useCan('tests.write');
    const { data, error, reload } = useApi<Assessment[]>(`/assessments?kind=${kind}`);
    const [filter, setFilter] = useState<'all' | Result>('all');
    const [search, setSearch] = useState('');
    const [editing, setEditing] = useState<Assessment | 'new' | null>(null);
    const action = useSubmit();

    if (error) return <LoadError error={`Could not load ${label.toLowerCase()}s: ${error}`} />;
    if (!data) return <Loading />;

    const rows = data.filter(a => filter === 'all' || a.result === filter)
        .filter(a => !search.trim() || `${a.studentName} ${a.title}`.toLowerCase().includes(search.trim().toLowerCase()));
    const remove = async (a: Assessment) => {
        if (!(await confirmDialog(`Delete "${a.title}" for ${a.studentName}?`, 'This cannot be undone.', 'Delete', { icon: 'warning' }))) return;
        if (await action.run(`/assessments?assessmentId=${a.assessmentId}`, 'DELETE')) {
            reload();
            void successDialog(`${label} deleted`);
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Tabs value={filter} onChange={setFilter} options={[
                    { id: 'all', label: 'All', count: data.length },
                    { id: 'pending', label: 'Pending', count: data.filter(a => a.result === 'pending').length },
                    { id: 'pass', label: 'Passed', count: data.filter(a => a.result === 'pass').length },
                    { id: 'fail', label: 'Needs work', count: data.filter(a => a.result === 'fail').length },
                    { id: 'reviewed', label: 'Reviewed', count: data.filter(a => a.result === 'reviewed').length },
                ]} />
                <div className="flex items-center gap-2">
                    <div className="relative w-52">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input className="cs-input pl-8 text-xs" placeholder={`Search ${t('studentPlural').toLowerCase()}…`} value={search} onChange={e => setSearch(e.target.value)} />
                    </div>
                    {canWrite && <PrimaryButton onClick={() => setEditing('new')}><Plus size={14} /> New {label}</PrimaryButton>}
                </div>
            </div>
            <FormError error={action.error} />

            {data.length === 0 ? (
                <Empty title={`No ${label.toLowerCase()}s yet`} text={`Record ${label.toLowerCase()}s to track each ${t('student').toLowerCase()}'s progress over time.`} />
            ) : rows.length === 0 ? (
                <div className="cs-card px-4 py-10 text-center text-sm text-slate-500">Nothing matches this filter.</div>
            ) : (
                <div className="space-y-3">
                    {rows.map(a => (
                        <div key={a.assessmentId} className="cs-card p-4 flex flex-wrap items-start justify-between gap-4">
                            <div className="min-w-0 space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-bold text-slate-900">{a.studentName}</span>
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
                </div>
            )}
            {editing && <AssessmentModal kind={kind} assessment={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
        </div>
    );
}

function AssessmentModal({ kind, assessment, onClose, onSaved }: { kind: AssessmentKind; assessment: Assessment | null; onClose: () => void; onSaved: () => void }) {
    const { t } = useAcademyCategory();
    const label = LABEL[kind];
    const { students, loading } = useActiveStudents(!assessment);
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
            !f.assessedOn ? 'Date is required.' : f.assessedOn > localDate() ? 'Date cannot be in the future.' : '',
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
                <div className="grid grid-cols-2 gap-3">
                    <Field label={t('student')} required>
                        {assessment ? (
                            <input className="cs-input" value={assessment.studentName} disabled />
                        ) : (
                            <select className="cs-input" value={f.studentId} onChange={set('studentId')} disabled={loading}>
                                <option value="">{loading ? 'Loading…' : `Select ${t('student').toLowerCase()}`}</option>
                                {students.map(s => <option key={s.studentId} value={s.studentId}>{studentName(s)} ({s.enrollmentNumber})</option>)}
                            </select>
                        )}
                    </Field>
                    <Field label="Date" required><input type="date" className="cs-input" max={localDate()} value={f.assessedOn} onChange={set('assessedOn')} /></Field>
                </div>
                <Field label="Title" required>
                    <input className="cs-input" maxLength={160} placeholder={kind === 'skill' ? 'e.g. Monthly batting review' : `e.g. ${label} – March`} value={f.title} onChange={set('title')} />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Current level"><input className="cs-input" maxLength={60} placeholder="e.g. Intermediate" value={f.currentLevel} onChange={set('currentLevel')} /></Field>
                    <Field label="Target level"><input className="cs-input" maxLength={60} placeholder="e.g. Competitive" value={f.targetLevel} onChange={set('targetLevel')} /></Field>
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
                        <select className="cs-input" value={f.result} onChange={set('result')}>
                            <option value="pending">Pending</option><option value="pass">Pass</option><option value="fail">Needs work</option><option value="reviewed">Reviewed</option>
                        </select>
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
