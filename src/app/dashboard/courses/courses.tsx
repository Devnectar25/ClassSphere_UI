'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import Topbar from '@/components/Topbar';
import PageState from '@/components/PageState';
import Modal from '@/components/Modal';
import { BookOpen, Clock, Users, Tag, Calendar, Plus, X, Search, Pencil, LayoutGrid, List, Trash2, AlertTriangle, Building2, ChevronLeft, ChevronRight, Award, CheckCircle2 } from 'lucide-react';
import { api, useApi, formatMoney } from '@/lib/api';
import { errorDialog, promptDialog } from '@/lib/dialogs';
import { can, selectBranch, useSession } from '@/lib/session';
import { useWorkspace } from '@/lib/workspace';
import CategorySelect from '@/components/CategorySelect';
import SelectMenu from '@/components/SelectMenu';
import { COURSE_CATALOGUE, getDomainKey, getRecommendedCategories } from '@/lib/academy';
import { useLabels } from '@/academy-categories/labels';
import { useAcademyCategory } from '@/academy-categories/CategoryContext';

export interface CourseCompletionPolicy {
    enabled: boolean;
    minAttendancePct: number;
    requiredSessions: number;
    requiredAssessments: number;
    minPassingMarks: number;
    requireApproval: boolean;
    checkAttendance: boolean;
    checkAssessments: boolean;
    checkMarks: boolean;
    checkSessions: boolean;
    checkDuration: boolean;
}

export const defaultCompletionPolicy: CourseCompletionPolicy = {
    enabled: true,
    minAttendancePct: 75,
    requiredSessions: 0,
    requiredAssessments: 1,
    minPassingMarks: 40,
    requireApproval: true,
    checkAttendance: true,
    checkAssessments: true,
    checkMarks: true,
    checkSessions: false,
    checkDuration: false,
};

interface Course {
    courseId: string;
    title: string;
    code: string;
    category: string;
    level: string | null;
    ageGroup?: string | null;
    durationMonths: number | null;
    tuitionAmount: number;
    billingPeriod: string;
    isActive: boolean;
    branchId?: string | null;
    branchName?: string;
    startDate?: string | null;
    batchCount: number;
    studentCount: number;
    subjects: Array<{ subjectId: string; name: string; feeAmount?: number }>;
    completionPolicy?: CourseCompletionPolicy;
    completion_policy?: CourseCompletionPolicy;
}

interface SubjectFeeRow {
    name: string;
    feeAmount: string;
}

interface BatchItem {
    batchId: string;
    courseId?: string;
    name: string;
    courseTitle: string;
    instructorName: string | null;
    room: string | null;
    branchName: string;
    capacity: number;
    enrolledCount: number;
    status: string;
    schedules: Array<{ day: string; startTime: string; endTime: string }>;
}

/** A tag in the programs table whose text wraps, so long names are never cut off. */
const wrapBadge: React.CSSProperties = { fontSize: '11px', padding: '3px 8px', height: 'auto', lineHeight: 1.35, maxWidth: '100%', whiteSpace: 'normal', overflowWrap: 'anywhere', borderRadius: '10px' };

const emptyCourse = {
    title: '',
    code: '',
    category: '',
    level: '',
    ageGroup: '',
    branchId: '',
    startDate: '',
    durationMonths: '12',
    tuitionAmount: '',
    billingPeriod: 'monthly',
    isActive: true,
    subjects: [] as SubjectFeeRow[],
    completionPolicy: { ...defaultCompletionPolicy }
};

/** Same limits as the API (courses route): fees are NUMERIC(10,2), subject names VARCHAR(150). */
const MAX_FEE = 99_999_999.99;
const SUBJECT_NAME_MAX = 150;
const TITLE_MAX = 200;
const hasAtMost2Decimals = (n: number) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6;

