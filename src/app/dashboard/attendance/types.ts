export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

export interface SummaryCounts {
    totalMembers: number;
    present: number;
    absent: number;
    late: number;
    halfDay: number;
    onLeave: number;
    notMarked: number;
    marked?: number;
    percentage?: number;
}

export interface StudentDailyRow {
    studentId: string;
    name: string;
    enrollmentNumber: string;
    photoUrl: string | null;
    email: string | null;
    courseId: string;
    courseTitle: string;
    batchId: string;
    batchName: string;
    branchId: string | null;
    branchName: string | null;
    subjects: Array<{ subjectId: string; name: string }>;
    /** The academy approved an absence request for this day */
    approvedAbsence?: boolean;
    approvedAbsenceReason?: string | null;
    attendanceId: string | null;
    status: AttendanceStatus | null;
    remarks: string | null;
    markedByName: string | null;
    markedAt: string | null;
    sessionsMarked: number;
    sessionsAttended: number;
    attendanceRate: number | null;
}

export interface StaffDailyRow {
    userId: string;
    membershipId: string;
    name: string;
    email: string;
    phone: string;
    role: string;
    title: string;
    branchId: string | null;
    branchName: string;
    batches: string;
    attendanceId: string | null;
    status: AttendanceStatus | null;
    checkInTime: string | null;
    checkOutTime: string | null;
    remarks: string | null;
    markedByName: string | null;
    markedAt: string | null;
    sessionsMarked: number;
    sessionsAttended: number;
    attendanceRate: number | null;
}

export interface WeeklyDayInfo {
    date: string;
    weekday: number;
    isScheduled: boolean;
}

export interface StudentWeeklyResponse {
    from: string;
    to: string;
    days: WeeklyDayInfo[];
    students: Array<{
        studentId: string;
        name: string;
        enrollmentNumber: string;
        photoUrl: string | null;
        batchId: string;
        batchName: string;
        courseTitle: string;
        branchName: string | null;
        days: Record<string, { status: AttendanceStatus | null; isScheduled: boolean; remarks: string | null }>;
        summary: SummaryCounts;
    }>;
}

export interface StaffWeeklyResponse {
    from: string;
    to: string;
    days: WeeklyDayInfo[];
    staff: Array<{
        userId: string;
        membershipId: string;
        name: string;
        role: string;
        title: string;
        branchName: string;
        days: Record<string, { status: AttendanceStatus | null; isScheduled: boolean; checkInTime: string | null; checkOutTime: string | null; remarks: string | null }>;
        summary: SummaryCounts;
    }>;
}

export interface MonthlyGroupDay {
    date: string;
    weekday: number;
    isScheduled: boolean;
    totalEligible: number;
    present: number;
    absent: number;
    late: number;
    halfDay: number;
    onLeave: number;
    notMarked: number;
}

export interface IndividualStudentMonthlyResponse {
    mode: 'individual';
    month: string;
    student: {
        studentId: string;
        name: string;
        enrollmentNumber: string;
        photoUrl: string | null;
        branchName: string | null;
        courseTitle: string;
        batchName: string;
        batchId: string;
        selectedSubjects: Array<{ subjectId: string; name: string }>;
    } | null;
    days: Array<{
        date: string;
        weekday: number;
        isScheduled: boolean;
        records: Array<{
            attendanceId: string;
            batchId: string;
            batchName: string;
            courseTitle: string;
            subjectId: string | null;
            subjectName: string | null;
            status: AttendanceStatus;
            remarks: string | null;
            markedByName: string | null;
            markedAt: string;
        }>;
    }>;
    summary: SummaryCounts & { totalScheduledSessions?: number };
}

export interface IndividualStaffMonthlyResponse {
    mode: 'individual';
    month: string;
    staffMember: {
        userId: string;
        membershipId: string;
        name: string;
        email: string;
        role: string;
        title: string;
        branchName: string;
    } | null;
    days: Array<{
        date: string;
        weekday: number;
        isScheduled: boolean;
        record: {
            attendanceId: string;
            status: AttendanceStatus;
            checkInTime: string | null;
            checkOutTime: string | null;
            remarks: string | null;
            markedByName: string | null;
            markedAt: string;
        } | null;
    }>;
    summary: SummaryCounts;
}

export interface AuditLogItem {
    logId: string;
    action: string;
    actorName: string;
    details: Record<string, unknown>;
    createdAt: string;
}

export const STATUS_META: Record<AttendanceStatus, {
    label: string;
    short: string;
    color: string;
    bg: string;
    border: string;
}> = {
    present: { label: 'Present', short: 'P', color: '#059669', bg: '#ECFDF5', border: '#A7F3D0' },
    absent: { label: 'Absent', short: 'A', color: '#DC2626', bg: '#FEF2F2', border: '#FECACA' },
    late: { label: 'Late', short: 'L', color: '#D97706', bg: '#FFFBEB', border: '#FDE68A' },
    excused: { label: 'Excused', short: 'E', color: '#2563EB', bg: '#EFF6FF', border: '#BFDBFE' },
};

export const ALL_STATUSES: AttendanceStatus[] = ['present', 'absent', 'late', 'excused'];

export function exportToCsv(filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>) {
    const escape = (val: string | number | null | undefined) => {
        const s = val === null || val === undefined ? '' : String(val);
        return `"${s.replace(/"/g, '""')}"`;
    };
    const csv = [headers.map(escape).join(','), ...rows.map(r => r.map(escape).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}
