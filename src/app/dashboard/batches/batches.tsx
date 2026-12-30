'use client';
import { Suspense, useState, useEffect, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Topbar from '@/components/Topbar';
import PageState from '@/components/PageState';
import Modal from '@/components/Modal';
import SelectMenu from '@/components/SelectMenu';
import AssignInstructorModal from '@/components/AssignInstructorModal';
import FieldError from '@/components/FieldError';
import { rules, useFormValidation, invalidStyle, type Validator } from '@/lib/validation';
import { MapPin, ArrowLeft, X, Filter, UserPlus, AlertTriangle, Calendar as CalendarIcon, Plus, Trash2, Pencil, Search, Clock, Building2, ChevronLeft, ChevronRight } from 'lucide-react';
import { localToday } from '@/lib/installments';
import { api, useApi, initials } from '@/lib/api';
import { can, useSession, selectBranch } from '@/lib/session';
import { useWorkspace } from '@/lib/workspace';
import { useLabels } from '@/academy-categories/labels';
import { useAcademyCategory } from '@/academy-categories/CategoryContext';

/** Academy categories whose sessions include ensembles and rehearsals. */
const PERFORMANCE_CATEGORIES = ['music', 'dance', 'creative'];
/** Room / venue examples that fit each academy type (a sports academy has courts and turfs, not Room 101). */
const ROOM_PLACEHOLDERS: Record<string, string> = {
    tuition: 'e.g. Room 101',
    sports: 'e.g. Turf A or Court 2',
    karate: 'e.g. Dojo Hall 1',
    dance: 'e.g. Studio 2',
    music: 'e.g. Music Room 3',
    creative: 'e.g. Art Studio 1',
};

interface Schedule {
    weekday: number;
    day: string;
    startKey: string;
    endKey?: string;
    startTime: string;
    endTime: string;
    sessionType: string;
}

interface Batch {
    batchId: string;
    courseId?: string;
    branchId?: string;
    instructorUserId?: string;
    name: string;
    courseTitle: string;
    instructorName: string | null;
    room: string | null;
    branchName: string;
    capacity: number;
    enrolledCount: number;
    status: string;
    startDate?: string;
    endDate?: string;
    schedules: Schedule[];
}

const WEEKDAYS = [
    { num: 1, name: 'Monday' },
    { num: 2, name: 'Tuesday' },
    { num: 3, name: 'Wednesday' },
    { num: 4, name: 'Thursday' },
    { num: 5, name: 'Friday' },
    { num: 6, name: 'Saturday' },
    { num: 7, name: 'Sunday' },
];

function to24h(timeStr: string | undefined): string {
    if (!timeStr) return '10:00';
    if (/^\d{2}:\d{2}$/.test(timeStr)) return timeStr;
    const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
    if (!match) return '10:00';
    const [, h, m, ampm] = match;
    let hour = parseInt(h, 10);
    if (ampm) {
        const p = ampm.toUpperCase();
        if (p === 'PM' && hour < 12) hour += 12;
        if (p === 'AM' && hour === 12) hour = 0;
    }
    return `${hour.toString().padStart(2, '0')}:${m}`;
}

const emptyBatchForm: {
    batchId?: string;
    name: string;
    courseId: string;
    branchId: string;
    instructorUserId: string;
    room: string;
    capacity: string;
    status: string;
    startDate: string;
    endDate: string;
    schedules: Array<{ weekday: number; startTime: string; endTime: string; sessionType: string }>;
} = {
    name: '',
    courseId: '',
    branchId: '',
    instructorUserId: '',
    room: '',
    capacity: '25',
    status: 'active',
    startDate: '',
    endDate: '',
    schedules: [
        { weekday: 1, startTime: '10:00', endTime: '11:30', sessionType: 'Class' }
    ]
};

function BatchesContent() {
    const router = useRouter();
    const session = useSession();
    const branchScoped = !!session?.session.branchId;
    const { workspace } = useWorkspace();
    const searchParams = useSearchParams();
    const courseIdParam = searchParams.get('courseId');
    const courseTitleParam = searchParams.get('courseTitle') || searchParams.get('course');
    const branchParam = searchParams.get('branchId');

    const [activeTab, setActiveTab] = useState('batches');
    const { data: batches, error, reload } = useApi<Batch[]>('/batches?branchId=all');
    // Instructor assignment is separate from creating a batch: filter, remind and assign from here
    const [instructorFilter, setInstructorFilter] = useState<'all' | 'assigned' | 'unassigned'>('all');
    const [assigningBatch, setAssigningBatch] = useState<Batch | null>(null);
    const { data: courses } = useApi<Array<{ courseId: string; title: string; code: string; branchId?: string | null; branchName?: string; startDate?: string | null }>>('/courses?branchId=all');
    const { data: staffList } = useApi<Array<{ userId: string; fullName: string; role: string; branchId?: string | null; branchName?: string | null }>>(
        // Only editors need the teacher picker; read-only roles would just get a 403
        can(session, 'courses.write') ? '/staff' : null);
    const [selectedCourse, setSelectedCourse] = useState<string>('all');
    const [branchFilter, setBranchFilter] = useState<string>(() => {
        if (branchParam && branchParam !== 'all') return branchParam;
        return session?.session.branchId || 'all';
    });
    const [search, setSearch] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    useEffect(() => {
        setCurrentPage(1);
    }, [branchFilter, selectedCourse, search]);

    useEffect(() => {
        if (branchParam && branchParam !== 'all') {
            setBranchFilter(branchParam);
        } else if (!branchParam) {
            setBranchFilter(session?.session.branchId || 'all');
        }
    }, [branchParam, session?.session.branchId]);

    // Add Batch modal state
    const [showAddBatch, setShowAddBatch] = useState(false);
    const [batchForm, setBatchForm] = useState(emptyBatchForm);
    const [formError, setFormError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    // Add / Edit need courses.write (the API refuses others); read-only roles just view (QA BUG-040)
    const canManage = can(session, 'courses.write');
    const L = useLabels();
    const { category } = useAcademyCategory();
    const showPerformanceTypes = PERFORMANCE_CATEGORIES.includes(category);
    const roomPlaceholder = ROOM_PLACEHOLDERS[category] ?? 'e.g. Room 101';

    // Batches belonging to the selected branch filter (or all batches)
    const branchBatches = useMemo(() => {
        if (!batches) return [];
        if (branchFilter === 'all') return batches;
        return batches.filter(b =>
            (b.branchId && b.branchId === branchFilter) ||
            (b.branchName && workspace?.branches?.find(br => br.branchId === branchFilter)?.name.toLowerCase() === b.branchName.toLowerCase())
        );
    }, [batches, branchFilter, workspace?.branches]);

    // Unique courses filtered according to the selected branch
    const courseOptions = useMemo(() => {
        const map = new Map<string, { id: string; title: string }>();

        if (branchFilter === 'all') {
            // Include all courses from batches
            (batches ?? []).forEach(b => {
                const id = b.courseId || b.courseTitle;
                if (!map.has(id)) {
                    map.set(id, { id, title: b.courseTitle });
                }
            });
            // Also include courses from catalogue
            (courses ?? []).forEach(c => {
                if (!map.has(c.courseId)) {
                    map.set(c.courseId, { id: c.courseId, title: c.title });
                }
            });
        } else {
            // For a specific branch:
            // 1. Add courses that have batches in this branch
            branchBatches.forEach(b => {
                const id = b.courseId || b.courseTitle;
                if (!map.has(id)) {
                    map.set(id, { id, title: b.courseTitle });
                }
            });

            // 2. Add courses specifically catalogued for this branch
            const currentBranch = workspace?.branches?.find(br => br.branchId === branchFilter);
            (courses ?? []).forEach(c => {
                const matchesBranch = (c.branchId && c.branchId === branchFilter) ||
                    (currentBranch && c.branchName && c.branchName.toLowerCase() === currentBranch.name.toLowerCase());
                if (matchesBranch && !map.has(c.courseId)) {
                    map.set(c.courseId, { id: c.courseId, title: c.title });
                }
            });
        }

        return Array.from(map.values()).sort((a, b) => a.title.localeCompare(b.title));
    }, [batches, courses, branchFilter, branchBatches, workspace?.branches]);

    useEffect(() => {
        if (courseIdParam) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setSelectedCourse(courseIdParam);
        } else if (courseTitleParam) {
            const match = batches?.find(b => b.courseTitle.toLowerCase() === courseTitleParam.toLowerCase());
            if (match?.courseId) setSelectedCourse(match.courseId);
            else setSelectedCourse(courseTitleParam);
        } else {
            setSelectedCourse('all');
        }
    }, [courseIdParam, courseTitleParam, batches]);

    // Automatically reset selected course if it doesn't belong to the active branch filter
    useEffect(() => {
        if (selectedCourse === 'all') return;
        if (!batches && !courses) return;
        if (courseOptions.length === 0) return;

        const isMatch = courseOptions.some(
            c => c.id === selectedCourse || c.title.toLowerCase() === selectedCourse.toLowerCase()
        );
        if (!isMatch) {
            setSelectedCourse('all');
            const params = new URLSearchParams();
            if (branchFilter !== 'all') params.set('branchId', branchFilter);
            const qs = params.toString();
            router.replace(qs ? `/dashboard/batches?${qs}` : '/dashboard/batches');
        }
    }, [selectedCourse, courseOptions, branchFilter, batches, courses, router]);

    const handleBranchChange = (newBranch: string) => {
        setBranchFilter(newBranch);

        // Check if current course is valid for new branch
        let validCourse = selectedCourse;
        if (newBranch !== 'all' && selectedCourse !== 'all') {
            const currentBranchObj = workspace?.branches?.find(br => br.branchId === newBranch);
            const isValidInBatches = batches?.some(b => {
                const matchesBranch = (b.branchId && b.branchId === newBranch) ||
                    (currentBranchObj && b.branchName && b.branchName.toLowerCase() === currentBranchObj.name.toLowerCase());
                return matchesBranch && ((b.courseId && b.courseId === selectedCourse) || b.courseTitle.toLowerCase() === selectedCourse.toLowerCase());
            });
            const isValidInCourses = courses?.some(c => {
                const matchesBranch = (c.branchId && c.branchId === newBranch) ||
                    (currentBranchObj && c.branchName && c.branchName.toLowerCase() === currentBranchObj.name.toLowerCase());
                return matchesBranch && (c.courseId === selectedCourse || c.title.toLowerCase() === selectedCourse.toLowerCase());
            });

            if (!isValidInBatches && !isValidInCourses) {
                validCourse = 'all';
                setSelectedCourse('all');
            }
        }

        const params = new URLSearchParams();
        if (newBranch !== 'all') params.set('branchId', newBranch);
        if (validCourse !== 'all') params.set('courseId', validCourse);
        const qs = params.toString();
        router.push(qs ? `/dashboard/batches?${qs}` : '/dashboard/batches');
    };

    const handleCourseChange = (newCourse: string) => {
        setSelectedCourse(newCourse);
        const params = new URLSearchParams();
        if (branchFilter !== 'all') params.set('branchId', branchFilter);
        if (newCourse !== 'all') params.set('courseId', newCourse);
        const qs = params.toString();
        router.push(qs ? `/dashboard/batches?${qs}` : '/dashboard/batches');
    };

    // Branch the page is limited to: the account's own, or the branch view selected at the top
    const viewBranchId = session?.session.branchId ?? session?.selectedBranchId ?? null;
    const viewBranch = viewBranchId ? workspace?.branches.find(b => b.branchId === viewBranchId) : undefined;
    const branchOf = (courseId: string) => courses?.find(c => c.courseId === courseId)?.branchId ?? null;
    const targetBranchId = batchForm.branchId || (branchScoped ? session?.session.branchId : null);
    const courseChoices = (courses ?? []).filter(c => !targetBranchId || !c.branchId || c.branchId === targetBranchId);
    // A course of one branch has its batches there; the stored branch of an older batch stays visible
    const courseBranchId = branchOf(batchForm.courseId);
    const branchChoices = workspace?.branches ?? [];
    const branchMismatch = Boolean(courseBranchId && batchForm.branchId && batchForm.branchId !== courseBranchId);

    /** A start date before the chosen program's start moves up to it: a batch cannot start before its program */
    const fitStart = (courseId: string, start: string) => {
        const programStart = courses?.find(c => c.courseId === courseId)?.startDate?.slice(0, 10);
        return programStart && (!start || start < programStart) ? programStart : start;
    };

    const openAddBatch = () => {
        const effectiveBranchId = (branchFilter !== 'all' ? branchFilter : null) || viewBranchId;
        const inView = (courses ?? []).filter(c => !effectiveBranchId || !c.branchId || c.branchId === effectiveBranchId);
        const defaultCourse = selectedCourse !== 'all' ? selectedCourse : (inView[0]?.courseId ?? '');
        const defaultBranch = branchOf(defaultCourse) || effectiveBranchId || workspace?.branches?.[0]?.branchId || '';
        setBatchForm({
            ...emptyBatchForm,
            batchId: undefined,
            courseId: defaultCourse,
            branchId: defaultBranch,
            startDate: fitStart(defaultCourse, localToday())
        });
        setFormError(null);
        batchV.reset();
        setShowAddBatch(true);
    };

    const openEditBatch = (b: Batch) => {
        const cId = b.courseId || courses?.find(c => c.title.toLowerCase() === b.courseTitle.toLowerCase())?.courseId || '';
        const bId = b.branchId || workspace?.branches?.find(br => br.name.toLowerCase() === b.branchName.toLowerCase())?.branchId || workspace?.branches?.[0]?.branchId || '';
        const instId = b.instructorUserId || staffList?.find(st => st.fullName.toLowerCase() === (b.instructorName || '').toLowerCase())?.userId || '';

        setBatchForm({
            batchId: b.batchId,
            name: b.name,
            courseId: cId,
            branchId: bId,
            instructorUserId: instId,
            room: b.room || '',
            capacity: String(b.capacity || 25),
            status: b.status || 'active',
            startDate: b.startDate ? b.startDate.split('T')[0] : '',
            endDate: b.endDate ? b.endDate.split('T')[0] : '',
            schedules: b.schedules && b.schedules.length > 0
                ? b.schedules.map(s => ({
                    weekday: s.weekday,
                    startTime: s.startKey || to24h(s.startTime),
                    endTime: s.endKey || to24h(s.endTime),
                    sessionType: s.sessionType || 'Class'
                }))
                : [{ weekday: 1, startTime: '10:00', endTime: '11:30', sessionType: 'Class' }]
        });
        setFormError(null);
        batchV.reset();
        setShowAddBatch(true);
    };

    const addScheduleRow = () => {
        setBatchForm(f => ({
            ...f,
            schedules: [...f.schedules, { weekday: 1, startTime: '14:00', endTime: '15:30', sessionType: 'Class' }]
        }));
    };

    const removeScheduleRow = (idx: number) => {
        setBatchForm(f => ({
            ...f,
            schedules: f.schedules.filter((_, i) => i !== idx)
        }));
    };

    const updateScheduleRow = (idx: number, field: string, val: string | number) => {
        setBatchForm(f => ({
            ...f,
            schedules: f.schedules.map((s, i) => i === idx ? { ...s, [field]: val } : s)
        }));
    };

    // Same limits as the API: name 2–150, capacity 1–1000 and not below the students already enrolled
    const editingEnrolled = batchForm.batchId ? (batches?.find(b => b.batchId === batchForm.batchId)?.enrolledCount ?? 0) : 0;
    const notBelowEnrolled: Validator = value => {
        const n = Number(String(value ?? '').trim());
        return editingEnrolled > 0 && Number.isFinite(n) && n < editingEnrolled
            ? `Capacity cannot be below the ${editingEnrolled} ${editingEnrolled === 1 ? 'student' : 'students'} already enrolled.`
            : undefined;
    };
    const batchV = useFormValidation({ name: batchForm.name, capacity: batchForm.capacity }, {
        name: [rules.required(`${L.batch} name`), rules.minLength(`${L.batch} name`, 2), rules.maxLength(`${L.batch} name`, 150)],
        capacity: [rules.required('Capacity'), rules.number('Capacity', { min: 1, max: 1000, integer: true }), notBelowEnrolled],
    });
    // Per-row problems in the weekly timetable (shown live under each row)
    const scheduleErrors = batchForm.schedules.map((s, idx) => {
        if (s.startTime && s.endTime && s.endTime <= s.startTime) return 'End time must be after the start time.';
        const firstSame = batchForm.schedules.findIndex(o => o.weekday === s.weekday && o.startTime && o.startTime === s.startTime);
        if (s.startTime && firstSame !== -1 && firstSame < idx) return `Same day and start time as session ${firstSame + 1}.`;
        if (s.sessionType.trim().length > 50) return 'Session type must be 50 characters or fewer.';
        return undefined;
    });

    const submitBatch = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormError(null);
        const fieldsOk = batchV.validate();
        if (!fieldsOk || scheduleErrors.some(Boolean)) {
            setFormError(fieldsOk ? 'Fix the highlighted sessions in the weekly schedule.' : null);
            return;
        }
        setSaving(true);
        try {
            const isEditing = Boolean(batchForm.batchId);
            await api('/batches', {
                method: isEditing ? 'PUT' : 'POST',
                body: JSON.stringify({
                    ...batchForm,
                    name: batchForm.name.trim(),
                    room: batchForm.room.trim(),
                    // No silent default: an empty capacity is refused above
                    capacity: Number(batchForm.capacity),
                    branchId: batchForm.branchId || workspace?.branches?.[0]?.branchId,
                    schedules: batchForm.schedules.filter(s => s.startTime && s.endTime)
                })
            });
            setShowAddBatch(false);
            reload();
        } catch (err) {
            setFormError((err as Error).message);
        } finally {
            setSaving(false);
        }
    };

    // Assigning a teacher needs courses.write (the API enforces it as well)
    const canAssignInstructor = can(session, 'courses.write');
    const unassignedCount = (branchBatches ?? []).filter(b => !b.instructorUserId && !['completed', 'cancelled', 'inactive'].includes(b.status)).length;

    const filteredBatches = batches?.filter(b => {
        if (branchFilter !== 'all') {
            const matchesBranch = (b.branchId && b.branchId === branchFilter) ||
                (b.branchName && workspace?.branches.find(br => br.branchId === branchFilter)?.name.toLowerCase() === b.branchName.toLowerCase());
            if (!matchesBranch) return false;
        }
        if (selectedCourse !== 'all') {
            const matchesCourse = (b.courseId && b.courseId === selectedCourse) ||
                b.courseTitle.toLowerCase() === selectedCourse.toLowerCase();
            if (!matchesCourse) return false;
        }
        if (instructorFilter === 'assigned' && !b.instructorUserId) return false;
        if (instructorFilter === 'unassigned' && b.instructorUserId) return false;
        if (!search) return true;
        const q = search.toLowerCase();
        return (
            b.name.toLowerCase().includes(q) ||
            b.courseTitle.toLowerCase().includes(q) ||
            b.branchName.toLowerCase().includes(q) ||
            (b.instructorName && b.instructorName.toLowerCase().includes(q)) ||
            (b.room && b.room.toLowerCase().includes(q))
        );
    }) ?? [];

    const totalBatches = filteredBatches.length;
    const totalPages = Math.max(1, Math.ceil(totalBatches / pageSize));
    const safePage = Math.min(Math.max(1, currentPage), totalPages);
    const startIndex = (safePage - 1) * pageSize;
    const endIndex = Math.min(safePage * pageSize, totalBatches);
    const paginatedBatches = filteredBatches.slice(startIndex, startIndex + pageSize);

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

    const activeCourseObj = courseOptions.find(c => c.id === selectedCourse || c.title.toLowerCase() === selectedCourse.toLowerCase());
    const activeCourseTitle = activeCourseObj?.title || courseTitleParam || (selectedCourse !== 'all' ? selectedCourse : null);

    // Filter staff for instructors of the selected branch (teachers assigned to another branch cannot be assigned)
    const instructors = (staffList?.filter(s => s.role === 'Instructor' || s.role === 'TenantAdmin') || staffList || [])
        .filter(s => !targetBranchId || !s.branchId || s.branchId === targetBranchId);

    return (
        <div className="page-body" style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
            {viewBranch && batches?.length === 0 && (
                <div role="status" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', padding: '12px 18px', background: '#FFFBEB', border: '1px solid #FDE68A', color: '#92400E', borderRadius: '10px', marginBottom: '16px', fontSize: '13px' }}>
                    <span><strong>{viewBranch.name}</strong> has no {L.batchesLower} yet, so its timetable is empty. {session?.session.branchId ? '' : 'You are viewing this branch only.'}</span>
                    {!session?.session.branchId && <button type="button" className="btn-secondary" style={{ padding: '5px 12px', fontSize: '12px' }} onClick={() => selectBranch(null)}>Show all branches</button>}
                </div>
            )}
            {/* Filter banner if filtered by branch */}
            {branchFilter !== 'all' && selectedCourse === 'all' && (
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 18px',
                    background: 'rgba(108, 99, 255, 0.08)',
                    border: '1px solid rgba(108, 99, 255, 0.25)',
                    borderRadius: '10px',
                    marginBottom: '16px',
                    flexWrap: 'wrap',
                    gap: '10px'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', flexWrap: 'wrap' }}>
                        <Building2 size={15} color="var(--cs-primary)" />
                        <span style={{ color: 'var(--cs-text-secondary)' }}>Showing {L.batchesLower} for branch:</span>
                        <span style={{ fontWeight: 700, color: 'var(--cs-primary)', fontSize: '14px' }}>
                            {workspace?.branches.find(b => b.branchId === branchFilter)?.name || 'Selected'} Branch
                        </span>
                        <span className="badge badge-primary">{filteredBatches.length} {filteredBatches.length === 1 ? L.batchLower : L.batchesLower}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            handleBranchChange('all');
                        }}
                        className="btn-secondary"
                        style={{
                            fontSize: '12px',
                            padding: '4px 10px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            cursor: 'pointer'
                        }}
                    >
                        <X size={12} /> Show All Branches
                    </button>
                </div>
            )}

            {/* Filter banner if filtered by course */}
            {selectedCourse !== 'all' && (
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 18px',
                    background: 'rgba(108, 99, 255, 0.08)',
                    border: '1px solid rgba(108, 99, 255, 0.25)',
                    borderRadius: '10px',
                    marginBottom: '16px',
                    flexWrap: 'wrap',
                    gap: '10px'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', flexWrap: 'wrap' }}>
                        <span style={{ color: 'var(--cs-text-secondary)' }}>Showing {L.batchesLower} for {L.courseLower}:</span>
                        <span style={{ fontWeight: 700, color: 'var(--cs-primary)', fontSize: '14px' }}>
                            {activeCourseTitle}
                        </span>
                        {branchFilter !== 'all' && (
                            <span style={{ color: 'var(--cs-text-muted)', fontSize: '12.5px', fontWeight: 500 }}>
                                • {workspace?.branches.find(b => b.branchId === branchFilter)?.name} Branch
                            </span>
                        )}
                        <span className="badge badge-primary">{filteredBatches.length} {filteredBatches.length === 1 ? L.batchLower : L.batchesLower}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <Link
                            href="/dashboard/courses"
                            style={{
                                fontSize: '12px',
                                color: 'var(--cs-primary)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                textDecoration: 'none',
                                fontWeight: 600
                            }}
                        >
                            <ArrowLeft size={13} /> Back to Courses
                        </Link>
                        <button
                            type="button"
                            onClick={() => handleCourseChange('all')}
                            className="btn-secondary"
                            style={{
                                fontSize: '12px',
                                padding: '4px 10px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                cursor: 'pointer'
                            }}
                        >
                            <X size={12} /> View All {L.batches}
                        </button>
                    </div>
                </div>
            )}

            {/* Controls Toolbar */}
            <div className="cs-card" style={{
                padding: '16px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                borderRadius: '16px',
                boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
                boxSizing: 'border-box',
                width: '100%',
                marginBottom: '16px'
            }}>
                {/* Top Row: Segmented Tabs (left) + Add Batch Button (right) */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', width: '100%' }}>
                    <div style={{
                        display: 'inline-flex',
                        background: 'var(--cs-surface-2)',
                        padding: '3px',
                        borderRadius: '10px',
                        border: '1px solid var(--cs-border)'
                    }}>
                        {[
                            { id: 'batches', label: L.batches, count: filteredBatches.length },
                            { id: 'schedule', label: 'Weekly Schedule' }
                        ].map(tab => {
                            const isActive = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveTab(tab.id)}
                                    style={{
                                        border: 'none',
                                        background: isActive ? '#ffffff' : 'transparent',
                                        color: isActive ? 'var(--cs-primary)' : 'var(--cs-text-secondary)',
                                        fontWeight: isActive ? 700 : 500,
                                        fontSize: '12.5px',
                                        padding: '7px 16px',
                                        borderRadius: '8px',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        boxShadow: isActive ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                                        transition: 'all 0.15s ease'
                                    }}
                                >
                                    <span>{tab.label}</span>
                                    {tab.count !== undefined && (
                                        <span style={{
                                            fontSize: '11px',
                                            padding: '1px 6px',
                                            borderRadius: '10px',
                                            background: isActive ? 'rgba(108, 99, 255, 0.12)' : 'rgba(0,0,0,0.05)',
                                            color: isActive ? 'var(--cs-primary)' : 'var(--cs-text-muted)',
                                            fontWeight: 600
                                        }}>
                                            {tab.count}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {canManage && (
                        <button
                            type="button"
                            className="btn-primary"
                            onClick={openAddBatch}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                whiteSpace: 'nowrap',
                                padding: '0 18px',
                                fontSize: '13px',
                                fontWeight: 700,
                                borderRadius: '10px',
                                cursor: 'pointer',
                                height: '38px',
                                boxShadow: '0 2px 8px rgba(108, 99, 255, 0.28)'
                            }}
                        >
                            <Plus size={16} /> Add {L.batch}
                        </button>
                    )}
                </div>

                {/* Second Row: Search & Filters */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', width: '100%' }}>
                    {/* Search Input */}
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        background: 'var(--cs-surface-2)',
                        border: '1px solid var(--cs-border)',
                        borderRadius: '10px',
                        padding: '0 12px',
                        height: '38px',
                        flex: '1 1 320px',
                        minWidth: '280px',
                        boxSizing: 'border-box'
                    }}>
                        <Search size={14} color="var(--cs-text-muted)" style={{ flexShrink: 0 }} />
                        <input
                            placeholder={L.batchesSearchPlaceholder}
                            style={{
                                background: 'none',
                                border: 'none',
                                outline: 'none',
                                padding: 0,
                                height: '100%',
                                fontSize: '13px',
                                width: '100%',
                                color: 'var(--cs-text-primary)'
                            }}
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                        />
                        {search && (
                            <button
                                type="button"
                                onClick={() => setSearch('')}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', color: 'var(--cs-text-muted)' }}
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    {/* Branch Filter Dropdown */}
                    {!branchScoped && (workspace?.branches?.length ?? 0) > 0 && (
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            background: 'var(--cs-surface-2)',
                            border: `1px solid ${branchFilter !== 'all' ? 'var(--cs-primary)' : 'var(--cs-border)'}`,
                            borderRadius: '10px',
                            padding: '0 12px',
                            height: '38px',
                            boxShadow: branchFilter !== 'all' ? '0 0 0 2px rgba(108, 99, 255, 0.12)' : 'none'
                        }}>
                            <Building2 size={13} color={branchFilter !== 'all' ? 'var(--cs-primary)' : 'var(--cs-text-muted)'} style={{ flexShrink: 0 }} />
                            <span style={{ fontSize: '12px', color: 'var(--cs-text-muted)', fontWeight: 600 }}>Branch:</span>
                            <select
                                value={branchFilter}
                                onChange={e => handleBranchChange(e.target.value)}
                                style={{
                                    background: 'none',
                                    border: 'none',
                                    outline: 'none',
                                    fontSize: '12.5px',
                                    fontWeight: 600,
                                    color: branchFilter !== 'all' ? 'var(--cs-primary)' : 'var(--cs-text-primary)',
                                    cursor: 'pointer'
                                }}
                                aria-label={`Filter ${L.batchesLower} by branch`}
                            >
                                <option value="all">All Branches</option>
                                {workspace?.branches.map(b => (
                                    <option key={b.branchId} value={b.branchId}>{b.name} Branch</option>
                                ))}
                            </select>
                            {branchFilter !== 'all' && (
                                <button
                                    type="button"
                                    onClick={() => handleBranchChange('all')}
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
                                >
                                    ✕
                                </button>
                            )}
                        </div>
                    )}

                    {/* Course Filter Dropdown */}
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        background: 'var(--cs-surface-2)',
                        border: '1px solid var(--cs-border)',
                        borderRadius: '10px',
                        padding: '0 12px',
                        height: '38px'
                    }}>
                        <Filter size={13} color="var(--cs-primary)" />
                        <span style={{ fontSize: '12px', color: 'var(--cs-text-muted)', fontWeight: 600 }}>{L.course}:</span>
                        <select
                            value={selectedCourse}
                            onChange={e => handleCourseChange(e.target.value)}
                            style={{
                                background: 'none',
                                border: 'none',
                                outline: 'none',
                                fontSize: '12.5px',
                                fontWeight: 600,
                                color: 'var(--cs-text-primary)',
                                cursor: 'pointer'
                            }}
                        >
                            <option value="all">All {L.courses} ({branchBatches.length} {branchBatches.length === 1 ? L.batchLower : L.batchesLower})</option>
                            {courseOptions.map(c => (
                                <option key={c.id} value={c.id}>{c.title}</option>
                            ))}
                        </select>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'var(--cs-surface)', border: '1px solid var(--cs-border)', borderRadius: '10px', padding: '0 12px', height: '38px' }}>
                        <UserPlus size={13} color="var(--cs-primary)" />
                        <span style={{ fontSize: '12px', color: 'var(--cs-text-muted)', fontWeight: 600 }}>{L.teacher}:</span>
                        <select
                            aria-label={`Filter by ${L.teacherLower} assignment`}
                            value={instructorFilter}
                            onChange={e => { setInstructorFilter(e.target.value as 'all' | 'assigned' | 'unassigned'); setCurrentPage(1); }}
                            style={{ background: 'none', border: 'none', outline: 'none', fontSize: '12.5px', fontWeight: 600, color: 'var(--cs-text-primary)', cursor: 'pointer' }}
                        >
                            <option value="all">All</option>
                            <option value="assigned">Assigned</option>
                            <option value="unassigned">Unassigned</option>
                        </select>
                    </div>
                </div>
            </div>

            {unassignedCount > 0 && instructorFilter !== 'unassigned' && (
                <div role="status" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', padding: '10px 16px', background: '#FFFBEB', border: '1px solid #FDE68A', color: '#92400E', borderRadius: '10px', marginBottom: '14px', fontSize: '13px' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                        <AlertTriangle size={15} />
                        <span><strong>{unassignedCount}</strong> active {unassignedCount === 1 ? L.batchLower : L.batchesLower} {unassignedCount === 1 ? 'has' : 'have'} no {L.teacherLower} yet. Attendance and tests can still be recorded by admins.</span>
                    </span>
                    <button type="button" className="btn-secondary" style={{ padding: '5px 12px', fontSize: '12px' }} onClick={() => { setInstructorFilter('unassigned'); setCurrentPage(1); }}>Show unassigned</button>
                </div>
            )}
            {!batches ? <PageState error={error} /> : activeTab === 'batches' ? (
                <div className="cs-card" style={{ width: '100%', overflow: 'hidden', borderRadius: '16px', border: '1px solid var(--cs-border)', boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)' }}>
                    <div style={{ overflowX: 'auto', width: '100%' }}>
                        <table className="cs-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                            <thead>
                                <tr style={{ background: 'var(--cs-surface-2)', borderBottom: '1px solid var(--cs-border)' }}>
                                    <th style={{ padding: '12px 10px', fontSize: '11px', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--cs-text-muted)', textAlign: 'left' }}>{L.batchesColBatch}</th>
                                    <th style={{ padding: '12px 10px', fontSize: '11px', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--cs-text-muted)', textAlign: 'left' }}>{L.batchesColCourse}</th>
                                    <th style={{ padding: '12px 10px', fontSize: '11px', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--cs-text-muted)', textAlign: 'left' }}>{L.batchesColTeacher}</th>
                                    <th style={{ padding: '12px 10px', fontSize: '11px', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--cs-text-muted)', textAlign: 'left', minWidth: '150px' }}>Schedule</th>
                                    <th style={{ padding: '12px 10px', fontSize: '11px', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--cs-text-muted)', textAlign: 'left' }}>{L.batchesColClassroom}</th>
                                    <th style={{ padding: '12px 10px', fontSize: '11px', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--cs-text-muted)', textAlign: 'left' }}>Capacity</th>
                                    <th style={{ padding: '12px 10px', fontSize: '11px', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--cs-text-muted)', textAlign: 'center' }}>Status</th>
                                    {canManage && <th style={{ padding: '12px 10px', fontSize: '11px', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--cs-text-muted)', textAlign: 'right' }}>Action</th>}
                                </tr>
                            </thead>
                            <tbody>
                                {filteredBatches.length === 0 ? (
                                    <tr>
                                        <td colSpan={canManage ? 8 : 7} style={{ textAlign: 'center', padding: '48px 24px', color: 'var(--cs-text-muted)' }}>
                                            <div style={{ fontSize: '14px', marginBottom: '14px', color: 'var(--cs-text-secondary)', fontWeight: 500 }}>
                                                {batches.length === 0 ? L.batchesEmptyState : `No ${L.batchesLower} match your search or filter.`}
                                            </div>
                                            {selectedCourse !== 'all' || search ? (
                                                <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                                                    <button type="button" className="btn-secondary" onClick={() => { handleCourseChange('all'); setSearch(''); }}>
                                                        Show All {L.batches}
                                                    </button>
                                                    {canManage && (
                                                        <button type="button" className="btn-primary" onClick={openAddBatch} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                                            <Plus size={14} /> {L.batchesCreateButton}
                                                        </button>
                                                    )}
                                                </div>
                                            ) : canManage ? (
                                                <button type="button" className="btn-primary" onClick={openAddBatch} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                                    <Plus size={14} /> Create First {L.batch}
                                                </button>
                                            ) : null}
                                        </td>
                                    </tr>
                                ) : (
                                    paginatedBatches.map(b => {
                                        const fillPct = b.capacity > 0 ? Math.round((b.enrolledCount / b.capacity) * 100) : 0;
                                        const isHigh = fillPct >= 90;
                                        const isMed = fillPct >= 75;
                                        const badgeBg = isHigh ? '#FEF2F2' : isMed ? '#FFFBEB' : '#ECFDF5';
                                        const badgeColor = isHigh ? '#DC2626' : isMed ? '#D97706' : '#059669';
                                        const badgeBorder = isHigh ? '#FECACA' : isMed ? '#FDE68A' : '#A7F3D0';
                                        const progressFill = isHigh ? '#EF4444' : isMed ? '#F59E0B' : '#10B981';
                                        const first = b.schedules[0];

                                        return (
                                            <tr key={b.batchId} data-focus-id={b.batchId} style={{ borderBottom: '1px solid var(--cs-border)', transition: 'background 0.15s ease' }}>
                                                {/* Batch + Branch */}
                                                <td style={{ padding: '12px 10px', verticalAlign: 'middle' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                                        <div style={{
                                                            width: 38,
                                                            height: 38,
                                                            borderRadius: '10px',
                                                            background: 'linear-gradient(135deg, rgba(108,99,255,0.18) 0%, rgba(108,99,255,0.06) 100%)',
                                                            border: '1px solid rgba(108,99,255,0.25)',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            flexShrink: 0
                                                        }}>
                                                            <CalendarIcon size={18} color="var(--cs-primary)" />
                                                        </div>
                                                        <div>
                                                            <div style={{ fontWeight: 800, fontSize: '14px', color: 'var(--cs-text-primary)', letterSpacing: '-0.01em' }}>
                                                                {b.name}
                                                            </div>
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '3px' }}>
                                                                <span style={{
                                                                    fontSize: '11px',
                                                                    color: 'var(--cs-text-secondary)',
                                                                    background: 'var(--cs-surface-2)',
                                                                    padding: '1px 6px',
                                                                    borderRadius: '4px',
                                                                    border: '1px solid var(--cs-border)',
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    gap: '3px',
                                                                    fontWeight: 500
                                                                }}>
                                                                    <MapPin size={9} color="var(--cs-primary)" /> {b.branchName}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>

                                                {/* Course */}
                                                <td style={{ padding: '12px 10px', verticalAlign: 'middle' }}>
                                                    <span style={{
                                                        fontSize: '13px',
                                                        fontWeight: 700,
                                                        color: 'var(--cs-text-primary)'
                                                    }}>
                                                        {b.courseTitle}
                                                    </span>
                                                </td>

                                                {/* Instructor */}
                                                <td style={{ padding: '12px 10px', verticalAlign: 'middle' }}>
                                                    {b.instructorName ? (
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                                                            <div style={{
                                                                width: 28,
                                                                height: 28,
                                                                borderRadius: '50%',
                                                                background: 'linear-gradient(135deg, #6C63FF 0%, #8B5CF6 100%)',
                                                                color: '#ffffff',
                                                                fontSize: '10.5px',
                                                                fontWeight: 700,
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                flexShrink: 0,
                                                                boxShadow: '0 2px 4px rgba(108, 99, 255, 0.25)'
                                                            }}>
                                                                {initials(b.instructorName)}
                                                            </div>
                                                            <div style={{ minWidth: 0 }}>
                                                                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--cs-text-primary)', lineHeight: 1.3 }}>
                                                                    {b.instructorName}
                                                                </div>
                                                                {canAssignInstructor && !['completed', 'cancelled', 'inactive'].includes(b.status) && (
                                                                    <button type="button" onClick={() => setAssigningBatch(b)} aria-label={`Change ${L.teacherLower} of ${b.name}`}
                                                                        style={{ background: 'none', border: 'none', padding: 0, marginTop: '2px', fontSize: '11.5px', fontWeight: 600, color: 'var(--cs-primary)', cursor: 'pointer' }}>
                                                                        Change
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    ) : ['completed', 'cancelled', 'inactive'].includes(b.status) ? (
                                                        // A finished batch cannot get a teacher any more: no badge, no Assign button (QA BUG-039)
                                                        <span style={{ color: 'var(--cs-text-muted)', fontSize: '12px' }}>No {L.teacherLower}</span>
                                                    ) : (
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                            <span className="badge badge-warning" title={`No ${L.teacherLower} assigned yet`}>Unassigned {L.teacher}</span>
                                                            {canAssignInstructor && (
                                                                <button type="button" className="btn-secondary" style={{ padding: '3px 9px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                                                    onClick={() => setAssigningBatch(b)}>
                                                                    <UserPlus size={12} /> Assign
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>

                                                {/* Schedule */}
                                                <td style={{ padding: '12px 10px', verticalAlign: 'middle', minWidth: '150px' }}>
                                                    {first ? (
                                                        <div>
                                                            <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--cs-text-primary)', display: 'inline-flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap' }}>
                                                                <Clock size={12} color="var(--cs-primary)" style={{ flexShrink: 0 }} /> {first.startTime} – {first.endTime}
                                                            </div>
                                                            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '5px' }}>
                                                                {b.schedules.map((s, idx) => (
                                                                    <span key={idx} style={{
                                                                        fontSize: '10.5px',
                                                                        fontWeight: 600,
                                                                        color: 'var(--cs-text-secondary)',
                                                                        background: 'var(--cs-surface-2)',
                                                                        border: '1px solid var(--cs-border)',
                                                                        padding: '1px 6px',
                                                                        borderRadius: '4px',
                                                                        whiteSpace: 'nowrap',
                                                                    }}>
                                                                        {s.day}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <span style={{ color: 'var(--cs-text-muted)', fontSize: '12px' }}>—</span>
                                                    )}
                                                </td>

                                                {/* Venue / Room */}
                                                <td style={{ padding: '12px 10px', verticalAlign: 'middle' }}>
                                                    {b.room ? (
                                                        <span style={{
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: '5px',
                                                            fontSize: '12px',
                                                            fontWeight: 600,
                                                            padding: '3px 8px',
                                                            borderRadius: '6px',
                                                            background: 'var(--cs-surface-2)',
                                                            border: '1px solid var(--cs-border)',
                                                            color: 'var(--cs-text-primary)'
                                                        }}>
                                                            <MapPin size={11} color="var(--cs-primary)" /> {b.room}
                                                        </span>
                                                    ) : (
                                                        <span style={{ color: 'var(--cs-text-muted)', fontSize: '12px' }}>—</span>
                                                    )}
                                                </td>

                                                {/* Capacity Meter */}
                                                <td style={{ padding: '12px 10px', verticalAlign: 'middle' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '5px' }}>
                                                        <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--cs-text-primary)' }}>
                                                            {b.enrolledCount}
                                                        </span>
                                                        <span style={{ fontSize: '12px', color: 'var(--cs-text-muted)', fontWeight: 500 }}>
                                                            /{b.capacity}
                                                        </span>
                                                        <span style={{
                                                            fontSize: '10.5px',
                                                            fontWeight: 700,
                                                            padding: '1px 6px',
                                                            borderRadius: '10px',
                                                            background: badgeBg,
                                                            color: badgeColor,
                                                            border: `1px solid ${badgeBorder}`
                                                        }}>
                                                            {fillPct}%
                                                        </span>
                                                    </div>
                                                    <div style={{
                                                        width: '70px',
                                                        height: '6px',
                                                        borderRadius: '99px',
                                                        background: 'var(--cs-surface-2)',
                                                        border: '1px solid var(--cs-border)',
                                                        overflow: 'hidden'
                                                    }}>
                                                        <div style={{
                                                            width: `${Math.min(fillPct, 100)}%`,
                                                            height: '100%',
                                                            borderRadius: '99px',
                                                            background: progressFill,
                                                            transition: 'width 0.3s ease'
                                                        }} />
                                                    </div>
                                                </td>

                                                {/* Status Badge */}
                                                <td style={{ padding: '12px 10px', verticalAlign: 'middle', textAlign: 'center' }}>
                                                    <span style={{
                                                        fontSize: '11px',
                                                        fontWeight: 600,
                                                        padding: '3px 10px',
                                                        borderRadius: '20px',
                                                        background: b.status === 'active' ? '#ECFDF5' : 'var(--cs-surface-2)',
                                                        color: b.status === 'active' ? '#059669' : 'var(--cs-text-muted)',
                                                        border: b.status === 'active' ? '1px solid #A7F3D0' : '1px solid var(--cs-border)',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '5px',
                                                        whiteSpace: 'nowrap'
                                                    }}>
                                                        <span style={{ width: 6, height: 6, borderRadius: '50%', background: b.status === 'active' ? '#10B981' : '#9CA3AF' }} />
                                                        {b.status === 'active' ? 'Active' : b.status || 'Draft'}
                                                    </span>
                                                </td>

                                                {/* Action Edit Button */}
                                                {canManage && (
                                                    <td style={{ padding: '12px 10px', verticalAlign: 'middle', textAlign: 'right' }}>
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditBatch(b)}
                                                            style={{
                                                                width: '32px',
                                                                height: '32px',
                                                                padding: 0,
                                                                borderRadius: '8px',
                                                                cursor: 'pointer',
                                                                color: 'var(--cs-primary)',
                                                                background: 'rgba(108, 99, 255, 0.08)',
                                                                border: '1px solid rgba(108, 99, 255, 0.25)',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                transition: 'all 0.15s ease'
                                                            }}
                                                            onMouseEnter={e => (e.currentTarget.style.background = 'rgba(108, 99, 255, 0.2)')}
                                                            onMouseLeave={e => (e.currentTarget.style.background = 'rgba(108, 99, 255, 0.08)')}
                                                            title={`Edit ${b.name}`}
                                                            aria-label={`Edit ${b.name}`}
                                                        >
                                                            <Pencil size={13} />
                                                        </button>
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                    {totalBatches > 0 && (
                        <div style={{
                            padding: '12px 20px',
                            borderTop: '1px solid var(--cs-border)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '12px',
                            background: 'var(--cs-surface-1)'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '12.5px', color: 'var(--cs-text-secondary)', fontWeight: 500 }}>
                                    Showing <strong style={{ color: 'var(--cs-text-primary)' }}>{totalBatches === 0 ? 0 : startIndex + 1}–{endIndex}</strong> of{' '}
                                    <strong style={{ color: 'var(--cs-text-primary)' }}>{totalBatches}</strong> {totalBatches === 1 ? L.batchLower : L.batchesLower}
                                </span>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                                    <span>Rows per page:</span>
                                    <select
                                        className="cs-input"
                                        style={{ padding: '3px 8px', fontSize: '12px', width: 'auto', height: '30px', cursor: 'pointer' }}
                                        value={pageSize}
                                        onChange={(e) => {
                                            setPageSize(Number(e.target.value));
                                            setCurrentPage(1);
                                        }}
                                        aria-label={`${L.batches} per page`}
                                    >
                                        {[5, 10, 20, 50].map(opt => (
                                            <option key={opt} value={opt}>{opt}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <button
                                    type="button"
                                    className="btn-ghost"
                                    style={{
                                        padding: '6px 12px',
                                        fontSize: '12px',
                                        fontWeight: 600,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        border: '1px solid var(--cs-border)',
                                        borderRadius: '8px',
                                        cursor: safePage <= 1 ? 'not-allowed' : 'pointer',
                                        opacity: safePage <= 1 ? 0.4 : 1,
                                        background: 'var(--cs-surface-2)',
                                        color: 'var(--cs-text-primary)',
                                        transition: 'all 0.15s ease'
                                    }}
                                    disabled={safePage <= 1}
                                    onClick={() => setCurrentPage(Math.max(1, safePage - 1))}
                                >
                                    <ChevronLeft size={14} /> Prev
                                </button>

                                <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                                    {getVisiblePages(safePage, totalPages).map((p, idx) => {
                                        if (p === '...') {
                                            return <span key={`ellipsis-${idx}`} style={{ padding: '0 4px', color: 'var(--cs-text-muted)', fontSize: '12px' }}>...</span>;
                                        }
                                        const pageNum = Number(p);
                                        const isCurrent = pageNum === safePage;
                                        return (
                                            <button
                                                key={pageNum}
                                                type="button"
                                                onClick={() => setCurrentPage(pageNum)}
                                                style={{
                                                    minWidth: '32px',
                                                    height: '32px',
                                                    padding: '0 8px',
                                                    fontSize: '12.5px',
                                                    fontWeight: isCurrent ? 700 : 500,
                                                    borderRadius: '8px',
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
                                        padding: '6px 12px',
                                        fontSize: '12px',
                                        fontWeight: 600,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        border: '1px solid var(--cs-border)',
                                        borderRadius: '8px',
                                        cursor: safePage >= totalPages ? 'not-allowed' : 'pointer',
                                        opacity: safePage >= totalPages ? 0.4 : 1,
                                        background: 'var(--cs-surface-2)',
                                        color: 'var(--cs-text-primary)',
                                        transition: 'all 0.15s ease'
                                    }}
                                    disabled={safePage >= totalPages}
                                    onClick={() => setCurrentPage(Math.min(totalPages, safePage + 1))}
                                >
                                    Next <ChevronRight size={14} />
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            ) : (
                // Compact timetable: sessions of a day are grouped by time, each is a two-line row, and a long day scrolls
                // inside its own column instead of making the page very long
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(205px, 1fr))', gap: '12px', width: '100%', alignItems: 'start' }}>
                    {WEEKDAYS.map(day => {
                        const sessions = filteredBatches
                            .flatMap(b => b.schedules.filter(s => s.weekday === day.num).map(s => ({ ...s, batch: b })))
                            .sort((a, b) => a.startKey.localeCompare(b.startKey) || a.batch.name.localeCompare(b.batch.name));
                        const slots: Array<{ key: string; label: string; items: typeof sessions }> = [];
                        for (const s of sessions) {
                            const key = `${s.startTime}-${s.endTime}`;
                            const last = slots[slots.length - 1];
                            if (last && last.key === key) last.items.push(s);
                            else slots.push({ key, label: `${s.startTime} – ${s.endTime}`, items: [s] });
                        }
                        return (
                            <div key={day.name} className="cs-card" style={{ padding: '14px 14px 10px', borderRadius: '14px', border: '1px solid var(--cs-border)', boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                                    <span style={{ fontSize: '14px', fontWeight: 800, color: 'var(--cs-text-primary)' }}>{day.name}</span>
                                    <span style={{
                                        fontSize: '11px', fontWeight: 600, padding: '2px 8px', borderRadius: '10px',
                                        background: sessions.length > 0 ? 'rgba(108, 99, 255, 0.1)' : 'var(--cs-surface-2)',
                                        color: sessions.length > 0 ? 'var(--cs-primary)' : 'var(--cs-text-muted)'
                                    }}>
                                        {sessions.length} {sessions.length === 1 ? 'session' : 'sessions'}
                                    </span>
                                </div>
                                {sessions.length === 0 && <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', textAlign: 'center', padding: '10px 0' }}>No sessions</div>}
                                {sessions.length > 0 && (
                                    <div className="cs-week-col" style={{ maxHeight: '440px', overflowY: 'auto', scrollbarWidth: 'thin', marginRight: '-6px', paddingRight: '6px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                        {slots.map(slot => (
                                            <div key={slot.key}>
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: '5px', position: 'sticky', top: 0, background: 'var(--cs-surface)', paddingBottom: '2px', zIndex: 1 }}>
                                                    <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--cs-text-primary)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                        <Clock size={11} color="var(--cs-primary)" /> {slot.label}
                                                    </span>
                                                    {slot.items.length > 1 && <span style={{ fontSize: '10.5px', fontWeight: 600, color: 'var(--cs-text-muted)' }}>{slot.items.length}</span>}
                                                </div>
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                                    {slot.items.map(s => (
                                                        <button
                                                            type="button"
                                                            key={`${s.batch.batchId}-${s.startKey}-${s.weekday}`}
                                                            onClick={() => openEditBatch(s.batch)}
                                                            className="cs-week-item"
                                                            title={`${s.batch.name} · ${s.batch.courseTitle} · ${s.batch.room ?? s.batch.branchName} · ${s.sessionType} — click to edit`}
                                                            style={{
                                                                textAlign: 'left', width: '100%', minWidth: 0, background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)',
                                                                borderLeft: '3px solid var(--cs-primary)', borderRadius: '8px', padding: '6px 9px', cursor: 'pointer',
                                                            }}
                                                        >
                                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                                                <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--cs-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.batch.name}</span>
                                                                <Pencil size={11} className="cs-week-edit" style={{ flexShrink: 0, color: 'var(--cs-primary)' }} />
                                                            </div>
                                                            <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '1px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                                <span style={{ color: 'var(--cs-primary)', fontWeight: 600 }}>{s.batch.courseTitle}</span>
                                                                {' · '}{s.batch.room ?? s.batch.branchName}
                                                            </div>
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                    <style>{`.cs-week-item{transition:border-color .15s,background .15s}.cs-week-item:hover{border-color:rgba(108,99,255,.45)!important;background:rgba(108,99,255,.06)!important}.cs-week-item .cs-week-edit{opacity:0;transition:opacity .15s}.cs-week-item:hover .cs-week-edit,.cs-week-item:focus-visible .cs-week-edit{opacity:1}`}</style>
                </div>
            )}

            {/* Add Batch Modal */}
            {assigningBatch && (
                <AssignInstructorModal batch={assigningBatch} onClose={() => setAssigningBatch(null)} onSaved={reload} />
            )}
            {showAddBatch && (
                <Modal title={batchForm.batchId ? `Edit ${L.batch}: ${batchForm.name}` : `Add New ${L.batch}`} onClose={() => setShowAddBatch(false)} maxWidth="700px">
                    <form onSubmit={submitBatch} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                        {/* minmax(0, 1fr): a long program name is cut with "…" instead of widening its column over Branch */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '12px', alignItems: 'start' }}>
                            <div>
                                <label className="cs-label">Branch <span style={{ color: '#EF4444' }}>*</span></label>
                                <select
                                    className="cs-input"
                                    required
                                    disabled={branchScoped}
                                    style={branchScoped ? { background: 'var(--cs-surface-2)', cursor: 'not-allowed' } : {}}
                                    value={batchForm.branchId}
                                    onChange={e => {
                                        const newBranchId = e.target.value;
                                        const currentCourse = courses?.find(c => c.courseId === batchForm.courseId);
                                        const currentCourseMatches = currentCourse && (!currentCourse.branchId || currentCourse.branchId === newBranchId);
                                        const nextCourseId = currentCourseMatches
                                            ? batchForm.courseId
                                            : (courses?.find(c => c.branchId === newBranchId)?.courseId
                                                ?? courses?.find(c => !c.branchId)?.courseId
                                                ?? '');
                                        const currentTeacher = staffList?.find(s => s.userId === batchForm.instructorUserId);
                                        const keepTeacher = !currentTeacher?.branchId || currentTeacher.branchId === newBranchId;
                                        setBatchForm({
                                            ...batchForm,
                                            branchId: newBranchId,
                                            courseId: nextCourseId,
                                            startDate: fitStart(nextCourseId, batchForm.startDate),
                                            instructorUserId: keepTeacher ? batchForm.instructorUserId : '',
                                        });
                                    }}
                                >
                                    {branchChoices.map(b => (
                                        <option key={b.branchId} value={b.branchId}>{b.name}</option>
                                    ))}
                                </select>
                                {courseBranchId && (
                                    <div style={{ fontSize: '11px', marginTop: '3px', color: branchMismatch ? '#B45309' : 'var(--cs-text-muted)' }}>
                                        {branchMismatch ? `This ${L.courseLower} belongs to ${courses?.find(c => c.courseId === batchForm.courseId)?.branchName}. Select that branch to move the ${L.batchLower} there.` : `Branch of the selected ${L.courseLower}.`}
                                    </div>
                                )}
                            </div>
                            <div>
                                <label className="cs-label">{L.course} <span style={{ color: '#EF4444' }}>*</span></label>
                                {/* Styled menu: opens inside the form at the field's width, long program names wrap (a native list grew past the dialog) */}
                                <SelectMenu
                                    label={L.course}
                                    placeholder={`Select ${L.course}`}
                                    required
                                    value={batchForm.courseId}
                                    options={courseChoices.map(c => ({ value: c.courseId, label: `${c.title} (${c.code})` }))}
                                    onChange={newCourseId => {
                                        const nextBranchId = branchOf(newCourseId) ?? (batchForm.branchId || viewBranchId || workspace?.branches?.[0]?.branchId || '');
                                        const currentTeacher = staffList?.find(s => s.userId === batchForm.instructorUserId);
                                        const keepTeacher = !nextBranchId || !currentTeacher?.branchId || currentTeacher.branchId === nextBranchId;
                                        setBatchForm({
                                            ...batchForm,
                                            courseId: newCourseId,
                                            startDate: fitStart(newCourseId, batchForm.startDate),
                                            branchId: nextBranchId,
                                            instructorUserId: keepTeacher ? batchForm.instructorUserId : '',
                                        });
                                    }}
                                />
                            </div>
                        </div>

                        <div>
                            <label className="cs-label">{L.batch} Name <span style={{ color: '#EF4444' }}>*</span></label>
                            <input
                                className="cs-input"
                                required
                                minLength={2}
                                maxLength={150}
                                placeholder={`e.g. Morning ${L.batch} A`}
                                value={batchForm.name}
                                onChange={e => setBatchForm({ ...batchForm, name: e.target.value })}
                                onBlur={batchV.touch('name')}
                                style={invalidStyle(batchV.error('name'))}
                            />
                            <FieldError message={batchV.error('name')} />
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                            <div>
                                <label className="cs-label">{L.teacher}</label>
                                <select
                                    className="cs-input"
                                    value={batchForm.instructorUserId}
                                    onChange={e => setBatchForm({ ...batchForm, instructorUserId: e.target.value })}
                                >
                                    <option value="">Unassigned (assign later)</option>
                                    {instructors.map(inst => (
                                        <option key={inst.userId} value={inst.userId}>{inst.fullName} ({inst.role})</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="cs-label">{L.classroom}</label>
                                <input
                                    className="cs-input"
                                    maxLength={100}
                                    placeholder={roomPlaceholder}
                                    value={batchForm.room}
                                    onChange={e => setBatchForm({ ...batchForm, room: e.target.value })}
                                />
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                            <div>
                                <label className="cs-label">{L.student} Capacity</label>
                                <input
                                    className="cs-input"
                                    type="number"
                                    min={Math.max(1, editingEnrolled)}
                                    max="1000"
                                    step="1"
                                    required
                                    value={batchForm.capacity}
                                    onChange={e => setBatchForm({ ...batchForm, capacity: e.target.value })}
                                    onBlur={batchV.touch('capacity')}
                                    style={invalidStyle(batchV.error('capacity'))}
                                />
                                {/* Shown as soon as it applies: lowering capacity below enrolment is refused */}
                                <FieldError message={batchV.error('capacity') ?? notBelowEnrolled(batchForm.capacity)} />
                                {editingEnrolled > 0 && !batchV.error('capacity') && !notBelowEnrolled(batchForm.capacity) && (
                                    <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '3px' }}>{editingEnrolled} enrolled</div>
                                )}
                            </div>
                            <div>
                                <label className="cs-label">Start Date <span style={{ color: '#EF4444' }}>*</span></label>
                                {(() => {
                                    // A batch cannot start before its program (the API refuses it too). As in the API, an older batch
                                    // keeps its saved date: the rule applies when the date or the program is changed (QA-A-22)
                                    const saved = batchForm.batchId ? batches?.find(b => b.batchId === batchForm.batchId) : undefined;
                                    const keepsSaved = Boolean(saved && (saved.startDate?.split('T')[0] ?? '') === batchForm.startDate
                                        && (!saved.courseId || saved.courseId === batchForm.courseId));
                                    const programStart = keepsSaved ? '' : courses?.find(c => c.courseId === batchForm.courseId)?.startDate?.slice(0, 10) || '';
                                    const early = Boolean(programStart && batchForm.startDate && batchForm.startDate < programStart);
                                    return (
                                        <>
                                            <input
                                                className="cs-input"
                                                type="date"
                                                required
                                                min={programStart || undefined}
                                                value={batchForm.startDate}
                                                onChange={e => setBatchForm({ ...batchForm, startDate: e.target.value })}
                                                style={early ? { borderColor: '#EF4444' } : undefined}
                                            />
                                            {programStart && (
                                                <div style={{ fontSize: '11px', marginTop: '3px', color: early ? '#B91C1C' : 'var(--cs-text-muted)' }}>
                                                    {early ? `Must be on or after ${new Date(`${programStart}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}, when the ${L.courseLower} starts.`
                                                        : `${L.course} starts ${new Date(`${programStart}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`}
                                                </div>
                                            )}
                                        </>
                                    );
                                })()}
                            </div>
                            <div>
                                <label className="cs-label">Status</label>
                                <select
                                    className="cs-input"
                                    value={batchForm.status}
                                    onChange={e => setBatchForm({ ...batchForm, status: e.target.value })}
                                >
                                    <option value="active">Active</option>
                                    <option value="upcoming">Upcoming</option>
                                    <option value="completed">Completed</option>
                                </select>
                            </div>
                        </div>

                        {/* Weekly Schedule Section */}
                        <div style={{ borderTop: '1px solid var(--cs-border)', paddingTop: '12px', marginTop: '4px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                <label className="cs-label" style={{ margin: 0, fontWeight: 700 }}>Weekly Schedule</label>
                                <button
                                    type="button"
                                    onClick={addScheduleRow}
                                    style={{
                                        background: 'none',
                                        border: 'none',
                                        color: 'var(--cs-primary)',
                                        fontSize: '12px',
                                        fontWeight: 600,
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        cursor: 'pointer'
                                    }}
                                >
                                    <Plus size={13} /> Add Session Day
                                </button>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                {batchForm.schedules.map((sch, idx) => (
                                    <div key={idx}>
                                    <div style={{
                                        display: 'grid',
                                        gridTemplateColumns: '1.4fr 1fr 1fr 1fr auto',
                                        gap: '8px',
                                        alignItems: 'center',
                                        background: 'var(--cs-surface-2)',
                                        padding: '8px 10px',
                                        borderRadius: '8px',
                                        border: '1px solid var(--cs-border)'
                                    }}>
                                        <div>
                                            <select
                                                className="cs-input"
                                                style={{ height: '32px', fontSize: '12px', padding: '0 6px' }}
                                                value={sch.weekday}
                                                onChange={e => updateScheduleRow(idx, 'weekday', Number(e.target.value))}
                                            >
                                                {WEEKDAYS.map(w => (
                                                    <option key={w.num} value={w.num}>{w.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <input
                                                className="cs-input"
                                                type="time"
                                                style={{ height: '32px', fontSize: '12px', padding: '0 6px' }}
                                                value={sch.startTime}
                                                onChange={e => updateScheduleRow(idx, 'startTime', e.target.value)}
                                            />
                                        </div>
                                        <div>
                                            <input
                                                className="cs-input"
                                                type="time"
                                                style={{ height: '32px', fontSize: '12px', padding: '0 6px' }}
                                                value={sch.endTime}
                                                onChange={e => updateScheduleRow(idx, 'endTime', e.target.value)}
                                            />
                                        </div>
                                        <div>
                                            {(() => {
                                                const presetTypes = ['Class', 'Intensive', 'Seminar', 'Ensemble', 'Rehearsal', 'Match Practice'];
                                                const isOther = !presetTypes.includes(sch.sessionType);
                                                return (
                                                    <>
                                                        <select
                                                            className="cs-input"
                                                            style={{ height: '32px', fontSize: '12px', padding: '0 6px' }}
                                                            value={isOther ? '__other__' : sch.sessionType}
                                                            onChange={e => {
                                                                if (e.target.value === '__other__') {
                                                                    updateScheduleRow(idx, 'sessionType', '');
                                                                } else {
                                                                    updateScheduleRow(idx, 'sessionType', e.target.value);
                                                                }
                                                            }}
                                                        >
                                                            <option value="Class">{L.session}</option>
                                                            <option value="Intensive">Intensive</option>
                                                            {(category === 'tuition' || sch.sessionType === 'Seminar') && <option value="Seminar">Seminar</option>}
                                                            {(category === 'sports' || sch.sessionType === 'Match Practice') && <option value="Match Practice">Match Practice</option>}
                                                            {(showPerformanceTypes || sch.sessionType === 'Ensemble') && <option value="Ensemble">Ensemble</option>}
                                                            {(showPerformanceTypes || sch.sessionType === 'Rehearsal') && <option value="Rehearsal">Rehearsal</option>}
                                                            <option value="__other__">Other…</option>
                                                        </select>
                                                        {isOther && (
                                                            <input
                                                                className="cs-input"
                                                                required
                                                                autoFocus
                                                                maxLength={50}
                                                                placeholder="Enter type"
                                                                style={{ height: '30px', fontSize: '12px', padding: '0 6px', marginTop: '4px' }}
                                                                value={sch.sessionType}
                                                                onChange={e => updateScheduleRow(idx, 'sessionType', e.target.value)}
                                                            />
                                                        )}
                                                    </>
                                                );
                                            })()}
                                        </div>
                                        <div>
                                            {batchForm.schedules.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => removeScheduleRow(idx)}
                                                    style={{
                                                        background: 'none',
                                                        border: 'none',
                                                        color: 'var(--cs-danger)',
                                                        cursor: 'pointer',
                                                        padding: '4px',
                                                        display: 'flex',
                                                        alignItems: 'center'
                                                    }}
                                                    title="Remove Session"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                    <FieldError message={scheduleErrors[idx]} />
                                    </div>
                                ))}
                            </div>
                        </div>

                        {formError && <div style={{ color: 'var(--cs-danger)', fontSize: '13px' }}>{formError}</div>}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                            <button className="btn-secondary" type="button" onClick={() => setShowAddBatch(false)}>Cancel</button>
                            <button className="btn-primary" type="submit" disabled={saving || !batchForm.name || !batchForm.courseId}>
                                {saving ? (batchForm.batchId ? 'Saving…' : 'Creating…') : (batchForm.batchId ? 'Save Changes' : L.batchesCreateButton)}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}
        </div>
    );
}

export default function BatchesPage() {
    const L = useLabels();
    return (
        <>
            <Topbar title={L.batchesPageTitle} subtitle={L.batchesPageSubtitle} />
            <Suspense fallback={<PageState error={null} />}>
                <BatchesContent />
            </Suspense>
        </>
    );
}
