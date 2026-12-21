'use client';
import { useState } from 'react';
import { AlertTriangle, UserCheck, UserMinus } from 'lucide-react';
import Modal from '@/components/Modal';
import PageState from '@/components/PageState';
import { api, useApi } from '@/lib/api';
import { useLabels } from '@/academy-categories/labels';

interface Candidate {
    userId: string;
    fullName: string;
    role: string;
    title: string | null;
    branchName: string | null;
    courseIds: string[];
    batchCount: number;
}

/**
 * "Assign Instructor" for one batch (PATCH /batches). Lists only instructors eligible for the batch's branch and course
 * (GET /batches?action=eligible-instructors); also reassigns or removes the current one. Creating the batch never
 * depends on this: a batch without an instructor is simply "Unassigned".
 */
export default function AssignInstructorModal({ batch, onClose, onSaved }: {
    batch: { batchId: string; name: string; courseTitle?: string; branchName?: string; instructorUserId?: string | null; instructorName?: string | null };
    onClose: () => void;
    onSaved: () => void;
}) {
    const L = useLabels();
    const { data: candidates, error } = useApi<Candidate[]>(`/batches?action=eligible-instructors&batchId=${encodeURIComponent(batch.batchId)}`);
    const [selected, setSelected] = useState<string>(batch.instructorUserId ?? '');
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);

    const save = async (instructorUserId: string | null) => {
        setSaving(true);
        setSaveError(null);
        try {
            await api('/batches', { method: 'PATCH', body: JSON.stringify({ batchId: batch.batchId, instructorUserId }) });
            onSaved();
            onClose();
        } catch (err) {
            setSaveError((err as Error).message);
        } finally {
            setSaving(false);
        }
    };

    const changed = (selected || null) !== (batch.instructorUserId ?? null);

    return (
        <Modal title={`Assign ${L.teacher}: ${batch.name}`} onClose={onClose} maxWidth="520px">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ fontSize: '12.5px', color: 'var(--cs-text-secondary)' }}>
                    {batch.courseTitle && <>{L.course}: <strong>{batch.courseTitle}</strong></>}
                    {batch.branchName && <> · Branch: <strong>{batch.branchName}</strong></>}
                    <div style={{ marginTop: '4px' }}>
                        Current {L.teacherLower}: <strong>{batch.instructorName || `Unassigned`}</strong>
                    </div>
                </div>

                {!candidates ? <PageState error={error} /> : candidates.length === 0 ? (
                    <div role="status" style={{ display: 'flex', gap: '8px', padding: '10px 12px', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '8px', fontSize: '12.5px', color: '#92400E' }}>
                        <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                        <span>No eligible {L.teachersLower} for this {L.batchLower}&apos;s branch and {L.courseLower}. Create one in Users &amp; Roles (role Instructor, this branch or all branches, eligible for this {L.courseLower}), then assign here.</span>
                    </div>
                ) : (
                    <div role="radiogroup" aria-label={`Eligible ${L.teachersLower}`} style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '320px', overflowY: 'auto' }}>
                        {candidates.map(c => (
                            <label key={c.userId} style={{
                                display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '8px', cursor: 'pointer',
                                border: `1px solid ${selected === c.userId ? 'var(--cs-primary)' : 'var(--cs-border)'}`,
                                background: selected === c.userId ? 'rgba(108, 99, 255, 0.06)' : 'transparent',
                            }}>
                                <input type="radio" name="instructor" checked={selected === c.userId} onChange={() => setSelected(c.userId)} />
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: '13px', fontWeight: 600 }}>{c.fullName}</div>
                                    <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)' }}>
                                        {c.role === 'TenantAdmin' ? 'Academy Admin' : (c.title || L.teacher)} · {c.branchName || 'All branches'} · {c.batchCount} {c.batchCount === 1 ? L.batchLower : L.batchesLower}
                                        {c.courseIds.length === 0 ? ` · any ${L.courseLower}` : ''}
                                    </div>
                                </div>
                                {c.userId === batch.instructorUserId && <span className="badge badge-primary">Current</span>}
                            </label>
                        ))}
                    </div>
                )}

                {saveError && <div role="alert" style={{ color: 'var(--cs-danger)', fontSize: '12.5px' }}>{saveError}</div>}

                <div className="cs-modal-actions" style={{ display: 'flex', gap: '8px', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                    {batch.instructorUserId ? (
                        <button type="button" className="btn-danger" disabled={saving} onClick={() => save(null)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <UserMinus size={14} /> Remove {L.teacherLower}
                        </button>
                    ) : <span />}
                    <div style={{ display: 'flex', gap: '8px' }}>
                        <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
                        <button type="button" className="btn-primary" disabled={saving || !selected || !changed} onClick={() => save(selected)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <UserCheck size={14} /> {saving ? 'Saving…' : batch.instructorUserId ? `Reassign ${L.teacherLower}` : `Assign ${L.teacherLower}`}
                        </button>
                    </div>
                </div>
            </div>
        </Modal>
    );
}
