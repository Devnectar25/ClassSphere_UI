'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Package, CheckCircle2, Clock, Printer, Plus } from 'lucide-react';
import { useAcademyCategory } from '@/academy-categories/CategoryContext';
import { useLabels } from '@/academy-categories/labels';
import { useWorkspace } from '@/lib/workspace';
import { useSession } from '@/lib/session';
import { formatDate } from '@/lib/api';
import { welcomeKitService } from './service';
import { printWelcomeKitReceipt } from './PrintReceipt';
import IssueWelcomeKitModal, { type IssueKitStudentOption } from './IssueWelcomeKitModal';
import type { KitDistribution, KitItem } from './types';

function statusBadgeClass(status: KitDistribution['status']) {
    if (status === 'Fully Issued') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'Partially Issued') return 'bg-amber-50 text-amber-700 border-amber-200';
    if (status === 'Pending') return 'bg-rose-50 text-rose-700 border-rose-200';
    return 'bg-slate-100 text-slate-600 border-slate-200';
}

export default function StudentWelcomeKitTab({
    student,
}: {
    student: IssueKitStudentOption;
}) {
    const { showToast } = useAcademyCategory();
    const L = useLabels();
    const { workspace } = useWorkspace();
    const session = useSession();

    const [dist, setDist] = useState<KitDistribution | null>(null);
    const [items, setItems] = useState<KitItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [showIssueModal, setShowIssueModal] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        const branchIds = (workspace?.branches ?? []).map(b => b.branchId);
        const [d, allItems] = await Promise.all([
            welcomeKitService.getStudentDistribution(student.studentId),
            welcomeKitService.getKitItems(branchIds),
        ]);
        setDist(d);
        setItems(allItems);
        setLoading(false);
    }, [student.studentId, workspace?.branches]);

    useEffect(() => {
        load();
    }, [load]);

    const itemsById = useMemo(() => {
        const map: Record<string, KitItem> = {};
        items.forEach(i => { map[i.id] = i; });
        return map;
    }, [items]);

    const pendingItems = useMemo(
        () => (dist?.items ?? []).filter(i => i.qtyIssued < i.qtyRequired && i.status.startsWith('Pending')),
        [dist]
    );

    const handleIssuePendingAll = async () => {
        if (!dist) return;
        const issued = await welcomeKitService.bulkIssuePendingItems(
            pendingItems.map(p => ({ distributionId: dist.id, itemId: p.itemId })),
            session?.user?.fullName || 'Academy Admin'
        );
        await load();
        if (issued > 0) {
            showToast(`Issued ${issued} pending item${issued === 1 ? '' : 's'} to ${student.fullName}`);
        } else {
            showToast('No pending items have sufficient stock right now');
        }
    };

    return (
        <div className="cs-card" style={{ padding: '18px 20px', marginTop: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Package size={17} style={{ color: '#4F46E5' }} />
                    <div>
                        <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--cs-text-primary)' }}>
                            Welcome Kit
                        </div>
                        <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)' }}>
                            {dist ? `${dist.templateName || 'Welcome Kit'} • ${dist.id}` : `No welcome kit assigned to this ${L.studentLower} yet`}
                        </div>
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {dist && (
                        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusBadgeClass(dist.status)}`}>
                            {dist.status}
                        </span>
                    )}
                    {dist && pendingItems.length > 0 && (
                        <button type="button" className="btn-primary" style={{ fontSize: '12px', padding: '6px 12px' }} onClick={handleIssuePendingAll}>
                            Issue Pending Items
                        </button>
                    )}
                    {dist && (
                        <button
                            type="button"
                            className="btn-secondary"
                            style={{ fontSize: '12px', padding: '6px 12px' }}
                            onClick={() => printWelcomeKitReceipt({
                                academyName: workspace?.organization?.name || 'Academy',
                                studentLabel: L.student,
                                programLabel: L.course,
                                distribution: dist,
                                itemsById,
                            })}
                        >
                            <Printer size={13} /> Receipt
                        </button>
                    )}
                    {!dist && (
                        <button type="button" className="btn-primary" style={{ fontSize: '12px', padding: '6px 12px' }} onClick={() => setShowIssueModal(true)}>
                            <Plus size={13} /> Issue Kit
                        </button>
                    )}
                </div>
            </div>

            {loading ? (
                <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', padding: '8px 0' }}>Loading welcome kit…</div>
            ) : !dist ? (
                <div style={{ fontSize: '12.5px', color: 'var(--cs-text-muted)', fontStyle: 'italic', padding: '4px 0' }}>
                    Click &ldquo;Issue Kit&rdquo; to assign and hand over a welcome kit.
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '8px' }}>
                    {dist.items.map(line => {
                        const item = itemsById[line.itemId];
                        const isIssued = line.qtyIssued >= line.qtyRequired;
                        return (
                            <div
                                key={`${line.itemId}-${line.size}`}
                                style={{
                                    border: `1px solid ${isIssued ? '#A7F3D0' : '#FDE68A'}`,
                                    background: isIssued ? '#ECFDF5' : '#FFFBEB',
                                    borderRadius: '10px',
                                    padding: '8px 12px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '8px',
                                    fontSize: '12px',
                                }}
                            >
                                <div style={{ minWidth: 0 }}>
                                    <div style={{ fontWeight: 700, color: '#0F172A' }}>
                                        {item?.name ?? line.itemId}
                                        {item?.hasSizes ? ` (${line.size})` : ''} × {line.qtyRequired}
                                    </div>
                                    <div style={{ fontSize: '11px', color: isIssued ? '#047857' : '#B45309', marginTop: '2px' }}>
                                        {isIssued
                                            ? `Issued${line.issuedAt ? ` on ${formatDate(line.issuedAt)}` : ''}`
                                            : `${line.status}${line.note ? ` — ${line.note}` : ''}`}
                                    </div>
                                </div>
                                {isIssued ? (
                                    <CheckCircle2 size={16} color="#059669" style={{ flexShrink: 0 }} />
                                ) : (
                                    <Clock size={16} color="#D97706" style={{ flexShrink: 0 }} />
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {showIssueModal && (
                <IssueWelcomeKitModal
                    student={student}
                    onClose={() => setShowIssueModal(false)}
                    onIssued={() => {
                        setShowIssueModal(false);
                        load();
                    }}
                />
            )}
        </div>
    );
}
