'use client';
import Topbar from '@/components/Topbar';
import { useState, useEffect, useMemo, useCallback } from 'react';
import { useLabels } from '@/academy-categories/labels';
import { useAcademyCategory } from '@/academy-categories/CategoryContext';
import {
    Calendar,
    CalendarDays,
    CalendarRange,
    Users,
    CheckCircle2,
    XCircle,
    Clock,
    AlertCircle,
    Search,
    Download,
    Printer,
    Briefcase,
    GraduationCap,
    Save,
    History,
    User,
} from 'lucide-react';
import { localToday } from '@/lib/installments';
import { api, useApi, initials } from '@/lib/api';
import { can, useSession } from '@/lib/session';
import { useWorkspace } from '@/lib/workspace';
import { VerificationQueue } from '@/components/ConsumptionReview';
import AttendanceWeeklyView from './AttendanceWeeklyView';
import AttendanceCalendarView from './AttendanceCalendarView';
import PaginationBar from './PaginationBar';
import {
    ALL_STATUSES,
    STATUS_META,
    exportToCsv,
    type AttendanceStatus,
    type IndividualStaffMonthlyResponse,
    type IndividualStudentMonthlyResponse,
    type MonthlyGroupDay,
    type StaffDailyRow,
    type StaffWeeklyResponse,
    type StudentDailyRow,
    type StudentWeeklyResponse,
    type SummaryCounts,
} from './types';

interface CourseItem {
    courseId: string;
    title: string;
    code: string;
    branchId?: string | null;
    subjects?: Array<{ subjectId: string; name: string }>;
}

interface BatchItem {
    batchId: string;
    name: string;
    courseId?: string;
    courseTitle?: string;
    branchId?: string | null;
    branchName?: string;
}

function getMondayOfWeek(dateStr: string): string {
    const d = new Date(`${dateStr}T00:00:00Z`);
    const day = d.getUTCDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setUTCDate(d.getUTCDate() + diff);
    return d.toISOString().slice(0, 10);
}