function AgeGroupField({ label, options, value, onChange }: {
    label: string; options: string[]; value: string; onChange: (val: string) => void;
}) {
    const isPreset = !value || options.includes(value);
    const [customMode, setCustomMode] = useState(false);
    const showCustom = customMode || !isPreset;
    const selectValue = showCustom ? '__other__' : value;

    // "Other": a text box in the dropdown's place (same size, so the row stays aligned), with a button back to the list
    if (showCustom) {
        return (
            <div>
                <label className="cs-label">{label}</label>
                <div style={{ position: 'relative' }}>
                    <input
                        className="cs-input"
                        style={{ paddingRight: '64px' }}
                        maxLength={50}
                        autoFocus={customMode && !value}
                        placeholder="Type age group"
                        aria-label={`Custom ${label.toLowerCase()}`}
                        value={value}
                        onChange={e => onChange(e.target.value)}
                    />
                    <button
                        type="button"
                        onClick={() => { setCustomMode(false); onChange(''); }}
                        title="Choose from the list"
                        style={{ position: 'absolute', right: '6px', top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'var(--cs-surface-2)', borderRadius: '6px', padding: '4px 8px', fontSize: '11.5px', fontWeight: 600, color: 'var(--cs-primary)', cursor: 'pointer' }}
                    >
                        List
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div>
            <label className="cs-label">{label}</label>
            <SelectMenu
                label={label}
                placeholder={`Select ${label}`}
                value={selectValue}
                options={[
                    ...options.map(opt => ({ value: opt, label: /^(Under )?\d/.test(opt) ? `${opt} years` : opt })),
                    { value: '__other__', label: 'Other' },
                ]}
                onChange={v => {
                    if (v === '__other__') {
                        setCustomMode(true);
                        if (isPreset) onChange('');
                    } else {
                        setCustomMode(false);
                        onChange(v);
                    }
                }}
            />
        </div>
    );
}

/** Title and duration checks shared by create and edit; returns the problem or null. */
function courseBasicsProblem(title: string, durationRaw: string, courseLabel: string): string | null {
    const t = title.trim();
    if (t.length < 2) return `${courseLabel} title must be at least 2 characters.`;
    if (t.length > TITLE_MAX) return `${courseLabel} title must be ${TITLE_MAX} characters or fewer.`;
    if (String(durationRaw ?? '').trim() !== '') {
        const d = Number(durationRaw);
        if (!Number.isInteger(d) || d < 1 || d > 120) return 'Duration must be a whole number of months from 1 to 120.';
    }
    return null;
}

export default function CoursesPage() {
    const session = useSession();
    const branchScoped = !!session?.session.branchId;
    const userBranchId = session?.session.branchId;
    const searchParams = useSearchParams();
    const branchParam = searchParams.get('branchId');
    const { workspace, currency } = useWorkspace();
    const { category } = useAcademyCategory();
    const isSports = category === 'sports';

    const parseSportsList = (cat: string): string[] =>
        cat ? cat.split(',').map(s => s.trim()).filter(Boolean) : [];

    const syncSportsCategory = <T extends { category: string; subjects: SubjectFeeRow[]; tuitionAmount: string }>(
        prev: T,
        nextCategory: string
    ): T => {
        if (!isSports) return { ...prev, category: nextCategory };
        const sports = parseSportsList(nextCategory);
        const prevMap = new Map(prev.subjects.map(s => [s.name.trim().toLowerCase(), s.feeAmount]));
        const nextSubjects: SubjectFeeRow[] = sports.map(name => ({
            name,
            feeAmount: prevMap.get(name.toLowerCase()) ?? '0',
        }));
        const nextTuition = sports.length >= 1
            ? String(Math.round(nextSubjects.reduce((sum, s) => sum + (Number(s.feeAmount) || 0), 0)))
            : prev.tuitionAmount;
        return { ...prev, category: nextCategory, subjects: nextSubjects, tuitionAmount: nextTuition };
    };

    const updateSportFee = <T extends { category: string; subjects: SubjectFeeRow[]; tuitionAmount: string }>(
        prev: T,
        sportName: string,
        feeAmount: string
    ): T => {
        const sports = parseSportsList(prev.category);
        const prevMap = new Map(prev.subjects.map(s => [s.name.trim().toLowerCase(), s.feeAmount]));
        prevMap.set(sportName.trim().toLowerCase(), feeAmount);
        const nextSubjects: SubjectFeeRow[] = sports.map(name => ({
            name,
            feeAmount: prevMap.get(name.toLowerCase()) ?? '0',
        }));
        const total = Math.round(nextSubjects.reduce((sum, s) => sum + (Number(s.feeAmount) || 0), 0));
        return { ...prev, subjects: nextSubjects, tuitionAmount: String(total) };
    };
    const { data: courses, error, reload } = useApi<Course[]>('/courses?branchId=all');
    const { data: allBatches } = useApi<BatchItem[]>('/batches?branchId=all');
    const { data: branchesData } = useApi<Array<{ branchId: string; name: string; code?: string }>>('/branches');
    const branches = branchesData ?? workspace?.branches ?? [];
    const [creating, setCreating] = useState(false);
    // Create is guarded against double submits (a double-click used to POST twice and get a 409)
    const [savingCreate, setSavingCreate] = useState(false);
    const savingCreateRef = useRef(false);
    const [form, setForm] = useState(emptyCourse);
    const [subjectInput, setSubjectInput] = useState('');
    const [message, setMessage] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'draft'>('all');
    const [branchFilter, setBranchFilter] = useState<string>(() => {
        if (branchParam && branchParam !== 'all') return branchParam;
        return userBranchId || 'all';
    });
    const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
    const PAGE_SIZE = 7;
    const [offset, setOffset] = useState(0);
    const canManage = can(session, 'courses.write');

    useEffect(() => {
        if (branchParam && branchParam !== 'all') {
            setBranchFilter(branchParam);
            setOffset(0);
        } else if (!branchParam) {
            setBranchFilter(userBranchId || 'all');
            setOffset(0);
        }
    }, [branchParam, userBranchId]);

    const openCreateCourse = () => {
        setMessage(null);
        setForm({
            ...emptyCourse,
            // Sports are picked by the user: each one selected adds its row to the fee allocation
            category: isSports ? '' : Object.keys(catalogue)[0] ?? '',
            branchId: branchScoped ? (userBranchId || '') : (branchFilter !== 'all' ? branchFilter : ''),
            isActive: statusFilter === 'draft' ? false : true
        });
        setCreating(true);
    };

    // Edit course state
    const [editingCourse, setEditingCourse] = useState<Course | null>(null);
    const [editForm, setEditForm] = useState({
        courseId: '',
        title: '',
        code: '',
        category: '',
        level: '',
        ageGroup: '',
        branchId: '',
        startDate: '',
        durationMonths: '12',
        tuitionAmount: '',
        billingPeriod: 'monthly',
        isActive: true,
        subjects: [] as SubjectFeeRow[],
        completionPolicy: { ...defaultCompletionPolicy }
    });
    const [editSubjectInput, setEditSubjectInput] = useState('');

    // Quick-view batches state
    const [viewingBatchesCourse, setViewingBatchesCourse] = useState<Course | null>(null);

    // Delete course state
    const [deletingCourse, setDeletingCourse] = useState<Course | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const openDeleteConfirm = (course: Course) => {
        setDeleteError(null);
        setDeletingCourse(course);
    };

    const confirmDelete = async () => {
        if (!deletingCourse) return;
        setDeleteLoading(true);
        setDeleteError(null);
        try {
            await api(`/courses?courseId=${deletingCourse.courseId}`, {
                method: 'DELETE'
            });
            setDeletingCourse(null);
            reload();
        } catch (err) {
            setDeleteError((err as Error).message);
        } finally {
            setDeleteLoading(false);
        }
    };

    const L = useLabels();
    const catalogue = COURSE_CATALOGUE[getDomainKey(workspace?.organization.academyType ?? 'Other')] ?? COURSE_CATALOGUE.Other;
    // Categories of this type of academy, then those its courses already use
    const recommendedCategories = getRecommendedCategories(workspace?.organization.academyType ?? 'Other');
    const categories = isSports
        ? recommendedCategories
        : [...new Set([
            ...recommendedCategories,
            ...(courses ?? []).map(c => c.category?.trim()).filter(Boolean).sort((a, b) => a.localeCompare(b)),
        ])];
    const baseSuggestions = L.subjectOptions ?? (catalogue[form.category] ?? []);
    const baseEditSuggestions = L.subjectOptions ?? (catalogue[editForm.category] ?? []);
    const suggestions = baseSuggestions.filter(s => !form.subjects.some(sub => sub.name.toLowerCase() === s.toLowerCase()));
    const editSuggestions = baseEditSuggestions.filter(s => !editForm.subjects.some(sub => sub.name.toLowerCase() === s.toLowerCase()));

    const syncSubjectList = <T extends { subjects: SubjectFeeRow[]; tuitionAmount: string }>(
        prev: T,
        nextSubjects: SubjectFeeRow[]
    ): T => {
        const total = Math.round(nextSubjects.reduce((sum, s) => sum + (Number(s.feeAmount) || 0), 0));
        return {
            ...prev,
            subjects: nextSubjects,
            tuitionAmount: nextSubjects.length > 0 ? String(total) : prev.tuitionAmount,
        };
    };

    const addSubject = (name: string) => {
        const value = name.trim();
        if (!value) return;
        if (value.length > SUBJECT_NAME_MAX) {
            setMessage(`${L.subject} name must be ${SUBJECT_NAME_MAX} characters or fewer.`);
            return;
        }
        if (form.subjects.some(s => s.name.toLowerCase() === value.toLowerCase())) {
            setMessage(`${L.subject} "${value}" is already added to this ${L.courseLower}.`);
            return;
        }
        setMessage(null);
        setForm(f => syncSubjectList(f, [...f.subjects, { name: value, feeAmount: '0' }]));
        setSubjectInput('');
    };

    const addEditSubject = (name: string) => {
        const value = name.trim();
        if (!value) return;
        if (value.length > SUBJECT_NAME_MAX) {
            setMessage(`${L.subject} name must be ${SUBJECT_NAME_MAX} characters or fewer.`);
            return;
        }
        if (editForm.subjects.some(s => s.name.toLowerCase() === value.toLowerCase())) {
            setMessage(`${L.subject} "${value}" is already added to this ${L.courseLower}.`);
            return;
        }
        setMessage(null);
        setEditForm(f => syncSubjectList(f, [...f.subjects, { name: value, feeAmount: '0' }]));
        setEditSubjectInput('');
    };

    const validateSubjectFees = (subjects: SubjectFeeRow[], totalFeeRaw: string, isActive: boolean): { ok: true; payload: Array<{ name: string; feeAmount: number }> } | { ok: false; error: string } => {
        const totalFee = Math.round((Number(totalFeeRaw) || 0) * 100) / 100;
        if (!Number.isFinite(totalFee) || totalFee < 0) {
            return { ok: false, error: `Total ${L.courseLower} fee cannot be negative.` };
        }
        // Refused rather than rounded, as the API does
        const rawTotal = Number(totalFeeRaw || 0);
        if (rawTotal > MAX_FEE || !hasAtMost2Decimals(rawTotal)) {
            return { ok: false, error: `Total ${L.courseLower} fee must be at most 99,999,999.99 with no more than 2 decimal places.` };
        }
        if (subjects.length === 0) {
            return { ok: false, error: `Add at least one ${L.subjectLower} to the ${L.courseLower}.` };
        }
        const seen = new Set<string>();
        const payload: Array<{ name: string; feeAmount: number }> = [];
        for (const s of subjects) {
            const name = s.name.trim();
            if (!name) continue;
            if (seen.has(name.toLowerCase())) {
                return { ok: false, error: `Duplicate ${L.subjectLower} "${name}" is not allowed.` };
            }
            seen.add(name.toLowerCase());
            if (name.length > SUBJECT_NAME_MAX) {
                return { ok: false, error: `${L.subject} name "${name.slice(0, 30)}…" must be ${SUBJECT_NAME_MAX} characters or fewer.` };
            }
            const fee = Number(s.feeAmount || 0);
            if (!Number.isFinite(fee) || fee < 0) {
                return { ok: false, error: `Fee for "${name}" cannot be negative.` };
            }
            if (fee > MAX_FEE || !hasAtMost2Decimals(fee)) {
                return { ok: false, error: `Fee for "${name}" must be at most 99,999,999.99 with no more than 2 decimal places.` };
            }
            payload.push({ name, feeAmount: Math.round(fee * 100) / 100 });
        }
        const allocated = Math.round(payload.reduce((sum, s) => sum + s.feeAmount, 0) * 100) / 100;
        if (isActive && allocated !== totalFee) {
            return {
                ok: false,
                error: `Allocated ${L.subjectLower} fees (${formatMoney(allocated, currency)}) must equal total ${L.courseLower} fee (${formatMoney(totalFee, currency)}) before publishing.`
            };
        }
        return { ok: true, payload };
    };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (savingCreateRef.current) return;
        setMessage(null);
        const basics = courseBasicsProblem(form.title, form.durationMonths, L.course);
        if (basics) {
            setMessage(basics);
            return;
        }

        const cleanCode = form.code.trim().toUpperCase();
        if (!cleanCode) {
            setMessage(`${L.course} Code is required.`);
            return;
        }
        if (cleanCode.length > 30) {
            setMessage(`${L.course} Code cannot exceed 30 characters.`);
            return;
        }
        if (!/^[A-Z0-9_\-\.\/]+$/.test(cleanCode)) {
            setMessage(`${L.course} Code can only contain letters, numbers, hyphens (-), underscores (_), dots (.), and slashes (/).`);
            return;
        }
        if (form.level && form.level.trim().length > 50) {
            setMessage('Level cannot exceed 50 characters.');
            return;
        }

        if (isSports && parseSportsList(form.category).length === 0) {
            setMessage('Select at least one sport.');
            return;
        }

        const effectiveSubjects = isSports
            ? (() => {
                const sports = parseSportsList(form.category);
                const totalFee = Math.round((Number(form.tuitionAmount) || 0) * 100) / 100;
                if (sports.length >= 1) {
                    const feeMap = new Map(form.subjects.map(s => [s.name.trim().toLowerCase(), s.feeAmount]));
                    return sports.map(name => ({ name, feeAmount: feeMap.get(name.toLowerCase()) ?? '0' }));
                }
                return [{ name: form.title.trim() || 'General', feeAmount: String(totalFee) }];
            })()
            : form.subjects;

        const subjectCheck = validateSubjectFees(effectiveSubjects, form.tuitionAmount, form.isActive);
        if (!subjectCheck.ok) {
            setMessage(subjectCheck.error);
            return;
        }

        savingCreateRef.current = true;
        setSavingCreate(true);
        try {
            await api('/courses', {
                method: 'POST',
                body: JSON.stringify({
                    ...form,
                    subjects: subjectCheck.payload,
                    code: cleanCode,
                    level: form.level ? form.level.trim() : null,
                    ageGroup: isSports && form.ageGroup.trim() ? form.ageGroup.trim() : null,
                    branchId: form.branchId || null,
                    startDate: form.startDate ? form.startDate : null,
                    isActive: form.isActive,
                    completionPolicy: form.completionPolicy
                })
            });
            if (form.isActive === false && statusFilter === 'active') {
                setStatusFilter('draft');
            } else if (form.isActive === true && statusFilter === 'draft') {
                setStatusFilter('active');
            }
            setCreating(false);
            setForm(emptyCourse);
            reload();
        } catch (err) {
            setMessage((err as Error).message);
        } finally {
            savingCreateRef.current = false;
            setSavingCreate(false);
        }
    };

    const startEdit = (course: Course) => {
        setMessage(null);
        setEditForm({
            courseId: course.courseId,
            title: course.title,
            code: course.code,
            category: course.category,
            level: course.level || '',
            ageGroup: course.ageGroup || '',
            branchId: course.branchId || '',
            startDate: course.startDate ? course.startDate.split('T')[0] : '',
            durationMonths: course.durationMonths ? String(course.durationMonths) : '12',
            tuitionAmount: String(course.tuitionAmount),
            billingPeriod: course.billingPeriod || 'monthly',
            isActive: course.isActive,
            subjects: course.subjects.map(s => ({ name: s.name, feeAmount: String(Math.round(Number(s.feeAmount ?? 0))) })),
            completionPolicy: course.completionPolicy || course.completion_policy || { ...defaultCompletionPolicy }
        });
        setEditingCourse(course);
    };

    const submitEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        setMessage(null);
        const basics = courseBasicsProblem(editForm.title, editForm.durationMonths, L.course);
        if (basics) {
            setMessage(basics);
            return;
        }

        const cleanCode = editForm.code.trim().toUpperCase();
        if (!cleanCode) {
            setMessage(`${L.course} Code is required.`);
            return;
        }
        if (cleanCode.length > 30) {
            setMessage(`${L.course} Code cannot exceed 30 characters.`);
            return;
        }
        if (!/^[A-Z0-9_\-\.\/]+$/.test(cleanCode)) {
            setMessage(`${L.course} Code can only contain letters, numbers, hyphens (-), underscores (_), dots (.), and slashes (/).`);
            return;
        }
        if (editForm.level && editForm.level.trim().length > 50) {
            setMessage('Level cannot exceed 50 characters.');
            return;
        }

        const totalEditFee = Math.round((Number(editForm.tuitionAmount) || 0) * 100) / 100;
        let effectiveEditSubjects = editForm.subjects;
        if (isSports) {
            const sports = parseSportsList(editForm.category);
            if (sports.length >= 1) {
                const feeMap = new Map(editForm.subjects.map(s => [s.name.trim().toLowerCase(), s.feeAmount]));
                effectiveEditSubjects = sports.map(name => ({ name, feeAmount: feeMap.get(name.toLowerCase()) ?? '0' }));
            } else if (editForm.subjects.length === 0) {
                effectiveEditSubjects = [{ name: editForm.title.trim() || 'General', feeAmount: String(totalEditFee) }];
            } else {
                const currentAlloc = Math.round(editForm.subjects.reduce((s, x) => s + (Number(x.feeAmount) || 0), 0) * 100) / 100;
                if (currentAlloc !== totalEditFee) {
                    const base = Math.floor(totalEditFee / editForm.subjects.length);
                    const rem = Math.round((totalEditFee - base * editForm.subjects.length) * 100) / 100;
                    effectiveEditSubjects = editForm.subjects.map((x, idx) => ({
                        ...x,
                        feeAmount: String(idx === editForm.subjects.length - 1 ? base + rem : base),
                    }));
                }
            }
        }

        const subjectCheck = validateSubjectFees(effectiveEditSubjects, editForm.tuitionAmount, editForm.isActive);
        if (!subjectCheck.ok) {
            setMessage(subjectCheck.error);
            return;
        }

        try {
            await api('/courses', {
                method: 'PUT',
                body: JSON.stringify({
                    ...editForm,
                    subjects: subjectCheck.payload,
                    code: cleanCode,
                    level: editForm.level ? editForm.level.trim() : null,
                    ageGroup: isSports && editForm.ageGroup.trim() ? editForm.ageGroup.trim() : null,
                    branchId: editForm.branchId || null,
                    startDate: editForm.startDate ? editForm.startDate : null,
                    durationMonths: editForm.durationMonths ? Number(editForm.durationMonths) : null,
                    tuitionAmount: Number(editForm.tuitionAmount),
                    completionPolicy: editForm.completionPolicy
                })
            });
            setEditingCourse(null);
            reload();
        } catch (err) {
            setMessage((err as Error).message);
        }
    };

    const addSubjectToCourse = async (course: Course) => {
        const subject = await promptDialog(`Add ${L.subjectLower}`, `New ${L.subjectLower} for ${course.title}`, `Add ${L.subjectLower}`, SUBJECT_NAME_MAX);
        if (!subject) return;
        if (course.subjects.some(s => s.name.trim().toLowerCase() === subject.toLowerCase())) {
            void errorDialog(`${L.subject} "${subject}" already exists in this ${L.courseLower}.`, `Could not add the ${L.subjectLower}`);
            return;
        }
        try {
            await api('/courses', { method: 'PUT', body: JSON.stringify({ courseId: course.courseId, subject }) });
            reload();
        } catch (err) {
            void errorDialog((err as Error).message, `Could not add the ${L.subjectLower}`);
        }
    };

    const filteredCourses = courses?.filter(c => {
        if (statusFilter !== 'all') {
            if (statusFilter === 'active' && !c.isActive) return false;
            if (statusFilter === 'draft' && c.isActive) return false;
        }
        if (branchScoped && userBranchId) {
            // Their branch's courses and the academy-wide ones (QA BUG-S-11: academy-wide courses were hidden)
            if (c.branchId && c.branchId !== userBranchId) return false;
        } else if (branchFilter !== 'all') {
            if (c.branchId !== branchFilter) return false;
        }
        if (!search) return true;
        const q = search.toLowerCase();
        return (
            c.title.toLowerCase().includes(q) ||
            c.code.toLowerCase().includes(q) ||
            c.category.toLowerCase().includes(q) ||
            (c.branchName && c.branchName.toLowerCase().includes(q)) ||
            c.subjects.some(s => s.name.toLowerCase().includes(q))
        );
    }) ?? [];

    const totalPages = Math.ceil(filteredCourses.length / PAGE_SIZE) || 1;
    const currentPage = Math.floor(offset / PAGE_SIZE) + 1;
    const paginatedCourses = filteredCourses.slice(offset, offset + PAGE_SIZE);

    const getVisiblePages = (curr: number, total: number): (number | string)[] => {
        if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
        const pages: (number | string)[] = [1];
        if (curr > 3) pages.push('...');
        const start = Math.max(2, curr - 1);
        const end = Math.min(total - 1, curr + 1);
        for (let i = start; i <= end; i++) pages.push(i);
        if (curr < total - 2) pages.push('...');
        pages.push(total);
        return pages;
    };

    return (
        <>
            <Topbar title={L.coursesPageTitle} subtitle={L.coursesPageSubtitle} />
            <div className="page-body" style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {/* Courses Toolbar */}
                <div className="cs-card" style={{
                    padding: '10px 18px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    flexWrap: 'wrap',
                    width: '100%',
                    boxSizing: 'border-box'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', flex: '1 1 360px', minWidth: 0 }}>
                        <div style={{
                            display: 'flex', alignItems: 'center', gap: '8px',
                            background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)',
                            borderRadius: '10px', padding: '0 12px', height: '34px', boxSizing: 'border-box',
                            flex: '1 1 320px', maxWidth: '460px', minWidth: '280px'
                        }}>
                            <Search size={14} color="var(--cs-text-muted)" style={{ flexShrink: 0 }} />
                            <input
                                placeholder={L.coursesSearchPlaceholder}
                                style={{
                                    background: 'none', border: 'none', outline: 'none',
                                    padding: 0, height: '100%', fontSize: '13px', width: '100%',
                                    color: 'var(--cs-text-primary)'
                                }}
                                value={search}
                                onChange={e => {
                                    setSearch(e.target.value);
                                    setOffset(0);
                                }}
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearch('');
                                        setOffset(0);
                                    }}
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', color: 'var(--cs-text-muted)' }}
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </div>

                        <div style={{ display: 'flex', gap: '6px', alignItems: 'center', height: '34px' }}>
                            {(['all', 'active', 'draft'] as const).map(s => (
                                <button
                                    key={s}
                                    type="button"
                                    onClick={() => {
                                        setStatusFilter(s);
                                        setOffset(0);
                                    }}
                                    style={{
                                        border: 'none',
                                        background: statusFilter === s ? 'rgba(108, 99, 255, 0.15)' : 'none',
                                        color: statusFilter === s ? 'var(--cs-primary)' : 'var(--cs-text-secondary)',
                                        fontWeight: statusFilter === s ? 700 : 500,
                                        fontSize: '12px',
                                        padding: '6px 14px',
                                        borderRadius: '20px',
                                        cursor: 'pointer',
                                        textTransform: 'capitalize',
                                        transition: 'all 0.15s ease'
                                    }}
                                >
                                    {s}
                                </button>
                            ))}
                        </div>

                        {/* Branch filter - only visible to multi-branch users who are not restricted to a single branch */}
                        {!branchScoped && branches.length > 1 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--cs-text-secondary)', whiteSpace: 'nowrap' }}>
                                    To view {L.coursesLower} by branch, please select a branch:
                                </span>
                                <div
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        background: 'var(--cs-surface-2)',
                                        border: `1px solid ${branchFilter !== 'all' ? 'var(--cs-primary)' : 'var(--cs-border)'}`,
                                        borderRadius: '10px',
                                        padding: '0 10px',
                                        height: '34px',
                                        boxSizing: 'border-box',
                                        transition: 'all 0.15s ease',
                                        boxShadow: branchFilter !== 'all' ? '0 0 0 2px rgba(108, 99, 255, 0.12)' : 'none'
                                    }}
                                    title="Filter by Branch"
                                >
                                    <Building2 size={13} color={branchFilter !== 'all' ? 'var(--cs-primary)' : 'var(--cs-text-muted)'} style={{ flexShrink: 0 }} />
                                    <select
                                        value={branchFilter}
                                        onChange={e => {
                                            const val = e.target.value;
                                            setBranchFilter(val);
                                            setOffset(0);
                                        }}
                                        style={{
                                            background: 'none',
                                            border: 'none',
                                            outline: 'none',
                                            fontSize: '12px',
                                            fontWeight: branchFilter !== 'all' ? 600 : 500,
                                            color: branchFilter !== 'all' ? 'var(--cs-primary)' : 'var(--cs-text-primary)',
                                            cursor: 'pointer',
                                            padding: '0 4px 0 0'
                                        }}
                                        aria-label={`Filter ${L.coursesLower} by branch`}
                                    >
                                        <option value="all">All Branches</option>
                                        {branches.map(b => (
                                            <option key={b.branchId} value={b.branchId}>
                                                {b.name} Branch
                                            </option>
                                        ))}
                                    </select>
                                    {branchFilter !== 'all' && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setBranchFilter('all');
                                                setOffset(0);
                                            }}
                                            style={{
                                                background: 'rgba(108, 99, 255, 0.12)',
                                                border: 'none',
                                                borderRadius: '50%',
                                                width: '16px',
                                                height: '16px',
                                                cursor: 'pointer',
                                                padding: 0,
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                color: 'var(--cs-primary)',
                                                marginLeft: '2px',
                                                flexShrink: 0
                                            }}
                                            title="Reset filter to All Branches"
                                            aria-label="Reset filter to All Branches"
                                        >
                                            <X size={10} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginLeft: 'auto' }}>
                        <div style={{
                            display: 'inline-flex',
                            background: 'var(--cs-surface-2)',
                            border: '1px solid var(--cs-border)',
                            borderRadius: '8px',
                            padding: '2px',
                            alignItems: 'center'
                        }}>
                            <button
                                type="button"
                                onClick={() => setViewMode('table')}
                                style={{
                                    border: 'none',
                                    background: viewMode === 'table' ? 'var(--cs-surface)' : 'transparent',
                                    color: viewMode === 'table' ? 'var(--cs-primary)' : 'var(--cs-text-muted)',
                                    padding: '5px 8px',
                                    borderRadius: '6px',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    boxShadow: viewMode === 'table' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                                    transition: 'all 0.15s ease'
                                }}
                                title="Table View"
                                aria-label="Table View"
                            >
                                <List size={15} />
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewMode('grid')}
                                style={{
                                    border: 'none',
                                    background: viewMode === 'grid' ? 'var(--cs-surface)' : 'transparent',
                                    color: viewMode === 'grid' ? 'var(--cs-primary)' : 'var(--cs-text-muted)',
                                    padding: '5px 8px',
                                    borderRadius: '6px',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    boxShadow: viewMode === 'grid' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                                    transition: 'all 0.15s ease'
                                }}
                                title="Grid Cards View"
                                aria-label="Grid Cards View"
                            >
                                <LayoutGrid size={15} />
                            </button>
                        </div>

                        {canManage && (
                            <button
                                className="btn-primary"
                                onClick={openCreateCourse}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    whiteSpace: 'nowrap',
                                    padding: '8px 16px',
                                    fontSize: '13px',
                                    fontWeight: 600,
                                    borderRadius: '8px',
                                    cursor: 'pointer'
                                }}
                            >
                                <Plus size={16} /> {L.coursesCreateButton}
                            </button>
                        )}
                    </div>
                </div>

                {!courses ? <PageState error={error} /> : viewMode === 'table' ? (
                    <div className="cs-card" style={{ width: '100%', overflow: 'hidden' }}>
                        <div style={{ width: '100%' }}>
                            <table className="cs-table" style={{ width: '100%', tableLayout: 'fixed' }}>
                                <thead>
                                    <tr>
                                        <th style={{ width: '17.5%', padding: '10px 6px 10px 12px', textAlign: 'left', whiteSpace: 'normal', lineHeight: 1.3, fontSize: '10.5px', letterSpacing: '0.03em' }}>{L.coursesColCourse}</th>
                                        <th style={{ width: '8%', padding: '10px 6px', textAlign: 'left', whiteSpace: 'normal', lineHeight: 1.3, fontSize: '10.5px', letterSpacing: '0.03em' }}>Code</th>
                                        <th style={{ width: '11%', padding: '10px 6px', textAlign: 'left', whiteSpace: 'normal', lineHeight: 1.3, fontSize: '10.5px', letterSpacing: '0.03em' }}>{L.coursesColCategory}</th>
                                        <th style={{ width: '8%', padding: '10px 6px', textAlign: 'left', whiteSpace: 'normal', lineHeight: 1.3, fontSize: '10.5px', letterSpacing: '0.03em' }}>{L.coursesColLevel}</th>
                                        <th style={{ width: '10.5%', padding: '10px 6px', textAlign: 'left', whiteSpace: 'normal', lineHeight: 1.3, fontSize: '10.5px', letterSpacing: '0.03em' }}>Branch</th>
                                        <th style={{ width: '8%', padding: '10px 6px', textAlign: 'left', whiteSpace: 'normal', lineHeight: 1.3, fontSize: '10.5px', letterSpacing: '0.03em' }}>{L.coursesColFee}</th>
                                        <th style={{ width: '6%', padding: '10px 6px', textAlign: 'center', whiteSpace: 'normal', lineHeight: 1.3, fontSize: '10.5px', letterSpacing: '0.03em' }}>Billing</th>
                                        <th style={{ width: '6%', padding: '10px 6px', textAlign: 'center', whiteSpace: 'normal', lineHeight: 1.3, fontSize: '10.5px', letterSpacing: '0.03em' }}>Duration</th>
                                        <th style={{ width: '12%', padding: '10px 6px', textAlign: 'center', whiteSpace: 'normal', lineHeight: 1.3, fontSize: '10.5px', letterSpacing: '0.03em' }}>{L.coursesColBatches}</th>
                                        <th style={{ width: '6%', padding: '10px 6px', textAlign: 'center', whiteSpace: 'normal', lineHeight: 1.3, fontSize: '10.5px', letterSpacing: '0.03em' }}>Status</th>
                                        <th style={{ width: '7%', padding: '10px 10px 10px 6px', textAlign: 'center', whiteSpace: 'normal', lineHeight: 1.3, fontSize: '10.5px', letterSpacing: '0.03em' }}>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredCourses.length === 0 ? (
                                        <tr>
                                            <td colSpan={11} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--cs-text-muted)' }}>
                                                <div style={{ fontSize: '13.5px', marginBottom: '12px', color: 'var(--cs-text-secondary)', fontWeight: 500 }}>
                                                    {courses.length === 0
                                                        ? L.coursesEmptyState
                                                        : branchFilter !== 'all'
                                                            ? `No ${L.coursesLower} found for ${branches.find(b => b.branchId === branchFilter)?.name || 'the selected branch'}.`
                                                            : `No ${L.coursesLower} match your search or filter.`}
                                                </div>
                                                {canManage && (
                                                    <button
                                                        type="button"
                                                        className="btn-primary"
                                                        onClick={openCreateCourse}
                                                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                                    >
                                                        <Plus size={14} /> {courses.length === 0 ? L.coursesCreateFirstButton : L.coursesCreateButton}
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ) : (
                                        paginatedCourses.map(c => (
                                            <tr key={c.courseId} data-focus-id={c.courseId}>
                                                <td style={{ padding: '10px 8px 10px 12px' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                                                        <div style={{ width: 28, height: 28, borderRadius: '7px', background: 'rgba(108,99,255,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                            <BookOpen size={14} color="#6C63FF" />
                                                        </div>
                                                        <div style={{ minWidth: 0, flex: 1 }}>
                                                            <div style={{ fontWeight: 700, fontSize: '13px', color: 'var(--cs-text-primary)', lineHeight: 1.35, overflowWrap: 'anywhere' }}>{c.title}</div>
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap', marginTop: '1px' }}>
                                                                {c.startDate && (
                                                                    <span style={{ fontSize: '10.5px', color: 'var(--cs-primary)', display: 'inline-flex', alignItems: 'center', gap: '2px', whiteSpace: 'nowrap' }}>
                                                                        <Calendar size={10} /> Starts: {new Date(c.startDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                                                                    </span>
                                                                )}
                                                                {!isSports && c.subjects.slice(0, 2).map(s => (
                                                                    <span key={s.subjectId} style={{ fontSize: '10px', background: 'var(--cs-surface-2)', padding: '1px 5px', borderRadius: '4px', color: 'var(--cs-text-muted)', whiteSpace: 'nowrap' }}>{s.name}</span>
                                                                ))}
                                                                {!isSports && c.subjects.length > 2 && <span style={{ fontSize: '10px', color: 'var(--cs-text-muted)' }}>+{c.subjects.length - 2}</span>}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td style={{ padding: '10px 6px' }}>
                                                    <code style={{ whiteSpace: 'normal', overflowWrap: 'anywhere', fontSize: '11px', color: 'var(--cs-text-muted)', background: 'var(--cs-surface-2)', padding: '2px 5px', borderRadius: '4px' }}>{c.code}</code>
                                                </td>
                                                <td style={{ padding: '10px 6px' }}>
                                                    {/* One tag per sport; names wrap instead of being cut off */}
                                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                                                        {(isSports ? parseSportsList(c.category) : [c.category]).map(name => (
                                                            <span key={name} className="badge badge-secondary" style={wrapBadge}>
                                                                <Tag size={10} style={{ flexShrink: 0 }} />{name}
                                                            </span>
                                                        ))}
                                                    </div>
                                                </td>
                                                <td style={{ padding: '10px 6px', overflowWrap: 'anywhere', fontSize: '12.5px', color: 'var(--cs-text-secondary)' }}>
                                                    {c.level || '—'}
                                                </td>
                                                <td style={{ padding: '10px 6px' }}>
                                                    <span className="badge badge-secondary" style={wrapBadge}>
                                                        <Building2 size={10} style={{ flexShrink: 0 }} /> {c.branchName || 'All Branches'}
                                                    </span>
                                                </td>
                                                <td style={{ padding: '10px 6px', textAlign: 'left', whiteSpace: 'nowrap', fontSize: '12.5px', fontWeight: 700, color: 'var(--cs-text-primary)' }}>
                                                    {formatMoney(c.tuitionAmount, currency)}
                                                </td>
                                                <td style={{ padding: '10px 6px', textAlign: 'center', whiteSpace: 'nowrap', fontSize: '12.5px', color: 'var(--cs-text-secondary)', textTransform: 'capitalize' }}>
                                                    {c.billingPeriod}
                                                </td>
                                                <td style={{ padding: '10px 6px', textAlign: 'center', whiteSpace: 'nowrap', fontSize: '12.5px', color: 'var(--cs-text-muted)' }}>
                                                    {c.durationMonths ? `${c.durationMonths} mo` : '—'}
                                                </td>
                                                <td style={{ padding: '10px 5px', textAlign: 'center', overflow: 'hidden' }}>
                                                    <button
                                                        type="button"
                                                        onClick={() => setViewingBatchesCourse(c)}
                                                        style={{
                                                            background: 'none',
                                                            border: 'none',
                                                            color: 'var(--cs-primary)',
                                                            fontSize: '11.5px',
                                                            fontWeight: 600,
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            gap: '3px',
                                                            padding: 0,
                                                            maxWidth: '100%',
                                                        }}
                                                        title={`Click to view ${L.batchesLower} for this ${L.courseLower}`}
                                                    >
                                                        <Calendar size={11} style={{ flexShrink: 0 }} /> {c.batchCount} {c.batchCount === 1 ? L.batchLower : L.batchesLower}
                                                    </button>
                                                </td>
                                                <td style={{ padding: '10px 6px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                                    <span className={`badge ${c.isActive ? 'badge-success' : 'badge-secondary'}`} style={{ fontSize: '11px' }}>
                                                        {c.isActive ? 'active' : 'draft'}
                                                    </span>
                                                </td>
                                                <td style={{ padding: '10px 10px 10px 6px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                                    {canManage && (
                                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                                            <button
                                                                type="button"
                                                                onClick={() => startEdit(c)}
                                                                style={{
                                                                    width: '26px',
                                                                    height: '26px',
                                                                    padding: 0,
                                                                    borderRadius: '6px',
                                                                    cursor: 'pointer',
                                                                    color: '#6C63FF',
                                                                    background: 'rgba(108, 99, 255, 0.08)',
                                                                    border: '1px solid rgba(108, 99, 255, 0.25)',
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'center',
                                                                    transition: 'all 0.15s ease'
                                                                }}
                                                                onMouseEnter={e => (e.currentTarget.style.background = 'rgba(108, 99, 255, 0.2)')}
                                                                onMouseLeave={e => (e.currentTarget.style.background = 'rgba(108, 99, 255, 0.08)')}
                                                                title={`Edit ${c.title}`}
                                                                aria-label={`Edit ${c.title}`}
                                                            >
                                                                <Pencil size={12} />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => openDeleteConfirm(c)}
                                                                style={{
                                                                    width: '26px',
                                                                    height: '26px',
                                                                    padding: 0,
                                                                    borderRadius: '6px',
                                                                    cursor: 'pointer',
                                                                    color: '#EF4444',
                                                                    background: 'rgba(239, 68, 68, 0.08)',
                                                                    border: '1px solid rgba(239, 68, 68, 0.25)',
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'center',
                                                                    transition: 'all 0.15s ease'
                                                                }}
                                                                onMouseEnter={e => (e.currentTarget.style.background = 'rgba(239, 68, 68, 0.2)')}
                                                                onMouseLeave={e => (e.currentTarget.style.background = 'rgba(239, 68, 68, 0.08)')}
                                                                title={`Delete ${c.title}`}
                                                                aria-label={`Delete ${c.title}`}
                                                            >
                                                                <Trash2 size={12} />
                                                            </button>
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination Bar */}
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '10px 18px',
                            borderTop: '1px solid var(--cs-border-subtle)',
                            background: 'var(--cs-surface)',
                            flexWrap: 'wrap',
                            gap: '10px'
                        }}>
                            <span style={{ fontSize: '12px', color: 'var(--cs-text-secondary)', fontWeight: 500 }}>
                                Showing {filteredCourses.length === 0 ? 0 : offset + 1}–{Math.min(offset + PAGE_SIZE, filteredCourses.length)} of {filteredCourses.length} {L.coursesLower}
                            </span>
                            {totalPages > 1 && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <button
                                        type="button"
                                        className="btn-ghost"
                                        style={{
                                            padding: '5px 10px',
                                            fontSize: '12px',
                                            fontWeight: 600,
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            border: '1px solid var(--cs-border)',
                                            borderRadius: '8px',
                                            cursor: offset === 0 ? 'not-allowed' : 'pointer',
                                            opacity: offset === 0 ? 0.4 : 1,
                                            background: 'var(--cs-surface-2)',
                                            color: 'var(--cs-text-primary)',
                                            transition: 'all 0.15s ease'
                                        }}
                                        disabled={offset === 0}
                                        onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                                    >
                                        <ChevronLeft size={14} /> Previous
                                    </button>

                                    <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                                        {getVisiblePages(currentPage, totalPages).map((p, idx) => {
                                            if (p === '...') {
                                                return <span key={`ellipsis-${idx}`} style={{ padding: '0 4px', color: 'var(--cs-text-muted)', fontSize: '12px' }}>...</span>;
                                            }
                                            const pageNum = Number(p);
                                            const isCurrent = pageNum === currentPage;
                                            return (
                                                <button
                                                    key={pageNum}
                                                    type="button"
                                                    onClick={() => setOffset((pageNum - 1) * PAGE_SIZE)}
                                                    style={{
                                                        minWidth: '30px',
                                                        height: '30px',
                                                        padding: '0 6px',
                                                        fontSize: '12px',
                                                        fontWeight: isCurrent ? 700 : 500,
                                                        borderRadius: '6px',
                                                        border: isCurrent ? '1px solid var(--cs-primary)' : '1px solid var(--cs-border)',
                                                        background: isCurrent ? 'var(--cs-primary)' : 'var(--cs-surface-2)',
                                                        color: isCurrent ? '#ffffff' : 'var(--cs-text-primary)',
                                                        cursor: 'pointer',
                                                        transition: 'all 0.15s ease',
                                                        boxShadow: isCurrent ? '0 2px 6px rgba(108, 99, 255, 0.25)' : 'none'
                                                    }}
                                                >
                                                    {pageNum}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    <button
                                        type="button"
                                        className="btn-ghost"
                                        style={{
                                            padding: '5px 10px',
                                            fontSize: '12px',
                                            fontWeight: 600,
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            border: '1px solid var(--cs-border)',
                                            borderRadius: '8px',
                                            cursor: offset + PAGE_SIZE >= filteredCourses.length ? 'not-allowed' : 'pointer',
                                            opacity: offset + PAGE_SIZE >= filteredCourses.length ? 0.4 : 1,
                                            background: 'var(--cs-surface-2)',
                                            color: 'var(--cs-text-primary)',
                                            transition: 'all 0.15s ease'
                                        }}
                                        disabled={offset + PAGE_SIZE >= filteredCourses.length}
                                        onClick={() => setOffset(offset + PAGE_SIZE)}
                                    >
                                        Next <ChevronRight size={14} />
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                ) : (
                    <>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '14px', width: '100%' }}>
                            {filteredCourses.length === 0 ? (
                                <div className="cs-card" style={{ padding: '40px 20px', textAlign: 'center', width: '100%', gridColumn: '1 / -1' }}>
                                    <div style={{ fontSize: '13.5px', marginBottom: '12px', color: 'var(--cs-text-secondary)', fontWeight: 500 }}>
                                        {courses.length === 0
                                            ? L.coursesEmptyState
                                            : branchFilter !== 'all'
                                                ? `No ${L.coursesLower} found for ${branches.find(b => b.branchId === branchFilter)?.name || 'the selected branch'}.`
                                                : `No ${L.coursesLower} match your search or filter.`}
                                    </div>
                                    {canManage && (
                                        <button
                                            type="button"
                                            className="btn-primary"
                                            onClick={openCreateCourse}
                                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                        >
                                            <Plus size={14} /> {courses.length === 0 ? L.coursesCreateFirstButton : L.coursesCreateButton}
                                        </button>
                                    )}
                                </div>
                            ) : (
                                paginatedCourses.map(c => (
                                    <div key={c.courseId} data-focus-id={c.courseId} className="cs-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                                            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', minWidth: 0 }}>
                                                <div style={{ width: 36, height: 36, borderRadius: '10px', background: 'rgba(108,99,255,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                    <BookOpen size={18} color="#6C63FF" />
                                                </div>
                                                <div style={{ minWidth: 0 }}>
                                                    <div style={{ fontWeight: 700, fontSize: '14px', color: 'var(--cs-text-primary)' }}>{c.title}</div>
                                                    <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}>{c.code} • {formatMoney(c.tuitionAmount, currency)} / {c.billingPeriod}</div>
                                                </div>
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                                                <span className={`badge ${c.isActive ? 'badge-success' : 'badge-secondary'}`}>{c.isActive ? 'active' : 'draft'}</span>
                                                {canManage && (
                                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                        <button
                                                            type="button"
                                                            onClick={() => startEdit(c)}
                                                            style={{
                                                                width: '28px',
                                                                height: '28px',
                                                                padding: 0,
                                                                borderRadius: '7px',
                                                                cursor: 'pointer',
                                                                color: '#6C63FF',
                                                                background: 'rgba(108, 99, 255, 0.08)',
                                                                border: '1px solid rgba(108, 99, 255, 0.25)',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                transition: 'all 0.15s ease'
                                                            }}
                                                            onMouseEnter={e => (e.currentTarget.style.background = 'rgba(108, 99, 255, 0.2)')}
                                                            onMouseLeave={e => (e.currentTarget.style.background = 'rgba(108, 99, 255, 0.08)')}
                                                            title={`Edit ${c.title}`}
                                                            aria-label={`Edit ${c.title}`}
                                                        >
                                                            <Pencil size={13} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => openDeleteConfirm(c)}
                                                            style={{
                                                                width: '28px',
                                                                height: '28px',
                                                                padding: 0,
                                                                borderRadius: '7px',
                                                                cursor: 'pointer',
                                                                color: '#EF4444',
                                                                background: 'rgba(239, 68, 68, 0.08)',
                                                                border: '1px solid rgba(239, 68, 68, 0.25)',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                transition: 'all 0.15s ease'
                                                            }}
                                                            onMouseEnter={e => (e.currentTarget.style.background = 'rgba(239, 68, 68, 0.2)')}
                                                            onMouseLeave={e => (e.currentTarget.style.background = 'rgba(239, 68, 68, 0.08)')}
                                                            title={`Delete ${c.title}`}
                                                            aria-label={`Delete ${c.title}`}
                                                        >
                                                            <Trash2 size={13} />
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                            <span className="badge badge-secondary"><Tag size={10} /> {c.category}</span>
                                            <span className="badge badge-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                <Building2 size={10} /> {c.branchName || 'All Branches'}
                                            </span>
                                            {c.startDate && (
                                                <span className="badge badge-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                    <Calendar size={10} /> Starts {new Date(c.startDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                                                </span>
                                            )}
                                            {c.level && <span className="badge badge-info"><Users size={10} /> {c.level}</span>}
                                            {c.durationMonths && <span className="badge badge-secondary"><Clock size={10} /> {c.durationMonths} months</span>}
                                        </div>
                                        <div>
                                            <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--cs-text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>Subjects</div>
                                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                                {c.subjects.length === 0 && <span style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}>No subjects yet</span>}
                                                {c.subjects.map(s => (
                                                    <span key={s.subjectId} className="badge badge-primary">
                                                        {s.name}{Number(s.feeAmount) > 0 ? ` · ${formatMoney(Number(s.feeAmount), currency)}` : ''}
                                                    </span>
                                                ))}
                                                {canManage && (
                                                    <button className="badge badge-secondary" style={{ border: '1px dashed var(--cs-border)', cursor: 'pointer' }} onClick={() => addSubjectToCourse(c)}>
                                                        <Plus size={10} /> Subject
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', color: 'var(--cs-text-secondary)', borderTop: '1px solid var(--cs-border)', paddingTop: '10px', marginTop: 'auto' }}>
                                            <button
                                                type="button"
                                                onClick={() => setViewingBatchesCourse(c)}
                                                style={{
                                                    background: 'none',
                                                    border: 'none',
                                                    padding: 0,
                                                    cursor: 'pointer',
                                                    fontSize: '12px',
                                                    color: c.batchCount > 0 ? 'var(--cs-primary)' : 'var(--cs-text-secondary)',
                                                    fontWeight: c.batchCount > 0 ? 600 : 400,
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '4px'
                                                }}
                                                title={`Click to view ${L.batchesLower} for this ${L.courseLower}`}
                                            >
                                                {c.batchCount} {c.batchCount === 1 ? L.batchLower : L.batchesLower} • {c.studentCount} {L.studentsLower}
                                            </button>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                <Link
                                                    href={`/dashboard/batches?courseId=${c.courseId}&courseTitle=${encodeURIComponent(c.title)}${c.branchId ? `&branchId=${c.branchId}` : ''}`}
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: '4px',
                                                        color: c.batchCount > 0 ? 'var(--cs-primary)' : 'var(--cs-text-muted)',
                                                        fontWeight: 600,
                                                        textDecoration: 'none'
                                                    }}
                                                    title={`View ${c.title} ${L.batchesLower} in ${L.navBatches}`}
                                                >
                                                    <Calendar size={12} /> {L.batches}
                                                </Link>
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        {/* Grid Pagination Bar */}
                        {filteredCourses.length > 0 && (
                            <div className="cs-card" style={{
                                width: '100%',
                                overflow: 'hidden',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '10px 18px',
                                background: 'var(--cs-surface)',
                                flexWrap: 'wrap',
                                gap: '10px'
                            }}>
                                <span style={{ fontSize: '12px', color: 'var(--cs-text-secondary)', fontWeight: 500 }}>
                                    Showing {offset + 1}–{Math.min(offset + PAGE_SIZE, filteredCourses.length)} of {filteredCourses.length} {L.coursesLower}
                                </span>
                                {totalPages > 1 && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <button
                                            type="button"
                                            className="btn-ghost"
                                            style={{
                                                padding: '5px 10px',
                                                fontSize: '12px',
                                                fontWeight: 600,
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                border: '1px solid var(--cs-border)',
                                                borderRadius: '8px',
                                                cursor: offset === 0 ? 'not-allowed' : 'pointer',
                                                opacity: offset === 0 ? 0.4 : 1,
                                                background: 'var(--cs-surface-2)',
                                                color: 'var(--cs-text-primary)',
                                                transition: 'all 0.15s ease'
                                            }}
                                            disabled={offset === 0}
                                            onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                                        >
                                            <ChevronLeft size={14} /> Previous
                                        </button>

                                        <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                                            {getVisiblePages(currentPage, totalPages).map((p, idx) => {
                                                if (p === '...') {
                                                    return <span key={`ellipsis-${idx}`} style={{ padding: '0 4px', color: 'var(--cs-text-muted)', fontSize: '12px' }}>...</span>;
                                                }
                                                const pageNum = Number(p);
                                                const isCurrent = pageNum === currentPage;
                                                return (
                                                    <button
                                                        key={pageNum}
                                                        type="button"
                                                        onClick={() => setOffset((pageNum - 1) * PAGE_SIZE)}
                                                        style={{
                                                            minWidth: '30px',
                                                            height: '30px',
                                                            padding: '0 6px',
                                                            fontSize: '12px',
                                                            fontWeight: isCurrent ? 700 : 500,
                                                            borderRadius: '6px',
                                                            border: isCurrent ? '1px solid var(--cs-primary)' : '1px solid var(--cs-border)',
                                                            background: isCurrent ? 'var(--cs-primary)' : 'var(--cs-surface-2)',
                                                            color: isCurrent ? '#ffffff' : 'var(--cs-text-primary)',
                                                            cursor: 'pointer',
                                                            transition: 'all 0.15s ease',
                                                            boxShadow: isCurrent ? '0 2px 6px rgba(108, 99, 255, 0.25)' : 'none'
                                                        }}
                                                    >
                                                        {pageNum}
                                                    </button>
                                                );
                                            })}
                                        </div>

                                        <button
                                            type="button"
                                            className="btn-ghost"
                                            style={{
                                                padding: '5px 10px',
                                                fontSize: '12px',
                                                fontWeight: 600,
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                border: '1px solid var(--cs-border)',
                                                borderRadius: '8px',
                                                cursor: offset + PAGE_SIZE >= filteredCourses.length ? 'not-allowed' : 'pointer',
                                                opacity: offset + PAGE_SIZE >= filteredCourses.length ? 0.4 : 1,
                                                background: 'var(--cs-surface-2)',
                                                color: 'var(--cs-text-primary)',
                                                transition: 'all 0.15s ease'
                                            }}
                                            disabled={offset + PAGE_SIZE >= filteredCourses.length}
                                            onClick={() => setOffset(offset + PAGE_SIZE)}
                                        >
                                            Next <ChevronRight size={14} />
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* Quick-view Batches Modal */}
            {viewingBatchesCourse && (
                <Modal title={`${L.batches}: ${viewingBatchesCourse.title}`} onClose={() => setViewingBatchesCourse(null)}>
                    {(() => {
                        const courseBatches = allBatches?.filter(b => (
                            (b.courseId && b.courseId === viewingBatchesCourse.courseId) ||
                            b.courseTitle.toLowerCase() === viewingBatchesCourse.title.toLowerCase()
                        )) || [];
                        return (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                                <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)' }}>
                                    {courseBatches.length} {courseBatches.length === 1 ? L.batchLower : L.batchesLower} scheduled for this {L.courseLower}.
                                </div>
                                {courseBatches.length === 0 ? (
                                    <div className="cs-card" style={{ padding: '24px', textAlign: 'center', color: 'var(--cs-text-muted)' }}>
                                        No active {L.batchesLower} found for this {L.courseLower}.
                                    </div>
                                ) : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                        {courseBatches.map(b => {
                                            const fillPct = b.capacity > 0 ? Math.round((b.enrolledCount / b.capacity) * 100) : 0;
                                            const fillColor = fillPct >= 90 ? '#EF4444' : fillPct >= 75 ? '#F59E0B' : '#10B981';
                                            return (
                                                <div key={b.batchId} style={{
                                                    padding: '12px 14px', borderRadius: '10px',
                                                    border: '1px solid var(--cs-border)', background: 'var(--cs-surface-2)',
                                                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap'
                                                }}>
                                                    <div>
                                                        <div style={{ fontWeight: 700, fontSize: '13px', color: 'var(--cs-text-primary)' }}>{b.name}</div>
                                                        <div style={{ fontSize: '12px', color: 'var(--cs-text-secondary)', marginTop: '2px' }}>
                                                            {b.instructorName ? `Instructor: ${b.instructorName}` : 'No instructor assigned'} • {b.room ?? b.branchName}
                                                        </div>
                                                        {b.schedules.length > 0 && (
                                                            <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '2px' }}>
                                                                {b.schedules[0].startTime} – {b.schedules[0].endTime} ({b.schedules.map(s => s.day).join(', ')})
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                                        <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--cs-text-primary)' }}>
                                                            {b.enrolledCount} / {b.capacity} enrolled <span style={{ color: fillColor }}>({fillPct}%)</span>
                                                        </div>
                                                        <span className={`badge ${b.status === 'active' ? 'badge-success' : 'badge-secondary'}`} style={{ marginTop: '4px' }}>
                                                            {b.status}
                                                        </span>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--cs-border)' }}>
                                    <button type="button" className="btn-secondary" onClick={() => setViewingBatchesCourse(null)}>Close</button>
                                    <Link
                                        href={`/dashboard/batches?courseId=${viewingBatchesCourse.courseId}&courseTitle=${encodeURIComponent(viewingBatchesCourse.title)}${viewingBatchesCourse.branchId ? `&branchId=${viewingBatchesCourse.branchId}` : ''}`}
                                        className="btn-primary"
                                        style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                        onClick={() => setViewingBatchesCourse(null)}
                                    >
                                        Open in {L.navBatches} →
                                    </Link>
                                </div>
                            </div>
                        );
                    })()}
                </Modal>
            )}

            {/* Create Course Modal */}
            {creating && (
                <Modal title={form.isActive ? L.coursesCreateButton : `${L.coursesCreateButton} (Draft)`} onClose={() => setCreating(false)} maxWidth="660px">
                    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {isSports ? (
                            <>
                                {/* 1. Branch */}
                                <div>
                                    <label className="cs-label">Branch</label>
                                    {branchScoped ? (
                                        <input
                                            className="cs-input"
                                            disabled
                                            value={`${branches.find(b => b.branchId === userBranchId)?.name || 'Your'} Branch`}
                                            style={{ background: 'var(--cs-surface-2)', cursor: 'not-allowed' }}
                                        />
                                    ) : (
                                        <select
                                            className="cs-input"
                                            value={form.branchId || 'all'}
                                            onChange={e => setForm({ ...form, branchId: e.target.value === 'all' ? '' : e.target.value })}
                                        >
                                            <option value="all">— All Branches —</option>
                                            {branches.map(b => (
                                                <option key={b.branchId} value={b.branchId}>
                                                    {b.name}
                                                </option>
                                            ))}
                                        </select>
                                    )}
                                    <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '3px' }}>
                                        {branchScoped ? `${L.course} will be created for your assigned branch` : `Select the branch offering this ${L.courseLower}, or leave as All Branches`}
                                    </div>
                                </div>

                                {/* 2. Program Title & Code */}
                                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px', alignItems: 'start' }}>
                                    <div>
                                        <label className="cs-label">{L.course} Title</label>
                                        <input className="cs-input" required minLength={2} maxLength={TITLE_MAX} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
                                    </div>
                                    <div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <label className="cs-label">Code *</label>
                                            <span style={{ fontSize: '11px', color: form.code.length >= 28 ? 'var(--cs-warning)' : 'var(--cs-text-muted)' }}>
                                                {form.code.length}/30
                                            </span>
                                        </div>
                                        <input
                                            className="cs-input"
                                            required
                                            maxLength={30}
                                            placeholder={`e.g. ${L.subject.slice(0, 3).toUpperCase()}-01 or 101`}
                                            value={form.code}
                                            onChange={e => {
                                                const clean = e.target.value.toUpperCase().replace(/[^A-Z0-9_\-\.\/]/g, '').slice(0, 30);
                                                setForm({ ...form, code: clean });
                                            }}
                                        />

                                    </div>
                                </div>

                                {/* 3. Sports (one or multiple), Skill Level & Age Group */}
                                <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr', gap: '10px', alignItems: 'start' }}>
                                    <div>
                                        <label className="cs-label" htmlFor="course-categories">{L.coursesColCategory}</label>
                                        <CategorySelect id="course-categories" value={form.category} options={categories} multi showChips={false} onChange={category => setForm(f => syncSportsCategory(f, category))} />
                                    </div>
                                    <div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <label className="cs-label">{L.level}</label>
                                            <span style={{ fontSize: '11px', color: form.level.length >= 45 ? 'var(--cs-warning)' : 'var(--cs-text-muted)' }}>
                                                {form.level.length}/50
                                            </span>
                                        </div>
                                        <input
                                            className="cs-input"
                                            maxLength={50}
                                            list={L.levelOptions ? 'category-level-options' : undefined}
                                            placeholder={L.levelOptions ? `e.g. ${L.levelOptions.slice(0, 2).join(', ')}` : 'e.g. Beginner'}
                                            value={form.level}
                                            onChange={e => {
                                                const clean = e.target.value.slice(0, 50);
                                                setForm({ ...form, level: clean });
                                            }}
                                        />
                                        {L.levelOptions && (
                                            <datalist id="category-level-options">
                                                {L.levelOptions.map(opt => <option key={opt} value={opt} />)}
                                            </datalist>
                                        )}

                                    </div>
                                    <AgeGroupField
                                        label={L.standard}
                                        options={L.standardOptions || []}
                                        value={form.ageGroup}
                                        onChange={ageGroup => setForm(f => ({ ...f, ageGroup }))}
                                    />
                                </div>

                                {/* 4. Sport Fee Allocation (when 1 or more sports added) */}
                                {parseSportsList(form.category).length >= 1 && (
                                    <SportsFeeAllocator
                                        sports={parseSportsList(form.category)}
                                        subjects={form.subjects}
                                        currency={currency}
                                        onFeeChange={(sportName, feeAmount) => setForm(f => updateSportFee(f, sportName, feeAmount))}
                                        onRemove={sportName => setForm(f => syncSportsCategory(f, parseSportsList(f.category).filter(s => s !== sportName).join(', ')))}
                                    />
                                )}

                                {/* 5. Fee (total of all sports), Billing & Duration */}
                                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.3fr 135px', gap: '10px', alignItems: 'start' }}>
                                    <div>
                                        <label className="cs-label">Fee ({currency})</label>
                                        <input
                                            className="cs-input"
                                            type="number"
                                            min="0"
                                            max="99999999.99"
                                            step="0.01"
                                            required
                                            readOnly={parseSportsList(form.category).length >= 1}
                                            style={parseSportsList(form.category).length >= 1 ? { background: 'var(--cs-surface-2)', cursor: 'default' } : undefined}
                                            value={form.tuitionAmount}
                                            onChange={e => setForm({ ...form, tuitionAmount: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <label className="cs-label">Billing</label>
                                        <select className="cs-input" value={form.billingPeriod} onChange={e => setForm({ ...form, billingPeriod: e.target.value })}>
                                            <option value="monthly">Monthly</option>
                                            <option value="term">Per term</option>
                                            <option value="annual">Annual</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="cs-label">Duration (Months)</label>
                                        <input className="cs-input" type="number" min="1" max="120" step="1" value={form.durationMonths} onChange={e => setForm({ ...form, durationMonths: e.target.value })} />
                                    </div>
                                </div>

                                {/* 6. Start Date & Status */}
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', alignItems: 'start' }}>
                                    <div>
                                        <label className="cs-label">Start Date</label>
                                        <input
                                            type="date"
                                            className="cs-input"
                                            value={form.startDate}
                                            onChange={e => setForm({ ...form, startDate: e.target.value })}
                                        />
                                        <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '3px' }}>
                                            Select the date when this {L.courseLower} starts
                                        </div>
                                    </div>
                                    <div>
                                        <label className="cs-label">Status</label>
                                        <div style={{ display: 'flex', gap: '18px', alignItems: 'center', height: '42px', padding: '0 12px', border: '1px solid var(--cs-border)', borderRadius: '10px', background: 'var(--cs-surface)' }}>
                                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', cursor: 'pointer', fontWeight: form.isActive ? 600 : 400 }}>
                                                <input
                                                    type="radio"
                                                    name="createCourseStatus"
                                                    checked={form.isActive === true}
                                                    onChange={() => setForm({ ...form, isActive: true })}
                                                />
                                                Active
                                            </label>
                                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', cursor: 'pointer', fontWeight: !form.isActive ? 600 : 400 }}>
                                                <input
                                                    type="radio"
                                                    name="createCourseStatus"
                                                    checked={form.isActive === false}
                                                    onChange={() => setForm({ ...form, isActive: false })}
                                                />
                                                Draft
                                            </label>
                                        </div>
                                    </div>
                                </div>
                            </>
                        ) : (
                            <>
                                {/* 1. Branch */}
                                <div>
                                    <label className="cs-label">Branch</label>
                                    {branchScoped ? (
                                        <input
                                            className="cs-input"
                                            disabled
                                            value={`${branches.find(b => b.branchId === userBranchId)?.name || 'Your'} Branch`}
                                            style={{ background: 'var(--cs-surface-2)', cursor: 'not-allowed' }}
                                        />
                                    ) : (
                                        <select
                                            className="cs-input"
                                            value={form.branchId || 'all'}
                                            onChange={e => setForm({ ...form, branchId: e.target.value === 'all' ? '' : e.target.value })}
                                        >
                                            <option value="all">— All Branches —</option>
                                            {branches.map(b => (
                                                <option key={b.branchId} value={b.branchId}>
                                                    {b.name}
                                                </option>
                                            ))}
                                        </select>
                                    )}
                                    <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '3px' }}>
                                        {branchScoped ? `${L.course} will be created for your assigned branch` : `Select the branch offering this ${L.courseLower}, or leave as All Branches`}
                                    </div>
                                </div>

                                {/* 2. Course Title & Code */}
                                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px', alignItems: 'start' }}>
                                    <div>
                                        <label className="cs-label">{L.course} Title</label>
                                        <input className="cs-input" required minLength={2} maxLength={TITLE_MAX} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
                                    </div>
                                    <div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <label className="cs-label">Code *</label>
                                            <span style={{ fontSize: '11px', color: form.code.length >= 28 ? 'var(--cs-warning)' : 'var(--cs-text-muted)' }}>
                                                {form.code.length}/30
                                            </span>
                                        </div>
                                        <input
                                            className="cs-input"
                                            required
                                            maxLength={30}
                                            placeholder={L.course === 'Course' ? 'e.g. SCI-10 or 101' : `e.g. ${L.subject.slice(0, 3).toUpperCase()}-01 or 101`}
                                            value={form.code}
                                            onChange={e => {
                                                const clean = e.target.value.toUpperCase().replace(/[^A-Z0-9_\-\.\/]/g, '').slice(0, 30);
                                                setForm({ ...form, code: clean });
                                            }}
                                        />
                                    </div>
                                </div>

                                {/* 3. Category & Level */}
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', alignItems: 'start' }}>
                                    <div>
                                        <label className="cs-label" htmlFor="course-categories">{L.coursesColCategory}</label>
                                        <CategorySelect id="course-categories" value={form.category} options={categories} multi={false} onChange={category => setForm(f => syncSportsCategory(f, category))} />
                                    </div>
                                    <div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <label className="cs-label">{L.level}</label>
                                            <span style={{ fontSize: '11px', color: form.level.length >= 45 ? 'var(--cs-warning)' : 'var(--cs-text-muted)' }}>
                                                {form.level.length}/50
                                            </span>
                                        </div>
                                        <input
                                            className="cs-input"
                                            maxLength={50}
                                            list={L.levelOptions ? 'category-level-options' : undefined}
                                            placeholder={L.levelOptions ? `e.g. ${L.levelOptions.slice(0, 2).join(', ')}` : 'e.g. Class 10, Beginner'}
                                            value={form.level}
                                            onChange={e => {
                                                const clean = e.target.value.slice(0, 50);
                                                setForm({ ...form, level: clean });
                                            }}
                                        />
                                        {L.levelOptions && (
                                            <datalist id="category-level-options">
                                                {L.levelOptions.map(opt => <option key={opt} value={opt} />)}
                                            </datalist>
                                        )}
                                    </div>
                                </div>

                                {/* 4. Subjects & Fee Allocation */}
                                <SubjectFeeAllocator
                                    subjects={form.subjects}
                                    currency={currency}
                                    input={subjectInput}
                                    onInputChange={setSubjectInput}
                                    onAdd={addSubject}
                                    onRemove={name => setForm(f => syncSubjectList(f, f.subjects.filter(x => x.name !== name)))}
                                    onFeeChange={(name, feeAmount) => setForm(f => syncSubjectList(
                                        f,
                                        f.subjects.map(x => x.name === name ? { ...x, feeAmount } : x)
                                    ))}
                                    suggestions={suggestions}
                                />

                                {/* 5. Fee, Billing & Duration */}
                                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.3fr 135px', gap: '10px', alignItems: 'start' }}>
                                    <div>
                                        <label className="cs-label">Fee ({currency})</label>
                                        <input
                                            className="cs-input"
                                            type="number"
                                            min="0"
                                            max="99999999.99"
                                            step="0.01"
                                            required
                                            readOnly={form.subjects.length >= 1}
                                            style={form.subjects.length >= 1 ? { background: 'var(--cs-surface-2)', cursor: 'default' } : undefined}
                                            value={form.tuitionAmount}
                                            onChange={e => setForm({ ...form, tuitionAmount: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <label className="cs-label">Billing</label>
                                        <select className="cs-input" value={form.billingPeriod} onChange={e => setForm({ ...form, billingPeriod: e.target.value })}>
                                            <option value="monthly">Monthly</option>
                                            <option value="term">Per term</option>
                                            <option value="annual">Annual</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="cs-label">Duration (Months)</label>
                                        <input className="cs-input" type="number" min="1" max="120" step="1" value={form.durationMonths} onChange={e => setForm({ ...form, durationMonths: e.target.value })} />
                                    </div>
                                </div>

                                {/* 6. Start Date & Status */}
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', alignItems: 'start' }}>
                                    <div>
                                        <label className="cs-label">Start Date</label>
                                        <input
                                            type="date"
                                            className="cs-input"
                                            value={form.startDate}
                                            onChange={e => setForm({ ...form, startDate: e.target.value })}
                                        />
                                        <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '3px' }}>
                                            Select the date when this {L.courseLower} starts
                                        </div>
                                    </div>
                                    <div>
                                        <label className="cs-label">Status</label>
                                        <div style={{ display: 'flex', gap: '18px', alignItems: 'center', height: '42px', padding: '0 12px', border: '1px solid var(--cs-border)', borderRadius: '10px', background: 'var(--cs-surface)' }}>
                                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', cursor: 'pointer', fontWeight: form.isActive ? 600 : 400 }}>
                                                <input
                                                    type="radio"
                                                    name="createCourseStatus"
                                                    checked={form.isActive === true}
                                                    onChange={() => setForm({ ...form, isActive: true })}
                                                />
                                                Active
                                            </label>
                                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', cursor: 'pointer', fontWeight: !form.isActive ? 600 : 400 }}>
                                                <input
                                                    type="radio"
                                                    name="createCourseStatus"
                                                    checked={form.isActive === false}
                                                    onChange={() => setForm({ ...form, isActive: false })}
                                                />
                                                Draft
                                            </label>
                                        </div>
                                    </div>
                                </div>
                            </>
                        )}
                        {!isSports && (
                            <>
                                {/* Course Completion Settings */}
                                <div style={{
                                    border: '1px solid var(--cs-border, #e2e8f0)',
                                    borderRadius: '10px',
                                    padding: '14px',
                                    background: 'var(--cs-card-bg, #ffffff)',
                                    marginTop: '4px'
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                            <Award size={18} style={{ color: '#4f46e5' }} />
                                            <div>
                                                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--cs-text-primary, #0f172a)' }}>
                                                    {L.course} Completion Criteria
                                                </div>
                                                <div style={{ fontSize: '11px', color: 'var(--cs-text-muted, #64748b)' }}>
                                                    Configure automatic eligibility requirements for {L.studentsLower} to graduate
                                                </div>
                                            </div>
                                        </div>
                                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 500 }}>
                                            <input
                                                type="checkbox"
                                                checked={form.completionPolicy?.enabled ?? true}
                                                onChange={e => setForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, enabled: e.target.checked } }))}
                                                style={{ width: '16px', height: '16px', accentColor: '#4f46e5', cursor: 'pointer' }}
                                            />
                                            <span>Enable Policy</span>
                                        </label>
                                    </div>

                                    {(form.completionPolicy?.enabled ?? true) && (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '8px', borderTop: '1px solid #f1f5f9' }}>
                                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px' }}>
                                                <div style={{ padding: '8px 10px', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#f8fafc' }}>
                                                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                                                        <input
                                                            type="checkbox"
                                                            checked={form.completionPolicy?.checkAttendance ?? true}
                                                            onChange={e => setForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, checkAttendance: e.target.checked } }))}
                                                            style={{ accentColor: '#4f46e5' }}
                                                        />
                                                        Min Attendance
                                                    </label>
                                                    <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                        <input
                                                            type="number"
                                                            min="1"
                                                            max="100"
                                                            disabled={!(form.completionPolicy?.checkAttendance ?? true)}
                                                            value={form.completionPolicy?.minAttendancePct ?? 75}
                                                            onChange={e => setForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, minAttendancePct: Math.max(1, Math.min(100, Number(e.target.value))) } }))}
                                                            className="cs-input"
                                                            style={{ height: '30px', fontSize: '12px' }}
                                                        />
                                                        <span style={{ fontSize: '12px', color: '#64748b' }}>%</span>
                                                    </div>
                                                </div>

                                                <div style={{ padding: '8px 10px', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#f8fafc' }}>
                                                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                                                        <input
                                                            type="checkbox"
                                                            checked={form.completionPolicy?.checkAssessments ?? true}
                                                            onChange={e => setForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, checkAssessments: e.target.checked } }))}
                                                            style={{ accentColor: '#4f46e5' }}
                                                        />
                                                        {L.course === 'Course' ? 'Required Tests' : `Required ${L.exams}`}
                                                    </label>
                                                    <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            max="50"
                                                            disabled={!(form.completionPolicy?.checkAssessments ?? true)}
                                                            value={form.completionPolicy?.requiredAssessments ?? 1}
                                                            onChange={e => setForm(f => ({
                                                                ...f,
                                                                completionPolicy: {
                                                                    ...f.completionPolicy,
                                                                    requiredAssessments: e.target.value === '' ? 0 : Math.min(50, Math.max(0, Math.trunc(Number(e.target.value) || 0))),
                                                                },
                                                            }))}
                                                            className="cs-input"
                                                            style={{ height: '30px', fontSize: '12px', minWidth: '58px', flex: '1 1 58px', padding: '0 8px' }}
                                                        />
                                                        <span style={{ fontSize: '12px', color: '#64748b' }}>{L.course === 'Course' ? 'tests' : L.exams.toLowerCase()}</span>
                                                    </div>
                                                </div>

                                                <div style={{ padding: '8px 10px', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#f8fafc' }}>
                                                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                                                        <input
                                                            type="checkbox"
                                                            checked={form.completionPolicy?.checkMarks ?? true}
                                                            onChange={e => setForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, checkMarks: e.target.checked } }))}
                                                            style={{ accentColor: '#4f46e5' }}
                                                        />
                                                        Passing Marks
                                                    </label>
                                                    <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                        <input
                                                            type="number"
                                                            min="1"
                                                            max="100"
                                                            disabled={!(form.completionPolicy?.checkMarks ?? true)}
                                                            value={form.completionPolicy?.minPassingMarks ?? 40}
                                                            onChange={e => setForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, minPassingMarks: Math.max(1, Math.min(100, Number(e.target.value))) } }))}
                                                            className="cs-input"
                                                            style={{ height: '30px', fontSize: '12px' }}
                                                        />
                                                        <span style={{ fontSize: '12px', color: '#64748b' }}>%</span>
                                                    </div>
                                                </div>

                                                <div style={{ padding: '8px 10px', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#f8fafc' }}>
                                                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                                                        <input
                                                            type="checkbox"
                                                            checked={form.completionPolicy?.checkSessions ?? false}
                                                            onChange={e => setForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, checkSessions: e.target.checked } }))}
                                                            style={{ accentColor: '#4f46e5' }}
                                                        />
                                                        Min Sessions
                                                    </label>
                                                    <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            max="500"
                                                            disabled={!(form.completionPolicy?.checkSessions ?? false)}
                                                            value={form.completionPolicy?.requiredSessions ?? 0}
                                                            onChange={e => setForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, requiredSessions: Math.min(500, Math.max(0, Math.trunc(Number(e.target.value) || 0))) } }))}
                                                            className="cs-input"
                                                            style={{ height: '30px', fontSize: '12px' }}
                                                        />
                                                        <span style={{ fontSize: '12px', color: '#64748b' }}>{L.sessionsLower}</span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', marginTop: '2px', fontSize: '12px', color: '#334155' }}>
                                                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                                                    <input
                                                        type="checkbox"
                                                        checked={form.completionPolicy?.checkDuration ?? false}
                                                        onChange={e => setForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, checkDuration: e.target.checked } }))}
                                                        style={{ accentColor: '#4f46e5' }}
                                                    />
                                                    <span>Require {L.courseLower} duration ({form.durationMonths || '12'} mo) to elapse</span>
                                                </label>
                                                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                                                    <input
                                                        type="checkbox"
                                                        checked={form.completionPolicy?.requireApproval ?? true}
                                                        onChange={e => setForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, requireApproval: e.target.checked } }))}
                                                        style={{ accentColor: '#4f46e5' }}
                                                    />
                                                    <span>Require {L.teacherLower} / branch manager approval</span>
                                                </label>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </>
                        )}

                        {message && <div style={{ color: 'var(--cs-danger)', fontSize: '13px' }}>{message}</div>}
                        <button className="btn-primary" type="submit" disabled={savingCreate || (!isSports && form.subjects.length === 0)} style={{ alignSelf: 'flex-end' }}>
                            {savingCreate ? 'Saving…' : form.isActive ? L.coursesCreateButton : `Save Draft ${L.course}`}
                        </button>
                    </form>
                </Modal>
            )}

            {/* Edit Course Modal */}
            {editingCourse && (
                <Modal title={`Edit ${L.course}: ${editingCourse.title}`} onClose={() => setEditingCourse(null)} maxWidth="660px">
                    <form onSubmit={submitEdit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {isSports ? (
                            <>
                                {/* 1. Branch */}
                                <div>
                                    <label className="cs-label">Branch</label>
                                    {branchScoped ? (
                                        <input
                                            className="cs-input"
                                            disabled
                                            value={`${branches.find(b => b.branchId === userBranchId)?.name || 'Your'} Branch`}
                                            style={{ background: 'var(--cs-surface-2)', cursor: 'not-allowed' }}
                                        />
                                    ) : (
                                        <select
                                            className="cs-input"
                                            value={editForm.branchId || 'all'}
                                            onChange={e => setEditForm({ ...editForm, branchId: e.target.value === 'all' ? '' : e.target.value })}
                                        >
                                            <option value="all">— All Branches —</option>
                                            {branches.map(b => (
                                                <option key={b.branchId} value={b.branchId}>
                                                    {b.name}
                                                </option>
                                            ))}
                                        </select>
                                    )}
                                    <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '3px' }}>
                                        {branchScoped ? `${L.course} belongs to your assigned branch` : `Select the branch offering this ${L.courseLower}, or leave as All Branches`}
                                    </div>
                                </div>

                                {/* 2. Program Title & Code */}
                                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px', alignItems: 'start' }}>
                                    <div>
                                        <label className="cs-label">{L.course} Title</label>
                                        <input className="cs-input" required minLength={2} maxLength={TITLE_MAX} value={editForm.title} onChange={e => setEditForm({ ...editForm, title: e.target.value })} />
                                    </div>
                                    <div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <label className="cs-label">Code *</label>
                                            <span style={{ fontSize: '11px', color: editForm.code.length >= 28 ? 'var(--cs-warning)' : 'var(--cs-text-muted)' }}>
                                                {editForm.code.length}/30
                                            </span>
                                        </div>
                                        <input
                                            className="cs-input"
                                            required
                                            maxLength={30}
                                            placeholder={`e.g. ${L.subject.slice(0, 3).toUpperCase()}-01 or 101`}
                                            value={editForm.code}
                                            onChange={e => {
                                                const clean = e.target.value.toUpperCase().replace(/[^A-Z0-9_\-\.\/]/g, '').slice(0, 30);
                                                setEditForm({ ...editForm, code: clean });
                                            }}
                                        />
                                    </div>
                                </div>

                                {/* 3. Sports (one or multiple), Skill Level & Age Group */}
                                <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr', gap: '10px', alignItems: 'start' }}>
                                    <div>
                                        <label className="cs-label" htmlFor="edit-course-categories">{L.coursesColCategory}</label>
                                        <CategorySelect id="edit-course-categories" value={editForm.category} options={categories} multi showChips={false} onChange={category => setEditForm(f => syncSportsCategory(f, category))} />
                                    </div>
                                    <div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <label className="cs-label">{L.level}</label>
                                            <span style={{ fontSize: '11px', color: editForm.level.length >= 45 ? 'var(--cs-warning)' : 'var(--cs-text-muted)' }}>
                                                {editForm.level.length}/50
                                            </span>
                                        </div>
                                        <input
                                            className="cs-input"
                                            maxLength={50}
                                            list={L.levelOptions ? 'category-level-options' : undefined}
                                            placeholder={L.levelOptions ? `e.g. ${L.levelOptions.slice(0, 2).join(', ')}` : 'e.g. Beginner'}
                                            value={editForm.level}
                                            onChange={e => {
                                                const clean = e.target.value.slice(0, 50);
                                                setEditForm({ ...editForm, level: clean });
                                            }}
                                        />
                                    </div>
                                    <AgeGroupField
                                        label={L.standard}
                                        options={L.standardOptions || []}
                                        value={editForm.ageGroup}
                                        onChange={ageGroup => setEditForm(f => ({ ...f, ageGroup }))}
                                    />
                                </div>

                                {/* 4. Sport Fee Allocation (when 1 or more sports added) */}
                                {parseSportsList(editForm.category).length >= 1 && (
                                    <SportsFeeAllocator
                                        sports={parseSportsList(editForm.category)}
                                        subjects={editForm.subjects}
                                        currency={currency}
                                        onFeeChange={(sportName, feeAmount) => setEditForm(f => updateSportFee(f, sportName, feeAmount))}
                                        onRemove={sportName => setEditForm(f => syncSportsCategory(f, parseSportsList(f.category).filter(s => s !== sportName).join(', ')))}
                                    />
                                )}

                                {/* 5. Fee (total of all sports), Billing & Duration */}
                                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.3fr 135px', gap: '10px', alignItems: 'start' }}>
                                    <div>
                                        <label className="cs-label">Fee ({currency})</label>
                                        <input
                                            className="cs-input"
                                            type="number"
                                            min="0"
                                            max="99999999.99"
                                            step="0.01"
                                            required
                                            readOnly={parseSportsList(editForm.category).length >= 1}
                                            style={parseSportsList(editForm.category).length >= 1 ? { background: 'var(--cs-surface-2)', cursor: 'default' } : undefined}
                                            value={editForm.tuitionAmount}
                                            onChange={e => setEditForm({ ...editForm, tuitionAmount: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <label className="cs-label">Billing</label>
                                        <select className="cs-input" value={editForm.billingPeriod} onChange={e => setEditForm({ ...editForm, billingPeriod: e.target.value })}>
                                            <option value="monthly">Monthly</option>
                                            <option value="term">Per term</option>
                                            <option value="annual">Annual</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="cs-label">Duration (Months)</label>
                                        <input className="cs-input" type="number" min="1" max="120" step="1" value={editForm.durationMonths} onChange={e => setEditForm({ ...editForm, durationMonths: e.target.value })} />
                                    </div>
                                </div>

                                {/* 6. Start Date & Status */}
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', alignItems: 'start' }}>
                                    <div>
                                        <label className="cs-label">Start Date</label>
                                        <input
                                            type="date"
                                            className="cs-input"
                                            value={editForm.startDate}
                                            onChange={e => setEditForm({ ...editForm, startDate: e.target.value })}
                                        />
                                        <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '3px' }}>
                                            Date when this course is scheduled to start
                                        </div>
                                    </div>
                                    <div>
                                        <label className="cs-label">Status</label>
                                        <div style={{ display: 'flex', gap: '14px', alignItems: 'center', height: '38px' }}>
                                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', cursor: 'pointer', fontWeight: editForm.isActive ? 600 : 400 }}>
                                                <input
                                                    type="radio"
                                                    name="editCourseStatus"
                                                    checked={editForm.isActive === true}
                                                    onChange={() => setEditForm({ ...editForm, isActive: true })}
                                                />
                                                Active
                                            </label>
                                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', cursor: 'pointer', fontWeight: !editForm.isActive ? 600 : 400 }}>
                                                <input
                                                    type="radio"
                                                    name="editCourseStatus"
                                                    checked={editForm.isActive === false}
                                                    onChange={() => setEditForm({ ...editForm, isActive: false })}
                                                />
                                                Draft
                                            </label>
                                        </div>
                                    </div>
                                </div>
                            </>
                        ) : (
                            <>
                                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px' }}>
                                    <div>
                                        <label className="cs-label">{L.course} Title</label>
                                        <input className="cs-input" required minLength={2} maxLength={TITLE_MAX} value={editForm.title} onChange={e => setEditForm({ ...editForm, title: e.target.value })} />
                                    </div>
                                    <div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <label className="cs-label">Code *</label>
                                            <span style={{ fontSize: '11px', color: editForm.code.length >= 28 ? 'var(--cs-warning)' : 'var(--cs-text-muted)' }}>
                                                {editForm.code.length}/30
                                            </span>
                                        </div>
                                        <input
                                            className="cs-input"
                                            required
                                            maxLength={30}
                                            placeholder={L.course === 'Course' ? 'e.g. SCI-10 or 101' : `e.g. ${L.subject.slice(0, 3).toUpperCase()}-01 or 101`}
                                            value={editForm.code}
                                            onChange={e => {
                                                const clean = e.target.value.toUpperCase().replace(/[^A-Z0-9_\-\.\/]/g, '').slice(0, 30);
                                                setEditForm({ ...editForm, code: clean });
                                            }}
                                        />
                                    </div>
                                    <div>
                                        <label className="cs-label" htmlFor="edit-course-categories">{L.coursesColCategory}</label>
                                        <CategorySelect id="edit-course-categories" value={editForm.category} options={categories} onChange={category => setEditForm(f => ({ ...f, category }))} />
                                    </div>
                                    <div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <label className="cs-label">{L.level}</label>
                                            <span style={{ fontSize: '11px', color: editForm.level.length >= 45 ? 'var(--cs-warning)' : 'var(--cs-text-muted)' }}>
                                                {editForm.level.length}/50
                                            </span>
                                        </div>
                                        <input
                                            className="cs-input"
                                            maxLength={50}
                                            list={L.levelOptions ? 'category-level-options' : undefined}
                                            placeholder={L.levelOptions ? `e.g. ${L.levelOptions.slice(0, 2).join(', ')}` : 'e.g. Class 10, Beginner'}
                                            value={editForm.level}
                                            onChange={e => {
                                                const clean = e.target.value.slice(0, 50);
                                                setEditForm({ ...editForm, level: clean });
                                            }}
                                        />
                                    </div>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                                    <div>
                                        <label className="cs-label">Branch</label>
                                        {branchScoped ? (
                                            <input
                                                className="cs-input"
                                                disabled
                                                value={`${branches.find(b => b.branchId === userBranchId)?.name || 'Your'} Branch`}
                                                style={{ background: 'var(--cs-surface-2)', cursor: 'not-allowed' }}
                                            />
                                        ) : (
                                            <select
                                                className="cs-input"
                                                value={editForm.branchId || 'all'}
                                                onChange={e => setEditForm({ ...editForm, branchId: e.target.value === 'all' ? '' : e.target.value })}
                                            >
                                                <option value="all">— All Branches —</option>
                                                {branches.map(b => (
                                                    <option key={b.branchId} value={b.branchId}>
                                                        {b.name}
                                                    </option>
                                                ))}
                                            </select>
                                        )}
                                        <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '3px' }}>
                                            {branchScoped ? `${L.course} belongs to your assigned branch` : `Select the branch offering this ${L.courseLower}, or leave as All Branches`}
                                        </div>
                                    </div>
                                    <div>
                                        <label className="cs-label">Start Date</label>
                                        <input
                                            type="date"
                                            className="cs-input"
                                            value={editForm.startDate}
                                            onChange={e => setEditForm({ ...editForm, startDate: e.target.value })}
                                        />
                                        <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '3px' }}>
                                            Date when this course is scheduled to start
                                        </div>
                                    </div>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.3fr 90px', gap: '10px' }}>
                                    <div>
                                        <label className="cs-label">Fee ({currency})</label>
                                        <input
                                            className="cs-input"
                                            type="number"
                                            min="0"
                                            max="99999999.99"
                                            step="0.01"
                                            required
                                            readOnly={editForm.subjects.length >= 1}
                                            style={editForm.subjects.length >= 1 ? { background: 'var(--cs-surface-2)', cursor: 'default' } : undefined}
                                            value={editForm.tuitionAmount}
                                            onChange={e => setEditForm({ ...editForm, tuitionAmount: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <label className="cs-label">Billing</label>
                                        <select className="cs-input" value={editForm.billingPeriod} onChange={e => setEditForm({ ...editForm, billingPeriod: e.target.value })}>
                                            <option value="monthly">Monthly</option>
                                            <option value="term">Per term</option>
                                            <option value="annual">Annual</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="cs-label">Duration (Months)</label>
                                        <input className="cs-input" type="number" min="1" max="120" step="1" value={editForm.durationMonths} onChange={e => setEditForm({ ...editForm, durationMonths: e.target.value })} />
                                    </div>
                                </div>

                                <div>
                                    <label className="cs-label">Status</label>
                                    <div style={{ display: 'flex', gap: '14px', alignItems: 'center', marginTop: '6px' }}>
                                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', cursor: 'pointer', fontWeight: editForm.isActive ? 600 : 400 }}>
                                            <input
                                                type="radio"
                                                name="courseStatus"
                                                checked={editForm.isActive === true}
                                                onChange={() => setEditForm({ ...editForm, isActive: true })}
                                            />
                                            Active
                                        </label>
                                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', cursor: 'pointer', fontWeight: !editForm.isActive ? 600 : 400 }}>
                                            <input
                                                type="radio"
                                                name="courseStatus"
                                                checked={editForm.isActive === false}
                                                onChange={() => setEditForm({ ...editForm, isActive: false })}
                                            />
                                            Draft
                                        </label>
                                    </div>
                                </div>

                                <SubjectFeeAllocator
                                    subjects={editForm.subjects}
                                    currency={currency}
                                    input={editSubjectInput}
                                    onInputChange={setEditSubjectInput}
                                    onAdd={addEditSubject}
                                    onRemove={name => setEditForm(f => syncSubjectList(f, f.subjects.filter(x => x.name !== name)))}
                                    onFeeChange={(name, feeAmount) => setEditForm(f => syncSubjectList(
                                        f,
                                        f.subjects.map(x => x.name === name ? { ...x, feeAmount } : x)
                                    ))}
                                    suggestions={editSuggestions}
                                />

                                {/* Course Completion Settings */}
                                <div style={{
                                    border: '1px solid var(--cs-border, #e2e8f0)',
                                    borderRadius: '10px',
                                    padding: '14px',
                                    background: 'var(--cs-card-bg, #ffffff)',
                                    marginTop: '4px'
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                            <Award size={18} style={{ color: '#4f46e5' }} />
                                            <div>
                                                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--cs-text-primary, #0f172a)' }}>
                                                    {L.course} Completion Criteria
                                                </div>
                                                <div style={{ fontSize: '11px', color: 'var(--cs-text-muted, #64748b)' }}>
                                                    Configure automatic eligibility requirements for {L.studentsLower} to graduate
                                                </div>
                                            </div>
                                        </div>
                                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 500 }}>
                                            <input
                                                type="checkbox"
                                                checked={editForm.completionPolicy?.enabled ?? true}
                                                onChange={e => setEditForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, enabled: e.target.checked } }))}
                                                style={{ width: '16px', height: '16px', accentColor: '#4f46e5', cursor: 'pointer' }}
                                            />
                                            <span>Enable Policy</span>
                                        </label>
                                    </div>

                                    {(editForm.completionPolicy?.enabled ?? true) && (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '8px', borderTop: '1px solid #f1f5f9' }}>
                                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px' }}>
                                                <div style={{ padding: '8px 10px', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#f8fafc' }}>
                                                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                                                        <input
                                                            type="checkbox"
                                                            checked={editForm.completionPolicy?.checkAttendance ?? true}
                                                            onChange={e => setEditForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, checkAttendance: e.target.checked } }))}
                                                            style={{ accentColor: '#4f46e5' }}
                                                        />
                                                        Min Attendance
                                                    </label>
                                                    <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                        <input
                                                            type="number"
                                                            min="1"
                                                            max="100"
                                                            disabled={!(editForm.completionPolicy?.checkAttendance ?? true)}
                                                            value={editForm.completionPolicy?.minAttendancePct ?? 75}
                                                            onChange={e => setEditForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, minAttendancePct: Math.max(1, Math.min(100, Number(e.target.value))) } }))}
                                                            className="cs-input"
                                                            style={{ height: '30px', fontSize: '12px' }}
                                                        />
                                                        <span style={{ fontSize: '12px', color: '#64748b' }}>%</span>
                                                    </div>
                                                </div>

                                                <div style={{ padding: '8px 10px', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#f8fafc' }}>
                                                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                                                        <input
                                                            type="checkbox"
                                                            checked={editForm.completionPolicy?.checkAssessments ?? true}
                                                            onChange={e => setEditForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, checkAssessments: e.target.checked } }))}
                                                            style={{ accentColor: '#4f46e5' }}
                                                        />
                                                        {L.course === 'Course' ? 'Required Tests' : `Required ${L.exams}`}
                                                    </label>
                                                    <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            max="50"
                                                            disabled={!(editForm.completionPolicy?.checkAssessments ?? true)}
                                                            value={editForm.completionPolicy?.requiredAssessments ?? 1}
                                                            onChange={e => setEditForm(f => ({
                                                                ...f,
                                                                completionPolicy: {
                                                                    ...f.completionPolicy,
                                                                    requiredAssessments: e.target.value === '' ? 0 : Math.min(50, Math.max(0, Math.trunc(Number(e.target.value) || 0))),
                                                                },
                                                            }))}
                                                            className="cs-input"
                                                            style={{ height: '30px', fontSize: '12px', minWidth: '58px', flex: '1 1 58px', padding: '0 8px' }}
                                                        />
                                                        <span style={{ fontSize: '12px', color: '#64748b' }}>{L.course === 'Course' ? 'tests' : L.exams.toLowerCase()}</span>
                                                    </div>
                                                </div>

                                                <div style={{ padding: '8px 10px', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#f8fafc' }}>
                                                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                                                        <input
                                                            type="checkbox"
                                                            checked={editForm.completionPolicy?.checkMarks ?? true}
                                                            onChange={e => setEditForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, checkMarks: e.target.checked } }))}
                                                            style={{ accentColor: '#4f46e5' }}
                                                        />
                                                        Passing Marks
                                                    </label>
                                                    <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                        <input
                                                            type="number"
                                                            min="1"
                                                            max="100"
                                                            disabled={!(editForm.completionPolicy?.checkMarks ?? true)}
                                                            value={editForm.completionPolicy?.minPassingMarks ?? 40}
                                                            onChange={e => setEditForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, minPassingMarks: Math.max(1, Math.min(100, Number(e.target.value))) } }))}
                                                            className="cs-input"
                                                            style={{ height: '30px', fontSize: '12px' }}
                                                        />
                                                        <span style={{ fontSize: '12px', color: '#64748b' }}>%</span>
                                                    </div>
                                                </div>

                                                <div style={{ padding: '8px 10px', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#f8fafc' }}>
                                                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                                                        <input
                                                            type="checkbox"
                                                            checked={editForm.completionPolicy?.checkSessions ?? false}
                                                            onChange={e => setEditForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, checkSessions: e.target.checked } }))}
                                                            style={{ accentColor: '#4f46e5' }}
                                                        />
                                                        Min Sessions
                                                    </label>
                                                    <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            max="500"
                                                            disabled={!(editForm.completionPolicy?.checkSessions ?? false)}
                                                            value={editForm.completionPolicy?.requiredSessions ?? 0}
                                                            onChange={e => setEditForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, requiredSessions: Math.min(500, Math.max(0, Math.trunc(Number(e.target.value) || 0))) } }))}
                                                            className="cs-input"
                                                            style={{ height: '30px', fontSize: '12px' }}
                                                        />
                                                        <span style={{ fontSize: '12px', color: '#64748b' }}>classes</span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', marginTop: '2px', fontSize: '12px', color: '#334155' }}>
                                                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                                                    <input
                                                        type="checkbox"
                                                        checked={editForm.completionPolicy?.checkDuration ?? false}
                                                        onChange={e => setEditForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, checkDuration: e.target.checked } }))}
                                                        style={{ accentColor: '#4f46e5' }}
                                                    />
                                                    <span>Require {L.courseLower} duration ({editForm.durationMonths || '12'} mo) to elapse</span>
                                                </label>
                                                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                                                    <input
                                                        type="checkbox"
                                                        checked={editForm.completionPolicy?.requireApproval ?? true}
                                                        onChange={e => setEditForm(f => ({ ...f, completionPolicy: { ...f.completionPolicy, requireApproval: e.target.checked } }))}
                                                        style={{ accentColor: '#4f46e5' }}
                                                    />
                                                    <span>Require teacher / branch manager approval</span>
                                                </label>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </>
                        )}

                        {message && <div style={{ color: 'var(--cs-danger)', fontSize: '13px' }}>{message}</div>}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', flexWrap: 'wrap', gap: '8px' }}>
                            <button
                                type="button"
                                onClick={() => {
                                    const toDelete = editingCourse;
                                    setEditingCourse(null);
                                    openDeleteConfirm(toDelete);
                                }}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    color: '#EF4444',
                                    background: 'rgba(239, 68, 68, 0.08)',
                                    border: '1px solid rgba(239, 68, 68, 0.25)',
                                    cursor: 'pointer',
                                    fontSize: '13px',
                                    fontWeight: 600,
                                    padding: '7px 12px',
                                    borderRadius: '8px',
                                    transition: 'all 0.15s ease'
                                }}
                                onMouseEnter={e => (e.currentTarget.style.background = 'rgba(239, 68, 68, 0.16)')}
                                onMouseLeave={e => (e.currentTarget.style.background = 'rgba(239, 68, 68, 0.08)')}
                            >
                                <Trash2 size={14} /> Delete Course
                            </button>
                            <div style={{ display: 'flex', gap: '8px' }}>
                                <button className="btn-secondary" type="button" onClick={() => setEditingCourse(null)}>Cancel</button>
                                <button className="btn-primary" type="submit" disabled={!isSports && editForm.subjects.length === 0}>Save Changes</button>
                            </div>
                        </div>
                    </form>
                </Modal>
            )}


            {/* Delete Course Confirmation Modal */}
            {
                deletingCourse && (
                    <Modal title={`Delete ${L.course}`} onClose={() => { if (!deleteLoading) setDeletingCourse(null); }} maxWidth="480px">
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
                                <div style={{
                                    width: '44px',
                                    height: '44px',
                                    borderRadius: '12px',
                                    background: 'rgba(239, 68, 68, 0.1)',
                                    border: '1px solid rgba(239, 68, 68, 0.25)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: '#EF4444',
                                    flexShrink: 0
                                }}>
                                    <Trash2 size={22} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--cs-text-primary)' }}>
                                        Delete {deletingCourse.title}?
                                    </h3>
                                    <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--cs-text-muted)', lineHeight: 1.5 }}>
                                        Are you sure you want to permanently delete this {deletingCourse.isActive ? 'active' : 'draft'} {L.courseLower} (<code>{deletingCourse.code}</code>)? This action cannot be undone.
                                    </p>
                                </div>
                            </div>

                            {/* Course summary pill */}
                            <div style={{
                                padding: '12px 14px',
                                background: 'var(--cs-surface-2)',
                                borderRadius: '10px',
                                border: '1px solid var(--cs-border)',
                                fontSize: '13px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '6px'
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ color: 'var(--cs-text-muted)' }}>Status:</span>
                                    <span className={`badge ${deletingCourse.isActive ? 'badge-success' : 'badge-secondary'}`}>
                                        {deletingCourse.isActive ? 'Active' : 'Draft'}
                                    </span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ color: 'var(--cs-text-muted)' }}>Category:</span>
                                    <strong style={{ color: 'var(--cs-text-primary)' }}>{deletingCourse.category}</strong>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ color: 'var(--cs-text-muted)' }}>Associated {L.batches}:</span>
                                    <strong style={{ color: deletingCourse.batchCount > 0 ? '#EF4444' : 'var(--cs-text-primary)' }}>
                                        {deletingCourse.batchCount} batch(es)
                                    </strong>
                                </div>
                            </div>

                            {/* Warning if batches exist */}
                            {deletingCourse.batchCount > 0 && (
                                <div style={{
                                    padding: '10px 12px',
                                    background: '#FFFBEB',
                                    border: '1px solid #FCD34D',
                                    borderRadius: '8px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                    color: '#92400E',
                                    fontSize: '12px',
                                    lineHeight: 1.4
                                }}>
                                    <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                                    <span>
                                        This {L.courseLower} currently has <strong>{deletingCourse.batchCount} active {L.batchLower}(es)</strong> assigned. Please reassign or delete those {L.batchesLower} first, or set this {L.courseLower} status to <strong>Draft</strong>.
                                    </span>
                                </div>
                            )}

                            {deleteError && (
                                <div style={{
                                    padding: '10px 12px',
                                    background: '#FEF2F2',
                                    border: '1px solid #FCA5A5',
                                    borderRadius: '8px',
                                    color: '#991B1B',
                                    fontSize: '12px',
                                    lineHeight: 1.4
                                }}>
                                    {deleteError}
                                </div>
                            )}

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', paddingTop: '8px', borderTop: '1px solid var(--cs-border)' }}>
                                <button
                                    type="button"
                                    className="btn-secondary"
                                    onClick={() => setDeletingCourse(null)}
                                    disabled={deleteLoading}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={confirmDelete}
                                    disabled={deleteLoading || deletingCourse.batchCount > 0}
                                    style={{
                                        background: deletingCourse.batchCount > 0 ? '#9CA3AF' : '#EF4444',
                                        color: '#FFFFFF',
                                        border: 'none',
                                        padding: '8px 16px',
                                        borderRadius: '8px',
                                        fontWeight: 600,
                                        fontSize: '13px',
                                        cursor: deletingCourse.batchCount > 0 || deleteLoading ? 'not-allowed' : 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '6px'
                                    }}
                                >
                                    <Trash2 size={14} />
                                    {deleteLoading ? 'Deleting...' : `Delete ${L.course}`}
                                </button>
                            </div>
                        </div>
                    </Modal>
                )
            }
        </>
    );
}

