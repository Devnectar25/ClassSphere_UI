'use client';
import { useState, useMemo, useEffect } from 'react';
import { BookOpen, Layers, Search, X, Check, MapPin, Info } from 'lucide-react';
import Modal from '@/components/Modal';
import { api, useApi } from '@/lib/api';
import { useWorkspace } from '@/lib/workspace';
import { useLabels } from '@/academy-categories/labels';

export interface StaffAssignments {
    courseIds: string[];
    batchIds: string[];
}

export const NO_ASSIGNMENTS: StaffAssignments = { courseIds: [], batchIds: [] };

interface Course {
    courseId: string;
    title: string;
    code?: string;
    branchId?: string | null;
    branchName?: string;
    batchCount?: number;
    isActive?: boolean;
}

interface Batch {
    batchId: string;
    name: string;
    courseId?: string;
    courseTitle?: string;
    branchId?: string;
    branchName?: string;
    room?: string | null;
    capacity?: number;
}

/** Keeps only courses & batches that belong to the active branch filter. */
function within(value: StaffAssignments, courses: Course[], batches: Batch[]): StaffAssignments {
    const validCourseIds = new Set(courses.map(c => c.courseId));
    const validBatchIds = new Set(batches.map(b => b.batchId));
    return {
        courseIds: (value?.courseIds || []).filter(id => validCourseIds.has(id)),
        batchIds: (value?.batchIds || []).filter(id => validBatchIds.has(id)),
    };
}

/**
 * Multiple Courses and Batches selector with branch filtering.
 * When branchId is selected (e.g. Mumbai), courses and batches are filtered strictly to that branch.
 * When branchId is empty (All branches), all academy courses and batches are selectable with branch badges.
 */