function addDays(dateStr: string, days: number): string {
    const d = new Date(`${dateStr}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

export default function AttendancePage() {
    const L = useLabels();
    // Sports academies take attendance for the whole batch: no per-sport (subject) filter
    const { category } = useAcademyCategory();
    const showSubjectFilter = category !== 'sports';
    const session = useSession();
    const { workspace, currency } = useWorkspace();
    const canMark = can(session, 'attendance.write');
    // Teachers and front-desk staff have no Staff Attendance tab (the API refuses them, QA BUG-S-05)
    const isInstructor = session?.session.role === 'Instructor' || session?.session.role === 'Staff';
    const branchScoped = Boolean(session?.session.branchId);
    const today = localToday();

    // Primary tabs & view mode
    const [activeTab, setActiveTab] = useState<'student' | 'staff'>('student');
    const [viewMode, setViewMode] = useState<'daily' | 'weekly' | 'monthly'>('daily');

    // Shared persistent filters
    const [branchFilter, setBranchFilter] = useState<string>(() => session?.session.branchId || session?.selectedBranchId || 'all');
    const [courseFilter, setCourseFilter] = useState<string>('all');
    const [batchFilter, setBatchFilter] = useState<string>('all');
    const [subjectFilter, setSubjectFilter] = useState<string>('all');
    const [departmentFilter, setDepartmentFilter] = useState<string>('all');
    const [searchQuery, setSearchQuery] = useState<string>('');

    // Date / Week / Month selectors
    const [selectedDate, setSelectedDate] = useState<string>(today);
    const [weekFrom, setWeekFrom] = useState<string>(() => getMondayOfWeek(today));
    const [selectedMonth, setSelectedMonth] = useState<string>(() => today.slice(0, 7));

    // Individual selection in Monthly view
    const [selectedStudentId, setSelectedStudentId] = useState<string>('');
    const [selectedStaffId, setSelectedStaffId] = useState<string>('');

    // Reference data
    const { data: courses } = useApi<CourseItem[]>('/courses?branchId=all');
    const { data: batches } = useApi<BatchItem[]>('/batches?branchId=all');
    const branches = workspace?.branches ?? [];

    // Derived cascading filter options
    const courseOptions = useMemo(() => {
        return (courses ?? []).filter(c => branchFilter === 'all' || !c.branchId || c.branchId === branchFilter);
    }, [courses, branchFilter]);

    const batchOptions = useMemo(() => {
        return (batches ?? []).filter(b => {
            if (branchFilter !== 'all' && b.branchId && b.branchId !== branchFilter) return false;
            if (courseFilter !== 'all' && b.courseId !== courseFilter) return false;
            return true;
        });
    }, [batches, branchFilter, courseFilter]);

    const subjectOptions = useMemo(() => {
        if (courseFilter !== 'all') {
            return courses?.find(c => c.courseId === courseFilter)?.subjects ?? [];
        }
        if (batchFilter !== 'all') {
            const b = batches?.find(x => x.batchId === batchFilter);
            if (b?.courseId) return courses?.find(c => c.courseId === b.courseId)?.subjects ?? [];
        }
        return [];
    }, [courses, batches, courseFilter, batchFilter]);

    // Reset invalid child filters when parent changes
    useEffect(() => {
        if (courseFilter !== 'all' && !courseOptions.some(c => c.courseId === courseFilter)) {
            setCourseFilter('all');
        }
    }, [courseOptions, courseFilter]);

    useEffect(() => {
        if (batchFilter !== 'all' && !batchOptions.some(b => b.batchId === batchFilter)) {
            setBatchFilter('all');
        }
    }, [batchOptions, batchFilter]);

    useEffect(() => {
        if (subjectFilter !== 'all' && !subjectOptions.some(s => s.subjectId === subjectFilter)) {
            setSubjectFilter('all');
        }
    }, [subjectOptions, subjectFilter]);

    // Data state
    const DAILY_PAGE_SIZE = 6;
    const [dailyPage, setDailyPage] = useState(1);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    // Daily student state
    const [studentDailyRows, setStudentDailyRows] = useState<StudentDailyRow[]>([]);
    const [studentDailySummary, setStudentDailySummary] = useState<SummaryCounts>({ totalMembers: 0, present: 0, absent: 0, late: 0, halfDay: 0, onLeave: 0, notMarked: 0 });
    const [studentEdits, setStudentEdits] = useState<Record<string, { status: AttendanceStatus | null; remarks: string }>>({});
    const [selectedRowKeys, setSelectedRowKeys] = useState<Set<string>>(new Set());

    // Daily staff state
    const [staffDailyRows, setStaffDailyRows] = useState<StaffDailyRow[]>([]);
    const [staffDailySummary, setStaffDailySummary] = useState<SummaryCounts>({ totalMembers: 0, present: 0, absent: 0, late: 0, halfDay: 0, onLeave: 0, notMarked: 0 });
    const [staffEdits, setStaffEdits] = useState<Record<string, { status: AttendanceStatus | null; checkInTime: string; checkOutTime: string; remarks: string }>>({});
    const [selectedStaffKeys, setSelectedStaffKeys] = useState<Set<string>>(new Set());

    // Weekly state
    const [studentWeekly, setStudentWeekly] = useState<StudentWeeklyResponse | null>(null);
    const [staffWeekly, setStaffWeekly] = useState<StaffWeeklyResponse | null>(null);

    // Monthly state
    const [groupMonthDays, setGroupMonthDays] = useState<MonthlyGroupDay[]>([]);
    const [individualStudentMonth, setIndividualStudentMonth] = useState<IndividualStudentMonthlyResponse | null>(null);
    const [individualStaffMonth, setIndividualStaffMonth] = useState<IndividualStaffMonthlyResponse | null>(null);

    const weekTo = useMemo(() => addDays(weekFrom, 6), [weekFrom]);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const qs = new URLSearchParams();
            if (branchFilter !== 'all') qs.set('branchId', branchFilter);
            if (activeTab === 'student') {
                if (courseFilter !== 'all') qs.set('courseId', courseFilter);
                if (batchFilter !== 'all') qs.set('batchId', batchFilter);
                if (subjectFilter !== 'all') qs.set('subjectId', subjectFilter);

                if (viewMode === 'daily') {
                    qs.set('mode', 'student-daily');
                    qs.set('date', selectedDate);
                    const res = await api<{ date: string; summary: SummaryCounts; students: StudentDailyRow[] }>(`/attendance?${qs.toString()}`);
                    setStudentDailyRows(res.students ?? []);
                    setStudentDailySummary(res.summary);
                    const init: Record<string, { status: AttendanceStatus | null; remarks: string }> = {};
                    for (const s of res.students ?? []) {
                        init[`${s.batchId}:${s.studentId}`] = { status: s.status, remarks: s.remarks ?? '' };
                    }
                    setStudentEdits(init);
                    setSelectedRowKeys(new Set());
                } else if (viewMode === 'weekly') {
                    qs.set('mode', 'student-weekly');
                    qs.set('from', weekFrom);
                    qs.set('to', weekTo);
                    const res = await api<StudentWeeklyResponse>(`/attendance?${qs.toString()}`);
                    setStudentWeekly(res);
                } else {
                    qs.set('mode', 'student-monthly');
                    qs.set('month', selectedMonth);
                    if (selectedStudentId) qs.set('studentId', selectedStudentId);
                    const res = await api<({ mode: 'group'; days: MonthlyGroupDay[] } | IndividualStudentMonthlyResponse)>(`/attendance?${qs.toString()}`);
                    if (res.mode === 'individual') {
                        setIndividualStudentMonth(res);
                    } else {
                        setIndividualStudentMonth(null);
                        setGroupMonthDays(res.days ?? []);
                    }
                }
            } else {
                if (viewMode === 'daily') {
                    qs.set('mode', 'staff-daily');
                    qs.set('date', selectedDate);
                    const res = await api<{ summary: SummaryCounts; staff: StaffDailyRow[] }>(`/attendance?${qs.toString()}`);
                    setStaffDailyRows(res.staff ?? []);
                    setStaffDailySummary(res.summary);
                    const init: Record<string, { status: AttendanceStatus | null; checkInTime: string; checkOutTime: string; remarks: string }> = {};
                    for (const s of res.staff ?? []) {
                        init[s.userId] = {
                            status: s.status,
                            checkInTime: s.checkInTime ?? '',
                            checkOutTime: s.checkOutTime ?? '',
                            remarks: s.remarks ?? '',
                        };
                    }
                    setStaffEdits(init);
                    setSelectedStaffKeys(new Set());
                } else if (viewMode === 'weekly') {
                    qs.set('mode', 'staff-weekly');
                    qs.set('from', weekFrom);
                    qs.set('to', weekTo);
                    const res = await api<StaffWeeklyResponse>(`/attendance?${qs.toString()}`);
                    setStaffWeekly(res);
                } else {
                    qs.set('mode', 'staff-monthly');
                    qs.set('month', selectedMonth);
                    if (selectedStaffId) qs.set('userId', selectedStaffId);
                    const res = await api<({ mode: 'group'; days: MonthlyGroupDay[] } | IndividualStaffMonthlyResponse)>(`/attendance?${qs.toString()}`);
                    if (res.mode === 'individual') {
                        setIndividualStaffMonth(res);
                    } else {
                        setIndividualStaffMonth(null);
                        setGroupMonthDays(res.days ?? []);
                    }
                }
            }
        } catch (err) {
            setBanner({ type: 'error', text: (err as Error).message });
        } finally {
            setLoading(false);
        }
    }, [activeTab, viewMode, branchFilter, courseFilter, batchFilter, subjectFilter, selectedDate, weekFrom, weekTo, selectedMonth, selectedStudentId, selectedStaffId]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    // Keep student/staff options populated and in sync with filters for Monthly Individual dropdown
    useEffect(() => {
        if (viewMode === 'monthly' && activeTab === 'student') {
            const qs = new URLSearchParams({ mode: 'student-daily', date: selectedDate });
            if (branchFilter !== 'all') qs.set('branchId', branchFilter);
            if (courseFilter !== 'all') qs.set('courseId', courseFilter);
            if (batchFilter !== 'all') qs.set('batchId', batchFilter);
            api<{ students: StudentDailyRow[] }>(`/attendance?${qs.toString()}`)
                .then(res => setStudentDailyRows(res.students ?? []))
                .catch(() => {});
        }
        if (viewMode === 'monthly' && activeTab === 'staff' && !isInstructor) {
            const qs = new URLSearchParams({ mode: 'staff-daily', date: selectedDate });
            if (branchFilter !== 'all') qs.set('branchId', branchFilter);
            api<{ staff: StaffDailyRow[] }>(`/attendance?${qs.toString()}`)
                .then(res => setStaffDailyRows(res.staff ?? []))
                .catch(() => {});
        }
    }, [viewMode, activeTab, branchFilter, courseFilter, batchFilter, selectedDate, isInstructor]);

    const q = searchQuery.trim().toLowerCase();
    const filteredStudentDaily = useMemo(() => {
        return studentDailyRows.filter(
            s => !q || s.name.toLowerCase().includes(q) || s.enrollmentNumber.toLowerCase().includes(q)
        );
    }, [studentDailyRows, q]);

    const paginatedStudentDaily = useMemo(() => {
        const start = (dailyPage - 1) * DAILY_PAGE_SIZE;
        return filteredStudentDaily.slice(start, start + DAILY_PAGE_SIZE);
    }, [filteredStudentDaily, dailyPage]);

    const staffDepartments = useMemo(() => {
        return [...new Set(staffDailyRows.map(s => s.title || s.role).filter(Boolean))].sort();
    }, [staffDailyRows]);

    const filteredStaffDaily = useMemo(() => {
        return staffDailyRows.filter(s => {
            if (departmentFilter !== 'all' && (s.title || s.role) !== departmentFilter) return false;
            if (q && !s.name.toLowerCase().includes(q) && !s.membershipId.toLowerCase().includes(q) && !s.title.toLowerCase().includes(q)) return false;
            return true;
        });
    }, [staffDailyRows, departmentFilter, q]);

    const paginatedStaffDaily = useMemo(() => {
        const start = (dailyPage - 1) * DAILY_PAGE_SIZE;
        return filteredStaffDaily.slice(start, start + DAILY_PAGE_SIZE);
    }, [filteredStaffDaily, dailyPage]);

    useEffect(() => {
        setDailyPage(1);
    }, [activeTab, viewMode, branchFilter, courseFilter, batchFilter, subjectFilter, departmentFilter, searchQuery, selectedDate]);

    // Live summary cards based on active tab & view
    const activeSummary: SummaryCounts = useMemo(() => {
        if (activeTab === 'student') {
            if (viewMode === 'daily') return studentDailySummary;
            if (viewMode === 'monthly' && selectedStudentId && individualStudentMonth) return individualStudentMonth.summary;
            if (viewMode === 'monthly') {
                return groupMonthDays.reduce<SummaryCounts>(
                    (acc, d) => ({
                        totalMembers: Math.max(acc.totalMembers, d.totalEligible),
                        present: acc.present + d.present,
                        absent: acc.absent + d.absent,
                        late: acc.late + d.late,
                        halfDay: acc.halfDay + d.halfDay,
                        onLeave: acc.onLeave + d.onLeave,
                        notMarked: acc.notMarked + d.notMarked,
                    }),
                    { totalMembers: 0, present: 0, absent: 0, late: 0, halfDay: 0, onLeave: 0, notMarked: 0 }
                );
            }
            if (viewMode === 'weekly' && studentWeekly) {
                return studentWeekly.students.reduce<SummaryCounts>(
                    (acc, s) => ({
                        totalMembers: studentWeekly.students.length,
                        present: acc.present + s.summary.present,
                        absent: acc.absent + s.summary.absent,
                        late: acc.late + s.summary.late,
                        halfDay: acc.halfDay + s.summary.halfDay,
                        onLeave: acc.onLeave + s.summary.onLeave,
                        notMarked: acc.notMarked + s.summary.notMarked,
                    }),
                    { totalMembers: studentWeekly.students.length, present: 0, absent: 0, late: 0, halfDay: 0, onLeave: 0, notMarked: 0 }
                );
            }
            return studentDailySummary;
        } else {
            if (viewMode === 'daily') return staffDailySummary;
            if (viewMode === 'monthly' && selectedStaffId && individualStaffMonth) return individualStaffMonth.summary;
            if (viewMode === 'monthly') {
                return groupMonthDays.reduce<SummaryCounts>(
                    (acc, d) => ({
                        totalMembers: Math.max(acc.totalMembers, d.totalEligible),
                        present: acc.present + d.present,
                        absent: acc.absent + d.absent,
                        late: acc.late + d.late,
                        halfDay: acc.halfDay + d.halfDay,
                        onLeave: acc.onLeave + d.onLeave,
                        notMarked: acc.notMarked + d.notMarked,
                    }),
                    { totalMembers: 0, present: 0, absent: 0, late: 0, halfDay: 0, onLeave: 0, notMarked: 0 }
                );
            }
            if (viewMode === 'weekly' && staffWeekly) {
                return staffWeekly.staff.reduce<SummaryCounts>(
                    (acc, s) => ({
                        totalMembers: staffWeekly.staff.length,
                        present: acc.present + s.summary.present,
                        absent: acc.absent + s.summary.absent,
                        late: acc.late + s.summary.late,
                        halfDay: acc.halfDay + s.summary.halfDay,
                        onLeave: acc.onLeave + s.summary.onLeave,
                        notMarked: acc.notMarked + s.summary.notMarked,
                    }),
                    { totalMembers: staffWeekly.staff.length, present: 0, absent: 0, late: 0, halfDay: 0, onLeave: 0, notMarked: 0 }
                );
            }
            return staffDailySummary;
        }
    }, [activeTab, viewMode, studentDailySummary, staffDailySummary, selectedStudentId, individualStudentMonth, selectedStaffId, individualStaffMonth, groupMonthDays, studentWeekly, staffWeekly]);

    // Save Student Daily Attendance (single row or all modified/marked rows)
    const saveStudentRows = async (rowsToSave: StudentDailyRow[]) => {
        if (rowsToSave.length === 0) return;
        setSaving(true);
        setBanner(null);
        try {
            const byBatch = new Map<string, Array<{ studentId: string; status: string; remarks: string | null }>>();
            for (const row of rowsToSave) {
                const edit = studentEdits[`${row.batchId}:${row.studentId}`];
                const status = edit?.status ?? row.status ?? 'present';
                // Trimmed like the server does; a blank note is saved as no note
                const remarks = (edit?.remarks ?? row.remarks ?? '').trim() || null;
                if (!byBatch.has(row.batchId)) byBatch.set(row.batchId, []);
                byBatch.get(row.batchId)!.push({ studentId: row.studentId, status, remarks });
            }
            for (const [batchId, records] of byBatch.entries()) {
                await api('/attendance', {
                    method: 'POST',
                    body: JSON.stringify({
                        batchId,
                        sessionDate: selectedDate,
                        subjectId: subjectFilter !== 'all' ? subjectFilter : undefined,
                        records,
                    }),
                });
            }
            setBanner({ type: 'success', text: `Saved attendance for ${rowsToSave.length} ${L.studentLower}(s) on ${selectedDate}.` });
            await loadData();
        } catch (err) {
            setBanner({ type: 'error', text: (err as Error).message });
        } finally {
            setSaving(false);
        }
    };

    const handleBulkMarkStudents = (status: AttendanceStatus) => {
        const targets = selectedRowKeys.size > 0
            ? filteredStudentDaily.filter(r => selectedRowKeys.has(`${r.batchId}:${r.studentId}`))
            : filteredStudentDaily;
        setStudentEdits(prev => {
            const next = { ...prev };
            for (const r of targets) {
                const key = `${r.batchId}:${r.studentId}`;
                next[key] = { status, remarks: next[key]?.remarks ?? '' };
            }
            return next;
        });
    };

    const saveStaffRows = async (rowsToSave: StaffDailyRow[]) => {
        if (rowsToSave.length === 0) return;
        setSaving(true);
        setBanner(null);
        try {
            const records = rowsToSave.map(row => {
                const edit = staffEdits[row.userId];
                return {
                    userId: row.userId,
                    branchId: row.branchId,
                    status: edit?.status ?? row.status ?? 'present',
                    checkInTime: edit?.checkInTime || null,
                    checkOutTime: edit?.checkOutTime || null,
                    remarks: edit?.remarks?.trim() || null,
                };
            });
            await api('/attendance', {
                method: 'POST',
                body: JSON.stringify({ type: 'staff', sessionDate: selectedDate, records }),
            });
            setBanner({ type: 'success', text: `Saved attendance for ${rowsToSave.length} staff member(s) on ${selectedDate}.` });
            await loadData();
        } catch (err) {
            setBanner({ type: 'error', text: (err as Error).message });
        } finally {
            setSaving(false);
        }
    };

    const handleBulkMarkStaff = (status: AttendanceStatus) => {
        const targets = selectedStaffKeys.size > 0
            ? filteredStaffDaily.filter(r => selectedStaffKeys.has(r.userId))
            : filteredStaffDaily;
        setStaffEdits(prev => {
            const next = { ...prev };
            for (const r of targets) {
                next[r.userId] = {
                    status,
                    checkInTime: next[r.userId]?.checkInTime ?? '',
                    checkOutTime: next[r.userId]?.checkOutTime ?? '',
                    remarks: next[r.userId]?.remarks ?? '',
                };
            }
            return next;
        });
    };

    const exportDailyCsv = () => {
        if (activeTab === 'student') {
            exportToCsv(
                `student-daily-attendance-${selectedDate}.csv`,
                [L.student, `${L.student} ID`, L.course, L.batch, L.subjects, 'Status', 'Remarks', 'Marked By'],
                filteredStudentDaily.map(r => {
                    const edit = studentEdits[`${r.batchId}:${r.studentId}`];
                    const st = edit?.status ?? r.status;
                    return [
                        r.name,
                        r.enrollmentNumber,
                        r.courseTitle,
                        r.batchName,
                        r.subjects.map(s => s.name).join(', '),
                        st ? STATUS_META[st].label : 'Not Marked',
                        edit?.remarks ?? r.remarks ?? '',
                        r.markedByName ?? '',
                    ];
                })
            );
        } else {
            exportToCsv(
                `staff-daily-attendance-${selectedDate}.csv`,
                ['Staff Name', 'Designation', 'Branch', 'Status', 'Remarks', 'Marked By'],
                filteredStaffDaily.map(r => {
                    const edit = staffEdits[r.userId];
                    const st = edit?.status ?? r.status;
                    return [
                        r.name,
                        r.title,
                        r.branchName,
                        st ? STATUS_META[st].label : 'Not Marked',
                        edit?.remarks ?? r.remarks ?? '',
                        r.markedByName ?? '',
                    ];
                })
            );
        }
    };

    const uniqueStudentOptions = useMemo(() => {
        const map = new Map<string, { studentId: string; name: string; enrollmentNumber: string }>();
        for (const s of studentDailyRows) {
            if (!map.has(s.studentId)) {
                map.set(s.studentId, { studentId: s.studentId, name: s.name, enrollmentNumber: s.enrollmentNumber });
            }
        }
        return Array.from(map.values());
    }, [studentDailyRows]);

    const filtersBarContent = (
        <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 135px', minWidth: '125px' }}>
                <span style={{ fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--cs-text-muted)' }}>
                    Branch
                </span>
                <select
                    className="cs-input"
                    disabled={branchScoped}
                    value={branchFilter}
                    onChange={e => {
                        setBranchFilter(e.target.value);
                        setCourseFilter('all');
                        setBatchFilter('all');
                        setSubjectFilter('all');
                        setSelectedStudentId('');
                        setSelectedStaffId('');
                    }}
                    style={{
                        width: '100%',
                        height: '38px',
                        fontSize: '12.5px',
                        fontWeight: branchFilter !== 'all' ? 600 : 500,
                        borderRadius: '9px',
                        background: branchScoped ? 'var(--cs-surface-2)' : 'var(--cs-surface)',
                        borderColor: branchFilter !== 'all' ? 'rgba(99, 102, 241, 0.45)' : 'var(--cs-border)',
                    }}
                    aria-label="Filter by Branch"
                >
                    <option value="all">All Branches</option>
                    {branches.map(b => (
                        <option key={b.branchId} value={b.branchId}>{b.name}</option>
                    ))}
                </select>
            </div>

            {activeTab === 'student' ? (
                <>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1.15 1 155px', minWidth: '135px' }}>
                        <span style={{ fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--cs-text-muted)' }}>
                            {L.course}
                        </span>
                        <select
                            className="cs-input"
                            value={courseFilter}
                            onChange={e => {
                                setCourseFilter(e.target.value);
                                setBatchFilter('all');
                                setSubjectFilter('all');
                                setSelectedStudentId('');
                            }}
                            style={{
                                width: '100%',
                                height: '38px',
                                fontSize: '12.5px',
                                fontWeight: courseFilter !== 'all' ? 600 : 500,
                                borderRadius: '9px',
                                borderColor: courseFilter !== 'all' ? 'rgba(99, 102, 241, 0.45)' : 'var(--cs-border)',
                            }}
                            aria-label={`Filter by ${L.course}`}
                        >
                            <option value="all">All {L.courses}</option>
                            {courseOptions.map(c => (
                                <option key={c.courseId} value={c.courseId}>{c.title}</option>
                            ))}
                        </select>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1.15 1 155px', minWidth: '135px' }}>
                        <span style={{ fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--cs-text-muted)' }}>
                            {L.batch}
                        </span>
                        <select
                            className="cs-input"
                            value={batchFilter}
                            onChange={e => {
                                setBatchFilter(e.target.value);
                                setSubjectFilter('all');
                                setSelectedStudentId('');
                            }}
                            style={{
                                width: '100%',
                                height: '38px',
                                fontSize: '12.5px',
                                fontWeight: batchFilter !== 'all' ? 600 : 500,
                                borderRadius: '9px',
                                borderColor: batchFilter !== 'all' ? 'rgba(99, 102, 241, 0.45)' : 'var(--cs-border)',
                            }}
                            aria-label={`Filter by ${L.batch}`}
                        >
                            <option value="all">All {L.batches}</option>
                            {batchOptions.map(b => (
                                <option key={b.batchId} value={b.batchId}>{b.name}</option>
                            ))}
                        </select>
                    </div>

                    {showSubjectFilter && subjectOptions.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1.15 1 155px', minWidth: '135px' }}>
                            <span style={{ fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--cs-text-muted)' }}>
                                {L.subject}
                            </span>
                            <select
                                className="cs-input"
                                value={subjectFilter}
                                onChange={e => setSubjectFilter(e.target.value)}
                                style={{
                                    width: '100%',
                                    height: '38px',
                                    fontSize: '12.5px',
                                    fontWeight: subjectFilter !== 'all' ? 600 : 500,
                                    borderRadius: '9px',
                                    borderColor: subjectFilter !== 'all' ? 'rgba(99, 102, 241, 0.45)' : 'var(--cs-border)',
                                }}
                                aria-label={`Filter by ${L.subject}`}
                            >
                                <option value="all">All {L.subjects} (Batch-level)</option>
                                {subjectOptions.map(s => (
                                    <option key={s.subjectId} value={s.subjectId}>{s.name}</option>
                                ))}
                            </select>
                        </div>
                    )}
                </>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1.15 1 165px', minWidth: '145px' }}>
                    <span style={{ fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--cs-text-muted)' }}>
                        Designation
                    </span>
                    <select
                        className="cs-input"
                        value={departmentFilter}
                        onChange={e => setDepartmentFilter(e.target.value)}
                        style={{
                            width: '100%',
                            height: '38px',
                            fontSize: '12.5px',
                            fontWeight: departmentFilter !== 'all' ? 600 : 500,
                            borderRadius: '9px',
                            borderColor: departmentFilter !== 'all' ? 'rgba(99, 102, 241, 0.45)' : 'var(--cs-border)',
                        }}
                        aria-label="Filter by Department or Designation"
                    >
                        <option value="all">All Designations</option>
                        {staffDepartments.map(dep => (
                            <option key={dep} value={dep}>{dep}</option>
                        ))}
                    </select>
                </div>
            )}

            {viewMode === 'daily' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '0 0 148px' }}>
                    <span style={{ fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--cs-text-muted)' }}>
                        Date
                    </span>
                    <input
                        type="date"
                        className="cs-input"
                        max={today}
                        value={selectedDate}
                        onChange={e => e.target.value && setSelectedDate(e.target.value)}
                        style={{ width: '148px', height: '38px', fontSize: '12.5px', borderRadius: '9px' }}
                        aria-label="Attendance Date"
                    />
                </div>
            )}

            {viewMode !== 'monthly' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1.65 1 220px', minWidth: '190px' }}>
                    <span style={{ fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--cs-text-muted)' }}>
                        Search
                    </span>
                    <div style={{ position: 'relative' }}>
                        <Search size={14} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--cs-text-muted)' }} />
                        <input
                            className="cs-input"
                            placeholder={activeTab === 'student' ? `Search ${L.studentLower} name or ID…` : 'Search staff name or ID…'}
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            style={{
                                paddingLeft: '32px',
                                paddingRight: searchQuery ? '28px' : '12px',
                                height: '38px',
                                fontSize: '12.5px',
                                width: '100%',
                                borderRadius: '9px',
                                background: 'var(--cs-surface-2)',
                            }}
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                aria-label="Clear search"
                                style={{
                                    position: 'absolute',
                                    right: '8px',
                                    top: '50%',
                                    transform: 'translateY(-50%)',
                                    background: 'none',
                                    border: 'none',
                                    color: 'var(--cs-text-muted)',
                                    cursor: 'pointer',
                                    fontSize: '12px',
                                    padding: '2px 4px',
                                }}
                            >
                                ✕
                            </button>
                        )}
                    </div>
                </div>
            )}

            {((!branchScoped && branchFilter !== 'all') || courseFilter !== 'all' || batchFilter !== 'all' || subjectFilter !== 'all' || departmentFilter !== 'all' || searchQuery) && (
                <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => {
                        if (!branchScoped) setBranchFilter('all');
                        setCourseFilter('all');
                        setBatchFilter('all');
                        setSubjectFilter('all');
                        setDepartmentFilter('all');
                        setSearchQuery('');
                        setSelectedStudentId('');
                        setSelectedStaffId('');
                    }}
                    style={{
                        height: '38px',
                        padding: '0 12px',
                        fontSize: '12px',
                        fontWeight: 600,
                        borderRadius: '9px',
                        border: '1px solid var(--cs-border)',
                        color: 'var(--cs-text-secondary)',
                        whiteSpace: 'nowrap',
                    }}
                >
                    Reset
                </button>
            )}
        </>
    );

    return (
        <>
            <style>{`.cs-time-no-icon::-webkit-calendar-picker-indicator { display: none; }`}</style>
            <Topbar
                title="Attendance Management"
                subtitle={`Manage and monitor ${L.studentLower} and staff attendance.`}
            />

            <div className="page-body">
                {banner && (
                    <div
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '10px 14px',
                            borderRadius: '10px',
                            marginBottom: '14px',
                            background: banner.type === 'success' ? '#ECFDF5' : '#FEF2F2',
                            border: `1px solid ${banner.type === 'success' ? '#A7F3D0' : '#FECACA'}`,
                            color: banner.type === 'success' ? '#065F46' : '#991B1B',
                            fontSize: '13px',
                            fontWeight: 600,
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {banner.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                            <span>{banner.text}</span>
                        </div>
                        <button type="button" onClick={() => setBanner(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 700 }}>
                            ✕
                        </button>
                    </div>
                )}

                {canMark && <VerificationQueue currency={currency} />}

                {/* Top Tabs (Student / Staff) & View Switcher (Daily / Weekly / Monthly) */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
                    <div style={{ display: 'flex', gap: '6px', background: 'var(--cs-border-subtle)', padding: '4px', borderRadius: '12px' }}>
                        <button
                            type="button"
                            onClick={() => setActiveTab('student')}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '7px',
                                padding: '8px 16px',
                                borderRadius: '8px',
                                fontSize: '13px',
                                fontWeight: 700,
                                border: 'none',
                                cursor: 'pointer',
                                background: activeTab === 'student' ? 'var(--cs-surface)' : 'transparent',
                                color: activeTab === 'student' ? 'var(--cs-primary)' : 'var(--cs-text-secondary)',
                                boxShadow: activeTab === 'student' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                            }}
                        >
                            <GraduationCap size={16} />
                            {L.student} Attendance
                        </button>
                        {!isInstructor && (
                            <button
                                type="button"
                                onClick={() => setActiveTab('staff')}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '7px',
                                    padding: '8px 16px',
                                    borderRadius: '8px',
                                    fontSize: '13px',
                                    fontWeight: 700,
                                    border: 'none',
                                    cursor: 'pointer',
                                    background: activeTab === 'staff' ? 'var(--cs-surface)' : 'transparent',
                                    color: activeTab === 'staff' ? 'var(--cs-primary)' : 'var(--cs-text-secondary)',
                                    boxShadow: activeTab === 'staff' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                                }}
                            >
                                <Briefcase size={16} />
                                Staff Attendance
                            </button>
                        )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', gap: '4px', background: 'var(--cs-border-subtle)', padding: '4px', borderRadius: '10px' }}>
                            {(
                                [
                                    { key: 'daily', label: 'Daily View', icon: Calendar },
                                    { key: 'weekly', label: 'Weekly View', icon: CalendarRange },
                                    { key: 'monthly', label: 'Monthly View', icon: CalendarDays },
                                ] as const
                            ).map(v => {
                                const Icon = v.icon;
                                const active = viewMode === v.key;
                                return (
                                    <button
                                        key={v.key}
                                        type="button"
                                        onClick={() => setViewMode(v.key)}
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '6px',
                                            padding: '7px 14px',
                                            borderRadius: '7px',
                                            fontSize: '12.5px',
                                            fontWeight: 600,
                                            border: 'none',
                                            cursor: 'pointer',
                                            background: active ? 'var(--cs-primary)' : 'transparent',
                                            color: active ? '#FFFFFF' : 'var(--cs-text-secondary)',
                                        }}
                                    >
                                        <Icon size={14} />
                                        {v.label}
                                    </button>
                                );
                            })}
                        </div>
                        <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => window.print()}
                            style={{ padding: '7px 12px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                        >
                            <Printer size={14} /> Print
                        </button>
                    </div>
                </div>

                {/* Summary cards */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', marginBottom: '16px' }}>
                    <SummaryCard label="Total Members" value={activeSummary.totalMembers} icon={<Users size={18} color="#4F46E5" />} accent="#4F46E5" />
                    <SummaryCard label="Present" value={activeSummary.present} icon={<CheckCircle2 size={18} color="#059669" />} accent="#059669" />
                    <SummaryCard label="Absent" value={activeSummary.absent} icon={<XCircle size={18} color="#DC2626" />} accent="#DC2626" />
                    {/* Late (and half day, when used) so the tiles add up to the total (QA E2E-12) */}
                    <SummaryCard label="Late" value={activeSummary.late} icon={<AlertCircle size={18} color="#D97706" />} accent="#D97706" />
                    {activeSummary.halfDay > 0 && <SummaryCard label="Half Day" value={activeSummary.halfDay} icon={<Clock size={18} color="#7C3AED" />} accent="#7C3AED" />}
                    <SummaryCard label="Excused" value={activeSummary.onLeave} icon={<Calendar size={18} color="#2563EB" />} accent="#2563EB" />
                    <SummaryCard label="Not Marked" value={activeSummary.notMarked} icon={<Clock size={18} color="#64748B" />} accent="#64748B" />
                </div>

                {/* Persistent Filters Bar (Daily & Weekly — Monthly joins this inside Calendar toolbar) */}
                {viewMode !== 'monthly' && (
                    <div
                        className="cs-card"
                        style={{
                            padding: '14px 16px',
                            marginBottom: '16px',
                            borderRadius: '14px',
                            background: 'var(--cs-surface)',
                            border: '1px solid var(--cs-border)',
                            boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: '12px',
                            alignItems: 'flex-end',
                        }}
                    >
                        {filtersBarContent}
                    </div>
                )}

                {/* VIEW 1: DAILY ATTENDANCE */}
                {viewMode === 'daily' && activeTab === 'student' && (
                    <div className="cs-card" style={{ padding: '16px 20px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--cs-text-primary)' }}>
                                    Daily Roll Call ({filteredStudentDaily.length})
                                </span>
                                {canMark && filteredStudentDaily.length > 0 && (
                                    <>
                                        <span style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                                            {selectedRowKeys.size > 0 ? `${selectedRowKeys.size} selected:` : 'Bulk mark all:'}
                                        </span>
                                        {ALL_STATUSES.map(st => (
                                            <button
                                                key={st}
                                                type="button"
                                                onClick={() => handleBulkMarkStudents(st)}
                                                style={{
                                                    padding: '4px 10px',
                                                    borderRadius: '7px',
                                                    fontSize: '11.5px',
                                                    fontWeight: 600,
                                                    cursor: 'pointer',
                                                    border: `1px solid ${STATUS_META[st].border}`,
                                                    background: STATUS_META[st].bg,
                                                    color: STATUS_META[st].color,
                                                }}
                                            >
                                                {STATUS_META[st].label}
                                            </button>
                                        ))}
                                    </>
                                )}
                            </div>
                            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                <button type="button" className="btn-secondary" onClick={exportDailyCsv} style={{ padding: '7px 12px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                    <Download size={14} /> Export CSV
                                </button>
                                {canMark && filteredStudentDaily.length > 0 && (
                                    <button
                                        type="button"
                                        className="btn-primary"
                                        disabled={saving}
                                        onClick={() => saveStudentRows(filteredStudentDaily)}
                                        style={{ padding: '7px 14px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                    >
                                        <Save size={14} /> {saving ? 'Saving…' : 'Save All'}
                                    </button>
                                )}
                            </div>
                        </div>

                        {loading ? (
                            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--cs-text-muted)' }}>Loading {L.studentLower} attendance…</div>
                        ) : (
                            <div style={{ overflowX: 'auto' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                                    <thead>
                                        <tr style={{ borderBottom: '1px solid var(--cs-border)', color: 'var(--cs-text-muted)', fontSize: '11.5px', textTransform: 'uppercase' }}>
                                            <th style={{ width: '34px', padding: '10px 6px', textAlign: 'center' }}>
                                                <input
                                                    type="checkbox"
                                                    checked={filteredStudentDaily.length > 0 && selectedRowKeys.size === filteredStudentDaily.length}
                                                    onChange={e => {
                                                        if (e.target.checked) setSelectedRowKeys(new Set(filteredStudentDaily.map(r => `${r.batchId}:${r.studentId}`)));
                                                        else setSelectedRowKeys(new Set());
                                                    }}
                                                    aria-label="Select all students"
                                                />
                                            </th>
                                            <th style={{ textAlign: 'left', padding: '10px 8px' }}>{L.student}</th>
                                            <th style={{ textAlign: 'left', padding: '10px 8px', whiteSpace: 'nowrap' }}>
                                                STATUS ({new Date(`${selectedDate}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).toUpperCase()})
                                            </th>
                                            <th style={{ textAlign: 'left', padding: '10px 8px', minWidth: '150px' }}>REMARKS / REASON</th>
                                            <th style={{ textAlign: 'center', padding: '10px 8px', whiteSpace: 'nowrap' }}>OVERALL RATE</th>
                                            <th style={{ textAlign: 'right', padding: '10px 8px' }}>ACTIONS</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredStudentDaily.length === 0 ? (
                                            <tr>
                                                <td colSpan={6} style={{ textAlign: 'center', padding: '36px', color: 'var(--cs-text-muted)' }}>
                                                    No eligible {L.studentsLower} found for the selected filters.
                                                </td>
                                            </tr>
                                        ) : (
                                            paginatedStudentDaily.map(row => {
                                                const key = `${row.batchId}:${row.studentId}`;
                                                const edit = studentEdits[key] ?? { status: row.status, remarks: row.remarks ?? '' };
                                                return (
                                                    <tr key={key} style={{ borderBottom: '1px solid var(--cs-border-subtle)' }}>
                                                        <td style={{ padding: '12px 6px', textAlign: 'center' }}>
                                                            <input
                                                                type="checkbox"
                                                                checked={selectedRowKeys.has(key)}
                                                                onChange={e => {
                                                                    setSelectedRowKeys(prev => {
                                                                        const next = new Set(prev);
                                                                        if (e.target.checked) next.add(key);
                                                                        else next.delete(key);
                                                                        return next;
                                                                    });
                                                                }}
                                                                aria-label={`Select ${row.name}`}
                                                            />
                                                        </td>
                                                        <td style={{ padding: '12px 8px' }}>
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                                {row.photoUrl ? (
                                                                    // eslint-disable-next-line @next/next/no-img-element
                                                                    <img src={row.photoUrl} alt={row.name} style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                                                                ) : (
                                                                    <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: '#4F46E5', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '12.5px', flexShrink: 0 }}>
                                                                        {initials(row.name)}
                                                                    </div>
                                                                )}
                                                                <div>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            setSelectedStudentId(row.studentId);
                                                                            setViewMode('monthly');
                                                                        }}
                                                                        style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontWeight: 700, fontSize: '13.5px', color: 'var(--cs-primary, #4F46E5)', textAlign: 'left' }}
                                                                        title="Open monthly attendance profile"
                                                                    >
                                                                        {row.name}
                                                                    </button>
                                                                    <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)' }}>
                                                                        {row.email || row.enrollmentNumber} • {row.batchName}
                                                                    </div>
                                                                    {row.approvedAbsence && (
                                                                        <div title={row.approvedAbsenceReason ?? undefined} style={{ marginTop: '3px', display: 'inline-block', fontSize: '11px', fontWeight: 600, color: '#92400E', background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: '999px', padding: '1px 8px' }}>
                                                                            Approved absence
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td style={{ padding: '12px 8px', whiteSpace: 'nowrap' }}>
                                                            <div style={{ display: 'inline-flex', gap: '5px', flexWrap: 'nowrap' }}>
                                                                {ALL_STATUSES.map(st => {
                                                                    const meta = STATUS_META[st];
                                                                    const active = edit.status === st;
                                                                    return (
                                                                        <button
                                                                            key={st}
                                                                            type="button"
                                                                            disabled={!canMark}
                                                                            onClick={() => setStudentEdits(prev => ({ ...prev, [key]: { status: st, remarks: edit.remarks } }))}
                                                                            style={{
                                                                                display: 'inline-flex',
                                                                                alignItems: 'center',
                                                                                gap: '4px',
                                                                                padding: '5px 9px',
                                                                                borderRadius: '8px',
                                                                                fontSize: '12px',
                                                                                fontWeight: 600,
                                                                                whiteSpace: 'nowrap',
                                                                                cursor: canMark ? 'pointer' : 'not-allowed',
                                                                                border: `1px solid ${active ? meta.color : '#E2E8F0'}`,
                                                                                background: active ? meta.bg : '#FFFFFF',
                                                                                color: active ? meta.color : '#475569',
                                                                            }}
                                                                        >
                                                                            <span style={{ fontSize: '10.5px', fontWeight: 800, opacity: 0.75 }}>{meta.short}</span>
                                                                            {meta.label}
                                                                        </button>
                                                                    );
                                                                })}
                                                            </div>
                                                        </td>
                                                        <td style={{ padding: '12px 8px' }}>
                                                            <input
                                                                className="cs-input"
                                                                disabled={!canMark}
                                                                placeholder="Add notes / remarks..."
                                                                maxLength={250}
                                                                value={edit.remarks}
                                                                onChange={e => setStudentEdits(prev => ({ ...prev, [key]: { status: edit.status, remarks: e.target.value } }))}
                                                                style={{ height: '34px', fontSize: '12.5px' }}
                                                            />
                                                        </td>
                                                        <td style={{ padding: '12px 8px', textAlign: 'center', fontWeight: 700, color: (() => {
                                                            const counts = (st: string | null) => st === 'present' || st === 'late';
                                                            const rated = (st: string | null) => Boolean(st) && st !== 'excused' && st !== 'on_leave'; // excused is left out of the rate (QA DQ-4)
                                                            const marked = row.sessionsMarked - (rated(row.status) ? 1 : 0) + (rated(edit.status) ? 1 : 0);
                                                            const attended = row.sessionsAttended - (counts(row.status) ? 1 : 0) + (counts(edit.status) ? 1 : 0);
                                                            const rate = marked > 0 ? Math.round((attended / marked) * 100) : null;
                                                            if (rate === null) return 'var(--cs-text-muted)';
                                                            return rate >= 80 ? '#059669' : rate >= 60 ? '#D97706' : '#DC2626';
                                                        })() }}>
                                                            {(() => {
                                                                const counts = (st: string | null) => st === 'present' || st === 'late';
                                                                const rated = (st: string | null) => Boolean(st) && st !== 'excused' && st !== 'on_leave'; // excused is left out of the rate (QA DQ-4)
                                                            const marked = row.sessionsMarked - (rated(row.status) ? 1 : 0) + (rated(edit.status) ? 1 : 0);
                                                                const attended = row.sessionsAttended - (counts(row.status) ? 1 : 0) + (counts(edit.status) ? 1 : 0);
                                                                return marked > 0 ? `${Math.round((attended / marked) * 100)}%` : '—';
                                                            })()}
                                                        </td>
                                                        <td style={{ padding: '12px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                            <button
                                                                type="button"
                                                                className="btn-ghost"
                                                                onClick={() => {
                                                                    setSelectedStudentId(row.studentId);
                                                                    setViewMode('monthly');
                                                                }}
                                                                style={{ padding: '5px 10px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                                                            >
                                                                <User size={14} /> History
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                                <PaginationBar
                                    page={dailyPage}
                                    pageSize={DAILY_PAGE_SIZE}
                                    total={filteredStudentDaily.length}
                                    onPageChange={setDailyPage}
                                />
                                {filteredStudentDaily.length > 0 && (() => {
                                    const markedRows = filteredStudentDaily.filter(r => {
                                        const edit = studentEdits[`${r.batchId}:${r.studentId}`];
                                        return Boolean(edit?.status ?? r.status);
                                    });
                                    const activeBatchName = batchFilter !== 'all'
                                        ? (batches?.find(b => b.batchId === batchFilter)?.name ?? 'Selected Batch')
                                        : 'All Batches';
                                    const friendlyDate = new Date(`${selectedDate}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
                                    return (
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', paddingTop: '14px', marginTop: '8px', borderTop: '1px solid var(--cs-border)' }}>
                                            <div style={{ fontSize: '12.5px', color: 'var(--cs-text-muted)' }}>
                                                {activeBatchName} • {filteredStudentDaily.length} {L.studentsLower} enrolled • {markedRows.length} marked for {friendlyDate}
                                            </div>
                                            {canMark && (
                                                <button
                                                    type="button"
                                                    className="btn-primary"
                                                    disabled={saving || markedRows.length === 0}
                                                    onClick={() => saveStudentRows(markedRows)}
                                                    style={{ padding: '9px 18px', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                                >
                                                    <CheckCircle2 size={15} /> {saving ? 'Saving…' : `Save Attendance (${markedRows.length})`}
                                                </button>
                                            )}
                                        </div>
                                    );
                                })()}
                            </div>
                        )}
                    </div>
                )}

                {viewMode === 'daily' && activeTab === 'staff' && !isInstructor && (
                    <div className="cs-card" style={{ padding: '16px 20px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--cs-text-primary)' }}>
                                    Staff Daily Attendance ({filteredStaffDaily.length})
                                </span>
                                {canMark && filteredStaffDaily.length > 0 && (
                                    <>
                                        <span style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                                            {selectedStaffKeys.size > 0 ? `${selectedStaffKeys.size} selected:` : 'Bulk mark all:'}
                                        </span>
                                        {ALL_STATUSES.map(st => (
                                            <button
                                                key={st}
                                                type="button"
                                                onClick={() => handleBulkMarkStaff(st)}
                                                style={{
                                                    padding: '4px 10px',
                                                    borderRadius: '7px',
                                                    fontSize: '11.5px',
                                                    fontWeight: 600,
                                                    cursor: 'pointer',
                                                    border: `1px solid ${STATUS_META[st].border}`,
                                                    background: STATUS_META[st].bg,
                                                    color: STATUS_META[st].color,
                                                }}
                                            >
                                                {STATUS_META[st].label}
                                            </button>
                                        ))}
                                    </>
                                )}
                            </div>
                            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                <button type="button" className="btn-secondary" onClick={exportDailyCsv} style={{ padding: '7px 12px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                    <Download size={14} /> Export CSV
                                </button>
                                {canMark && filteredStaffDaily.length > 0 && (
                                    <button
                                        type="button"
                                        className="btn-primary"
                                        disabled={saving}
                                        onClick={() => saveStaffRows(filteredStaffDaily)}
                                        style={{ padding: '7px 14px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                    >
                                        <Save size={14} /> {saving ? 'Saving…' : 'Save All'}
                                    </button>
                                )}
                            </div>
                        </div>

                        {loading ? (
                            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--cs-text-muted)' }}>Loading staff attendance…</div>
                        ) : (
                            <div style={{ overflowX: 'auto' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                                    <thead>
                                        <tr style={{ borderBottom: '1px solid var(--cs-border)', color: 'var(--cs-text-muted)', fontSize: '11.5px', textTransform: 'uppercase' }}>
                                            <th style={{ width: '34px', padding: '10px 6px', textAlign: 'center' }}>
                                                <input
                                                    type="checkbox"
                                                    checked={filteredStaffDaily.length > 0 && selectedStaffKeys.size === filteredStaffDaily.length}
                                                    onChange={e => {
                                                        if (e.target.checked) setSelectedStaffKeys(new Set(filteredStaffDaily.map(r => r.userId)));
                                                        else setSelectedStaffKeys(new Set());
                                                    }}
                                                    aria-label="Select all staff"
                                                />
                                            </th>
                                            <th style={{ textAlign: 'left', padding: '10px 8px' }}>Staff Member</th>
                                            <th style={{ textAlign: 'left', padding: '10px 8px' }}>Designation / Branch</th>
                                            <th style={{ textAlign: 'left', padding: '10px 8px' }}>Status</th>
                                            <th style={{ textAlign: 'left', padding: '10px 8px', minWidth: '140px' }}>Remarks</th>
                                            <th style={{ textAlign: 'right', padding: '10px 8px' }}>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredStaffDaily.length === 0 ? (
                                            <tr>
                                                <td colSpan={6} style={{ textAlign: 'center', padding: '36px', color: 'var(--cs-text-muted)' }}>
                                                    No staff members found for the selected filters.
                                                </td>
                                            </tr>
                                        ) : (
                                            paginatedStaffDaily.map(row => {
                                                const edit = staffEdits[row.userId] ?? {
                                                    status: row.status,
                                                    checkInTime: row.checkInTime ?? '',
                                                    checkOutTime: row.checkOutTime ?? '',
                                                    remarks: row.remarks ?? '',
                                                };
                                                return (
                                                    <tr key={row.userId} style={{ borderBottom: '1px solid var(--cs-border-subtle)' }}>
                                                        <td style={{ padding: '10px 6px', textAlign: 'center' }}>
                                                            <input
                                                                type="checkbox"
                                                                checked={selectedStaffKeys.has(row.userId)}
                                                                onChange={e => {
                                                                    setSelectedStaffKeys(prev => {
                                                                        const next = new Set(prev);
                                                                        if (e.target.checked) next.add(row.userId);
                                                                        else next.delete(row.userId);
                                                                        return next;
                                                                    });
                                                                }}
                                                                aria-label={`Select ${row.name}`}
                                                            />
                                                        </td>
                                                        <td style={{ padding: '10px 8px' }}>
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                                <div style={{ width: '34px', height: '34px', borderRadius: '50%', background: '#ECFDF5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '12px', flexShrink: 0 }}>
                                                                    {initials(row.name)}
                                                                </div>
                                                                <div>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            setSelectedStaffId(row.userId);
                                                                            setViewMode('monthly');
                                                                        }}
                                                                        style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontWeight: 700, color: 'var(--cs-text-primary)', textAlign: 'left' }}
                                                                        title="Open monthly staff attendance"
                                                                    >
                                                                        {row.name}
                                                                    </button>
                                                                    <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)' }}>
                                                                        {row.email}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td style={{ padding: '10px 8px' }}>
                                                            <div style={{ fontWeight: 600, fontSize: '12.5px' }}>{row.title}</div>
                                                            <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)' }}>{row.branchName}</div>
                                                        </td>
                                                        <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                                                            <div style={{ display: 'inline-flex', gap: '4px', flexWrap: 'nowrap' }}>
                                                                {ALL_STATUSES.map(st => {
                                                                    const meta = STATUS_META[st];
                                                                    const active = edit.status === st;
                                                                    return (
                                                                        <button
                                                                            key={st}
                                                                            type="button"
                                                                            disabled={!canMark}
                                                                            onClick={() => setStaffEdits(prev => ({ ...prev, [row.userId]: { ...edit, status: st } }))}
                                                                            style={{
                                                                                padding: '4px 8px',
                                                                                borderRadius: '6px',
                                                                                fontSize: '11.5px',
                                                                                fontWeight: 600,
                                                                                cursor: canMark ? 'pointer' : 'not-allowed',
                                                                                border: `1px solid ${active ? meta.color : '#E2E8F0'}`,
                                                                                background: active ? meta.bg : '#FFFFFF',
                                                                                color: active ? meta.color : '#64748B',
                                                                            }}
                                                                        >
                                                                            {meta.label}
                                                                        </button>
                                                                    );
                                                                })}
                                                            </div>
                                                        </td>
                                                        <td style={{ padding: '10px 8px' }}>
                                                            <input
                                                                className="cs-input"
                                                                disabled={!canMark}
                                                                placeholder="Remarks…"
                                                                maxLength={250}
                                                                value={edit.remarks}
                                                                onChange={e => setStaffEdits(prev => ({ ...prev, [row.userId]: { ...edit, remarks: e.target.value } }))}
                                                                style={{ height: '32px', fontSize: '12px' }}
                                                            />
                                                        </td>
                                                        <td style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                            <div style={{ display: 'inline-flex', gap: '4px' }}>
                                                                <button
                                                                    type="button"
                                                                    className="btn-ghost"
                                                                    title="Monthly Profile"
                                                                    onClick={() => {
                                                                        setSelectedStaffId(row.userId);
                                                                        setViewMode('monthly');
                                                                    }}
                                                                    style={{ padding: '5px 8px', fontSize: '12px' }}
                                                                >
                                                                    <User size={14} />
                                                                </button>
                                                                {canMark && (
                                                                    <button
                                                                        type="button"
                                                                        className="btn-secondary"
                                                                        disabled={saving}
                                                                        onClick={() => saveStaffRows([row])}
                                                                        style={{ padding: '5px 10px', fontSize: '12px' }}
                                                                    >
                                                                        Save
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                                <PaginationBar
                                    page={dailyPage}
                                    pageSize={DAILY_PAGE_SIZE}
                                    total={filteredStaffDaily.length}
                                    onPageChange={setDailyPage}
                                />
                            </div>
                        )}
                    </div>
                )}

                {/* VIEW 2: WEEKLY ATTENDANCE */}
                {viewMode === 'weekly' && (
                    <AttendanceWeeklyView
                        tab={activeTab}
                        weekFrom={weekFrom}
                        weekTo={weekTo}
                        onPrevWeek={() => setWeekFrom(w => addDays(w, -7))}
                        onNextWeek={() => setWeekFrom(w => addDays(w, 7))}
                        onThisWeek={() => setWeekFrom(getMondayOfWeek(today))}
                        onPickWeekDate={d => setWeekFrom(getMondayOfWeek(d))}
                        onOpenDate={d => {
                            setSelectedDate(d);
                            setViewMode('daily');
                        }}
                        studentData={studentWeekly}
                        staffData={staffWeekly}
                        selectedSubjectId={subjectFilter}
                        canMark={canMark}
                        onSaved={loadData}
                        search={searchQuery}
                        loading={loading}
                        studentLabel={L.student}
                        studentIdLabel={`${L.student} ID`}
                    />
                )}

                {/* VIEW 3: MONTHLY CALENDAR VIEW */}
                {viewMode === 'monthly' && (
                    <AttendanceCalendarView
                        tab={activeTab}
                        month={selectedMonth}
                        onMonthChange={setSelectedMonth}
                        onOpenDate={d => {
                            setSelectedDate(d);
                            setViewMode('daily');
                        }}
                        groupDays={groupMonthDays}
                        individualStudent={individualStudentMonth}
                        individualStaff={individualStaffMonth}
                        selectedStudentId={selectedStudentId}
                        onSelectStudentId={setSelectedStudentId}
                        studentOptions={uniqueStudentOptions}
                        selectedStaffId={selectedStaffId}
                        onSelectStaffId={setSelectedStaffId}
                        staffOptions={filteredStaffDaily}
                        selectedSubjectId={subjectFilter}
                        canMark={canMark}
                        loading={loading}
                        onReload={loadData}
                        studentLabel={L.student}
                        studentIdLabel={`${L.student} ID`}
                        filtersBar={filtersBarContent}
                    />
                )}
            </div>
        </>
    );
}

function SummaryCard({
    label,
    value,
    icon,
    accent,
}: {
    label: string;
    value: number;
    icon: React.ReactNode;
    accent: string;
}) {
    return (
        <div className="cs-card" style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
            <div>
                <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--cs-text-muted)' }}>{label}</div>
                <div style={{ fontSize: '24px', fontWeight: 800, color: accent, marginTop: '2px' }}>{value}</div>
            </div>
            <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'var(--cs-surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {icon}
            </div>
        </div>
    );
}