/** Per-subject fee allocation; total auto-syncs to the course Fee field just like SportsFeeAllocator. */
function SubjectFeeAllocator({
    subjects, currency, input, onInputChange, onAdd, onRemove, onFeeChange, suggestions,
}: {
    subjects: SubjectFeeRow[];
    currency: string;
    input: string;
    onInputChange: (v: string) => void;
    onAdd: (name: string) => void;
    onRemove: (name: string) => void;
    onFeeChange: (name: string, fee: string) => void;
    suggestions: string[];
}) {
    const L = useLabels();
    const total = Math.round(subjects.reduce((sum, s) => sum + (Number(s.feeAmount) || 0), 0));

    return (
        <div style={{ border: '1px solid var(--cs-border)', borderRadius: '10px', padding: '12px', background: 'var(--cs-surface-2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px', flexWrap: 'wrap' }}>
                <label className="cs-label" style={{ marginBottom: 0 }}>{L.subjects} &amp; Fee Allocation</label>
                {subjects.length > 0 && (
                    <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--cs-primary, #4F46E5)' }}>
                        Total: {formatMoney(total, currency)}
                    </span>
                )}
            </div>

            {subjects.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '10px' }}>
                    {subjects.map(s => (
                        <div key={s.name} style={{ display: 'grid', gridTemplateColumns: '1fr 140px 28px', gap: '8px', alignItems: 'center', background: 'var(--cs-surface)', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--cs-border)' }}>
                            <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--cs-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {s.name}
                            </span>
                            <input
                                className="cs-input"
                                type="number"
                                min="0"
                                max="99999999"
                                step="1"
                                aria-label={`Fee for ${s.name}`}
                                placeholder="0"
                                value={s.feeAmount === '' || s.feeAmount === '0' ? '' : String(Math.trunc(Number(s.feeAmount) || 0))}
                                onKeyDown={e => {
                                    if (['.', ',', '-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
                                }}
                                onChange={e => {
                                    const digits = e.target.value.replace(/\D/g, '');
                                    onFeeChange(s.name, digits === '' ? '0' : String(parseInt(digits, 10)));
                                }}
                                style={{ height: '32px', fontSize: '12.5px', padding: '0 8px', textAlign: 'right' }}
                            />
                            <button
                                type="button"
                                className="btn-ghost"
                                aria-label={`Remove ${s.name}`}
                                onClick={() => onRemove(s.name)}
                                style={{ padding: '4px', color: 'var(--cs-text-muted)' }}
                            >
                                <X size={13} />
                            </button>
                        </div>
                    ))}
                </div>
            )}

            <div style={{ display: 'flex', gap: '8px' }}>
                <input
                    className="cs-input"
                    placeholder={`Type ${/^[aeiou]/i.test(L.subjectLower) ? 'an' : 'a'} ${L.subjectLower} and press Enter`} // "an instrument" (QA-A-11)
                    maxLength={SUBJECT_NAME_MAX}
                    value={input}
                    onChange={e => onInputChange(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); onAdd(input); } }}
                />
                <button type="button" className="btn-secondary" onClick={() => onAdd(input)}>Add</button>
            </div>
            {suggestions.length > 0 && (
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', color: 'var(--cs-text-muted)' }}>Suggested:</span>
                    {suggestions.map(s => (
                        <button type="button" key={s} className="badge badge-secondary" style={{ cursor: 'pointer', border: '1px dashed var(--cs-border)' }} onClick={() => onAdd(s)}>
                            <Plus size={10} /> {s}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

/** Per-sport fee allocation for multi-sport programs; total auto-syncs to the program Fee field. */
function SportsFeeAllocator({
    sports,
    subjects,
    currency,
    onFeeChange,
    onRemove,
}: {
    sports: string[];
    subjects: SubjectFeeRow[];
    currency: string;
    onFeeChange: (sportName: string, feeAmount: string) => void;
    onRemove: (sportName: string) => void;
}) {
    const feeMap = new Map(subjects.map(s => [s.name.trim().toLowerCase(), s.feeAmount]));
    const total = Math.round(sports.reduce((sum, name) => sum + (Number(feeMap.get(name.toLowerCase())) || 0), 0));

    return (
        <div style={{ border: '1px solid var(--cs-border)', borderRadius: '10px', padding: '12px', background: 'var(--cs-surface-2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px' }}>
                <label className="cs-label" style={{ marginBottom: 0 }}>Sport Fee Allocation</label>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--cs-primary, #4F46E5)' }}>
                    Total: {formatMoney(total, currency)}
                </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {sports.map(name => {
                    const rawVal = feeMap.get(name.toLowerCase()) ?? '';
                    return (
                        <div
                            key={name}
                            style={{
                                display: 'grid',
                                gridTemplateColumns: '1fr 140px 28px',
                                gap: '8px',
                                alignItems: 'center',
                                background: 'var(--cs-surface)',
                                padding: '6px 10px',
                                borderRadius: '8px',
                                border: '1px solid var(--cs-border)',
                            }}
                        >
                            <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--cs-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {name}
                            </span>
                            <input
                                className="cs-input"
                                type="number"
                                min="0"
                                max="99999999"
                                step="1"
                                aria-label={`Fee for ${name}`}
                                placeholder="0"
                                value={rawVal === '' || rawVal === '0' ? '' : String(Math.trunc(Number(rawVal) || 0))}
                                onKeyDown={e => {
                                    if (['.', ',', '-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
                                }}
                                onChange={e => {
                                    const digits = e.target.value.replace(/\D/g, '');
                                    onFeeChange(name, digits === '' ? '0' : String(parseInt(digits, 10)));
                                }}
                                style={{ height: '32px', fontSize: '12.5px', textAlign: 'right' }}
                            />
                            <button
                                type="button"
                                className="btn-ghost"
                                onClick={() => onRemove(name)}
                                aria-label={`Remove ${name}`}
                                style={{ padding: '4px', color: 'var(--cs-text-muted)' }}
                            >
                                <X size={13} />
                            </button>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
