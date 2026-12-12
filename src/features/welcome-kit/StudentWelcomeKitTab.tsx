'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Package, CheckCircle2, Clock, Printer, Plus } from 'lucide-react';
import { useAcademyCategory } from '@/academy-categories/CategoryContext';
import { useLabels } from '@/academy-categories/labels';
import { useWorkspace } from '@/lib/workspace';
import { can, useSession } from '@/lib/session';
import { api, formatDate, formatMoney } from '@/lib/api';
import { welcomeKitService } from './service';
import { printWelcomeKitReceipt } from './PrintReceipt';
import IssueWelcomeKitModal, { type IssueKitStudentOption } from './IssueWelcomeKitModal';
import type { KitDistribution, KitItem, KitTemplate } from './types';

export interface StudentWelcomeKitInfo {
    selected: boolean;
    templateId: string | null;
    templateName: string | null;
    feeMode: string | null;
    fee: number;
    feeStatus: string;
    issueStatus: string;
}

function statusBadgeClass(status: KitDistribution['status']) {
    if (status === 'Fully Issued') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'Partially Issued') return 'bg-amber-50 text-amber-700 border-amber-200';
    if (status === 'Pending') return 'bg-rose-50 text-rose-700 border-rose-200';
    return 'bg-slate-100 text-slate-600 border-slate-200';
}