export function StaffAccessFields({
    branchId,
    value = NO_ASSIGNMENTS,
    onChange,
    role = 'Instructor',
    branchName,
    showBatches = true,
}: {
    branchId: string;
    value: StaffAssignments;
    onChange: (value: StaffAssignments) => void;
    role?: string;
    branchName?: string;
    /** false = courses only (an instructor's eligible courses; their batches are set with Assign batches) */
    showBatches?: boolean;
}) {
    const L = useLabels();
    const roleDisplayLower = role === 'Instructor' && L.teacher !== 'Teacher' ? L.teacherLower : role.toLowerCase();
    const { data: allCourses, error: courseError } = useApi<Course[]>('/courses?branchId=all');
    const { data: allBatches, error: batchError } = useApi<Batch[]>('/batches?branchId=all');
    const [courseSearch, setCourseSearch] = useState('');
    const [batchSearch, setBatchSearch] = useState('');

    // Filter batches strictly by active branch
    const branchBatches = useMemo(() => {
        if (!allBatches) return [];
        if (!branchId) return allBatches;
        return allBatches.filter(b => b.branchId === branchId);
    }, [allBatches, branchId]);

    // Filter courses strictly by active branch (courses explicitly in this branch, or unbranched courses that have a batch in this branch / no batches anywhere)
    const branchCourses = useMemo(() => {
        if (!allCourses) return [];
        if (!branchId) return allCourses;
        return allCourses.filter(c => {
            if (c.branchId) return c.branchId === branchId;
            const hasBatchInBranch = (allBatches ?? []).some(b => b.courseId === c.courseId && b.branchId === branchId);
            if (hasBatchInBranch) return true;
            const hasAnyBatch = (allBatches ?? []).some(b => b.courseId === c.courseId);
            return !hasAnyBatch;
        });
    }, [allCourses, allBatches, branchId]);

    // Reconcile selected IDs when branch changes so out-of-branch items are stripped
    useEffect(() => {
        if (!allCourses || !allBatches) return;
        const validCourseIds = new Set(branchCourses.map(c => c.courseId));
        const validBatchIds = new Set(branchBatches.map(b => b.batchId));
        const cleanedCourses = (value?.courseIds || []).filter(id => validCourseIds.has(id));
        const cleanedBatches = (value?.batchIds || []).filter(id => validBatchIds.has(id));
        if (
            cleanedCourses.length !== (value?.courseIds || []).length ||
            cleanedBatches.length !== (value?.batchIds || []).length
        ) {
            onChange({ courseIds: cleanedCourses, batchIds: cleanedBatches });
        }
    }, [branchCourses, branchBatches, allCourses, allBatches, value?.courseIds, value?.batchIds, onChange]);

    // Filtered by search query
    const displayedCourses = useMemo(() => {
        const q = courseSearch.trim().toLowerCase();
        if (!q) return branchCourses;
        return branchCourses.filter(c =>
            c.title.toLowerCase().includes(q) || (c.code && c.code.toLowerCase().includes(q))
        );
    }, [branchCourses, courseSearch]);

    const selectedCourseIds = value?.courseIds || [];
    const selectedBatchIds = value?.batchIds || [];

    const eligibleBatches = useMemo(() => {
        if (selectedCourseIds.length === 0) return branchBatches;
        return branchBatches.filter(b => b.courseId && selectedCourseIds.includes(b.courseId));
    }, [branchBatches, selectedCourseIds]);

    const displayedBatches = useMemo(() => {
        const q = batchSearch.trim().toLowerCase();
        if (!q) return eligibleBatches;
        return eligibleBatches.filter(b =>
            b.name.toLowerCase().includes(q) || (b.courseTitle && b.courseTitle.toLowerCase().includes(q))
        );
    }, [eligibleBatches, batchSearch]);

    // Course actions
    const toggleCourse = (courseId: string) => {
        const isSelected = selectedCourseIds.includes(courseId);
        if (isSelected) {
            // Deselect course and remove any batches belonging to it
            const newCourseIds = selectedCourseIds.filter(id => id !== courseId);
            const newBatchIds = selectedBatchIds.filter(bid => {
                const b = allBatches?.find(x => x.batchId === bid);
                return b?.courseId !== courseId;
            });
            onChange({ courseIds: newCourseIds, batchIds: newBatchIds });
        } else {
            onChange({ courseIds: [...selectedCourseIds, courseId], batchIds: selectedBatchIds });
        }
    };

    const selectAllCourses = () => {
        const visibleIds = displayedCourses.map(c => c.courseId);
        const combined = Array.from(new Set([...selectedCourseIds, ...visibleIds]));
        onChange({ courseIds: combined, batchIds: selectedBatchIds });
    };

    const clearCourses = () => {
        onChange({ courseIds: [], batchIds: [] });
    };

    // Batch actions
    const toggleBatch = (batchId: string) => {
        const isSelected = selectedBatchIds.includes(batchId);
        if (isSelected) {
            const newBatchIds = selectedBatchIds.filter(id => id !== batchId);
            onChange({ courseIds: selectedCourseIds, batchIds: newBatchIds });
        } else {
            const b = allBatches?.find(x => x.batchId === batchId);
            const newBatchIds = [...selectedBatchIds, batchId];
            const newCourseIds = (b?.courseId && !selectedCourseIds.includes(b.courseId))
                ? [...selectedCourseIds, b.courseId]
                : selectedCourseIds;
            onChange({ courseIds: newCourseIds, batchIds: newBatchIds });
        }
    };

    const selectAllBatches = () => {
        const visibleBatchIds = displayedBatches.map(b => b.batchId);
        const combinedBatches = Array.from(new Set([...selectedBatchIds, ...visibleBatchIds]));
        const associatedCourseIds = displayedBatches.map(b => b.courseId).filter((cid): cid is string => Boolean(cid));
        const combinedCourses = Array.from(new Set([...selectedCourseIds, ...associatedCourseIds]));
        onChange({ courseIds: combinedCourses, batchIds: combinedBatches });
    };

    const clearBatches = () => {
        onChange({ courseIds: selectedCourseIds, batchIds: [] });
    };

    if (!allCourses || !allBatches) {
        return (
            <div style={{ padding: '12px', borderRadius: '8px', background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)', fontSize: '12.5px', color: (courseError || batchError) ? '#EF4444' : 'var(--cs-text-muted)' }}>
                {courseError || batchError || `Loading ${L.coursesLower} and ${L.batchesLower}…`}
            </div>
        );
    }

    const activeBranchLabel = branchName || (branchId ? 'Selected Branch' : 'All Branches');

    return (
        <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            background: 'var(--cs-surface-2)',
            border: '1px solid var(--cs-border)',
            borderRadius: '12px',
            padding: '14px 16px'
        }}>
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: 28, height: 28, borderRadius: '8px', background: 'rgba(108,99,255,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6C63FF' }}>
                        <BookOpen size={15} />
                    </div>
                    <div>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--cs-text-primary)' }}>
                            {L.courses} &amp; {L.batches} Assignment
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)' }}>
                            Assign multiple {L.coursesLower} &amp; {L.batchesLower} for this {roleDisplayLower}
                        </div>
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className="badge badge-primary" style={{ fontSize: '11px', padding: '3px 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <MapPin size={11} /> {branchId ? `Branch: ${activeBranchLabel}` : 'All Branches'}
                    </span>
                </div>
            </div>

            {/* COURSES SECTION */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--cs-text-primary)' }}>{L.courses}</span>
                        <span style={{ fontSize: '11px', color: selectedCourseIds.length > 0 ? '#6C63FF' : 'var(--cs-text-muted)', fontWeight: 600 }}>
                            ({selectedCourseIds.length} of {branchCourses.length} selected)
                        </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {displayedCourses.length > 0 && (
                            <button
                                type="button"
                                className="btn-ghost"
                                style={{ padding: '2px 8px', fontSize: '11px', height: 'auto', color: 'var(--cs-primary)', fontWeight: 600 }}
                                onClick={selectAllCourses}
                            >
                                Select All ({displayedCourses.length})
                            </button>
                        )}
                        {selectedCourseIds.length > 0 && (
                            <button
                                type="button"
                                className="btn-ghost"
                                style={{ padding: '2px 8px', fontSize: '11px', height: 'auto', color: 'var(--cs-text-muted)', fontWeight: 600 }}
                                onClick={clearCourses}
                            >
                                Clear
                            </button>
                        )}
                    </div>
                </div>

                {/* Course search input if courses > 4 */}
                {branchCourses.length > 4 && (
                    <div style={{ position: 'relative' }}>
                        <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--cs-text-muted)' }} />
                        <input
                            className="cs-input"
                            style={{ paddingLeft: '28px', paddingRight: '26px', fontSize: '11.5px', height: '30px' }}
                            placeholder={`Filter ${L.coursesLower} by name or code…`}
                            value={courseSearch}
                            onChange={e => setCourseSearch(e.target.value)}
                        />
                        {courseSearch && (
                            <button
                                type="button"
                                onClick={() => setCourseSearch('')}
                                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--cs-text-muted)' }}
                            >
                                <X size={12} />
                            </button>
                        )}
                    </div>
                )}

                {/* Courses Multi-Select Grid */}
                <div
                    role="group"
                    aria-label={L.courses}
                    style={{
                        maxHeight: '160px',
                        overflowY: 'auto',
                        border: '1px solid var(--cs-border)',
                        borderRadius: '8px',
                        padding: '8px',
                        background: 'var(--cs-surface)',
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                        gap: '6px'
                    }}
                >
                    {branchCourses.length === 0 ? (
                        <div style={{ gridColumn: '1 / -1', padding: '12px', textAlign: 'center', fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                            No {L.coursesLower} found for this branch.
                        </div>
                    ) : displayedCourses.length === 0 ? (
                        <div style={{ gridColumn: '1 / -1', padding: '12px', textAlign: 'center', fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                            No {L.coursesLower} match &quot;{courseSearch}&quot;.
                        </div>
                    ) : (
                        displayedCourses.map(c => {
                            const isChecked = selectedCourseIds.includes(c.courseId);
                            const batchCount = allBatches.filter(b => b.courseId === c.courseId && (!branchId || b.branchId === branchId)).length;
                            return (
                                <div
                                    key={c.courseId}
                                    onClick={() => toggleCourse(c.courseId)}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '8px',
                                        padding: '7px 10px',
                                        borderRadius: '6px',
                                        cursor: 'pointer',
                                        border: `1px solid ${isChecked ? '#6C63FF' : 'var(--cs-border)'}`,
                                        background: isChecked ? 'rgba(108, 99, 255, 0.08)' : 'var(--cs-surface-2)',
                                        transition: 'all 0.15s ease'
                                    }}
                                >
                                    <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() => {}} // handled by tile click
                                        style={{ cursor: 'pointer', accentColor: '#6C63FF' }}
                                    />
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                            {c.code && (
                                                <span style={{
                                                    fontSize: '10.5px',
                                                    fontWeight: 700,
                                                    background: isChecked ? '#6C63FF' : 'var(--cs-surface)',
                                                    color: isChecked ? '#FFFFFF' : '#6C63FF',
                                                    padding: '1px 5px',
                                                    borderRadius: '4px',
                                                    border: '1px solid rgba(108, 99, 255, 0.3)'
                                                }}>
                                                    {c.code}
                                                </span>
                                            )}
                                            <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--cs-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                {c.title}
                                            </span>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '2px', fontSize: '10.5px', color: 'var(--cs-text-muted)' }}>
                                            {!branchId && c.branchName && (
                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                                                    <MapPin size={9} /> {c.branchName}
                                                </span>
                                            )}
                                            <span>{batchCount} {batchCount === 1 ? L.batchLower : L.batchesLower}</span>
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>

            {/* BATCHES SECTION */}
            {!showBatches ? (
                <div style={{ fontSize: '12px', color: 'var(--cs-text-secondary)', background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)', borderRadius: '8px', padding: '8px 10px' }}>
                    {L.batches} are not changed here. Use <strong>Assign {L.batchesLower}</strong> in Users &amp; Roles, or <strong>Assign</strong> on a {L.batchLower}. An empty {L.courseLower} list means eligible for every {L.courseLower}.
                </div>
            ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '2px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--cs-text-primary)' }}>{L.batches}</span>
                        <span style={{ fontSize: '11px', color: selectedBatchIds.length > 0 ? '#10B981' : 'var(--cs-text-muted)', fontWeight: 600 }}>
                            ({selectedBatchIds.length} of {eligibleBatches.length} selected)
                        </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {displayedBatches.length > 0 && (
                            <button
                                type="button"
                                className="btn-ghost"
                                style={{ padding: '2px 8px', fontSize: '11px', height: 'auto', color: 'var(--cs-primary)', fontWeight: 600 }}
                                onClick={selectAllBatches}
                            >
                                Select All ({displayedBatches.length})
                            </button>
                        )}
                        {selectedBatchIds.length > 0 && (
                            <button
                                type="button"
                                className="btn-ghost"
                                style={{ padding: '2px 8px', fontSize: '11px', height: 'auto', color: 'var(--cs-text-muted)', fontWeight: 600 }}
                                onClick={clearBatches}
                            >
                                Clear
                            </button>
                        )}
                    </div>
                </div>

                {/* Batch search input if batches > 4 */}
                {eligibleBatches.length > 4 && (
                    <div style={{ position: 'relative' }}>
                        <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--cs-text-muted)' }} />
                        <input
                            className="cs-input"
                            style={{ paddingLeft: '28px', paddingRight: '26px', fontSize: '11.5px', height: '30px' }}
                            placeholder={`Filter ${L.batchesLower} by name or ${L.courseLower}…`}
                            value={batchSearch}
                            onChange={e => setBatchSearch(e.target.value)}
                        />
                        {batchSearch && (
                            <button
                                type="button"
                                onClick={() => setBatchSearch('')}
                                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--cs-text-muted)' }}
                            >
                                <X size={12} />
                            </button>
                        )}
                    </div>
                )}

                {/* Batches multi-select list or empty notice */}
                {eligibleBatches.length === 0 ? (
                    <div style={{
                        padding: '12px 14px',
                        borderRadius: '8px',
                        background: 'var(--cs-surface)',
                        border: '1px dashed var(--cs-border)',
                        textAlign: 'center',
                        fontSize: '12px',
                        color: 'var(--cs-text-muted)'
                    }}>
                        <Layers size={16} style={{ margin: '0 auto 4px', color: '#6C63FF', opacity: 0.8 }} />
                        <div style={{ fontWeight: 600, color: 'var(--cs-text-secondary)' }}>
                            {selectedCourseIds.length > 0 ? `No ${L.batchesLower} found for the selected ${L.coursesLower}.` : `No ${L.batchesLower} created under this branch yet.`}
                        </div>
                        <div style={{ fontSize: '11px', marginTop: '2px', color: 'var(--cs-text-muted)' }}>
                            Selected {L.coursesLower} will be saved for this user. When new {L.batchesLower} are scheduled, they will be assignable directly.
                        </div>
                    </div>
                ) : (
                    <div
                        role="group"
                        aria-label={L.batches}
                        style={{
                            maxHeight: '220px',
                            overflowY: 'auto',
                            border: '1px solid var(--cs-border)',
                            borderRadius: '8px',
                            padding: '8px',
                            background: 'var(--cs-surface)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '10px'
                        }}
                    >
                        {displayedBatches.length === 0 ? (
                            <div style={{ padding: '12px', textAlign: 'center', fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                                No batches match &quot;{batchSearch}&quot;.
                            </div>
                        ) : (() => {
                            const groups: Array<{ courseId: string; code?: string | null; title: string; items: typeof displayedBatches }> = [];
                            if (selectedCourseIds.length > 0) {
                                for (const cid of selectedCourseIds) {
                                    const c = branchCourses.find(x => x.courseId === cid) ?? allCourses?.find(x => x.courseId === cid);
                                    const items = displayedBatches.filter(b => b.courseId === cid);
                                    if (batchSearch.trim() && items.length === 0) continue;
                                    groups.push({
                                        courseId: cid,
                                        code: c?.code,
                                        title: c?.title ?? items[0]?.courseTitle ?? L.course,
                                        items,
                                    });
                                }
                            } else {
                                const byCourse = new Map<string, typeof displayedBatches>();
                                for (const b of displayedBatches) {
                                    const key = b.courseId || '__other__';
                                    const list = byCourse.get(key) ?? [];
                                    list.push(b);
                                    byCourse.set(key, list);
                                }
                                for (const [cid, items] of byCourse.entries()) {
                                    const c = branchCourses.find(x => x.courseId === cid) ?? allCourses?.find(x => x.courseId === cid);
                                    groups.push({
                                        courseId: cid,
                                        code: c?.code,
                                        title: c?.title ?? items[0]?.courseTitle ?? `Other ${L.batches}`,
                                        items,
                                    });
                                }
                            }

                            return groups.map(group => (
                                <div key={group.courseId} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '8px',
                                        padding: '4px 8px',
                                        borderRadius: '6px',
                                        background: 'rgba(108, 99, 255, 0.06)',
                                        border: '1px solid rgba(108, 99, 255, 0.16)',
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                                            {group.code && (
                                                <span style={{
                                                    fontSize: '10px',
                                                    fontWeight: 700,
                                                    background: '#6C63FF',
                                                    color: '#FFFFFF',
                                                    padding: '1px 5px',
                                                    borderRadius: '4px',
                                                    flexShrink: 0,
                                                }}>
                                                    {group.code}
                                                </span>
                                            )}
                                            <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--cs-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                {group.title}
                                            </span>
                                        </div>
                                        <span style={{ fontSize: '10.5px', fontWeight: 600, color: 'var(--cs-text-muted)', whiteSpace: 'nowrap', flexShrink: 0 }}>
                                            {group.items.length} {group.items.length === 1 ? L.batchLower : L.batchesLower}
                                        </span>
                                    </div>

                                    {group.items.length === 0 ? (
                                        <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', fontStyle: 'italic', padding: '2px 8px' }}>
                                            No {L.batchesLower} scheduled for this {L.courseLower} yet.
                                        </div>
                                    ) : (
                                        <div style={{
                                            display: 'grid',
                                            gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                                            gap: '6px',
                                        }}>
                                            {group.items.map(b => {
                                                const isChecked = selectedBatchIds.includes(b.batchId);
                                                return (
                                                    <div
                                                        key={b.batchId}
                                                        onClick={() => toggleBatch(b.batchId)}
                                                        style={{
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            gap: '8px',
                                                            padding: '7px 10px',
                                                            borderRadius: '6px',
                                                            cursor: 'pointer',
                                                            border: `1px solid ${isChecked ? '#10B981' : 'var(--cs-border)'}`,
                                                            background: isChecked ? 'rgba(16, 185, 129, 0.08)' : 'var(--cs-surface-2)',
                                                            transition: 'all 0.15s ease'
                                                        }}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={isChecked}
                                                            onChange={() => {}}
                                                            style={{ cursor: 'pointer', accentColor: '#10B981' }}
                                                        />
                                                        <div style={{ flex: 1, minWidth: 0 }}>
                                                            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--cs-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                {b.name}
                                                            </div>
                                                            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '2px 8px', marginTop: '2px', fontSize: '10.5px', color: 'var(--cs-text-muted)' }}>
                                                                {!branchId && b.branchName && <span style={{ whiteSpace: 'nowrap' }}>{b.branchName}</span>}
                                                                {b.room && <span style={{ whiteSpace: 'nowrap' }}>· {L.classroom}: {b.room}</span>}
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            ));
                        })()}
                    </div>
                )}
            </div>
            )}

            {/* Bottom summary pill */}
            <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '8px',
                paddingTop: '6px',
                borderTop: '1px solid var(--cs-border)',
                fontSize: '11.5px',
                color: 'var(--cs-text-muted)'
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Check size={13} color="#10B981" />
                    <span>
                        Selected: <strong style={{ color: '#6C63FF' }}>{selectedCourseIds.length}</strong> {selectedCourseIds.length === 1 ? L.courseLower : L.coursesLower}, <strong style={{ color: '#10B981' }}>{selectedBatchIds.length}</strong> {selectedBatchIds.length === 1 ? L.batchLower : L.batchesLower}
                    </span>
                </div>
                {selectedCourseIds.length === 0 && selectedBatchIds.length === 0 && (
                    <span style={{ color: '#D97706', fontSize: '11px' }}>
                        (Optional: select {L.coursesLower} to grant access now)
                    </span>
                )}
            </div>
        </div>
    );
}

/** Branch, courses and batches of an existing Staff or Instructor user. */
export function StaffAccessDialog({ member, branches, onClose, onSaved }: {
    member: { membershipId: string; fullName: string; role?: string; branchId?: string | null; assignments?: StaffAssignments };
    branches: Array<{ branchId: string; name: string }>; onClose: () => void; onSaved: () => void;
}) {
    const L = useLabels();
    const [branchId, setBranchId] = useState(member.branchId ?? '');
    const [value, setValue] = useState<StaffAssignments>(member.assignments ?? NO_ASSIGNMENTS);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const activeBranchName = branches.find(b => b.branchId === branchId)?.name;

    const save = async () => {
        setBusy(true);
        setError(null);
        try {
            await api('/staff', {
                method: 'PUT',
                body: JSON.stringify({
                    action: 'assign',
                    membershipId: member.membershipId,
                    branchId: branchId || null,
                    assignments: value
                })
            });
            onSaved();
        } catch (err) {
            setError((err as Error).message);
            setBusy(false);
        }
    };

    return (
        <Modal title={member.role === 'Instructor' ? `Eligible ${L.courses} — ${member.fullName}` : `Assign ${L.courses} & ${L.batches} — ${member.fullName}`} onClose={onClose} maxWidth="660px">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                    <label className="cs-label" htmlFor="staff-branch">Campus Branch</label>
                    <select
                        id="staff-branch"
                        className="cs-input"
                        value={branchId}
                        disabled={Boolean(member.branchId)}
                        style={member.branchId ? { background: 'var(--cs-surface-2)', cursor: 'not-allowed', opacity: 0.85 } : undefined}
                        onChange={e => {
                            setBranchId(e.target.value);
                            setValue(NO_ASSIGNMENTS);
                        }}
                    >
                        <option value="">All branches</option>
                        {branches.map(b => <option key={b.branchId} value={b.branchId}>{b.name}</option>)}
                    </select>
                    {member.branchId && (
                        <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '4px' }}>
                            Assigned to <strong>{activeBranchName || 'this branch'}</strong> — only {L.coursesLower} and {L.batchesLower} in this branch can be assigned.
                        </div>
                    )}
                </div>

                <StaffAccessFields
                    branchId={branchId}
                    value={value}
                    onChange={setValue}
                    role={member.role || 'Staff'}
                    branchName={activeBranchName}
                    showBatches={member.role !== 'Instructor'}
                />

                {error && (
                    <div role="alert" style={{ padding: '9px 12px', borderRadius: '8px', background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', fontSize: '12.5px' }}>
                        {error}
                    </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                    <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn-primary" disabled={busy} onClick={save}>
                        {busy ? 'Saving…' : 'Save Access'}
                    </button>
                </div>
            </div>
        </Modal>
    );
}

/** Tells Staff why their lists are empty. */
export function StaffAccessNotice() {
    const L = useLabels();
    const { workspace } = useWorkspace();
    const access = workspace?.staffAccess;
    if (!access || access.courses > 0 || access.batches > 0) return null;
    return (
        <div role="status" style={{ display: 'flex', gap: '8px', alignItems: 'center', margin: '12px 24px 0', padding: '10px 14px', borderRadius: '8px', border: '1px solid #FDE68A', background: '#FFFBEB', color: '#92400E', fontSize: '12.5px' }}>
            <Info size={15} style={{ flexShrink: 0 }} /> No {L.coursesLower} or {L.batchesLower} are assigned to you yet. Ask your academy admin to assign them under {L.staffPageTitle}.
        </div>
    );
}
