'use client';
import { useState, useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Download, Search, Clock, History, CheckCircle2 } from 'lucide-react';
import Modal from '@/components/Modal';
import { localToday } from '@/lib/installments';
import { api } from '@/lib/api';
import {
    ALL_STATUSES,
    STATUS_META,
    exportToCsv,
    type AttendanceStatus,
    type AuditLogItem,
    type IndividualStaffMonthlyResponse,
    type IndividualStudentMonthlyResponse,
    type MonthlyGroupDay,
} from './types';

interface Props {
    tab: 'student' | 'staff';
    month: string; // YYYY-MM
    onMonthChange: (nextMonth: string) => void;
    onOpenDate: (date: string) => void;
    groupDays: MonthlyGroupDay[];
    individualStudent: IndividualStudentMonthlyResponse | null;
    individualStaff: IndividualStaffMonthlyResponse | null;
    selectedStudentId: string;
    onSelectStudentId: (id: string) => void;
    studentOptions: Array<{ studentId: string; name: string; enrollmentNumber: string }>;
    selectedStaffId: string;
    onSelectStaffId: (id: string) => void;
    staffOptions: Array<{ userId: string; name: string; title: string; membershipId: string }>;
    selectedSubjectId: string;
    canMark: boolean;
    loading: boolean;
    onReload: () => void;
    studentLabel: string;
    studentIdLabel: string;
    filtersBar?: ReactNode;
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function shiftMonth(month: string, delta: number): string {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export default function AttendanceCalendarView({
    tab,
    month,
    onMonthChange,
    onOpenDate,
    groupDays,
    individualStudent,
    individualStaff,
    selectedStudentId,
    onSelectStudentId,
    studentOptions,
    selectedStaffId,
    onSelectStaffId,
    staffOptions,
    selectedSubjectId,
    canMark,
    loading,
    onReload,
    studentLabel,
    studentIdLabel,
    filtersBar,
}: Props) {
    const [memberSearch, setMemberSearch] = useState('');
    const [memberPickerOpen, setMemberPickerOpen] = useState(false);
    const memberPickerRef = useRef<HTMLDivElement>(null);
    const [detailDate, setDetailDate] = useState<string | null>(null);
    const [editStatus, setEditStatus] = useState<AttendanceStatus>('present');
    const [editRemarks, setEditRemarks] = useState('');
    const [editCheckIn, setEditCheckIn] = useState('');
    const [editCheckOut, setEditCheckOut] = useState('');
    const [savingEdit, setSavingEdit] = useState(false);
    const [editError, setEditError] = useState<string | null>(null);
    const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

    const isIndividual = tab === 'student' ? Boolean(selectedStudentId) : Boolean(selectedStaffId);
    const today = localToday();
    const currentMonth = today.slice(0, 7);

    const q = memberSearch.trim().toLowerCase();
    const filteredStudentOpts = studentOptions.filter(
        s => !q || s.name.toLowerCase().includes(q) || s.enrollmentNumber.toLowerCase().includes(q)
    );
    const filteredStaffOpts = staffOptions.filter(
        s => !q || s.name.toLowerCase().includes(q) || s.membershipId.toLowerCase().includes(q) || s.title.toLowerCase().includes(q)
    );
    const selectedMember = tab === 'student'
        ? studentOptions.find(s => s.studentId === selectedStudentId)?.name
        : staffOptions.find(s => s.userId === selectedStaffId)?.name;

    useEffect(() => {
        if (!memberPickerOpen) return;
        const closeOnOutsideClick = (event: PointerEvent) => {
            if (!memberPickerRef.current?.contains(event.target as Node)) setMemberPickerOpen(false);
        };
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setMemberPickerOpen(false);
        };
        document.addEventListener('pointerdown', closeOnOutsideClick);
        document.addEventListener('keydown', closeOnEscape);
        return () => {
            document.removeEventListener('pointerdown', closeOnOutsideClick);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, [memberPickerOpen]);

    const activeDays =
        tab === 'student'
            ? (isIndividual ? (individualStudent?.days ?? []) : groupDays)
            : (isIndividual ? (individualStaff?.days ?? []) : groupDays);

    const firstWeekday = activeDays[0]?.weekday ?? 1; // 1=Mon .. 7=Sun
    const leadingBlanks = Math.max(0, firstWeekday - 1);

    // Load detail modal state when detailDate changes
    useEffect(() => {
        if (!detailDate) return;
        setEditError(null);
        if (tab === 'student' && individualStudent?.student) {
            const day = individualStudent.days.find(d => d.date === detailDate);
            const rec = day?.records?.[0];
            setEditStatus(rec?.status ?? 'present');
            setEditRemarks(rec?.remarks ?? '');
            api<{ logs: AuditLogItem[] }>(`/attendance?mode=audit&entityType=student&entityId=${individualStudent.student.studentId}&date=${detailDate}`)
                .then(res => setAuditLogs(res.logs ?? []))
                .catch(() => setAuditLogs([]));
        } else if (tab === 'staff' && individualStaff?.staffMember) {
            const day = individualStaff.days.find(d => d.date === detailDate);
            const rec = day?.record;
            setEditStatus(rec?.status ?? 'present');
            setEditRemarks(rec?.remarks ?? '');
            setEditCheckIn(rec?.checkInTime ?? '');
            setEditCheckOut(rec?.checkOutTime ?? '');
            api<{ logs: AuditLogItem[] }>(`/attendance?mode=audit&entityType=staff&entityId=${individualStaff.staffMember.userId}&date=${detailDate}`)
                .then(res => setAuditLogs(res.logs ?? []))
                .catch(() => setAuditLogs([]));
        }
    }, [detailDate, tab, individualStudent, individualStaff]);

    const handleSaveDetail = async () => {
        if (!detailDate) return;
        setSavingEdit(true);
        setEditError(null);
        try {
            if (tab === 'student' && individualStudent?.student) {
                const day = individualStudent.days.find(d => d.date === detailDate);
                const batchId = day?.records?.[0]?.batchId || individualStudent.student.batchId;
                await api('/attendance', {
                    method: 'POST',
                    body: JSON.stringify({
                        batchId,
                        sessionDate: detailDate,
                        subjectId: selectedSubjectId && selectedSubjectId !== 'all' ? selectedSubjectId : undefined,
                        records: [{ studentId: individualStudent.student.studentId, status: editStatus, remarks: editRemarks || null }],
                    }),
                });
            } else if (tab === 'staff' && individualStaff?.staffMember) {
                await api('/attendance', {
                    method: 'POST',
                    body: JSON.stringify({
                        type: 'staff',
                        sessionDate: detailDate,
                        records: [{
                            userId: individualStaff.staffMember.userId,
                            status: editStatus,
                            checkInTime: editCheckIn || null,
                            checkOutTime: editCheckOut || null,
                            remarks: editRemarks || null,
                        }],
                    }),
                });
            }
            setDetailDate(null);
            onReload();
        } catch (err) {
            setEditError((err as Error).message);
        } finally {
            setSavingEdit(false);
        }
    };

    const handleExport = () => {
        if (tab === 'student' && isIndividual && individualStudent?.student) {
            exportToCsv(
                `student-monthly-${individualStudent.student.enrollmentNumber}-${month}.csv`,
                ['Date', 'Day Type', 'Status', 'Batch', 'Subject', 'Remarks', 'Marked By'],
                individualStudent.days.map(d => {
                    const rec = d.records[0];
                    return [
                        d.date,
                        d.isScheduled ? 'Scheduled' : 'Non-working',
                        rec ? STATUS_META[rec.status].label : (d.isScheduled ? 'Not Marked' : 'Non-working'),
                        rec?.batchName ?? individualStudent.student?.batchName ?? '',
                        rec?.subjectName ?? '',
                        rec?.remarks ?? '',
                        rec?.markedByName ?? '',
                    ];
                })
            );
        } else if (tab === 'staff' && isIndividual && individualStaff?.staffMember) {
            exportToCsv(
                `staff-monthly-${individualStaff.staffMember.name.replace(/\s+/g, '-')}-${month}.csv`,
                ['Date', 'Day Type', 'Status', 'Check In', 'Check Out', 'Remarks', 'Marked By'],
                individualStaff.days.map(d => [
                    d.date,
                    d.isScheduled ? 'Working Day' : 'Non-working',
                    d.record ? STATUS_META[d.record.status].label : (d.isScheduled ? 'Not Marked' : 'Non-working'),
                    d.record?.checkInTime ?? '',
                    d.record?.checkOutTime ?? '',
                    d.record?.remarks ?? '',
                    d.record?.markedByName ?? '',
                ])
            );
        } else {
            exportToCsv(
                `${tab}-group-monthly-${month}.csv`,
                ['Date', 'Day Type', 'Total Eligible', 'Present', 'Absent', 'Late', 'Excused', 'Not Marked'],
                groupDays.map(d => [
                    d.date,
                    d.isScheduled ? 'Scheduled' : 'Non-working',
                    d.totalEligible,
                    d.present,
                    d.absent,
                    d.late,
                    d.onLeave,
                    d.notMarked,
                ])
            );
        }
    };

    const selectedStudentProfile = tab === 'student' && isIndividual ? individualStudent?.student : null;
    const selectedStaffProfile = tab === 'staff' && isIndividual ? individualStaff?.staffMember : null;

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Calendar Toolbar: Joined Filters + Month Nav + Individual/Group Selector */}
            <div className="cs-card" style={{ padding: '14px 18px', borderRadius: '14px' }}>
                {filtersBar && (
                    <>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'flex-end' }}>
                            {filtersBar}
                        </div>
                        <div style={{ height: '1px', background: 'var(--cs-border-subtle)', margin: '14px 0' }} />
                    </>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => onMonthChange(shiftMonth(month, -1))}
                        style={{ height: '36px', width: '36px', padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                        aria-label="Previous month"
                    >
                        <ChevronLeft size={16} />
                    </button>
                    <input
                        type="month"
                        className="cs-input"
                        value={month}
                        onChange={e => e.target.value && onMonthChange(e.target.value)}
                        style={{ width: '170px', height: '36px', fontSize: '13px', fontWeight: 600 }}
                        aria-label="Select month"
                    />
                    <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => onMonthChange(shiftMonth(month, 1))}
                        style={{ height: '36px', width: '36px', padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                        aria-label="Next month"
                    >
                        <ChevronRight size={16} />
                    </button>
                    <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => onMonthChange(currentMonth)}
                        style={{ height: '36px', fontSize: '12.5px', fontWeight: 600, padding: '0 10px' }}
                    >
                        Today
                    </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'nowrap', minWidth: 0 }}>
                    <div ref={memberPickerRef} style={{ position: 'relative', width: '300px', minWidth: 0, flex: '1 1 220px' }}>
                        <button
                            type="button"
                            className="cs-input"
                            aria-label={tab === 'student' ? `Choose ${studentLabel} or group calendar` : 'Choose staff member or group calendar'}
                            aria-expanded={memberPickerOpen}
                            onClick={() => { setMemberPickerOpen(open => !open); setMemberSearch(''); }}
                            style={{ width: '100%', height: '36px', padding: '0 10px 0 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, textAlign: 'left', cursor: 'pointer', fontSize: '12.5px' }}
                        >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {selectedMember ?? (tab === 'student' ? `All ${studentLabel}s · Group calendar` : 'All staff · Group calendar')}
                            </span>
                            <ChevronDown size={15} style={{ flexShrink: 0, color: 'var(--cs-text-muted)', transform: memberPickerOpen ? 'rotate(180deg)' : undefined }} />
                        </button>
                        {memberPickerOpen && (
                            <div style={{ position: 'absolute', top: 'calc(100% + 6px)', left: 0, width: 'min(360px, calc(100vw - 32px))', maxWidth: 'calc(100vw - 32px)', padding: 8, border: '1px solid var(--cs-border)', borderRadius: 12, background: 'var(--cs-surface)', boxShadow: '0 16px 36px rgba(15, 23, 42, 0.18)', zIndex: 100 }}>
                                <div style={{ position: 'sticky', top: 0, paddingBottom: 8, background: 'var(--cs-surface)' }}>
                                    <div style={{ padding: '3px 3px 8px', fontSize: 11, fontWeight: 700, color: 'var(--cs-text-muted)', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                                        Choose {tab === 'student' ? studentLabel.toLowerCase() : 'staff member'}
                                    </div>
                                    <div style={{ position: 'relative' }}>
                                        <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--cs-text-muted)' }} />
                                        <input
                                            autoFocus
                                            className="cs-input"
                                            placeholder={tab === 'student' ? `Search ${studentLabel.toLowerCase()} or ID…` : 'Search staff…'}
                                            value={memberSearch}
                                            onChange={event => setMemberSearch(event.target.value)}
                                            style={{ width: '100%', height: 36, padding: '0 10px 0 30px', fontSize: 12.5 }}
                                        />
                                    </div>
                                </div>
                                <div style={{ maxHeight: 'min(250px, calc(100vh - 190px))', overflowY: 'auto', paddingRight: 2 }}>
                                    <button type="button" onClick={() => { tab === 'student' ? onSelectStudentId('') : onSelectStaffId(''); setMemberPickerOpen(false); setMemberSearch(''); }} style={memberOptionStyle(!isIndividual)}>
                                        <span>{tab === 'student' ? `All ${studentLabel}s · Group calendar` : 'All staff · Group calendar'}</span>
                                        {!isIndividual && <Check size={15} color="var(--cs-primary)" />}
                                    </button>
                                    <div style={{ height: 1, margin: '5px 4px', background: 'var(--cs-border-subtle)' }} />
                                    {tab === 'student'
                                        ? filteredStudentOpts.map(student => (
                                            <button key={student.studentId} type="button" onClick={() => { onSelectStudentId(student.studentId); setMemberPickerOpen(false); setMemberSearch(''); }} style={memberOptionStyle(selectedStudentId === student.studentId)}>
                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{student.name}</span>
                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0, color: 'var(--cs-text-muted)', fontSize: 11 }}>
                                                    {student.enrollmentNumber}{selectedStudentId === student.studentId && <Check size={14} color="var(--cs-primary)" />}
                                                </span>
                                            </button>
                                        ))
                                        : filteredStaffOpts.map(staff => (
                                            <button key={staff.userId} type="button" onClick={() => { onSelectStaffId(staff.userId); setMemberPickerOpen(false); setMemberSearch(''); }} style={memberOptionStyle(selectedStaffId === staff.userId)}>
                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{staff.name}</span>
                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0, color: 'var(--cs-text-muted)', fontSize: 11 }}>
                                                    {staff.title}{selectedStaffId === staff.userId && <Check size={14} color="var(--cs-primary)" />}
                                                </span>
                                            </button>
                                        ))}
                                    {((tab === 'student' && filteredStudentOpts.length === 0) || (tab === 'staff' && filteredStaffOpts.length === 0)) && (
                                        <div style={{ padding: '12px 8px', fontSize: 12, color: 'var(--cs-text-muted)', textAlign: 'center' }}>No matches found.</div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    <button type="button" className="btn-secondary" onClick={handleExport} style={{ height: '36px', padding: '0 12px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0, whiteSpace: 'nowrap' }}>
                        <Download size={14} /> Export CSV
                    </button>
                </div>
                </div>
            </div>

            {/* Individual Attendance Profile Card */}
            {selectedStudentProfile && individualStudent && (
                <div className="cs-card" style={{ padding: '16px 20px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px', marginBottom: '12px' }}>
                        <div>
                            <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--cs-text-primary)' }}>
                                {selectedStudentProfile.name}
                                <span style={{ marginLeft: '8px', fontSize: '12px', fontFamily: 'monospace', color: 'var(--cs-primary)', background: '#EEF2FF', padding: '2px 8px', borderRadius: '6px' }}>
                                    {selectedStudentProfile.enrollmentNumber}
                                </span>
                            </div>
                            <div style={{ fontSize: '12.5px', color: 'var(--cs-text-muted)', marginTop: '4px' }}>
                                {selectedStudentProfile.branchName || 'Main'} • {selectedStudentProfile.courseTitle} • {selectedStudentProfile.batchName}
                            </div>
                            {selectedStudentProfile.selectedSubjects.length > 0 && (
                                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
                                    {selectedStudentProfile.selectedSubjects.map(sub => (
                                        <span key={sub.subjectId} style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '999px', background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)', fontWeight: 600 }}>
                                            {sub.name}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                        <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', fontWeight: 600 }}>MONTHLY ATTENDANCE</div>
                            <div style={{ fontSize: '24px', fontWeight: 800, color: (individualStudent.summary.percentage ?? 0) >= 75 ? '#059669' : '#D97706' }}>
                                {(individualStudent.summary.marked ?? 0) > 0 ? `${individualStudent.summary.percentage ?? 0}%` : '—'}
                            </div>
                        </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '8px' }}>
                        <MiniStat label="Scheduled" value={individualStudent.summary.totalScheduledSessions ?? individualStudent.summary.totalMembers} color="#475569" />
                        <MiniStat label="Present" value={individualStudent.summary.present} color="#059669" />
                        <MiniStat label="Absent" value={individualStudent.summary.absent} color="#DC2626" />
                        <MiniStat label="Late" value={individualStudent.summary.late} color="#D97706" />
                        <MiniStat label="Excused" value={individualStudent.summary.onLeave} color="#2563EB" />
                    </div>
                </div>
            )}

            {selectedStaffProfile && individualStaff && (
                <div className="cs-card" style={{ padding: '16px 20px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px', marginBottom: '12px' }}>
                        <div>
                            <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--cs-text-primary)' }}>
                                {selectedStaffProfile.name}
                                <span style={{ marginLeft: '8px', fontSize: '12px', color: '#059669', background: '#ECFDF5', padding: '2px 8px', borderRadius: '6px', fontWeight: 600 }}>
                                    {selectedStaffProfile.title}
                                </span>
                            </div>
                            <div style={{ fontSize: '12.5px', color: 'var(--cs-text-muted)', marginTop: '4px' }}>
                                {selectedStaffProfile.branchName} • {selectedStaffProfile.email}
                            </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', fontWeight: 600 }}>MONTHLY ATTENDANCE</div>
                            <div style={{ fontSize: '24px', fontWeight: 800, color: (individualStaff.summary.percentage ?? 0) >= 75 ? '#059669' : '#D97706' }}>
                                {(individualStaff.summary.marked ?? 0) > 0 ? `${individualStaff.summary.percentage ?? 0}%` : '—'}
                            </div>
                        </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '8px' }}>
                        <MiniStat label="Present" value={individualStaff.summary.present} color="#059669" />
                        <MiniStat label="Absent" value={individualStaff.summary.absent} color="#DC2626" />
                        <MiniStat label="Late" value={individualStaff.summary.late} color="#D97706" />
                        <MiniStat label="Excused" value={individualStaff.summary.onLeave} color="#2563EB" />
                        <MiniStat label="Not Marked" value={individualStaff.summary.notMarked} color="#64748B" />
                    </div>
                </div>
            )}

            {/* Calendar Grid */}
            <div className="cs-card" style={{ padding: '16px', borderRadius: '14px' }}>
                <div
                    style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '10px',
                        padding: '8px',
                        marginBottom: '12px',
                        borderRadius: '10px',
                        background: 'var(--cs-surface-2)',
                        border: '1px solid var(--cs-border)',
                        fontSize: '11.5px',
                    }}
                >
                    <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', alignItems: 'center' }}>
                        {ALL_STATUSES.map(st => (
                            <span key={st} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--cs-text-secondary)', fontWeight: 600 }}>
                                <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: STATUS_META[st].color, display: 'inline-block' }} />
                                {STATUS_META[st].label}
                            </span>
                        ))}
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--cs-text-muted)', fontWeight: 600 }}>
                            <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: 'var(--cs-border-strong)', display: 'inline-block' }} />
                            Not Marked
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--cs-text-muted)', fontWeight: 600 }}>
                            <span style={{ width: '9px', height: '9px', borderRadius: '3px', background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)', display: 'inline-block' }} />
                            Non-working Day
                        </span>
                    </div>
                </div>

                {loading ? (
                    <div style={{ padding: '48px', textAlign: 'center', color: 'var(--cs-text-muted)' }}>Loading monthly calendar…</div>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <div
                            style={{
                                minWidth: '600px',
                                border: 'none',
                                borderRadius: '12px',
                                overflow: 'visible',
                                background: 'transparent',
                            }}
                        >
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px', background: 'transparent', marginBottom: '6px' }}>
                                {WEEKDAYS.map((day, idx) => (
                                    <div
                                        key={day}
                                        style={{
                                            textAlign: 'center',
                                            fontSize: '11px',
                                            fontWeight: 700,
                                            letterSpacing: '0.06em',
                                            color: idx >= 5 ? 'var(--cs-text-muted)' : 'var(--cs-text-secondary)',
                                            background: 'var(--cs-surface-2)',
                                            border: '1px solid var(--cs-border-subtle)',
                                            borderRadius: '9px',
                                            padding: '8px 4px',
                                            textTransform: 'uppercase',
                                        }}
                                    >
                                        {day.slice(0, 3)}
                                    </div>
                                ))}
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px', background: 'transparent' }}>
                                {Array.from({ length: leadingBlanks }).map((_, i) => (
                                    <div key={`blank-${i}`} aria-hidden="true" />
                                ))}

                                {!isIndividual &&
                                    groupDays.map(d => {
                                        const isToday = d.date === today;
                                        return (
                                            <button
                                                key={d.date}
                                                type="button"
                                                onClick={() => onOpenDate(d.date)}
                                                style={{
                                                    minHeight: '68px',
                                                    padding: '7px 8px',
                                                    textAlign: 'left',
                                                    cursor: 'pointer',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    justifyContent: 'space-between',
                                                    border: `1px solid ${isToday ? 'var(--cs-primary)' : 'var(--cs-border-subtle)'}`,
                                                    borderRadius: '11px',
                                                    boxShadow: isToday ? '0 0 0 2px color-mix(in srgb, var(--cs-primary) 14%, transparent)' : '0 1px 2px rgba(15, 23, 42, 0.03)',
                                                    background: d.isScheduled ? 'var(--cs-surface)' : 'var(--cs-surface-2)',
                                                }}
                                            >
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                                                    <span
                                                        style={{
                                                            fontSize: '12px',
                                                            fontWeight: 700,
                                                            width: '22px',
                                                            height: '22px',
                                                            borderRadius: '50%',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            background: isToday ? 'var(--cs-primary)' : 'transparent',
                                                            color: isToday ? '#FFFFFF' : d.isScheduled ? 'var(--cs-text-primary)' : 'var(--cs-text-muted)',
                                                        }}
                                                    >
                                                        {Number(d.date.slice(8))}
                                                    </span>
                                                    {!d.isScheduled && (
                                                        <span style={{ fontSize: '9.5px', color: 'var(--cs-text-muted)', background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)', padding: '2px 7px', borderRadius: '999px', fontWeight: 600 }}>
                                                            Off
                                                        </span>
                                                    )}
                                                </div>
                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px', marginTop: '6px' }}>
                                                    {d.present > 0 && <CountChip text={`${d.present}P`} status="present" />}
                                                    {d.absent > 0 && <CountChip text={`${d.absent}A`} status="absent" />}
                                                    {d.late > 0 && <CountChip text={`${d.late}L`} status="late" />}
                                                    {d.onLeave > 0 && <CountChip text={`${d.onLeave}E`} status="excused" />}
                                                    {d.present === 0 && d.absent === 0 && d.late === 0 && d.onLeave === 0 && d.isScheduled && d.date <= today && d.totalEligible > 0 && (
                                                        <span style={{ fontSize: '10px', color: 'var(--cs-text-muted)', fontWeight: 600 }}>{d.notMarked} not marked</span>
                                                    )}
                                                </div>
                                            </button>
                                        );
                                    })}

                                {tab === 'student' && isIndividual &&
                                    (individualStudent?.days ?? []).map(d => {
                                        const isToday = d.date === today;
                                        const rec = d.records[0];
                                        const meta = rec ? STATUS_META[rec.status] : null;
                                        return (
                                            <button
                                                key={d.date}
                                                type="button"
                                                onClick={() => setDetailDate(d.date)}
                                                style={{
                                                    minHeight: '68px',
                                                    padding: '7px 8px',
                                                    textAlign: 'left',
                                                    cursor: 'pointer',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    justifyContent: 'space-between',
                                                    border: `1px solid ${isToday ? 'var(--cs-primary)' : meta ? meta.border : 'var(--cs-border-subtle)'}`,
                                                    borderRadius: '11px',
                                                    boxShadow: isToday ? '0 0 0 2px color-mix(in srgb, var(--cs-primary) 14%, transparent)' : '0 1px 2px rgba(15, 23, 42, 0.03)',
                                                    background: meta ? meta.bg : d.isScheduled ? 'var(--cs-surface)' : 'var(--cs-surface-2)',
                                                }}
                                            >
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                                                    <span
                                                        style={{
                                                            fontSize: '12px',
                                                            fontWeight: 700,
                                                            width: '22px',
                                                            height: '22px',
                                                            borderRadius: '50%',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            background: isToday ? 'var(--cs-primary)' : 'transparent',
                                                            color: isToday ? '#FFFFFF' : d.isScheduled ? 'var(--cs-text-primary)' : 'var(--cs-text-muted)',
                                                        }}
                                                    >
                                                        {Number(d.date.slice(8))}
                                                    </span>
                                                    {meta ? (
                                                        <span
                                                            style={{
                                                                fontSize: '10px',
                                                                fontWeight: 700,
                                                                color: meta.color,
                                                                background: 'var(--cs-surface)',
                                                                border: `1px solid ${meta.border}`,
                                                                borderRadius: '999px',
                                                                padding: '0 6px',
                                                            }}
                                                        >
                                                            {meta.short}
                                                        </span>
                                                    ) : !d.isScheduled ? (
                                                        <span style={{ fontSize: '9.5px', color: 'var(--cs-text-muted)', background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)', padding: '2px 7px', borderRadius: '999px', fontWeight: 600 }}>
                                                            Off
                                                        </span>
                                                    ) : null}
                                                </div>
                                                <div style={{ fontSize: '10.5px', fontWeight: 600, color: meta ? meta.color : 'var(--cs-text-muted)', marginTop: '4px' }}>
                                                    {meta ? meta.label : d.isScheduled ? (d.date <= today ? 'Not Marked' : 'Upcoming') : 'Non-working'}
                                                </div>
                                            </button>
                                        );
                                    })}

                                {tab === 'staff' && isIndividual &&
                                    (individualStaff?.days ?? []).map(d => {
                                        const isToday = d.date === today;
                                        const rec = d.record;
                                        const meta = rec ? STATUS_META[rec.status] : null;
                                        return (
                                            <button
                                                key={d.date}
                                                type="button"
                                                onClick={() => setDetailDate(d.date)}
                                                style={{
                                                    minHeight: '68px',
                                                    padding: '7px 8px',
                                                    textAlign: 'left',
                                                    cursor: 'pointer',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    justifyContent: 'space-between',
                                                    border: `1px solid ${isToday ? 'var(--cs-primary)' : meta ? meta.border : 'var(--cs-border-subtle)'}`,
                                                    borderRadius: '11px',
                                                    boxShadow: isToday ? '0 0 0 2px color-mix(in srgb, var(--cs-primary) 14%, transparent)' : '0 1px 2px rgba(15, 23, 42, 0.03)',
                                                    background: meta ? meta.bg : d.isScheduled ? 'var(--cs-surface)' : 'var(--cs-surface-2)',
                                                }}
                                            >
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                                                    <span
                                                        style={{
                                                            fontSize: '12px',
                                                            fontWeight: 700,
                                                            width: '22px',
                                                            height: '22px',
                                                            borderRadius: '50%',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            background: isToday ? 'var(--cs-primary)' : 'transparent',
                                                            color: isToday ? '#FFFFFF' : d.isScheduled ? 'var(--cs-text-primary)' : 'var(--cs-text-muted)',
                                                        }}
                                                    >
                                                        {Number(d.date.slice(8))}
                                                    </span>
                                                    {meta ? (
                                                        <span
                                                            style={{
                                                                fontSize: '10px',
                                                                fontWeight: 700,
                                                                color: meta.color,
                                                                background: 'var(--cs-surface)',
                                                                border: `1px solid ${meta.border}`,
                                                                borderRadius: '999px',
                                                                padding: '0 6px',
                                                            }}
                                                        >
                                                            {meta.short}
                                                        </span>
                                                    ) : !d.isScheduled ? (
                                                        <span style={{ fontSize: '9.5px', color: 'var(--cs-text-muted)', background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)', padding: '2px 7px', borderRadius: '999px', fontWeight: 600 }}>
                                                            Off
                                                        </span>
                                                    ) : null}
                                                </div>
                                                <div style={{ fontSize: '10.5px', fontWeight: 600, color: meta ? meta.color : 'var(--cs-text-muted)', marginTop: '4px' }}>
                                                    {meta ? meta.label : d.isScheduled ? (d.date <= today ? 'Not Marked' : 'Upcoming') : 'Non-working'}
                                                </div>
                                            </button>
                                        );
                                    })}
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Individual Date Detail & Edit Modal */}
            {detailDate && isIndividual && (
                <Modal title={`Attendance Details — ${detailDate}`} onClose={() => setDetailDate(null)} maxWidth="540px">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                        {selectedStudentProfile && (
                            <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)', fontSize: '12.5px' }}>
                                <div style={{ fontWeight: 700, color: 'var(--cs-text-primary)' }}>
                                    {selectedStudentProfile.name} ({selectedStudentProfile.enrollmentNumber})
                                </div>
                                <div style={{ color: 'var(--cs-text-muted)', marginTop: '2px' }}>
                                    {selectedStudentProfile.courseTitle} • {selectedStudentProfile.batchName}
                                </div>
                                {(() => {
                                    const rec = individualStudent?.days.find(d => d.date === detailDate)?.records?.[0];
                                    return rec?.markedByName ? (
                                        <div style={{ color: 'var(--cs-text-muted)', marginTop: '4px', fontSize: '11.5px' }}>
                                            Marked by <strong>{rec.markedByName}</strong>
                                        </div>
                                    ) : null;
                                })()}
                            </div>
                        )}

                        {selectedStaffProfile && (
                            <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)', fontSize: '12.5px' }}>
                                <div style={{ fontWeight: 700, color: 'var(--cs-text-primary)' }}>
                                    {selectedStaffProfile.name} ({selectedStaffProfile.title})
                                </div>
                                <div style={{ color: 'var(--cs-text-muted)', marginTop: '2px' }}>
                                    {selectedStaffProfile.branchName}
                                </div>
                                {(() => {
                                    const rec = individualStaff?.days.find(d => d.date === detailDate)?.record;
                                    return rec?.markedByName ? (
                                        <div style={{ color: 'var(--cs-text-muted)', marginTop: '4px', fontSize: '11.5px' }}>
                                            Marked by <strong>{rec.markedByName}</strong>
                                        </div>
                                    ) : null;
                                })()}
                            </div>
                        )}

                        <div>
                            <label className="cs-label">Attendance Status</label>
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' }}>
                                {ALL_STATUSES.map(st => {
                                    const meta = STATUS_META[st];
                                    const active = editStatus === st;
                                    return (
                                        <button
                                            key={st}
                                            type="button"
                                            disabled={!canMark}
                                            onClick={() => setEditStatus(st)}
                                            style={{
                                                padding: '6px 12px',
                                                borderRadius: '8px',
                                                fontSize: '12.5px',
                                                fontWeight: 600,
                                                cursor: canMark ? 'pointer' : 'not-allowed',
                                                border: `1px solid ${active ? meta.color : '#E2E8F0'}`,
                                                background: active ? meta.bg : '#FFFFFF',
                                                color: active ? meta.color : '#475569',
                                            }}
                                        >
                                            {meta.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {tab === 'staff' && (
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                                <div>
                                    <label className="cs-label">Check-in Time</label>
                                    <input
                                        type="time"
                                        className="cs-input"
                                        disabled={!canMark}
                                        value={editCheckIn}
                                        onChange={e => setEditCheckIn(e.target.value)}
                                    />
                                </div>
                                <div>
                                    <label className="cs-label">Check-out Time</label>
                                    <input
                                        type="time"
                                        className="cs-input"
                                        disabled={!canMark}
                                        value={editCheckOut}
                                        onChange={e => setEditCheckOut(e.target.value)}
                                    />
                                </div>
                            </div>
                        )}

                        <div>
                            <label className="cs-label">Remarks</label>
                            <input
                                className="cs-input"
                                disabled={!canMark}
                                placeholder="Optional remarks..."
                                value={editRemarks}
                                onChange={e => setEditRemarks(e.target.value)}
                            />
                        </div>

                        {auditLogs.length > 0 && (
                            <div style={{ borderTop: '1px solid var(--cs-border)', paddingTop: '10px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: 'var(--cs-text-secondary)', marginBottom: '6px' }}>
                                    <History size={13} /> Audit History
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '110px', overflowY: 'auto', fontSize: '11.5px', color: 'var(--cs-text-muted)' }}>
                                    {auditLogs.map(log => (
                                        <div key={log.logId} style={{ padding: '4px 8px', background: 'var(--cs-surface-2)', borderRadius: '6px' }}>
                                            <strong>{log.actorName}</strong>: {String(log.details?.previousStatus ?? '—')} → <strong>{String(log.details?.newStatus ?? '')}</strong>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {editError && <div style={{ color: 'var(--cs-danger)', fontSize: '12.5px' }}>{editError}</div>}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                            <button type="button" className="btn-secondary" onClick={() => setDetailDate(null)}>Close</button>
                            {canMark && detailDate <= today && (
                                <button type="button" className="btn-primary" disabled={savingEdit} onClick={handleSaveDetail}>
                                    {savingEdit ? 'Saving…' : 'Save Attendance'}
                                </button>
                            )}
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}

function memberOptionStyle(selected: boolean): CSSProperties {
    return {
        width: '100%',
        minHeight: 36,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        padding: '7px 9px',
        border: 0,
        borderRadius: 8,
        background: selected ? 'var(--cs-primary-light)' : 'transparent',
        color: selected ? 'var(--cs-primary)' : 'var(--cs-text-primary)',
        fontSize: 12.5,
        fontWeight: selected ? 700 : 500,
        textAlign: 'left',
        cursor: 'pointer',
    };
}

function MiniStat({ label, value, color }: { label: string; value: number; color: string }) {
    return (
        <div style={{ padding: '8px 10px', borderRadius: '8px', background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)' }}>
            <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', fontWeight: 600 }}>{label}</div>
            <div style={{ fontSize: '17px', fontWeight: 800, color }}>{value}</div>
        </div>
    );
}

function CountChip({ text, status }: { text: string; status: AttendanceStatus }) {
    const meta = STATUS_META[status];
    return (
        <span style={{ fontSize: '10px', fontWeight: 700, padding: '1px 5px', borderRadius: '5px', background: meta.bg, color: meta.color, border: `1px solid ${meta.border}` }}>
            {text}
        </span>
    );
}