export default function StudentWelcomeKitTab({
    student,
    welcomeKitSelection,
    onReload,
}: {
    student: IssueKitStudentOption;
    welcomeKitSelection?: StudentWelcomeKitInfo | null;
    onReload?: () => void;
}) {
    const { category, showToast } = useAcademyCategory();
    const L = useLabels();
    const { workspace, currency } = useWorkspace();
    const session = useSession();
    const canEdit = can(session, 'students.write');

    const [dist, setDist] = useState<KitDistribution | null>(null);
    const [items, setItems] = useState<KitItem[]>([]);
    const [templates, setTemplates] = useState<KitTemplate[]>([]);
    const [loading, setLoading] = useState(true);
    const [showIssueModal, setShowIssueModal] = useState(false);
    const [editingSelection, setEditingSelection] = useState(false);
    const [editSelected, setEditSelected] = useState<boolean>(Boolean(welcomeKitSelection?.selected));
    const [editTemplateId, setEditTemplateId] = useState<string>(welcomeKitSelection?.templateId || '');
    const [savingSelection, setSavingSelection] = useState(false);
    const [selectionError, setSelectionError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        const branchIds = (workspace?.branches ?? []).map(b => b.branchId);
        const [d, allItems, allTpls] = await Promise.all([
            welcomeKitService.getStudentDistribution(student.studentId),
            welcomeKitService.getKitItems(branchIds),
            welcomeKitService.getKitTemplates(category),
        ]);
        setDist(d);
        setItems(allItems);
        setTemplates(allTpls.filter(t => t.active));
        setLoading(false);
    }, [student.studentId, workspace?.branches, category]);

    useEffect(() => {
        setEditSelected(Boolean(welcomeKitSelection?.selected));
        setEditTemplateId(welcomeKitSelection?.templateId || templates[0]?.id || '');
    }, [welcomeKitSelection, templates]);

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

    const handleSaveSelection = async () => {
        setSavingSelection(true);
        setSelectionError(null);
        try {
            const tpl = templates.find(t => t.id === editTemplateId) ?? templates[0];
            await api('/students', {
                method: 'PATCH',
                body: JSON.stringify({
                    studentId: student.studentId,
                    action: 'updateWelcomeKit',
                    selected: editSelected,
                    templateId: editSelected ? tpl?.id : undefined,
                    templateName: editSelected ? tpl?.name : undefined,
                    kitFeeMode: editSelected ? tpl?.kitFeeMode : undefined,
                    kitFee: editSelected ? tpl?.kitFee : 0,
                }),
            });
            setEditingSelection(false);
            showToast(editSelected ? 'Welcome kit selection updated' : 'Welcome kit selection removed');
            onReload?.();
        } catch (err) {
            setSelectionError((err as Error).message);
        } finally {
            setSavingSelection(false);
        }
    };

    const isPhysicallyIssued = Boolean(dist) || welcomeKitSelection?.issueStatus === 'partially_issued' || welcomeKitSelection?.issueStatus === 'fully_issued';
    const feeStatusLabel = !welcomeKitSelection?.selected && !dist
        ? 'No Charge'
        : welcomeKitSelection?.feeStatus === 'paid'
            ? `Paid (${formatMoney(welcomeKitSelection.fee, currency)})`
            : welcomeKitSelection?.feeStatus === 'pending'
                ? `Pending (${formatMoney(welcomeKitSelection.fee, currency)})`
                : `Included in ${L.course} Fee`;
    const issueStatusLabel = dist
        ? dist.status
        : welcomeKitSelection?.selected
            ? 'Pending Physical Issue'
            : 'Not Selected';

    return (
        <div className="cs-card" style={{ padding: '20px 22px', marginTop: '16px', borderRadius: '14px' }}>
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '16px', paddingBottom: '14px', borderBottom: '1px solid var(--cs-border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '11px' }}>
                    <div style={{
                        width: 36,
                        height: 36,
                        borderRadius: '10px',
                        background: 'var(--cs-surface-container-low)',
                        border: '1px solid var(--cs-primary-light)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--cs-primary)',
                        flexShrink: 0,
                    }}>
                        <Package size={18} />
                    </div>
                    <div>
                        <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--cs-text-primary)', lineHeight: 1.25 }}>
                            Welcome Kit
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', marginTop: '2px' }}>
                            {dist
                                ? `${dist.templateName || 'Welcome Kit'} • ${dist.id}`
                                : welcomeKitSelection?.selected
                                    ? `${welcomeKitSelection.templateName || 'Welcome Kit'} selected`
                                    : `No welcome kit selected for this ${L.studentLower}`}
                        </div>
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {dist && (
                        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusBadgeClass(dist.status)}`}>
                            {dist.status}
                        </span>
                    )}
                    {!isPhysicallyIssued && canEdit && !editingSelection && (
                        <button
                            type="button"
                            className="btn-secondary"
                            style={{ fontSize: '12px', padding: '6px 10px' }}
                            onClick={() => { setSelectionError(null); setEditingSelection(true); }}
                        >
                            Update Selection
                        </button>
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
                    {!dist && (welcomeKitSelection?.selected || canEdit) && (
                        <button type="button" className="btn-primary" style={{ fontSize: '12px', padding: '6px 12px' }} onClick={() => setShowIssueModal(true)}>
                            <Plus size={13} /> Issue Kit
                        </button>
                    )}
                </div>
            </div>

            {/* Structured Summary Strip */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '10px',
                marginBottom: '16px',
            }}>
                <div style={{ padding: '10px 14px', borderRadius: '10px', background: 'var(--cs-surface-container)', border: '1px solid var(--cs-border)' }}>
                    <div style={{ fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--cs-text-muted)' }}>
                        Selection
                    </div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--cs-text-primary)', marginTop: '3px' }}>
                        {welcomeKitSelection?.selected || dist ? (welcomeKitSelection?.templateName || dist?.templateName || 'Selected') : 'None'}
                    </div>
                </div>
                <div style={{ padding: '10px 14px', borderRadius: '10px', background: 'var(--cs-surface-container)', border: '1px solid var(--cs-border)' }}>
                    <div style={{ fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--cs-text-muted)' }}>
                        Fee Status
                    </div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--cs-primary)', marginTop: '3px' }}>
                        {feeStatusLabel}
                    </div>
                </div>
                <div style={{ padding: '10px 14px', borderRadius: '10px', background: 'var(--cs-surface-container)', border: '1px solid var(--cs-border)' }}>
                    <div style={{ fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--cs-text-muted)' }}>
                        Issue Status
                    </div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: dist?.status === 'Fully Issued' ? 'var(--cs-tertiary-dark)' : 'var(--cs-text-primary)', marginTop: '3px' }}>
                        {issueStatusLabel}
                    </div>
                </div>
            </div>

            {editingSelection && !isPhysicallyIssued && (
                <div style={{ padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--cs-border)', background: 'var(--cs-surface-2)', marginBottom: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap', fontSize: '12.5px' }}>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: 600 }}>
                            <input type="radio" checked={!editSelected} onChange={() => setEditSelected(false)} />
                            No Welcome Kit
                        </label>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: 600 }}>
                            <input type="radio" checked={editSelected} onChange={() => setEditSelected(true)} />
                            Select Welcome Kit
                        </label>
                    </div>
                    {editSelected && (
                        <select
                            className="cs-input"
                            value={editTemplateId}
                            onChange={e => setEditTemplateId(e.target.value)}
                            style={{ maxWidth: '380px', height: '36px', fontSize: '12.5px' }}
                        >
                            {templates.map(t => (
                                <option key={t.id} value={t.id}>
                                    {t.name} ({t.kitFeeMode === 'Included in fee' ? `Included in ${L.course} Fee` : formatMoney(t.kitFee, currency)})
                                </option>
                            ))}
                        </select>
                    )}
                    {selectionError && <div style={{ fontSize: '12px', color: 'var(--cs-danger)' }}>{selectionError}</div>}
                    <div style={{ display: 'flex', gap: '8px' }}>
                        <button type="button" className="btn-primary" style={{ fontSize: '12px', padding: '5px 12px' }} disabled={savingSelection} onClick={handleSaveSelection}>
                            {savingSelection ? 'Saving…' : 'Save Selection'}
                        </button>
                        <button type="button" className="btn-secondary" style={{ fontSize: '12px', padding: '5px 12px' }} onClick={() => setEditingSelection(false)}>
                            Cancel
                        </button>
                    </div>
                </div>
            )}

            {loading ? (
                <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', padding: '8px 0' }}>Loading welcome kit…</div>
            ) : !dist ? (
                <div style={{ fontSize: '12.5px', color: 'var(--cs-text-muted)', fontStyle: 'italic', padding: '4px 0' }}>
                    Click &ldquo;Issue Kit&rdquo; to assign and hand over a welcome kit.
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                    {dist.items.map(line => {
                        const item = itemsById[line.itemId];
                        const isIssued = line.qtyIssued >= line.qtyRequired;
                        return (
                            <div
                                key={`${line.itemId}-${line.size}`}
                                style={{
                                    border: '1px solid var(--cs-border)',
                                    borderLeft: `3px solid ${isIssued ? 'var(--cs-success)' : 'var(--cs-warning)'}`,
                                    background: 'var(--cs-surface)',
                                    borderRadius: '10px',
                                    padding: '10px 14px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '10px',
                                    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)',
                                }}
                            >
                                <div style={{ minWidth: 0 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                        <span style={{ fontWeight: 700, fontSize: '13px', color: 'var(--cs-text-primary)' }}>
                                            {item?.name ?? line.itemId}
                                        </span>
                                        <span style={{
                                            fontSize: '10.5px',
                                            fontWeight: 600,
                                            padding: '1px 6px',
                                            borderRadius: '5px',
                                            background: 'var(--cs-surface-container-low)',
                                            color: 'var(--cs-primary)',
                                        }}>
                                            {item?.hasSizes ? `${line.size} • ` : ''}×{line.qtyRequired}
                                        </span>
                                    </div>
                                    <div style={{ fontSize: '11px', fontWeight: 500, color: isIssued ? 'var(--cs-tertiary-dark)' : '#B45309', marginTop: '4px' }}>
                                        {isIssued
                                            ? `Issued${line.issuedAt ? ` • ${formatDate(line.issuedAt)}` : ''}`
                                            : `${line.status}${line.note ? ` — ${line.note}` : ''}`}
                                    </div>
                                </div>
                                <div style={{
                                    width: 26,
                                    height: 26,
                                    borderRadius: '50%',
                                    background: isIssued ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                }}>
                                    {isIssued ? (
                                        <CheckCircle2 size={15} color="var(--cs-success)" />
                                    ) : (
                                        <Clock size={15} color="var(--cs-warning)" />
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {showIssueModal && (
                <IssueWelcomeKitModal
                    student={{
                        ...student,
                        preselectedTemplateId: welcomeKitSelection?.templateId ?? student.preselectedTemplateId,
                    }}
                    onClose={() => setShowIssueModal(false)}
                    onIssued={() => {
                        setShowIssueModal(false);
                        load();
                        onReload?.();
                    }}
                />
            )}
        </div>
    );
}
