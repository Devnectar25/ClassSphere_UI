'use client';
import { useState, useEffect, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Download, Calendar, CheckCircle2, AlertCircle } from 'lucide-react';
import { localToday } from '@/lib/installments';
import { api } from '@/lib/api';
import PaginationBar from './PaginationBar';
import {
    ALL_STATUSES,
    STATUS_META,
    exportToCsv,
    type AttendanceStatus,
    type StaffWeeklyResponse,
    type StudentWeeklyResponse,
} from './types';

interface Props {
    tab: 'student' | 'staff';
    weekFrom: string;
    weekTo: string;
    onPrevWeek: () => void;
    onNextWeek: () => void;
    onThisWeek: () => void;
    onPickWeekDate: (date: string) => void;
    onOpenDate: (date: string) => void;
    studentData: StudentWeeklyResponse | null;
    staffData: StaffWeeklyResponse | null;
    selectedSubjectId: string;
    canMark: boolean;
    onSaved: () => void;
    search: string;
    loading: boolean;
    studentLabel: string;
    studentIdLabel: string;
}

const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function computeLiveSummary(statuses: Array<AttendanceStatus | null>) {
    let present = 0;
    let absent = 0;
    let late = 0;
    let onLeave = 0;
    let notMarked = 0;
    for (const s of statuses) {
        if (s === 'present') present++;
        else if (s === 'absent') absent++;
        else if (s === 'late') late++;
        else if (s === 'excused') onLeave++;
        else notMarked++;
    }
    const marked = statuses.length - notMarked;
    const percentage = marked > 0 ? Math.round(((present + late) / marked) * 100) : 0;
    return { present, absent, late, onLeave, notMarked, marked, percentage };
}

