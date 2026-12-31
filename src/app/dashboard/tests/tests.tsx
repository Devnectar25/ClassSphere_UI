'use client';
import { useEffect, useState } from 'react';
import Topbar from '@/components/Topbar';
import PageState from '@/components/PageState';
import Pagination from '@/components/Pagination';
import Modal from '@/components/Modal';
import FieldError from '@/components/FieldError';
import { ArrowLeft, Printer, Send, Save, ClipboardCheck, Search, Plus, CheckCircle2, Lock, RotateCcw, Pencil } from 'lucide-react';
import { addMonths, localToday } from '@/lib/installments';
import { api, useApi, formatDate } from '@/lib/api';
import { can, useSession } from '@/lib/session';
import { useWorkspace } from '@/lib/workspace';
import { TEST_TYPES, gradeClass } from '@/lib/academy';
import { confirmDialog, errorDialog, successDialog } from '@/lib/dialogs';
import { useLabels } from '@/academy-categories/labels';
import { openPrint } from '@/lib/print-theme';
import { reportCardHtml } from '@/lib/report-card';
import { useAcademyCategory } from '@/academy-categories/CategoryContext';

interface TestSummary {
    testId: string;
    title: string;
    testType: string;
    testDate: string;
    status: 'scheduled' | 'completed' | 'published';
    startTime: string | null;
    endTime: string | null;
    batchId?: string;
    batchName: string;
    courseTitle: string;
    subjects: Array<{ name: string; maxMarks: number }>;
    classSize: number;
    graded: number;
}

interface Mark { marks: number | null; absent: boolean; remarks: string | null; grade: string | null }

interface Report {
    test: { testId: string; title: string; testType: string; testDate: string; startTime: string | null; endTime: string | null; status: string; batchName: string; courseTitle: string };
    subjects: Array<{ subjectId: string; name: string; maxMarks: number }>;
    maxTotal: number;
    students: Array<{
        studentId: string; name: string; enrollmentNumber: string; marks: Record<string, Mark>;
        total: number | null; percentage: number | null; grade: string | null; rank: number | null;
    }>;
    summary: { classSize: number; graded: number; averagePercentage: number | null; highestPercentage: number | null; passed: number };
}

