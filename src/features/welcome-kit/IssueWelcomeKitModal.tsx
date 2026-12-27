'use client';

import { useEffect, useMemo, useState } from 'react';
import Modal from '@/components/Modal';
import { Package, CheckCircle2, AlertTriangle, Printer } from 'lucide-react';
import { useAcademyCategory } from '@/academy-categories/CategoryContext';
import { useLabels } from '@/academy-categories/labels';
import { useWorkspace } from '@/lib/workspace';
import { useSession } from '@/lib/session';
import { api, formatMoney } from '@/lib/api';
import { getLastUsedSize, welcomeKitService } from './service';
import { printWelcomeKitReceipt } from './PrintReceipt';
import type { DistributionItemStatus, KitDistribution, KitItem, KitTemplate } from './types';

export interface IssueKitStudentOption {
    studentId: string;
    fullName: string;
    enrollmentNumber?: string;
    guardianPhone?: string;
    programId?: string;
    programName?: string;
    branchId?: string;
    branchName?: string;
    preselectedTemplateId?: string;
}

interface RowDraft {
    itemId: string;
    size: string;
    qtyRequired: number;
    issueNow: boolean;
    pendingReason: DistributionItemStatus;
    note: string;
}

export default function IssueWelcomeKitModal({
    student,
    studentsList,
    onClose,
    onIssued,
}: {
    student?: IssueKitStudentOption | null;
    studentsList?: IssueKitStudentOption[];
    onClose: () => void;
    onIssued?: (dist: KitDistribution) => void;
}) {
    const { category, showToast } = useAcademyCategory();
    const L = useLabels();
    const { workspace, currency } = useWorkspace();
    const session = useSession();

    const branches = workspace?.branches ?? [];
    const [selectedStudentId, setSelectedStudentId] = useState(student?.studentId ?? '');
    const activeStudent = useMemo(() => {
        if (student) return student;
        return studentsList?.find(s => s.studentId === selectedStudentId) ?? studentsList?.[0] ?? null;
    }, [student, studentsList, selectedStudentId]);

    const [items, setItems] = useState<KitItem[]>([]);
    const [templates, setTemplates] = useState<KitTemplate[]>([]);
    const [templateId, setTemplateId] = useState<string>('');
    const [rows, setRows] = useState<RowDraft[]>([]);
    const [acknowledged, setAcknowledged] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [completedDist, setCompletedDist] = useState<KitDistribution | null>(null);
    const [existingDist, setExistingDist] = useState<KitDistribution | null>(null);

    const activeBranchId =
        activeStudent?.branchId
        || branches.find(b => b.isPrimary)?.branchId
        || branches[0]?.branchId
        || 'branch-1';
    const activeBranchName =
        activeStudent?.branchName
        || branches.find(b => b.branchId === activeBranchId)?.name
        || 'Main Campus';

    useEffect(() => {
        const branchIds = branches.map(b => b.branchId);
        Promise.all([
            welcomeKitService.getKitItems(branchIds),
            welcomeKitService.getKitTemplates(category),
            activeStudent?.studentId ? welcomeKitService.getStudentDistribution(activeStudent.studentId) : Promise.resolve(null),
        ]).then(([loadedItems, loadedTpls, prevDist]) => {
            setItems(loadedItems);
            setTemplates(loadedTpls);
            setExistingDist(prevDist);
            const preselectedMatch = activeStudent?.preselectedTemplateId
                ? loadedTpls.find(t => t.id === activeStudent.preselectedTemplateId)
                : undefined;
            const progBranchMatch = activeStudent?.programId
                ? loadedTpls.find(t => t.active && t.branchId === activeBranchId && t.programIds.includes(activeStudent.programId!))
                : undefined;
            const branchMatch = loadedTpls.find(t => t.active && t.branchId === activeBranchId);
            const progMatch = activeStudent?.programId
                ? loadedTpls.find(t => t.active && !t.branchId && t.programIds.includes(activeStudent.programId!))
                : undefined;
            const defaultTpl = preselectedMatch ?? progBranchMatch ?? branchMatch ?? progMatch ?? loadedTpls.find(t => t.active && t.isDefault) ?? loadedTpls.find(t => t.active) ?? loadedTpls[0];
            if (defaultTpl) setTemplateId(defaultTpl.id);
        });
    }, [category, activeStudent?.studentId, activeStudent?.programId, activeStudent?.preselectedTemplateId, branches.length]);

    const itemsById = useMemo(() => {
        const map: Record<string, KitItem> = {};
        items.forEach(i => { map[i.id] = i; });
        return map;
    }, [items]);

    const activeTemplate = useMemo(
        () => templates.find(t => t.id === templateId) ?? templates[0],
        [templates, templateId]
    );

    useEffect(() => {
        if (!activeTemplate || items.length === 0) return;
        const lastSize = getLastUsedSize();
        const nextRows: RowDraft[] = activeTemplate.items.map(ti => {
            const item = itemsById[ti.itemId];
            const size = item?.hasSizes
                ? (item.sizes.includes(lastSize) ? lastSize : item.sizes[0] || 'M')
                : 'default';
            const avail = item ? welcomeKitService.getStockSync(item, activeBranchId, size) : 0;
            return {
                itemId: ti.itemId,
                size,
                qtyRequired: ti.qty,
                issueNow: avail >= ti.qty,
                pendingReason: avail <= 0 ? 'Pending – Out of Stock' : 'Pending – Other',
                note: '',
            };
        });
        setRows(nextRows);
    }, [activeTemplate, items, itemsById, activeBranchId]);

    const issuingCount = rows.filter(r => r.issueNow).length;
    const pendingCount = rows.length - issuingCount;

    const handleSizeChange = (idx: number, newSize: string) => {
        setRows(prev => prev.map((r, i) => {
            if (i !== idx) return r;
            const item = itemsById[r.itemId];
            const avail = item ? welcomeKitService.getStockSync(item, activeBranchId, newSize) : 0;
            return {
                ...r,
                size: newSize,
                issueNow: avail >= r.qtyRequired,
                pendingReason: avail <= 0 ? 'Pending – Size Unavailable' : r.pendingReason,
            };
        }));
    };

    const handleIssue = async () => {
        if (!activeStudent) {
            setError(`Please select a ${L.studentLower} first.`);
            return;
        }
        // Validate stock for all checked items
        for (const r of rows) {
            if (!r.issueNow) continue;
            const item = itemsById[r.itemId];
            const avail = item ? welcomeKitService.getStockSync(item, activeBranchId, r.size) : 0;
            if (avail < r.qtyRequired) {
                setError(`Only ${avail} left for ${item?.name ?? r.itemId}${item?.hasSizes ? ` (${r.size})` : ''}.`);
                return;
            }
        }

        if (existingDist) {
            setError(`A welcome kit (${existingDist.id}) has already been issued to ${activeStudent.fullName}.`);
            return;
        }
        if (!acknowledged) {
            setError(`Tick “Acknowledged by ${L.studentLower} / guardian” to continue.`);
            return;
        }
        setSaving(true);
        setError(null);
        try {
            const dist = await welcomeKitService.issueKit({
                studentId: activeStudent.studentId,
                studentName: activeStudent.fullName,
                guardianPhone: activeStudent.guardianPhone,
                programId: activeStudent.programId,
                programName: activeStudent.programName,
                branchId: activeBranchId,
                branchName: activeBranchName,
                templateId: activeTemplate?.id ?? 'custom',
                category,
                issuedBy: session?.user?.fullName || 'Academy Admin',
                acknowledgedByGuardian: acknowledged,
                items: rows.map(r => ({
                    itemId: r.itemId,
                    size: r.size,
                    qtyRequired: r.qtyRequired,
                    issueNow: r.issueNow,
                    pendingReason: r.pendingReason,
                    note: r.note,
                })),
            });
            await api('/students', {
                method: 'PATCH',
                body: JSON.stringify({
                    studentId: activeStudent.studentId,
                    action: 'updateWelcomeKitIssue',
                    issueStatus: dist.status,
                    templateId: activeTemplate?.id,
                    templateName: activeTemplate?.name,
                }),
            }).catch(() => {});
            setCompletedDist(dist);
            const pend = dist.items.filter(i => i.qtyIssued < i.qtyRequired).length;
            showToast(
                pend > 0
                    ? `Welcome kit issued — ${pend} item${pend === 1 ? '' : 's'} pending`
                    : 'Welcome kit issued completely!'
            );
            onIssued?.(dist);
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            title={completedDist ? 'Welcome Kit Issued' : 'Issue Welcome Kit'}
            onClose={onClose}
            maxWidth="820px"
        >
            {completedDist ? (
                <div className="space-y-4">
                    <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
                        <CheckCircle2 size={20} className="text-emerald-600 shrink-0" />
                        <div className="text-xs">
                            <div className="font-bold text-sm">{completedDist.status} — {completedDist.studentName}</div>
                            <div className="text-emerald-700 mt-0.5">
                                Receipt {completedDist.id} saved. {completedDist.items.filter(i => i.qtyIssued > 0).length} issued,{' '}
                                {completedDist.items.filter(i => i.qtyIssued < i.qtyRequired).length} pending.
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                        <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => printWelcomeKitReceipt({
                                academyName: workspace?.organization?.name || 'Academy',
                                studentLabel: L.student,
                                programLabel: L.course,
                                distribution: completedDist,
                                itemsById,
                            })}
                        >
                            <Printer size={14} /> Print Receipt
                        </button>
                        <button type="button" className="btn-primary" onClick={onClose}>
                            Done
                        </button>
                    </div>
                </div>
            ) : (
                <div className="space-y-4">
                    {/* Student / Program / Branch Header */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                        <div>
                            <div className="text-[10px] font-bold uppercase text-slate-400">{L.student}</div>
                            {student ? (
                                <div className="font-bold text-slate-900 mt-1">{student.fullName}</div>
                            ) : (
                                <select
                                    className="cs-input mt-1"
                                    style={{ height: '34px', padding: '0 10px', fontSize: '12.5px', lineHeight: 'normal' }}
                                    value={activeStudent?.studentId ?? ''}
                                    onChange={e => setSelectedStudentId(e.target.value)}
                                >
                                    {(studentsList ?? []).map(s => (
                                        <option key={s.studentId} value={s.studentId}>{s.fullName}{s.enrollmentNumber ? ` (${s.enrollmentNumber})` : ''}{s.programName ? ` · ${s.programName}` : ''}</option>
                                    ))}
                                </select>
                            )}
                        </div>
                        <div>
                            <div className="text-[10px] font-bold uppercase text-slate-400">{L.course} &amp; Branch</div>
                            <div className="font-semibold text-slate-800 mt-1.5">
                                {activeStudent?.programName || `No ${L.courseLower} enrolled`} • {activeBranchName}
                            </div>
                        </div>
                        <div>
                            <div className="text-[10px] font-bold uppercase text-slate-400">Kit Template</div>
                            {activeStudent?.preselectedTemplateId ? (
                                <div className="font-semibold text-slate-800 mt-1.5">
                                    {activeTemplate?.name || 'Welcome Kit'}
                                </div>
                            ) : (
                                <select
                                    className="cs-input mt-1"
                                    style={{ height: '34px', padding: '0 10px', fontSize: '12.5px', lineHeight: 'normal' }}
                                    value={templateId}
                                    onChange={e => setTemplateId(e.target.value)}
                                >
                                    {templates.map(t => (
                                        <option key={t.id} value={t.id}>
                                            {t.name}{t.isDefault ? ' (Default)' : ''}
                                        </option>
                                    ))}
                                </select>
                            )}
                        </div>
                    </div>

                    {/* Item Checklist */}
                    <div className="rounded-xl border border-slate-200 overflow-hidden max-h-[290px] overflow-y-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead className="sticky top-0 z-10">
                                <tr className="bg-slate-50 border-b border-slate-200 text-[10.5px] font-bold uppercase text-slate-500">
                                    <th className="px-3 py-2">Item</th>
                                    <th className="px-2 py-2 text-center">Qty</th>
                                    <th className="px-2 py-2">Size</th>
                                    <th className="px-2 py-2">Stock</th>
                                    <th className="px-3 py-2 text-center">Issue Now</th>
                                    <th className="px-3 py-2">Pending Reason / Note</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {rows.map((row, idx) => {
                                    const item = itemsById[row.itemId];
                                    if (!item) return null;
                                    const avail = welcomeKitService.getStockSync(item, activeBranchId, row.size);
                                    const lowStock = avail > 0 && avail <= item.reorderLevel;
                                    return (
                                        <tr key={row.itemId} className={row.issueNow ? 'bg-white' : 'bg-amber-50/40'}>
                                            <td className="px-3 py-2 font-semibold text-slate-800">
                                                <div className="flex items-center gap-1.5">
                                                    <Package size={13} className="text-indigo-500 shrink-0" />
                                                    <span>{item.name}</span>
                                                </div>
                                            </td>
                                            <td className="px-2 py-2 text-center font-semibold">{row.qtyRequired}</td>
                                            <td className="px-2 py-2">
                                                {item.hasSizes ? (
                                                    <select
                                                        className="cs-input"
                                                        style={{ height: '28px', fontSize: '11.5px', padding: '0 6px', width: '72px' }}
                                                        value={row.size}
                                                        onChange={e => handleSizeChange(idx, e.target.value)}
                                                    >
                                                        {item.sizes.map(sz => (
                                                            <option key={sz} value={sz}>{sz}</option>
                                                        ))}
                                                    </select>
                                                ) : (
                                                    <span className="text-slate-400">—</span>
                                                )}
                                            </td>
                                            <td className="px-2 py-2 whitespace-nowrap">
                                                {avail <= 0 ? (
                                                    <span className="badge badge-danger text-[10.5px]">0 left</span>
                                                ) : lowStock ? (
                                                    <span className="badge badge-warning text-[10.5px]">Only {avail} left</span>
                                                ) : (
                                                    <span className="badge badge-success text-[10.5px]">{avail} in stock</span>
                                                )}
                                            </td>
                                            <td className="px-3 py-2 text-center">
                                                <input
                                                    type="checkbox"
                                                    checked={row.issueNow}
                                                    disabled={avail < row.qtyRequired}
                                                    onChange={e => setRows(prev => prev.map((r, i) => i === idx ? { ...r, issueNow: e.target.checked } : r))}
                                                    style={{ width: '15px', height: '15px', accentColor: '#4F46E5', cursor: avail < row.qtyRequired ? 'not-allowed' : 'pointer' }}
                                                />
                                            </td>
                                            <td className="px-3 py-2">
                                                {!row.issueNow ? (
                                                    <div className="flex items-center gap-1.5">
                                                        <select
                                                            className="cs-input"
                                                            style={{ height: '28px', fontSize: '11px', padding: '0 6px', width: '150px' }}
                                                            value={row.pendingReason}
                                                            onChange={e => setRows(prev => prev.map((r, i) => i === idx ? { ...r, pendingReason: e.target.value as DistributionItemStatus } : r))}
                                                        >
                                                            <option value="Pending – Out of Stock">Out of Stock</option>
                                                            <option value="Pending – Size Unavailable">Size Unavailable</option>
                                                            <option value="Pending – Other">Other</option>
                                                        </select>
                                                        <input
                                                            className="cs-input"
                                                            style={{ height: '28px', fontSize: '11px', padding: '0 6px', width: '110px' }}
                                                            placeholder="Note"
                                                            value={row.note}
                                                            onChange={e => setRows(prev => prev.map((r, i) => i === idx ? { ...r, note: e.target.value } : r))}
                                                        />
                                                    </div>
                                                ) : (
                                                    <span className="text-[11px] text-emerald-700 font-medium">Ready to hand over</span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Footer summary + guardian ack + fee note */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div>
                            <div className="font-bold text-slate-900">
                                Issuing {issuingCount} of {rows.length} items · {pendingCount} will be marked pending
                            </div>
                            {activeTemplate?.kitFeeMode === 'Charged separately' && activeTemplate.kitFee > 0 && (
                                <div className="text-indigo-700 font-semibold mt-0.5">
                                    {activeStudent?.preselectedTemplateId
                                        ? `${formatMoney(activeTemplate.kitFee, currency)} kit fee (included in registration invoice)`
                                        : `${formatMoney(activeTemplate.kitFee, currency)} kit fee will be added to fees`}
                                </div>
                            )}
                        </div>
                        <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={acknowledged}
                                onChange={e => { setAcknowledged(e.target.checked); if (e.target.checked) setError(null); }}
                                style={{ width: '15px', height: '15px', accentColor: '#4F46E5' }}
                            />
                            Acknowledged by {L.studentLower} / guardian
                        </label>
                    </div>

                    {existingDist && (
                        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 font-medium">
                            <AlertTriangle size={14} /> A welcome kit ({existingDist.id} — {existingDist.status}) is already issued for {activeStudent?.fullName}. Duplicate issuance is disabled.
                        </div>
                    )}

                    {error && (
                        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 font-medium">
                            <AlertTriangle size={14} /> {error}
                        </div>
                    )}

                    <div className="flex items-center justify-end gap-2">
                        <button type="button" className="btn-secondary" onClick={onClose}>
                            Skip for now
                        </button>
                        <button type="button" className="btn-primary" disabled={saving || rows.length === 0 || Boolean(existingDist)} onClick={handleIssue}>
                            {saving ? 'Issuing…' : 'Issue Kit'}
                        </button>
                    </div>
                </div>
            )}
        </Modal>
    );
}