export default function AttendanceWeeklyView({
    tab,
    weekFrom,
    weekTo,
    onPrevWeek,
    onNextWeek,
    onThisWeek,
    onPickWeekDate,
    onOpenDate,
    studentData,
    staffData,
    selectedSubjectId,
    canMark,
    onSaved,
    search,
    loading,
    studentLabel,
    studentIdLabel,
}: Props) {
    const WEEKLY_PAGE_SIZE = 6;
    const [page, setPage] = useState(1);
    const today = localToday();
    const [edits, setEdits] = useState<Record<string, AttendanceStatus>>({});
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    // Clear unsaved weekly edits when week, tab, or fresh server data loads
    useEffect(() => {
        setEdits({});
    }, [tab, weekFrom, studentData, staffData]);

    useEffect(() => {
        setPage(1);
    }, [tab, weekFrom, search]);

    const q = search.trim().toLowerCase();
    const days = (tab === 'student' ? studentData?.days : staffData?.days) ?? [];

    const filteredStudents = (studentData?.students ?? []).filter(
        s => !q || s.name.toLowerCase().includes(q) || s.enrollmentNumber.toLowerCase().includes(q)
    );
    const filteredStaff = (staffData?.staff ?? []).filter(
        s => !q || s.name.toLowerCase().includes(q) || s.membershipId.toLowerCase().includes(q) || s.title.toLowerCase().includes(q)
    );
    const paginatedStudents = filteredStudents.slice((page - 1) * WEEKLY_PAGE_SIZE, page * WEEKLY_PAGE_SIZE);
    const paginatedStaff = filteredStaff.slice((page - 1) * WEEKLY_PAGE_SIZE, page * WEEKLY_PAGE_SIZE);

    const editCount = useMemo(() => Object.keys(edits).length, [edits]);

    const handleCellChange = (key: string, val: string) => {
        if (!val) {
            setEdits(prev => {
                const next = { ...prev };
                delete next[key];
                return next;
            });
            return;
        }
        setEdits(prev => ({ ...prev, [key]: val as AttendanceStatus }));
    };

    const handleMarkDayAll = (date: string, status: AttendanceStatus) => {
        if (!canMark || date > today) return;
        setEdits(prev => {
            const next = { ...prev };
            if (tab === 'student') {
                for (const s of filteredStudents) {
                    next[`${s.batchId}:${s.studentId}:${date}`] = status;
                }
            } else {
                for (const s of filteredStaff) {
                    next[`${s.userId}:${date}`] = status;
                }
            }
            return next;
        });
    };

    const handleSaveWeekly = async () => {
        const entries = Object.entries(edits);
        if (entries.length === 0) return;
        setSaving(true);
        setNotice(null);
        try {
            if (tab === 'student') {
                // Group by date -> batchId
                const byDateBatch = new Map<string, Array<{ studentId: string; status: AttendanceStatus; remarks: string | null }>>();
                for (const [key, status] of entries) {
                    const [batchId, studentId, date] = key.split(':');
                    const groupKey = `${date}::${batchId}`;
                    if (!byDateBatch.has(groupKey)) byDateBatch.set(groupKey, []);
                    const existingRemarks = filteredStudents.find(s => s.batchId === batchId && s.studentId === studentId)?.days[date]?.remarks ?? null;
                    byDateBatch.get(groupKey)!.push({ studentId, status, remarks: existingRemarks });
                }
                for (const [groupKey, records] of byDateBatch.entries()) {
                    const [sessionDate, batchId] = groupKey.split('::');
                    await api('/attendance', {
                        method: 'POST',
                        body: JSON.stringify({
                            batchId,
                            sessionDate,
                            subjectId: selectedSubjectId !== 'all' ? selectedSubjectId : undefined,
                            records,
                        }),
                    });
                }
            } else {
                const byDate = new Map<string, Array<{ userId: string; status: AttendanceStatus; remarks: string | null }>>();
                for (const [key, status] of entries) {
                    const [userId, date] = key.split(':');
                    if (!byDate.has(date)) byDate.set(date, []);
                    const existingRemarks = filteredStaff.find(s => s.userId === userId)?.days[date]?.remarks ?? null;
                    byDate.get(date)!.push({ userId, status, remarks: existingRemarks });
                }
                for (const [sessionDate, records] of byDate.entries()) {
                    await api('/attendance', {
                        method: 'POST',
                        body: JSON.stringify({ type: 'staff', sessionDate, records }),
                    });
                }
            }
            setNotice({ type: 'success', text: `Saved ${entries.length} weekly attendance mark(s).` });
            setEdits({});
            onSaved();
        } catch (err) {
            setNotice({ type: 'error', text: (err as Error).message });
        } finally {
            setSaving(false);
        }
    };

    const handleExport = () => {
        const dayHeaders = days.map(d => d.date);
        if (tab === 'student') {
            exportToCsv(
                `student-weekly-attendance-${weekFrom}-to-${weekTo}.csv`,
                [studentLabel, studentIdLabel, 'Batch', ...dayHeaders, 'Present', 'Absent', 'Late', 'Excused', 'Attendance %'],
                filteredStudents.map(s => [
                    s.name,
                    s.enrollmentNumber,
                    s.batchName,
                    ...days.map(d => {
                        const cell = s.days[d.date];
                        if (cell?.status) return STATUS_META[cell.status].label;
                        return cell?.isScheduled ? 'Not Marked' : 'Non-working';
                    }),
                    s.summary.present,
                    s.summary.absent,
                    s.summary.late,
                    s.summary.onLeave,
                    `${s.summary.percentage ?? 0}%`,
                ])
            );
        } else {
            exportToCsv(
                `staff-weekly-attendance-${weekFrom}-to-${weekTo}.csv`,
                ['Staff Name', 'Designation', 'Branch', ...dayHeaders, 'Present', 'Absent', 'Late', 'Excused', 'Attendance %'],
                filteredStaff.map(s => [
                    s.name,
                    s.title,
                    s.branchName,
                    ...days.map(d => {
                        const cell = s.days[d.date];
                        if (cell?.status) return STATUS_META[cell.status].label;
                        return cell?.isScheduled ? 'Not Marked' : 'Non-working';
                    }),
                    s.summary.present,
                    s.summary.absent,
                    s.summary.late,
                    s.summary.onLeave,
                    `${s.summary.percentage ?? 0}%`,
                ])
            );
        }
    };

    const rateColor = (pct: number) => (pct >= 80 ? '#059669' : pct >= 60 ? '#D97706' : '#DC2626');

    const renderCellSelect = (
        cellKey: string,
        savedStatus: AttendanceStatus | null,
        isScheduled: boolean,
        date: string
    ) => {
        const effective = edits[cellKey] ?? savedStatus;
        const isFuture = date > today;
        const meta = effective ? STATUS_META[effective] : null;

        if (!effective && !isScheduled) {
            return (
                <span
                    title="Non-working / No scheduled session"
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '48px',
                        height: '30px',
                        borderRadius: '7px',
                        border: '1px dashed #CBD5E1',
                        background: '#F8FAFC',
                        color: '#94A3B8',
                        fontSize: '10.5px',
                        fontWeight: 600,
                    }}
                >
                    Off
                </span>
            );
        }

        if (!canMark || isFuture) {
            return (
                <span
                    title={isFuture ? 'Upcoming date' : meta ? meta.label : 'Not Marked'}
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '48px',
                        height: '30px',
                        borderRadius: '7px',
                        border: `1px solid ${meta ? meta.border : '#E2E8F0'}`,
                        background: meta ? meta.bg : '#FFFFFF',
                        color: meta ? meta.color : '#94A3B8',
                        fontSize: '11.5px',
                        fontWeight: 700,
                    }}
                >
                    {meta ? meta.short : '—'}
                </span>
            );
        }

        return (
            <select
                value={effective ?? ''}
                onChange={e => handleCellChange(cellKey, e.target.value)}
                aria-label={`Attendance for ${date}`}
                style={{
                    width: '54px',
                    height: '30px',
                    borderRadius: '7px',
                    border: `1px solid ${meta ? meta.border : '#CBD5E1'}`,
                    background: meta ? meta.bg : '#FFFFFF',
                    color: meta ? meta.color : '#64748B',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    textAlign: 'center',
                    cursor: 'pointer',
                    padding: '0 4px',
                }}
            >
                <option value="">—</option>
                {ALL_STATUSES.map(st => (
                    <option key={st} value={st}>
                        {STATUS_META[st].short}
                    </option>
                ))}
            </select>
        );
    };

    return (
        <div className="cs-card" style={{ padding: '16px 20px' }}>
            {notice && (
                <div
                    style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        marginBottom: '12px',
                        background: notice.type === 'success' ? '#ECFDF5' : '#FEF2F2',
                        border: `1px solid ${notice.type === 'success' ? '#A7F3D0' : '#FECACA'}`,
                        color: notice.type === 'success' ? '#065F46' : '#991B1B',
                        fontSize: '12.5px',
                        fontWeight: 600,
                    }}
                >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        {notice.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                        {notice.text}
                    </span>
                    <button type="button" onClick={() => setNotice(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 700 }}>
                        ✕
                    </button>
                </div>
            )}

            {/* Week Header & Navigation */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', width: '100%' }}>
                    <button type="button" className="btn-secondary" onClick={onPrevWeek} style={{ padding: '6px 10px' }} aria-label="Previous week">
                        <ChevronLeft size={16} />
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px', fontWeight: 700, color: 'var(--cs-text-primary)', padding: '0 6px' }}>
                        <Calendar size={15} color="var(--cs-primary)" />
                        <span>{weekFrom} — {weekTo}</span>
                    </div>
                    <button type="button" className="btn-secondary" onClick={onNextWeek} style={{ padding: '6px 10px' }} aria-label="Next week">
                        <ChevronRight size={16} />
                    </button>
                    <button type="button" className="btn-ghost" onClick={onThisWeek} style={{ fontSize: '12px', padding: '5px 10px' }}>
                        This Week
                    </button>
                    <input
                        type="date"
                        className="cs-input"
                        value={weekFrom}
                        onChange={e => e.target.value && onPickWeekDate(e.target.value)}
                        style={{ width: '145px', height: '34px', fontSize: '12.5px' }}
                        aria-label="Select week"
                    />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', width: '100%' }}>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', fontSize: '11.5px', alignItems: 'center' }}>
                        {ALL_STATUSES.map(st => (
                            <span key={st} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: STATUS_META[st].color, fontWeight: 600 }}>
                                <span style={{ padding: '1px 6px', borderRadius: '5px', background: STATUS_META[st].bg, border: `1px solid ${STATUS_META[st].border}` }}>
                                    {STATUS_META[st].short}
                                </span>
                                {STATUS_META[st].label}
                            </span>
                        ))}
                        <span style={{ color: '#94A3B8', fontWeight: 600 }}>— Not Marked</span>
                        <span style={{ color: '#94A3B8', fontWeight: 600 }}>Off Non-working</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap', marginLeft: 'auto' }}>
                        <button type="button" className="btn-secondary" onClick={handleExport} style={{ padding: '6px 12px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <Download size={14} /> Export CSV
                        </button>
                        {canMark && (
                            <button
                                type="button"
                                className="btn-primary"
                                disabled={saving || editCount === 0}
                                onClick={handleSaveWeekly}
                                style={{ padding: '6px 14px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                            >
                                <CheckCircle2 size={14} /> {saving ? 'Saving…' : `Save Weekly Attendance (${editCount})`}
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {loading ? (
                <div style={{ padding: '36px', textAlign: 'center', color: 'var(--cs-text-muted)', fontSize: '13.5px' }}>
                    Loading weekly attendance…
                </div>
            ) : (
                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                        <thead>
                            <tr style={{ borderBottom: '1px solid var(--cs-border)', color: 'var(--cs-text-muted)', fontSize: '11.5px', textTransform: 'uppercase' }}>
                                <th style={{ textAlign: 'left', padding: '10px 8px', minWidth: '180px' }}>{tab === 'student' ? studentLabel : 'Staff Member'}</th>
                                <th style={{ textAlign: 'left', padding: '10px 8px', minWidth: '110px' }}>{tab === 'student' ? studentIdLabel : 'Role / Branch'}</th>
                                {days.map((d, i) => (
                                    <th key={d.date} style={{ textAlign: 'center', padding: '8px 4px', minWidth: '66px' }}>
                                        <button
                                            type="button"
                                            onClick={() => onOpenDate(d.date)}
                                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 700, padding: 0 }}
                                            title={`Open ${d.date} in Daily View`}
                                        >
                                            <div>{WEEKDAY_SHORT[i] ?? ''}</div>
                                            <div style={{ fontSize: '11px', fontWeight: 500 }}>{d.date.slice(5)}</div>
                                        </button>
                                        {canMark && d.date <= today && d.isScheduled && (
                                            <div style={{ marginTop: '3px' }}>
                                                <button
                                                    type="button"
                                                    onClick={() => handleMarkDayAll(d.date, 'present')}
                                                    title={`Mark all Present for ${d.date}`}
                                                    style={{
                                                        fontSize: '10px',
                                                        fontWeight: 700,
                                                        padding: '1px 6px',
                                                        borderRadius: '4px',
                                                        border: '1px solid #A7F3D0',
                                                        background: '#ECFDF5',
                                                        color: '#059669',
                                                        cursor: 'pointer',
                                                    }}
                                                >
                                                    All P
                                                </button>
                                            </div>
                                        )}
                                    </th>
                                ))}
                                <th style={{ textAlign: 'center', padding: '10px 8px', minWidth: '110px' }}>Weekly Summary</th>
                                <th style={{ textAlign: 'right', padding: '10px 8px', minWidth: '75px' }}>%</th>
                            </tr>
                        </thead>
                        <tbody>
                            {tab === 'student' ? (
                                filteredStudents.length === 0 ? (
                                    <tr>
                                        <td colSpan={days.length + 4} style={{ textAlign: 'center', padding: '32px', color: 'var(--cs-text-muted)' }}>
                                            No {studentLabel.toLowerCase()} records found for the selected filters.
                                        </td>
                                    </tr>
                                ) : (
                                    paginatedStudents.map(s => {
                                        const liveStatuses = days
                                            .filter(d => s.days[d.date]?.isScheduled || edits[`${s.batchId}:${s.studentId}:${d.date}`] || s.days[d.date]?.status)
                                            .map(d => edits[`${s.batchId}:${s.studentId}:${d.date}`] ?? s.days[d.date]?.status ?? null);
                                        const live = computeLiveSummary(liveStatuses);
                                        return (
                                            <tr key={`${s.batchId}:${s.studentId}`} style={{ borderBottom: '1px solid var(--cs-border-subtle)' }}>
                                                <td style={{ padding: '10px 8px', fontWeight: 600, color: 'var(--cs-text-primary)' }}>
                                                    <div>{s.name}</div>
                                                    <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', fontWeight: 400 }}>{s.courseTitle} • {s.batchName}</div>
                                                </td>
                                                <td style={{ padding: '10px 8px', fontSize: '12px', color: 'var(--cs-text-secondary)', fontFamily: 'monospace' }}>
                                                    {s.enrollmentNumber}
                                                </td>
                                                {days.map(d => {
                                                    const cell = s.days[d.date];
                                                    const cellKey = `${s.batchId}:${s.studentId}:${d.date}`;
                                                    return (
                                                        <td key={d.date} style={{ textAlign: 'center', padding: '8px 4px' }}>
                                                            {renderCellSelect(cellKey, cell?.status ?? null, cell?.isScheduled ?? d.isScheduled, d.date)}
                                                        </td>
                                                    );
                                                })}
                                                <td style={{ textAlign: 'center', padding: '10px 8px', fontSize: '12px', color: 'var(--cs-text-secondary)' }}>
                                                    <span style={{ color: '#059669', fontWeight: 600 }}>{live.present}P</span>
                                                    {' · '}
                                                    <span style={{ color: '#DC2626', fontWeight: 600 }}>{live.absent}A</span>
                                                    {live.late > 0 && <> · <span style={{ color: '#D97706', fontWeight: 600 }}>{live.late}L</span></>}
                                                    {live.onLeave > 0 && <> · <span style={{ color: '#2563EB', fontWeight: 600 }}>{live.onLeave}E</span></>}
                                                </td>
                                                <td style={{ textAlign: 'right', padding: '10px 8px', fontWeight: 700, color: live.marked > 0 ? rateColor(live.percentage) : '#94A3B8' }}>
                                                    {live.marked > 0 ? `${live.percentage}%` : '—'}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )
                            ) : filteredStaff.length === 0 ? (
                                <tr>
                                    <td colSpan={days.length + 4} style={{ textAlign: 'center', padding: '32px', color: 'var(--cs-text-muted)' }}>
                                        No staff records found for the selected filters.
                                    </td>
                                </tr>
                            ) : (
                                paginatedStaff.map(s => {
                                    const liveStatuses = days
                                        .filter(d => s.days[d.date]?.isScheduled || edits[`${s.userId}:${d.date}`] || s.days[d.date]?.status)
                                        .map(d => edits[`${s.userId}:${d.date}`] ?? s.days[d.date]?.status ?? null);
                                    const live = computeLiveSummary(liveStatuses);
                                    return (
                                        <tr key={s.userId} style={{ borderBottom: '1px solid var(--cs-border-subtle)' }}>
                                            <td style={{ padding: '10px 8px', fontWeight: 600, color: 'var(--cs-text-primary)' }}>
                                                {s.name}
                                            </td>
                                            <td style={{ padding: '10px 8px', fontSize: '12px', color: 'var(--cs-text-secondary)' }}>
                                                <div>{s.title}</div>
                                                <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)' }}>{s.branchName}</div>
                                            </td>
                                            {days.map(d => {
                                                const cell = s.days[d.date];
                                                const cellKey = `${s.userId}:${d.date}`;
                                                return (
                                                    <td key={d.date} style={{ textAlign: 'center', padding: '8px 4px' }}>
                                                        {renderCellSelect(cellKey, cell?.status ?? null, cell?.isScheduled ?? d.isScheduled, d.date)}
                                                    </td>
                                                );
                                            })}
                                            <td style={{ textAlign: 'center', padding: '10px 8px', fontSize: '12px', color: 'var(--cs-text-secondary)' }}>
                                                <span style={{ color: '#059669', fontWeight: 600 }}>{live.present}P</span>
                                                {' · '}
                                                <span style={{ color: '#DC2626', fontWeight: 600 }}>{live.absent}A</span>
                                                {live.late > 0 && <> · <span style={{ color: '#D97706', fontWeight: 600 }}>{live.late}L</span></>}
                                                {live.onLeave > 0 && <> · <span style={{ color: '#2563EB', fontWeight: 600 }}>{live.onLeave}E</span></>}
                                            </td>
                                            <td style={{ textAlign: 'right', padding: '10px 8px', fontWeight: 700, color: live.marked > 0 ? rateColor(live.percentage) : '#94A3B8' }}>
                                                {live.marked > 0 ? `${live.percentage}%` : '—'}
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                    <PaginationBar
                        page={page}
                        pageSize={WEEKLY_PAGE_SIZE}
                        total={tab === 'student' ? filteredStudents.length : filteredStaff.length}
                        onPageChange={setPage}
                    />
                </div>
            )}
        </div>
    );
}
