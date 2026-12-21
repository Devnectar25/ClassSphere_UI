'use client';
import { useMemo, useState } from 'react';
import { AlertTriangle, Search } from 'lucide-react';
import Modal from '@/components/Modal';
import PageState from '@/components/PageState';
import { api, useApi } from '@/lib/api';
import { useLabels } from '@/academy-categories/labels';

interface CompatibleBatch {
    batchId: string;
    name: string;
    courseTitle: string;
    branchName: string | null;
    status: string;
    instructorUserId: string | null;
    instructorName: string | null;
}

/**
 * "Assign Batches" for one instructor (PUT /staff action=assign_batches). Lists only batches compatible with the
 * instructor's branch and eligible courses (GET /staff?action=compatible-batches), shows who teaches each one now, and
 * saves the chosen set: new batches are assigned (taken over when another instructor had them), unticked ones are freed.
 */
export default function AssignBatchesModal({ member, onClose, onSaved }: {
    member: { membershipId: string; userId: string; fullName: string };
    onClose: () => void;
    onSaved: (summary: string) => void;
}) {
    const L = useLabels();
    const { data, error } = useApi<{ instructor: { fullName: string; branchId: string | null; courseIds: string[] }; batches: CompatibleBatch[] }>(
        `/staff?action=compatible-batches&membershipId=${encodeURIComponent(member.membershipId)}`);
    const [picked, setPicked] = useState<Set<string> | null>(null);
    const [search, setSearch] = useState('');
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);

    // Start from the batches this instructor teaches now
    const current = useMemo(() => new Set((data?.batches ?? []).filter(b => b.instructorUserId === member.userId).map(b => b.batchId)), [data, member.userId]);
    const selected = picked ?? current;
    const toggle = (id: string) => {
        const next = new Set(selected);
        if (next.has(id)) next.delete(id); else next.add(id);
        setPicked(next);
    };
    const shown = (data?.batches ?? []).filter(b => {
        const q = search.trim().toLowerCase();
        return !q || b.name.toLowerCase().includes(q) || b.courseTitle.toLowerCase().includes(q);
    });
    const takeovers = (data?.batches ?? []).filter(b => selected.has(b.batchId) && b.instructorUserId && b.instructorUserId !== member.userId);
    const changed = selected.size !== current.size || [...selected].some(id => !current.has(id));

    const save = async () => {
        setSaving(true);
        setSaveError(null);
        try {
            const result = await api<{ assigned: string[]; removed: string[]; total: number }>('/staff', {
                method: 'PUT',
                body: JSON.stringify({ action: 'assign_batches', membershipId: member.membershipId, batchIds: [...selected] }),
            });
            onSaved(`${member.fullName} now teaches ${result.total} ${result.total === 1 ? L.batchLower : L.batchesLower}.`);
            onClose();
        } catch (err) {
            setSaveError((err as Error).message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal title={`Assign ${L.batches}: ${member.fullName}`} onClose={onClose} maxWidth="600px">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ fontSize: '12.5px', color: 'var(--cs-text-secondary)' }}>
                    Only {L.batchesLower} of this {L.teacherLower}&apos;s branch{data?.instructor.courseIds.length ? ` and eligible ${L.coursesLower}` : ''} are listed. Completed {L.batchesLower} are not shown.
                </div>
                <div style={{ position: 'relative' }}>
                    <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--cs-text-muted)' }} />
                    <input className="cs-input" style={{ paddingLeft: '30px' }} placeholder={`Search ${L.batchesLower} or ${L.coursesLower}`} value={search} onChange={e => setSearch(e.target.value)} />
                </div>

                {!data ? <PageState error={error} /> : data.batches.length === 0 ? (
                    <div role="status" style={{ padding: '10px 12px', background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)', borderRadius: '8px', fontSize: '12.5px' }}>
                        No compatible {L.batchesLower} yet. Create a {L.batchLower} (it can stay unassigned), or widen this {L.teacherLower}&apos;s eligible {L.coursesLower}.
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '340px', overflowY: 'auto' }}>
                        {shown.map(b => {
                            const mine = b.instructorUserId === member.userId;
                            return (
                                <label key={b.batchId} style={{
                                    display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '8px', cursor: 'pointer',
                                    border: `1px solid ${selected.has(b.batchId) ? 'var(--cs-primary)' : 'var(--cs-border)'}`,
                                }}>
                                    <input type="checkbox" checked={selected.has(b.batchId)} onChange={() => toggle(b.batchId)} />
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontSize: '13px', fontWeight: 600 }}>{b.name}</div>
                                        <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)' }}>{b.courseTitle} · {b.branchName || 'All branches'}</div>
                                    </div>
                                    {mine ? <span className="badge badge-primary">Teaching</span>
                                        : b.instructorName ? <span className="badge badge-secondary" title={`Currently taught by ${b.instructorName}`}>{b.instructorName}</span>
                                            : <span className="badge badge-warning">Unassigned</span>}
                                </label>
                            );
                        })}
                    </div>
                )}

                {takeovers.length > 0 && (
                    <div role="status" style={{ display: 'flex', gap: '8px', padding: '9px 12px', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '8px', fontSize: '12.5px', color: '#92400E' }}>
                        <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                        <span>Saving will move {takeovers.map(b => `"${b.name}" from ${b.instructorName}`).join(', ')} to {member.fullName}.</span>
                    </div>
                )}
                {saveError && <div role="alert" style={{ color: 'var(--cs-danger)', fontSize: '12.5px' }}>{saveError}</div>}

                <div className="cs-modal-actions" style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                    <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
                    <button type="button" className="btn-primary" onClick={save} disabled={saving || !data || !changed}>
                        {saving ? 'Saving…' : `Save ${L.batchesLower}`}
                    </button>
                </div>
            </div>
        </Modal>
    );
}