/** "14:30" → "2:30 PM" */
const formatTime = (t: string | null | undefined) => {
    if (!t) return '';
    const [h, m] = t.split(':').map(Number);
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
const formatDuration = (start: string, end: string) => {
    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    const mins = eh * 60 + em - (sh * 60 + sm);
    const h = Math.floor(mins / 60);
    return [h ? `${h} hr` : '', mins % 60 ? `${mins % 60} min` : ''].filter(Boolean).join(' ');
};
const formatTimeRange = (start: string | null | undefined, end: string | null | undefined) =>
    start && end ? `${formatTime(start)} – ${formatTime(end)}` : '';

const STATUS: Record<string, string> ={ scheduled: 'badge-warning', completed: 'badge-info', published: 'badge-success' };

export default function TestsPage() {
    const L = useLabels();
    const session = useSession();
    const canEdit = can(session, 'tests.write');
    const { data: tests, error, reload } = useApi<TestSummary[]>('/tests');
    const [openTest, setOpenTest] = useState<string | null>(null);
    const [scheduling, setScheduling] = useState(false);
    const [editingTest, setEditingTest] = useState<TestSummary | null>(null);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [currentPage, setCurrentPage] = useState(1);
    const PAGE_SIZE = 10;

    useEffect(() => {
        setCurrentPage(1);
    }, [search, statusFilter]);

    if (openTest) return <MarksSheet testId={openTest} canEdit={canEdit} onBack={() => { setOpenTest(null); reload(); }} />;

    const filteredTests = tests?.filter(t => {
        if (statusFilter !== 'all' && t.status !== statusFilter) return false;
        if (search.trim()) {
            const q = search.toLowerCase();
            const matchesTitle = t.title.toLowerCase().includes(q);
            const matchesBatch = t.batchName.toLowerCase().includes(q);
            const matchesCourse = t.courseTitle.toLowerCase().includes(q);
            const matchesType = t.testType.toLowerCase().includes(q);
            const matchesSubject = t.subjects.some(s => s.name.toLowerCase().includes(q));
            if (!matchesTitle && !matchesBatch && !matchesCourse && !matchesType && !matchesSubject) return false;
        }
        return true;
    });
    const filteredList = filteredTests ?? [];
    const totalPages = Math.max(1, Math.ceil(filteredList.length / PAGE_SIZE));
    const safePage = Math.min(currentPage, totalPages);
    const pagedTests = filteredList.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

    return (
        <>
            <Topbar title={L.testsPageTitle} subtitle={L.testsPageSubtitle} />
            <div className="page-body">
                {/* Controls Toolbar */}
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '16px',
                    flexWrap: 'wrap',
                    marginBottom: '16px'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', flex: '1', minWidth: '300px' }}>
                        <div style={{
                            display: 'flex', alignItems: 'center', gap: '8px',
                            background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)',
                            borderRadius: '10px', padding: '0 12px', height: '38px', boxSizing: 'border-box',
                            // Grows into the free space of the row (it was a fixed 280px); the filter pills stay beside it
                            flex: '1 1 420px', minWidth: '260px', maxWidth: '640px'
                        }}>
                            <Search size={14} color="var(--cs-text-muted)" style={{ flexShrink: 0 }} />
                            <input
                                placeholder={L.testsSearchPlaceholder}
                                style={{
                                    background: 'none', border: 'none', outline: 'none',
                                    padding: 0, height: '100%', fontSize: '13px', width: '100%',
                                    color: 'var(--cs-text-primary)'
                                }}
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                            />
                        </div>

                        {/* Status filter pills */}
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                            {['all', 'scheduled', 'completed', 'published'].map(s => (
                                <button
                                    key={s}
                                    onClick={() => setStatusFilter(s)}
                                    style={{
                                        padding: '5px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 600,
                                        cursor: 'pointer', border: '1px solid',
                                        background: statusFilter === s ? 'rgba(108,99,255,0.15)' : 'transparent',
                                        borderColor: statusFilter === s ? 'rgba(108,99,255,0.4)' : 'var(--cs-border)',
                                        color: statusFilter === s ? '#8B85FF' : 'var(--cs-text-muted)',
                                        transition: 'all 0.2s',
                                        textTransform: 'capitalize'
                                    }}
                                >
                                    {s}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Schedule Test button below header */}
                    {canEdit && (
                        <button
                            className="btn-primary"
                            onClick={() => setScheduling(true)}
                            style={{
                                height: '34px',
                                padding: '0 16px',
                                fontSize: '13px',
                                fontWeight: 600,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                borderRadius: '8px'
                            }}
                        >
                            <Plus size={15} /> Schedule {L.exam}
                        </button>
                    )}
                </div>

                {!tests ? <PageState error={error} /> : (
                    <div className="cs-card" style={{ width: '100%', overflow: 'hidden' }}>
                        <table className="cs-table" style={{ width: '100%', tableLayout: 'fixed' }}>
                            <thead>
                                <tr style={{ background: 'var(--cs-surface-2)' }}>
                                    <th style={{ width: '19%', padding: '7px 8px 7px 16px' }}>Test</th>
                                    <th style={{ width: '20%', padding: '7px 8px' }}>Batch & Course</th>
                                    <th style={{ width: '17%', padding: '7px 8px' }}>{L.testsColSubjects}</th>
                                    <th style={{ width: '12%', padding: '7px 8px' }}>Date</th>
                                    <th style={{ width: '9%', padding: '7px 8px' }}>Status</th>
                                    <th style={{ width: '6%', padding: '7px 6px' }}>Graded</th>
                                    <th style={{ width: '5%', padding: '7px 4px', textAlign: 'center' }}>Edit</th>
                                    <th style={{ width: '12%', padding: '7px 16px 7px 6px', textAlign: 'right' }}>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredTests?.length === 0 && (
                                    <tr>
                                        <td colSpan={8} style={{ textAlign: 'center', padding: '28px 14px', color: 'var(--cs-text-muted)', fontSize: '13px' }}>
                                            {tests.length === 0 ? 'No tests scheduled yet.' : 'No tests match your filter.'}
                                        </td>
                                    </tr>
                                )}
                                {pagedTests.map(t => (
                                    <tr key={t.testId} style={{ transition: 'background 0.15s' }}>
                                        <td style={{ padding: '7px 8px 7px 16px', verticalAlign: 'middle' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                <div style={{
                                                    width: '24px', height: '24px', borderRadius: '6px',
                                                    background: 'rgba(108,99,255,0.12)', color: 'var(--cs-primary)',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                                                }}>
                                                    <ClipboardCheck size={12} />
                                                </div>
                                                <div style={{ minWidth: 0, overflow: 'hidden' }}>
                                                    <div style={{ fontWeight: 600, fontSize: '12px', lineHeight: 1.25, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={t.title}>
                                                        {t.title}
                                                    </div>
                                                    <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', lineHeight: 1.2, marginTop: '1px' }}>
                                                        {t.testType}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td style={{ padding: '7px 8px', verticalAlign: 'middle' }}>
                                            <div style={{ minWidth: 0, overflow: 'hidden' }}>
                                                <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--cs-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.25 }} title={t.batchName}>
                                                    {t.batchName}
                                                </div>
                                                <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.2, marginTop: '1px' }} title={t.courseTitle}>
                                                    {t.courseTitle}
                                                </div>
                                            </div>
                                        </td>
                                        <td style={{ padding: '7px 8px', verticalAlign: 'middle' }}>
                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px' }}>
                                                {t.subjects.map((s, idx) => (
                                                    <span key={idx} style={{
                                                        fontSize: '11px',
                                                        padding: '1px 5px',
                                                        borderRadius: '4px',
                                                        background: 'var(--cs-surface-2)',
                                                        border: '1px solid var(--cs-border)',
                                                        color: 'var(--cs-text-secondary)',
                                                        whiteSpace: 'nowrap',
                                                        lineHeight: '15px'
                                                    }}>
                                                        {s.name} <strong style={{ color: 'var(--cs-text-primary)', fontWeight: 600 }}>({s.maxMarks})</strong>
                                                    </span>
                                                ))}
                                            </div>
                                        </td>
                                        <td style={{ padding: '7px 8px', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                                            <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', lineHeight: 1.3 }}>
                                                {formatDate(t.testDate)}
                                                {t.startTime && t.endTime && (
                                                    <div style={{ fontSize: '10.5px' }}>{formatTimeRange(t.startTime, t.endTime)}</div>
                                                )}
                                            </div>
                                        </td>
                                        <td style={{ padding: '7px 8px', verticalAlign: 'middle' }}>
                                            <span className={`badge ${STATUS[t.status]}`} style={{ fontSize: '10px', padding: '1px 6px', textTransform: 'capitalize' }}>
                                                {t.status}
                                            </span>
                                        </td>
                                        <td style={{ padding: '7px 6px', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                                            <div style={{ fontSize: '12px', fontWeight: 600 }}>
                                                <span style={{ color: t.graded === t.classSize && t.classSize > 0 ? '#10B981' : 'var(--cs-text-primary)' }}>{t.graded}</span>
                                                <span style={{ color: 'var(--cs-text-muted)', fontWeight: 400 }}>/{t.classSize}</span>
                                            </div>
                                        </td>
                                        <td style={{ padding: '7px 4px', textAlign: 'center', verticalAlign: 'middle' }}>
                                            {canEdit && t.status !== 'published' ? (
                                                <button
                                                    type="button"
                                                    className="btn-secondary"
                                                    title={`Edit ${L.exam}`}
                                                    aria-label={`Edit ${L.exam}`}
                                                    style={{
                                                        padding: '3px 7px',
                                                        fontSize: '11px',
                                                        height: '26px',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        borderRadius: '6px',
                                                    }}
                                                    onClick={() => setEditingTest(t)}
                                                >
                                                    <Pencil size={12} />
                                                </button>
                                            ) : (
                                                <span style={{ color: 'var(--cs-text-muted)', fontSize: '12px' }}>—</span>
                                            )}
                                        </td>
                                        <td style={{ padding: '7px 16px 7px 6px', textAlign: 'right', verticalAlign: 'middle' }}>
                                            <button
                                                className={t.status === 'published' ? 'btn-ghost' : 'btn-secondary'}
                                                style={{
                                                    padding: '3px 8px',
                                                    fontSize: '11px',
                                                    height: '26px',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '4px',
                                                    borderRadius: '6px',
                                                    whiteSpace: 'nowrap'
                                                }}
                                                onClick={() => setOpenTest(t.testId)}
                                            >
                                                <ClipboardCheck size={12} />
                                                <span>{!canEdit || t.status === 'published' ? 'Results' : t.status === 'completed' ? 'Enter marks' : 'Open'}</span>
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <Pagination
                            currentPage={safePage}
                            totalItems={filteredList.length}
                            pageSize={PAGE_SIZE}
                            onPageChange={setCurrentPage}
                            recordLabel={L.testsPageTitle.toLowerCase()}
                        />
                    </div>
                )}
            </div>
            {scheduling && <ScheduleTest onClose={() => setScheduling(false)} onScheduled={() => { setScheduling(false); reload(); }} />}
            {editingTest && <ScheduleTest initialTest={editingTest} onClose={() => setEditingTest(null)} onScheduled={() => { setEditingTest(null); reload(); }} />}
        </>
    );
}

function ScheduleTest({ initialTest, onClose, onScheduled }: { initialTest?: TestSummary | null; onClose: () => void; onScheduled: () => void }) {
    const L = useLabels();
    const { category } = useAcademyCategory();
    const typeOptions = category === 'sports'
        ? ['Skill Trial', 'Fitness Test', 'Practice Match', 'Mid-Term Evaluation', 'Final Assessment']
        : category === 'tuition'
        ? TEST_TYPES
        : ['Assessment', 'Practical', 'Mid Term', 'Final', 'Showcase'];
    // An edit keeps a type saved before the list changed, so the select does not silently switch it
    if (initialTest?.testType && !typeOptions.includes(initialTest.testType)) typeOptions.unshift(initialTest.testType);
    const namePlaceholder = category === 'sports'
        ? 'e.g. Fitness Trial 2'
        : category === 'tuition'
        ? 'e.g. Unit Test 2'
        : `e.g. ${L.exam} 2`;
    const { data: batches } = useApi<Array<{ batchId: string; name: string; courseId: string; courseTitle: string; branchId?: string | null }>>('/batches?branchId=all');
    const { data: courses } = useApi<Array<{ courseId: string; title: string; code?: string; branchId?: string | null; subjects: Array<{ subjectId: string; name: string }> }>>('/courses?branchId=all');
    // Branch first: narrows the programs and batches (shown when the user can reach more than one branch)
    const { workspace } = useWorkspace();
    const branchList = workspace?.branches ?? [];
    const [selectedBranchId, setSelectedBranchId] = useState('');
    const [selectedCourseId, setSelectedCourseId] = useState('');
    const [form, setForm] = useState({
        batchId: initialTest?.batchId ?? '',
        title: initialTest?.title ?? '',
        testType: initialTest?.testType ?? typeOptions[0],
        testDate: initialTest?.testDate ? initialTest.testDate.slice(0, 10) : localToday(),
        startTime: initialTest?.startTime ?? '',
        endTime: initialTest?.endTime ?? '',
    });
    const [maxMarks, setMaxMarks] = useState<Record<string, string>>({});
    const [initializedEdit, setInitializedEdit] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [fieldErrors, setFieldErrors] = useState<{ title?: string; testDate?: string; subjects?: string }>({});
    // Same window as the API: one year back (to record a test already held) to one year ahead; a saved date stays allowed
    const today = localToday();
    const savedDate = initialTest?.testDate ? initialTest.testDate.slice(0, 10) : '';
    const minDate = savedDate && savedDate < addMonths(today, -12) ? savedDate : addMonths(today, -12);
    const maxDate = savedDate && savedDate > addMonths(today, 12) ? savedDate : addMonths(today, 12);

    useEffect(() => {
        if (!initialTest || initializedEdit || !courses || !batches) return;
        const matchedBatch = batches.find(b =>
            (initialTest.batchId && b.batchId === initialTest.batchId) ||
            (b.name === initialTest.batchName && b.courseTitle === initialTest.courseTitle)
        );
        const matchedCourse = courses.find(c =>
            (matchedBatch?.courseId && c.courseId === matchedBatch.courseId) ||
            c.title === initialTest.courseTitle
        );
        if (matchedCourse) {
            setSelectedCourseId(matchedCourse.courseId);
            const initialMarks: Record<string, string> = {};
            for (const sub of matchedCourse.subjects ?? []) {
                const found = initialTest.subjects?.find(s => s.name === sub.name);
                if (found) initialMarks[sub.subjectId] = String(found.maxMarks);
            }
            setMaxMarks(initialMarks);
        }
        if (matchedBatch && !form.batchId) {
            setForm(f => ({ ...f, batchId: matchedBatch.batchId }));
        }
        if (matchedBatch?.branchId) setSelectedBranchId(matchedBatch.branchId);
        setInitializedEdit(true);
    }, [initialTest, initializedEdit, courses, batches, form.batchId]);

    // Programs of the chosen branch: its own, and academy-wide ones that have a batch there
    const inBranch = (b: { branchId?: string | null }) => !selectedBranchId || b.branchId === selectedBranchId;
    const branchCourses = (courses ?? []).filter(c => !selectedBranchId
        || (c.branchId ? c.branchId === selectedBranchId : (batches ?? []).some(b => b.courseId === c.courseId && b.branchId === selectedBranchId)));
    // Filter batches by the selected course (and branch)
    const selectedCourse = courses?.find(c => c.courseId === selectedCourseId);
    const filteredBatches = selectedCourseId
        ? (batches?.filter(b => inBranch(b) && (
            b.courseId === selectedCourseId ||
            (!b.courseId && selectedCourse && b.courseTitle?.toLowerCase() === selectedCourse.title.toLowerCase())
        )) ?? [])
        : [];

    const batch = batches?.find(b => b.batchId === form.batchId);
    const subjects = courses?.find(c => c.courseId === (selectedCourseId || batch?.courseId))?.subjects ?? [];

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        if (!selectedCourseId) {
            setError(`Please select a ${L.courseLower} first.`);
            return;
        }
        if (!form.batchId) {
            setError(`Please select a ${L.batchLower}.`);
            return;
        }
        if (!form.startTime || !form.endTime) {
            setError(`Please enter the start and end time of the ${L.exam.toLowerCase()}.`);
            return;
        }
        if (form.endTime <= form.startTime) {
            setError('End time must be after the start time.');
            return;
        }
        const title = form.title.trim();
        const errs: typeof fieldErrors = {};
        if (title.length < 2) errs.title = 'Title must be at least 2 characters.';
        else if (title.length > 200) errs.title = 'Title must be 200 characters or fewer.';
        if (form.testDate !== savedDate) {
            if (!form.testDate) errs.testDate = 'Date is required.';
            else if (form.testDate < addMonths(today, -12)) errs.testDate = 'Test date can be at most one year in the past.';
            else if (form.testDate > addMonths(today, 12)) errs.testDate = 'Test date can be at most one year ahead.';
        }
        const chosen = Object.entries(maxMarks).map(([subjectId, v]) => ({ subjectId, maxMarks: Number(v) }));
        if (chosen.length === 0) errs.subjects = `Please select at least one ${L.subjectLower} with maximum ${L.marks.toLowerCase()}.`;
        else if (chosen.some(c => !Number.isFinite(c.maxMarks) || c.maxMarks < 1 || c.maxMarks > 1000)) errs.subjects = `Maximum ${L.marks.toLowerCase()} must be between 1 and 1000.`;
        else if (chosen.some(c => Math.round(c.maxMarks * 100) !== c.maxMarks * 100)) errs.subjects = `Maximum ${L.marks.toLowerCase()} can have at most 2 decimal places.`;
        setFieldErrors(errs);
        if (Object.keys(errs).length > 0) return;
        try {
            if (initialTest) {
                await api('/tests', { method: 'PUT', body: JSON.stringify({ testId: initialTest.testId, ...form, title, subjects: chosen }) });
            } else {
                await api('/tests', { method: 'POST', body: JSON.stringify({ ...form, title, subjects: chosen }) });
            }
            onScheduled();
        } catch (err) {
            setError((err as Error).message);
        }
    };

    return (
        <Modal title={initialTest ? `Edit ${L.exam}` : `Schedule ${L.exam}`} onClose={onClose} maxWidth="680px">
            <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {branchList.length > 1 && (
                    <div>
                        <label className="cs-label">Branch</label>
                        <select
                            className="cs-input"
                            value={selectedBranchId}
                            onChange={e => {
                                const branchId = e.target.value;
                                setSelectedBranchId(branchId);
                                // A program or batch of another branch is cleared
                                const keepsCourse = !branchId || (courses ?? []).some(c => c.courseId === selectedCourseId
                                    && (c.branchId ? c.branchId === branchId : (batches ?? []).some(b => b.courseId === c.courseId && b.branchId === branchId)));
                                if (!keepsCourse) { setSelectedCourseId(''); setMaxMarks({}); }
                                setForm(f => ({ ...f, batchId: !branchId || batches?.find(b => b.batchId === f.batchId)?.branchId === branchId ? f.batchId : '' }));
                            }}
                        >
                            <option value="">All branches</option>
                            {branchList.map(b => <option key={b.branchId} value={b.branchId}>{b.name}</option>)}
                        </select>
                    </div>
                )}

                {/* Course Selection First */}
                <div>
                    <label className="cs-label">{L.course}</label>
                    <select
                        className="cs-input"
                        required
                        value={selectedCourseId}
                        onChange={e => {
                            const newCourseId = e.target.value;
                            setSelectedCourseId(newCourseId);
                            setForm(f => ({ ...f, batchId: '' }));
                            setMaxMarks({});
                        }}
                    >
                        <option value="">{branchCourses.length === 0 ? `No ${L.coursesLower} in this branch` : `Select a ${L.courseLower}…`}</option>
                        {branchCourses.map(c => (
                            <option key={c.courseId} value={c.courseId}>
                                {c.title || L.course}{c.code ? ` (${c.code})` : ''}
                            </option>
                        ))}
                    </select>
                </div>

                {/* Batch Selection Then */}
                <div>
                    <label className="cs-label">{L.batch}</label>
                    <select
                        className="cs-input"
                        required
                        disabled={!selectedCourseId}
                        value={form.batchId}
                        onChange={e => {
                            setForm({ ...form, batchId: e.target.value });
                            setMaxMarks({});
                        }}
                    >
                        <option value="">
                            {!selectedCourseId
                                ? `— Select a ${L.courseLower} first to view ${L.batchesLower} —`
                                : filteredBatches.length === 0
                                ? `No ${L.batchesLower} available for this ${L.courseLower}`
                                : `Select a ${L.batchLower}…`}
                        </option>
                        {filteredBatches.map(b => (
                            <option key={b.batchId} value={b.batchId}>
                                {b.name}
                            </option>
                        ))}
                    </select>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '10px' }}>
                    <div>
                        <label className="cs-label">{L.exam} Name</label>
                        <input className="cs-input" required maxLength={200} placeholder={namePlaceholder} value={form.title} aria-invalid={!!fieldErrors.title}
                            onChange={e => { setForm({ ...form, title: e.target.value }); setFieldErrors(f => ({ ...f, title: undefined })); }} />
                        <FieldError message={fieldErrors.title} />
                    </div>
                    <div>
                        <label className="cs-label">Type</label>
                        <select className="cs-input" value={form.testType} onChange={e => setForm({ ...form, testType: e.target.value })}>
                            {typeOptions.map(t => <option key={t}>{t}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="cs-label">Date</label>
                        <input className="cs-input" type="date" required min={minDate} max={maxDate} value={form.testDate} aria-invalid={!!fieldErrors.testDate}
                            onChange={e => { setForm({ ...form, testDate: e.target.value }); setFieldErrors(f => ({ ...f, testDate: undefined })); }} />
                        <FieldError message={fieldErrors.testDate} />
                    </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', alignItems: 'end' }}>
                    <div>
                        <label className="cs-label">Start Time <span style={{ color: '#EF4444' }}>*</span></label>
                        <input className="cs-input" type="time" required value={form.startTime} onChange={e => setForm({ ...form, startTime: e.target.value })} />
                    </div>
                    <div>
                        <label className="cs-label">End Time <span style={{ color: '#EF4444' }}>*</span></label>
                        <input className="cs-input" type="time" required min={form.startTime || undefined} value={form.endTime}
                            onChange={e => setForm({ ...form, endTime: e.target.value })}
                            style={form.startTime && form.endTime && form.endTime <= form.startTime ? { borderColor: 'var(--cs-danger)' } : undefined} />
                    </div>
                    <div style={{ fontSize: '12px', paddingBottom: '10px', color: form.startTime && form.endTime && form.endTime <= form.startTime ? 'var(--cs-danger)' : 'var(--cs-text-muted)' }}>
                        {form.startTime && form.endTime
                            ? form.endTime <= form.startTime ? 'End time must be after the start time.' : `Duration: ${formatDuration(form.startTime, form.endTime)}`
                            : 'Duration shows here'}
                    </div>
                </div>
                {batch && (
                    <div>
                        <label className="cs-label">{L.subjects} & maximum {L.marks.toLowerCase()}</label>
                        {subjects.length === 0 && <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}>This {L.courseLower} has no {L.subjectsLower} yet — add them on the {L.courses} page.</div>}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 12px' }}>
                            {subjects.map(s => (
                                <label key={s.subjectId} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                                    <input type="checkbox" checked={s.subjectId in maxMarks}
                                        onChange={e => setMaxMarks(m => {
                                            const next = { ...m };
                                            if (e.target.checked) next[s.subjectId] = '100'; else delete next[s.subjectId];
                                            return next;
                                        })} />
                                    <span style={{ flex: 1 }}>{s.name}</span>
                                    {s.subjectId in maxMarks && (
                                        <input className="cs-input" type="number" min="1" max="1000" step="0.01" style={{ width: '72px', padding: '4px 8px' }} aria-label={`Max ${L.marks.toLowerCase()} for ${s.name}`}
                                            value={maxMarks[s.subjectId]} onChange={e => { setMaxMarks(m => ({ ...m, [s.subjectId]: e.target.value })); setFieldErrors(f => ({ ...f, subjects: undefined })); }} />
                                    )}
                                </label>
                            ))}
                        </div>
                        <FieldError message={fieldErrors.subjects} />
                    </div>
                )}
                {error && <div style={{ color: 'var(--cs-danger)', fontSize: '13px' }}>{error}</div>}
                <button className="btn-primary" type="submit" disabled={!selectedCourseId || !form.batchId || Object.keys(maxMarks).length === 0} style={{ alignSelf: 'flex-end' }}>
                    {initialTest ? 'Save Changes' : 'Schedule'}
                </button>
            </form>
        </Modal>
    );
}

const GRADE_SCALE: Array<[number, string]> = [[90, 'A+'], [80, 'A'], [70, 'B+'], [60, 'B'], [50, 'C'], [40, 'D']];
const gradeFor = (pct: number | null) => pct === null ? null : (GRADE_SCALE.find(([min]) => pct >= min)?.[1] ?? 'F');

function MarksSheet({ testId, canEdit, onBack }: { testId: string; canEdit: boolean; onBack: () => void }) {
    const { workspace } = useWorkspace();
    const L = useLabels();
    const { data: report, error, reload } = useApi<Report>(`/tests/report?testId=${testId}`);
    const [edits, setEdits] = useState<Record<string, { marks: string; absent: boolean }>>({});
    const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
    const [busy, setBusy] = useState(false);

    if (!report) return <><Topbar title="Tests & Results" /><div className="page-body"><PageState error={error} /></div></>;

    const status = report.test.status;
    const editable = canEdit && status === 'completed';
    const testDay = String(report.test.testDate).slice(0, 10);
    const canComplete = testDay <= localToday();
    const key = (studentId: string, subjectId: string) => `${studentId}:${subjectId}`;
    const cell = (studentId: string, subjectId: string) => {
        const saved = report.students.find(s => s.studentId === studentId)?.marks[subjectId];
        return edits[key(studentId, subjectId)] ?? { marks: saved?.marks?.toString() ?? '', absent: saved?.absent ?? false };
    };
    const setCell = (studentId: string, subjectId: string, value: { marks: string; absent: boolean }) =>
        setEdits(e => ({ ...e, [key(studentId, subjectId)]: value }));

    const cellError = (value: { marks: string; absent: boolean }, max: number) => {
        if (value.absent || value.marks === '') return null;
        const n = Number(value.marks);
        if (!Number.isFinite(n)) return 'Not a number';
        if (n < 0) return 'Cannot be negative';
        if (n > max) return `Max ${max}`;
        if (Math.round(n * 2) !== n * 2) return 'Use steps of 0.5';
        return null;
    };

    // Live totals from what is on screen (saved marks plus unsaved edits)
    const liveRow = (studentId: string) => {
        let total = 0;
        let anyMarks = false;
        let entered = 0;
        for (const s of report.subjects) {
            const c = cell(studentId, s.subjectId);
            if (c.absent) { entered++; continue; }
            if (c.marks !== '' && !cellError(c, s.maxMarks)) { total += Number(c.marks); anyMarks = true; entered++; }
        }
        const pct = anyMarks && report.maxTotal > 0 ? Math.round((total * 1000) / report.maxTotal) / 10 : null;
        return { total: anyMarks ? total : null, pct, grade: gradeFor(pct), entered };
    };

    const dirtyCount = Object.keys(edits).length;
    const invalid = Object.entries(edits).filter(([k, v]) => {
        const subj = report.subjects.find(s => s.subjectId === k.split(':')[1]);
        return subj ? cellError(v, subj.maxMarks) !== null : false;
    }).length;
    const totalCells = report.students.length * report.subjects.length;
    const filledCells = report.students.reduce((n, st) => n + liveRow(st.studentId).entered, 0);

    const save = async () => {
        if (invalid > 0) {
            setMessage({ text: `Fix ${invalid} invalid mark${invalid === 1 ? '' : 's'} (shown in red) before saving.`, type: 'error' });
            return;
        }
        setBusy(true);
        setMessage(null);
        try {
            const results = Object.entries(edits).map(([k, v]) => {
                const [studentId, subjectId] = k.split(':');
                return { studentId, subjectId, marks: v.absent || v.marks === '' ? null : Number(v.marks), absent: v.absent };
            });
            await api('/tests/report', { method: 'PUT', body: JSON.stringify({ testId, results }) });
            setEdits({});
            setMessage({ text: 'Marks saved. Totals, grades and ranks are updated.', type: 'success' });
            reload();
        } catch (err) {
            setMessage({ text: (err as Error).message, type: 'error' });
        } finally {
            setBusy(false);
        }
    };

    const markCompleted = async () => {
        if (!(await confirmDialog('Mark test as completed?', 'Marks entry will open for every student in this batch.', 'Yes, mark completed'))) return;
        setBusy(true);
        setMessage(null);
        try {
            await api('/tests/complete', { method: 'POST', body: JSON.stringify({ testId }) });
            setMessage({ text: 'Test marked as completed. You can now enter marks.', type: 'success' });
            reload();
        } catch (err) {
            setMessage({ text: (err as Error).message, type: 'error' });
        } finally {
            setBusy(false);
        }
    };

    const publish = async () => {
        if (dirtyCount > 0) {
            setMessage({ text: 'Save or discard your unsaved marks before publishing.', type: 'error' });
            return;
        }
        const ungraded = report.summary.classSize - report.summary.graded;
        const ok = await confirmDialog(
            'Publish these results?',
            `${ungraded > 0 ? `${ungraded} of ${report.summary.classSize} students have no marks yet. ` : ''}Marks can no longer be changed after publishing.`,
            'Yes, publish',
            { icon: 'warning' },
        );
        if (!ok) return;
        setBusy(true);
        try {
            await api('/tests/publish', { method: 'POST', body: JSON.stringify({ testId }) });
            setMessage(null);
            await successDialog('Results published', `${report.test.title} results are now published.`);
            reload();
        } catch (err) {
            await errorDialog((err as Error).message, 'Could not publish results');
        } finally {
            setBusy(false);
        }
    };

    const back = async () => {
        if (dirtyCount > 0 && !(await confirmDialog('Leave without saving?', `You have ${dirtyCount} unsaved change${dirtyCount === 1 ? '' : 's'} that will be lost.`, 'Leave', { icon: 'warning', cancelText: 'Stay' }))) return;
        onBack();
    };

    // Enter / arrow keys move between mark boxes like a spreadsheet
    const focusCell = (row: number, col: number) => {
        const el = document.querySelector<HTMLInputElement>(`[data-cell="${row}-${col}"]`);
        if (el) { el.focus(); el.select(); }
    };
    const onCellKey = (e: React.KeyboardEvent<HTMLInputElement>, row: number, col: number) => {
        if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); focusCell(row + 1, col); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); focusCell(row - 1, col); }
        else if (['e', 'E', '+', '-'].includes(e.key)) e.preventDefault();
    };

    const printReportCard = (student: Report['students'][0]) => {
        const org = workspace?.organization;
        const html = reportCardHtml({
            studentName: student.name, enrollmentNumber: student.enrollmentNumber, batchName: report.test.batchName, testTitle: report.test.title,
            testType: report.test.testType, testDate: report.test.testDate, total: student.total, maxTotal: report.maxTotal, percentage: student.percentage,
            grade: student.grade, rank: student.rank, classSize: report.summary.classSize,
            subjects: report.subjects.map(s => ({ name: s.name, maxMarks: s.maxMarks, ...student.marks[s.subjectId] })),
        }, {
            name: org?.name ?? 'Academy', logoUrl: org?.branding?.logoUrl ?? null,
            address: org?.branding?.academyAddress || org?.settings?.address || null, phone: org?.branding?.academyPhone || org?.settings?.phone || null,
            email: org?.settings?.email || null,
        }, L.student);
        if (!openPrint(html)) void errorDialog('Allow pop-ups for this site to print the report card.');
    };

    const steps: Array<{ id: string; label: string }> = [
        { id: 'scheduled', label: 'Scheduled' },
        { id: 'completed', label: 'Completed · enter marks' },
        { id: 'published', label: 'Published' },
    ];
    const stepIndex = steps.findIndex(s => s.id === status);
    const stat = (label: string, value: React.ReactNode) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: '90px' }}>
            <span style={{ fontSize: '11px', color: 'var(--cs-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 600 }}>{label}</span>
            <span style={{ fontSize: '16px', fontWeight: 700, color: 'var(--cs-text-primary)' }}>{value}</span>
        </div>
    );

    return (
        <>
            <Topbar title={report.test.title} subtitle={`${report.test.testType} • ${report.test.courseTitle} • ${report.test.batchName} • ${formatDate(report.test.testDate)}${report.test.startTime && report.test.endTime ? `, ${formatTimeRange(report.test.startTime, report.test.endTime)}` : ''}`} />
            <div className="page-body">
                {/* Header: back, status steps, actions */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <button className="btn-ghost" onClick={back}><ArrowLeft size={14} /> All tests</button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        {steps.map((s, i) => (
                            <span key={s.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 600,
                                    background: i === stepIndex ? 'rgba(108,99,255,0.12)' : 'transparent',
                                    color: i < stepIndex ? '#059669' : i === stepIndex ? 'var(--cs-primary)' : 'var(--cs-text-muted)',
                                    border: `1px solid ${i === stepIndex ? 'rgba(108,99,255,0.35)' : 'var(--cs-border)'}`,
                                }}>
                                    {i < stepIndex ? <CheckCircle2 size={13} /> : <span style={{ fontSize: '11px' }}>{i + 1}</span>} {s.label}
                                </span>
                                {i < steps.length - 1 && <span style={{ width: '14px', height: '1px', background: 'var(--cs-border)' }} />}
                            </span>
                        ))}
                    </div>
                    <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px' }}>
                        {canEdit && status === 'scheduled' && (
                            <button className="btn-primary" disabled={busy || !canComplete} onClick={markCompleted}
                                title={canComplete ? undefined : `Available from ${formatDate(report.test.testDate)}`}>
                                <CheckCircle2 size={14} /> Mark as completed
                            </button>
                        )}
                        {canEdit && status === 'completed' && (
                            <button className="btn-primary" disabled={busy || report.summary.graded === 0} onClick={publish}
                                title={report.summary.graded === 0 ? 'Save marks first' : undefined}>
                                <Send size={14} /> Publish results
                            </button>
                        )}
                    </div>
                </div>

                {/* Scheduled: explain why marks are locked */}
                {status === 'scheduled' && (
                    <div className="cs-card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: '12px', background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.3)' }}>
                        <Lock size={18} color="#D97706" style={{ flexShrink: 0 }} />
                        <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)' }}>
                            <strong style={{ color: 'var(--cs-text-primary)' }}>Marks entry opens after the test is completed.</strong>{' '}
                            {canComplete
                                ? 'Once the test has been conducted, click "Mark as completed" to start entering marks.'
                                : `This test is on ${formatDate(report.test.testDate)}. You can mark it as completed on or after that date.`}
                        </div>
                    </div>
                )}
                {status === 'published' && (
                    <div className="cs-card" style={{ padding: '12px 18px', display: 'flex', alignItems: 'center', gap: '12px', background: 'rgba(16,185,129,0.06)', border: '1px solid rgba(16,185,129,0.3)', fontSize: '13px', color: 'var(--cs-text-secondary)' }}>
                        <Lock size={16} color="#059669" /> Results are published and locked.
                    </div>
                )}

                {message && (
                    <div className="cs-card" style={{
                        padding: '10px 14px', fontSize: '13px',
                        color: message.type === 'error' ? 'var(--cs-danger)' : '#059669',
                        border: `1px solid ${message.type === 'error' ? 'rgba(239,68,68,0.3)' : 'rgba(16,185,129,0.3)'}`,
                    }}>{message.text}</div>
                )}

                {/* Summary */}
                <div className="cs-card" style={{ padding: '14px 20px', display: 'flex', gap: '28px', flexWrap: 'wrap', alignItems: 'center' }}>
                    {stat('Students', report.summary.classSize)}
                    {stat('Graded', `${report.summary.graded}/${report.summary.classSize}`)}
                    {stat('Class average', report.summary.averagePercentage !== null ? `${report.summary.averagePercentage}%` : '—')}
                    {stat('Highest', report.summary.highestPercentage !== null ? `${report.summary.highestPercentage}%` : '—')}
                    {stat('Passed', report.summary.passed)}
                    {editable && totalCells > 0 && (
                        <div style={{ marginLeft: 'auto', minWidth: '180px' }}>
                            <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginBottom: '4px', fontWeight: 600 }}>
                                Entries filled: {filledCells} of {totalCells}
                            </div>
                            <div style={{ height: '6px', borderRadius: '999px', background: 'var(--cs-surface-2)', overflow: 'hidden' }}>
                                <div style={{ width: `${Math.round((filledCells / totalCells) * 100)}%`, height: '100%', background: 'var(--cs-primary)' }} />
                            </div>
                        </div>
                    )}
                </div>

                {/* Marks table */}
                <div className="cs-card" style={{ overflowX: 'auto' }}>
                    <table className="cs-table" style={{ minWidth: `${420 + report.subjects.length * 150}px` }}>
                        <thead>
                            <tr>
                                <th style={{ width: '40px', textAlign: 'center' }}>#</th>
                                <th>Student</th>
                                {report.subjects.map(s => (
                                    <th key={s.subjectId} style={{ textAlign: 'center', minWidth: '140px' }}>
                                        {s.name}<div style={{ fontWeight: 400, fontSize: '11px' }}>out of {s.maxMarks}</div>
                                    </th>
                                ))}
                                <th style={{ textAlign: 'center' }}>Total<div style={{ fontWeight: 400, fontSize: '11px' }}>out of {report.maxTotal}</div></th>
                                <th style={{ textAlign: 'center' }}>%</th>
                                <th style={{ textAlign: 'center' }}>Grade</th>
                                <th style={{ textAlign: 'center' }}>Rank</th>
                                <th></th>
                            </tr>
                        </thead>
                        <tbody>
                            {report.students.length === 0 ? (
                                <tr>
                                    <td colSpan={report.subjects.length + 7} style={{ textAlign: 'center', padding: '28px 16px', color: 'var(--cs-text-muted)', fontSize: '13px' }}>
                                        No students are enrolled in <b>{report.test.batchName}</b> yet. Enroll students into this batch first to enter marks.
                                    </td>
                                </tr>
                            ) : report.students.map((st, row) => {
                                const live = liveRow(st.studentId);
                                const rowDirty = report.subjects.some(s => key(st.studentId, s.subjectId) in edits);
                                return (
                                    <tr key={st.studentId} style={rowDirty ? { background: 'rgba(108,99,255,0.04)' } : undefined}>
                                        <td style={{ textAlign: 'center', color: 'var(--cs-text-muted)', fontSize: '12px' }}>{row + 1}</td>
                                        <td>
                                            <div style={{ fontWeight: 600, fontSize: '13px' }} className="cell-nowrap">{st.name}</div>
                                            <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)' }}>{st.enrollmentNumber}</div>
                                        </td>
                                        {report.subjects.map((s, col) => {
                                            const c = cell(st.studentId, s.subjectId);
                                            const saved = st.marks[s.subjectId];
                                            const err = cellError(c, s.maxMarks);
                                            return (
                                                <td key={s.subjectId} style={{ textAlign: 'center' }}>
                                                    {editable ? (
                                                        <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                                                            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                                                <div style={{
                                                                    display: 'flex', alignItems: 'center', height: '34px', borderRadius: '8px', overflow: 'hidden',
                                                                    border: `1px solid ${err ? 'var(--cs-danger)' : 'var(--cs-border)'}`,
                                                                    background: c.absent ? 'var(--cs-surface-2)' : 'var(--cs-surface)',
                                                                }}>
                                                                    <input type="number" inputMode="decimal" min="0" max={s.maxMarks} step="0.5" disabled={c.absent}
                                                                        data-cell={`${row}-${col}`}
                                                                        placeholder={c.absent ? 'AB' : '–'}
                                                                        aria-label={`${st.name} ${s.name} marks out of ${s.maxMarks}`}
                                                                        aria-invalid={!!err}
                                                                        style={{ width: '56px', height: '100%', border: 'none', outline: 'none', background: 'transparent', textAlign: 'right', fontSize: '14px', fontWeight: 600, padding: '0 4px 0 8px', color: 'var(--cs-text-primary)' }}
                                                                        value={c.absent ? '' : c.marks}
                                                                        onKeyDown={e => onCellKey(e, row, col)}
                                                                        onFocus={e => e.target.select()}
                                                                        onChange={e => setCell(st.studentId, s.subjectId, { marks: e.target.value, absent: false })} />
                                                                    <span style={{ fontSize: '12px', color: 'var(--cs-text-muted)', paddingRight: '8px', whiteSpace: 'nowrap' }}>/ {s.maxMarks}</span>
                                                                </div>
                                                                <button type="button" title={c.absent ? 'Marked absent — click to undo' : 'Mark absent'}
                                                                    aria-pressed={c.absent}
                                                                    onClick={() => setCell(st.studentId, s.subjectId, { marks: '', absent: !c.absent })}
                                                                    style={{
                                                                        height: '34px', minWidth: '38px', borderRadius: '8px', cursor: 'pointer', fontSize: '11px', fontWeight: 700,
                                                                        border: `1px solid ${c.absent ? 'rgba(239,68,68,0.5)' : 'var(--cs-border)'}`,
                                                                        background: c.absent ? 'rgba(239,68,68,0.1)' : 'var(--cs-surface)',
                                                                        color: c.absent ? '#DC2626' : 'var(--cs-text-muted)',
                                                                    }}>AB</button>
                                                            </div>
                                                            {err && <span style={{ fontSize: '10.5px', color: 'var(--cs-danger)' }}>{err}</span>}
                                                        </div>
                                                    ) : saved?.absent ? <span className="badge badge-danger">AB</span> : (
                                                        <span style={{ fontSize: '13px' }}>{saved?.marks ?? '—'}{saved?.grade && <span className={`badge ${gradeClass(saved.grade)}`} style={{ marginLeft: 6 }}>{saved.grade}</span>}</span>
                                                    )}
                                                </td>
                                            );
                                        })}
                                        <td style={{ textAlign: 'center', fontWeight: 700 }}>{(editable ? live.total : st.total) ?? '—'}</td>
                                        <td style={{ textAlign: 'center' }}>{(editable ? live.pct : st.percentage) ?? '—'}</td>
                                        <td style={{ textAlign: 'center' }}>
                                            {(() => {
                                                const g = editable ? live.grade : st.grade;
                                                return g ? <span className={`badge ${gradeClass(g)}`}>{g}</span> : '—';
                                            })()}
                                        </td>
                                        <td style={{ textAlign: 'center' }} title={rowDirty ? 'Rank updates after saving' : undefined}>{rowDirty ? '…' : st.rank ?? '—'}</td>
                                        <td>
                                            {st.total !== null && !rowDirty && (
                                                <button className="btn-ghost cell-nowrap" style={{ padding: '4px 8px', fontSize: '12px' }} onClick={() => printReportCard(st)}>
                                                    <Printer size={12} /> Report card
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {/* Save bar */}
                {editable && report.students.length > 0 && (
                    <div className="cs-card" style={{
                        position: 'sticky', bottom: '12px', zIndex: 5, padding: '12px 18px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap',
                        boxShadow: '0 6px 24px rgba(15,23,42,0.08)',
                    }}>
                        <span style={{ fontSize: '13px', color: invalid > 0 ? 'var(--cs-danger)' : 'var(--cs-text-secondary)' }}>
                            {dirtyCount === 0
                                ? 'All marks saved. Tip: press Enter to move to the next student.'
                                : `${dirtyCount} unsaved change${dirtyCount === 1 ? '' : 's'}${invalid > 0 ? ` • ${invalid} invalid` : ''}`}
                        </span>
                        <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px' }}>
                            <button className="btn-ghost" disabled={busy || dirtyCount === 0} onClick={() => { setEdits({}); setMessage(null); }}>
                                <RotateCcw size={14} /> Discard
                            </button>
                            <button className="btn-primary" disabled={busy || dirtyCount === 0 || invalid > 0} onClick={save}>
                                <Save size={14} /> {busy ? 'Saving…' : 'Save marks'}
                            </button>
                        </div>
                    </div>
                )}

                <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}>Grading scale: A+ ≥ 90% • A ≥ 80% • B+ ≥ 70% • B ≥ 60% • C ≥ 50% • D ≥ 40% • F below 40% • Absent (AB) counts as 0</div>
            </div>
        </>
    );
}
