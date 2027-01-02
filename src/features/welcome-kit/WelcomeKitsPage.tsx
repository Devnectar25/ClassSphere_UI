'use client';

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import Topbar from '@/components/Topbar';
import Modal from '@/components/Modal';
import Pagination from '@/components/Pagination';
import {
    Package, Plus, Search, Printer, CheckCircle2, Clock, AlertTriangle,
    Boxes, ClipboardList, History, Bell, ChevronDown, ChevronLeft, ChevronRight, ArrowUpDown, Trash2,
} from 'lucide-react';
import { api, useApi, formatDate, formatMoney } from '@/lib/api';
import { useWorkspace } from '@/lib/workspace';
import { can, useSession } from '@/lib/session';
import { useAcademyCategory } from '@/academy-categories/CategoryContext';
import { useLabels } from '@/academy-categories/labels';
import { welcomeKitService } from './service';
import { printWelcomeKitReceipt } from './PrintReceipt';
import IssueWelcomeKitModal, { type IssueKitStudentOption } from './IssueWelcomeKitModal';
import type {
    KitDistribution,
    KitItem,
    KitItemType,
    KitTemplate,
    KitTemplateItem,
    PendingRequirementRow,
    StockTransaction,
} from './types';

type TabKey = 'distribution' | 'pending' | 'templates' | 'inventory' | 'history';

interface ApiStudent {
    studentId: string;
    firstName: string;
    lastName: string;
    phone?: string | null;
    branchId?: string | null;
    branchName?: string | null;
    courseId?: string | null;
    courseName?: string | null;
    /** Titles of the courses the student is enrolled in (what GET /students returns) */
    courses?: string | null;
    guardianPhone?: string | null;
}

interface ApiCourse {
    courseId: string;
    title: string;
    code?: string;
    branchId?: string | null;
    branchIds?: string[] | null;
}

function courseMatchesBranch(c: ApiCourse, branchId: string): boolean {
    if (!branchId || branchId === 'all') return true;
    if (c.branchId === branchId) return true;
    if (Array.isArray(c.branchIds) && c.branchIds.includes(branchId)) return true;
    return !c.branchId && (!c.branchIds || c.branchIds.length === 0);
}

// Examples in the Add Item and Stock In forms follow the academy type (owner QA O-21)
const ITEM_EXAMPLES: Record<string, { item: string; supplier: string }> = {
    music: { item: 'e.g. Practice Book, Guitar Picks', supplier: 'e.g. Melody Music Store' },
    dance: { item: 'e.g. Practice T-shirt, Ghungroo', supplier: 'e.g. Rhythm Dancewear' },
    sports: { item: 'e.g. Training Jersey, Cricket Bat', supplier: 'e.g. Apex Sports Wear' },
    karate: { item: 'e.g. Karate Uniform, White Belt', supplier: 'e.g. Dojo Supplies' },
    tuition: { item: 'e.g. Study Material, Notebook Set', supplier: 'e.g. City Book Depot' },
    creative: { item: 'e.g. Sketchbook, Colour Set', supplier: 'e.g. Art Supplies Co.' },
};

function statusBadge(status: KitDistribution['status']) {
    if (status === 'Fully Issued') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'Partially Issued') return 'bg-amber-50 text-amber-700 border-amber-200';
    if (status === 'Pending') return 'bg-rose-50 text-rose-700 border-rose-200';
    return 'bg-slate-100 text-slate-600 border-slate-200';
}

export default function WelcomeKitsPage() {
    const { category, showToast } = useAcademyCategory();
    const L = useLabels();
    const { workspace, currency } = useWorkspace();
    const session = useSession();
    // Issuing a kit writes to the learner's record: not for roles without learner write access, e.g. Finance (QA-A-19)
    const canIssue = can(session, 'students.write');

    const branches = workspace?.branches ?? [];
    const { data: studentsRes } = useApi<{ students: ApiStudent[] }>('/students?limit=200');
    const { data: courses } = useApi<ApiCourse[]>('/courses?branchId=all');
    // Kits are issued to active students only, read page by page past the API's 200-row limit (owner QA O-22)
    const [activeStudents, setActiveStudents] = useState<ApiStudent[] | null>(null);
    useEffect(() => {
        let live = true;
        (async () => {
            try {
                const base = '/students?status=active&limit=200';
                const first = await api<{ students: ApiStudent[]; total?: number }>(base);
                let all = [...(first.students ?? [])];
                const total = first.total ?? all.length;
                while (all.length < total && all.length < 5000) {
                    const next = await api<{ students: ApiStudent[] }>(`${base}&offset=${all.length}`);
                    if (!next.students?.length) break;
                    all = [...all, ...next.students];
                }
                if (live) setActiveStudents(all);
            } catch {
                if (live) setActiveStudents([]);
            }
        })();
        return () => { live = false; };
    }, []);

    const [activeTab, setActiveTab] = useState<TabKey>('distribution');
    const [loading, setLoading] = useState(true);
    const [items, setItems] = useState<KitItem[]>([]);
    const [templates, setTemplates] = useState<KitTemplate[]>([]);
    const [distributions, setDistributions] = useState<KitDistribution[]>([]);
    const [transactions, setTransactions] = useState<StockTransaction[]>([]);
    const [reqSummary, setReqSummary] = useState<PendingRequirementRow[]>([]);

    // Filters
    const [search, setSearch] = useState('');
    const [distStatusFilter, setDistStatusFilter] = useState<string>('all');
    const [branchFilter, setBranchFilter] = useState<string>('all');
    const [programFilter, setProgramFilter] = useState<string>('all');
    const [historyItemFilter, setHistoryItemFilter] = useState<string>('all');
    const [historyTypeFilter, setHistoryTypeFilter] = useState<string>('all');

    // Modals & Drawers
    const [issueTargetStudent, setIssueTargetStudent] = useState<IssueKitStudentOption | null | undefined>(undefined);
    const [viewingDist, setViewingDist] = useState<KitDistribution | null>(null);
    const [selectedPendingKeys, setSelectedPendingKeys] = useState<string[]>([]);
    const [expandedItemIds, setExpandedItemIds] = useState<Record<string, boolean>>({});
    const [distPage, setDistPage] = useState(1);
    const [inventoryPage, setInventoryPage] = useState(1);
    const [historyPage, setHistoryPage] = useState(1);
    const [pendingPage, setPendingPage] = useState(1);
    const [invSearch, setInvSearch] = useState('');
    const [invBranchFilter, setInvBranchFilter] = useState<string>('all');
    const [invCourseFilter, setInvCourseFilter] = useState<string>('all');
    const [deleteConfirmItem, setDeleteConfirmItem] = useState<KitItem | null>(null);
    const [stockBanner, setStockBanner] = useState<{ itemName: string; count: number } | null>(null);

    // Add Item Drawer State
    const [showAddItem, setShowAddItem] = useState(false);
    const [newItemForm, setNewItemForm] = useState({
        name: '',
        type: 'Uniform' as KitItemType,
        branchId: '',
        courseId: '',
        hasSizes: false,
        sizesText: 'XS, S, M, L, XL',
        reorderLevel: '5',
        openingQty: '10',
    });

    // Stock In Drawer State
    const [stockInItem, setStockInItem] = useState<KitItem | null>(null);
    const [stockInBranchId, setStockInBranchId] = useState<string>('');
    const [stockInSupplier, setStockInSupplier] = useState('');
    const [stockInBillNo, setStockInBillNo] = useState('');
    const [stockInDate, setStockInDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [stockInQtys, setStockInQtys] = useState<Record<string, string>>({});

    // Adjust Stock Modal State
    const [adjustItem, setAdjustItem] = useState<KitItem | null>(null);
    const [adjustBranchId, setAdjustBranchId] = useState<string>('');
    const [adjustSize, setAdjustSize] = useState<string>('default');
    const [adjustDelta, setAdjustDelta] = useState<string>('-1');
    const [adjustType, setAdjustType] = useState<'Adjustment' | 'Damaged' | 'Returned'>('Adjustment');
    const [adjustNote, setAdjustNote] = useState('');

    // Template Create/Edit Modal State
    const [editingTemplate, setEditingTemplate] = useState<Partial<KitTemplate> | null>(null);
    const [templateItemSearch, setTemplateItemSearch] = useState('');
    const [templateDropdownOpen, setTemplateDropdownOpen] = useState(false);

    const loadAll = useCallback(async () => {
        setLoading(true);
        const branchIds = branches.map(b => b.branchId);
        const [it, tpl, dist, tx, req] = await Promise.all([
            welcomeKitService.getKitItems(branchIds),
            welcomeKitService.getKitTemplates(category),
            welcomeKitService.getDistributions({ category }),
            welcomeKitService.getStockTransactions(),
            welcomeKitService.getPendingRequirementSummary(),
        ]);
        setItems(it);
        setTemplates(tpl);
        setDistributions(dist);
        setTransactions(tx);
        setReqSummary(req);
        setLoading(false);
    }, [branches, category]);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    const itemsById = useMemo(() => {
        const map: Record<string, KitItem> = {};
        items.forEach(i => { map[i.id] = i; });
        return map;
    }, [items]);

    const studentOptions: IssueKitStudentOption[] = useMemo(() => {
        return (activeStudents ?? []).map(s => {
            // The students list gives the enrolled course titles; find the course itself for template matching
            const programName = s.courseName || s.courses?.trim() || undefined;
            const branchId = s.branchId ?? branches[0]?.branchId;
            const course = s.courseId ? null : (courses ?? []).find(c => c.title === programName && courseMatchesBranch(c, branchId ?? ''))
                ?? (courses ?? []).find(c => c.title === programName);
            return {
                studentId: s.studentId,
                fullName: `${s.firstName} ${s.lastName}`.trim(),
                enrollmentNumber: (s as { enrollmentNumber?: string }).enrollmentNumber,
                guardianPhone: s.guardianPhone ?? s.phone ?? undefined,
                programId: s.courseId ?? course?.courseId ?? undefined,
                programName,
                branchId,
                branchName: s.branchName ?? branches[0]?.name,
            };
        });
    }, [activeStudents, branches, courses]);
    const programByStudent = useMemo(
        // Earlier kits of students who have since left still show their program
        () => new Map<string, string | undefined>([
            ...(studentsRes?.students ?? []).map(s => [s.studentId, s.courseName || s.courses?.trim() || undefined] as [string, string | undefined]),
            ...studentOptions.map(s => [s.studentId, s.programName] as [string, string | undefined]),
        ]),
        [studentOptions, studentsRes?.students]
    );

    const isScopedCoachOrStaff = session?.session.role === 'Instructor' || session?.session.role === 'Staff';

    const scopedDistributions = useMemo(() => {
        if (!isScopedCoachOrStaff) return distributions;
        if (!studentsRes?.students) return [];
        const allowedIds = new Set(studentsRes.students.map(s => s.studentId));
        return distributions.filter(d => allowedIds.has(d.studentId));
    }, [isScopedCoachOrStaff, studentsRes?.students, distributions]);

    const notAssignedStudents = useMemo(() => {
        const assignedIds = new Set(scopedDistributions.map(d => d.studentId));
        return studentOptions.filter(s => !assignedIds.has(s.studentId));
    }, [studentOptions, scopedDistributions]);

    const activeBranchIds = useMemo(
        () => (branches.length > 0 ? new Set(branches.map(b => b.branchId)) : null),
        [branches]
    );

    // Summary stats
    const summaryStats = useMemo(() => {
        const now = new Date();
        const issuedThisMonth = scopedDistributions.filter(d => {
            const dt = new Date(d.createdAt);
            return dt.getMonth() === now.getMonth() && dt.getFullYear() === now.getFullYear();
        }).length;
        const fullyIssued = scopedDistributions.filter(d => d.status === 'Fully Issued').length;
        const partiallyIssued = scopedDistributions.filter(d => d.status === 'Partially Issued' || d.status === 'Pending').length;
        const lowStockCount = items.filter(item => {
            const entries = Object.entries(item.branchStock).filter(([bid]) => !activeBranchIds || activeBranchIds.has(bid));
            const total = entries.reduce(
                (s, [, b]) => s + Object.values(b).reduce((bs, q) => bs + q, 0),
                0
            );
            return total <= item.reorderLevel * Math.max(1, branches.length || 1);
        }).length;
        return { issuedThisMonth, fullyIssued, partiallyIssued, lowStockCount };
    }, [scopedDistributions, items, branches.length, activeBranchIds]);

    // Filtered Distributions
    const filteredDistributions = useMemo(() => {
        const q = search.trim().toLowerCase();
        return scopedDistributions.filter(d => {
            if (distStatusFilter !== 'all' && distStatusFilter !== 'Not Assigned' && d.status !== distStatusFilter) return false;
            if (branchFilter !== 'all' && d.branchId !== branchFilter) return false;
            if (programFilter !== 'all' && d.programId !== programFilter) return false;
            if (q && !d.studentName.toLowerCase().includes(q) && !d.id.toLowerCase().includes(q) && !(d.templateName || '').toLowerCase().includes(q)) return false;
            return true;
        });
    }, [scopedDistributions, distStatusFilter, branchFilter, programFilter, search]);

    const DIST_PAGE_SIZE = 7;
    const distTotalPages = Math.max(1, Math.ceil(filteredDistributions.length / DIST_PAGE_SIZE));
    const safeDistPage = Math.min(distPage, distTotalPages);
    const pagedDistributions = useMemo(() => {
        const start = (safeDistPage - 1) * DIST_PAGE_SIZE;
        return filteredDistributions.slice(start, start + DIST_PAGE_SIZE);
    }, [filteredDistributions, safeDistPage]);

    useEffect(() => {
        setDistPage(1);
    }, [distStatusFilter, branchFilter, programFilter, search]);

    useEffect(() => {
        if (distPage > distTotalPages) {
            setDistPage(distTotalPages);
        }
    }, [distPage, distTotalPages]);

    // Pending item rows flattened
    const pendingRows = useMemo(() => {
        const list: Array<{
            key: string;
            distribution: KitDistribution;
            item: KitItem | undefined;
            line: KitDistribution['items'][number];
            qtyPending: number;
            daysPending: number;
            avail: number;
        }> = [];

        for (const dist of scopedDistributions) {
            for (const line of dist.items) {
                const qtyPending = Math.max(0, line.qtyRequired - line.qtyIssued);
                if (qtyPending <= 0 || !line.status.startsWith('Pending')) continue;
                const item = itemsById[line.itemId];
                const avail = item ? welcomeKitService.getStockSync(item, dist.branchId, line.size) : 0;
                const daysPending = Math.max(0, Math.floor((Date.now() - new Date(dist.createdAt).getTime()) / 86400000));
                list.push({
                    key: `${dist.id}::${line.itemId}`,
                    distribution: dist,
                    item,
                    line,
                    qtyPending,
                    daysPending,
                    avail,
                });
            }
        }
        return list;
    }, [scopedDistributions, itemsById]);

    const scopedReqSummary = useMemo(() => {
        if (!isScopedCoachOrStaff) return reqSummary;
        const grouped = new Map<string, PendingRequirementRow>();
        for (const row of pendingRows) {
            const key = `${row.line.itemId}::${row.line.size}`;
            const existing = grouped.get(key);
            if (existing) {
                existing.needed += row.qtyPending;
                existing.waitingStudents += 1;
            } else {
                grouped.set(key, {
                    key,
                    itemId: row.line.itemId,
                    itemName: row.item?.name ?? row.line.itemId,
                    size: row.line.size,
                    needed: row.qtyPending,
                    inStock: row.avail,
                    waitingStudents: 1,
                });
            }
        }
        return Array.from(grouped.values());
    }, [isScopedCoachOrStaff, reqSummary, pendingRows]);

    // Pending Items: 10 per page, like the other lists of this page
    const PENDING_PAGE_SIZE = 10;
    const pendingTotalPages = Math.max(1, Math.ceil(pendingRows.length / PENDING_PAGE_SIZE));
    const safePendingPage = Math.min(pendingPage, pendingTotalPages);
    const pagedPendingRows = pendingRows.slice((safePendingPage - 1) * PENDING_PAGE_SIZE, safePendingPage * PENDING_PAGE_SIZE);

    const filteredInventoryItems = useMemo(() => {
        const q = invSearch.trim().toLowerCase();
        return items.filter(item => {
            if (q && !item.name.toLowerCase().includes(q) && !item.sku.toLowerCase().includes(q) && !item.type.toLowerCase().includes(q)) {
                return false;
            }
            if (invBranchFilter !== 'all' && item.branchId && item.branchId !== invBranchFilter) {
                return false;
            }
            if (invCourseFilter !== 'all' && item.courseId !== invCourseFilter) {
                return false;
            }
            return true;
        });
    }, [items, invSearch, invBranchFilter, invCourseFilter]);

    const INVENTORY_PAGE_SIZE = 7;
    const inventoryTotalPages = Math.max(1, Math.ceil(filteredInventoryItems.length / INVENTORY_PAGE_SIZE));
    const safeInventoryPage = Math.min(inventoryPage, inventoryTotalPages);
    const pagedInventoryItems = useMemo(() => {
        const start = (safeInventoryPage - 1) * INVENTORY_PAGE_SIZE;
        return filteredInventoryItems.slice(start, start + INVENTORY_PAGE_SIZE);
    }, [filteredInventoryItems, safeInventoryPage]);

    useEffect(() => {
        setInventoryPage(1);
    }, [invSearch, invBranchFilter, invCourseFilter]);

    useEffect(() => {
        if (inventoryPage > inventoryTotalPages) {
            setInventoryPage(inventoryTotalPages);
        }
    }, [inventoryPage, inventoryTotalPages]);

    const filteredTransactions = useMemo(() => {
        return transactions.filter(tx => {
            if (historyItemFilter !== 'all' && tx.itemId !== historyItemFilter) return false;
            if (historyTypeFilter !== 'all' && tx.type !== historyTypeFilter) return false;
            if (branchFilter !== 'all' && tx.branchId !== branchFilter) return false;
            return true;
        });
    }, [transactions, historyItemFilter, historyTypeFilter, branchFilter]);
    // Stock history: 10 records per page
    const HISTORY_PAGE_SIZE = 10;
    const historyTotalPages = Math.max(1, Math.ceil(filteredTransactions.length / HISTORY_PAGE_SIZE));
    const safeHistoryPage = Math.min(historyPage, historyTotalPages);
    const pagedTransactions = filteredTransactions.slice((safeHistoryPage - 1) * HISTORY_PAGE_SIZE, safeHistoryPage * HISTORY_PAGE_SIZE);

    const handleIssueSinglePending = async (distId: string, itemId: string) => {
        try {
            const updated = await welcomeKitService.issuePendingItem({
                distributionId: distId,
                itemId,
                issuedBy: session?.user?.fullName || 'Academy Admin',
            });
            await loadAll();
            showToast(`Pending item issued — ${updated.status}`);
        } catch (err) {
            showToast((err as Error).message);
        }
    };

    const handleBulkIssue = async () => {
        const entries = selectedPendingKeys.map(k => {
            const [distributionId, itemId] = k.split('::');
            return { distributionId, itemId };
        });
        const count = await welcomeKitService.bulkIssuePendingItems(
            entries,
            session?.user?.fullName || 'Academy Admin'
        );
        setSelectedPendingKeys([]);
        await loadAll();
        showToast(`Issued ${count} pending item${count === 1 ? '' : 's'}`);
    };

    const handleAddItemSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const sizes = newItemForm.hasSizes
            ? newItemForm.sizesText.split(',').map(s => s.trim()).filter(Boolean)
            : [];
        const opening = Math.max(0, Math.trunc(Number(newItemForm.openingQty) || 0));
        const branchStock: Record<string, Record<string, number>> = {};
        const targetBranches = branches.length > 0 ? branches : [{ branchId: 'branch-1', name: 'Main Campus' }];
        for (const b of targetBranches) {
            const qtyForBranch = !newItemForm.branchId || newItemForm.branchId === b.branchId ? opening : 0;
            branchStock[b.branchId] = newItemForm.hasSizes
                ? Object.fromEntries(sizes.map(sz => [sz, qtyForBranch]))
                : { default: qtyForBranch };
        }
        const selectedCourse = (courses ?? []).find(c => c.courseId === newItemForm.courseId);
        await welcomeKitService.addKitItem({
            name: newItemForm.name.trim(),
            sku: `WK-${Date.now().toString().slice(-4)}`,
            type: newItemForm.type,
            hasSizes: newItemForm.hasSizes,
            sizes,
            unitCost: 0,
            reorderLevel: Math.max(0, Math.trunc(Number(newItemForm.reorderLevel) || 0)),
            branchId: newItemForm.branchId || undefined,
            courseId: newItemForm.courseId || undefined,
            courseName: selectedCourse?.title,
            branchStock,
            active: true,
        });
        setShowAddItem(false);
        setNewItemForm({ name: '', type: 'Uniform', branchId: '', courseId: '', hasSizes: false, sizesText: 'XS, S, M, L, XL', reorderLevel: '5', openingQty: '10' });
        await loadAll();
        showToast('Inventory item added');
    };

    const handleStockInSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!stockInItem) return;
        const sizeQuantities: Record<string, number> = {};
        for (const [k, v] of Object.entries(stockInQtys)) {
            sizeQuantities[k] = Number(v) || 0;
        }
        const branchObj = branches.find(b => b.branchId === stockInBranchId);
        const res = await welcomeKitService.addStock({
            itemId: stockInItem.id,
            branchId: stockInBranchId || branches[0]?.branchId || 'branch-1',
            branchName: branchObj?.name,
            sizeQuantities,
            supplier: stockInSupplier,
            billNo: stockInBillNo,
            date: stockInDate,
            by: session?.user?.fullName || 'Academy Admin',
        });
        if (res.waitingStudents > 0) {
            setStockBanner({ itemName: stockInItem.name, count: res.waitingStudents });
        }
        setStockInItem(null);
        await loadAll();
        showToast(`Stock added for ${res.item.name}`);
    };

    const handleAdjustSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!adjustItem) return;
        const branchObj = branches.find(b => b.branchId === adjustBranchId);
        await welcomeKitService.adjustStock({
            itemId: adjustItem.id,
            branchId: adjustBranchId || branches[0]?.branchId || 'branch-1',
            branchName: branchObj?.name,
            size: adjustSize,
            delta: Number(adjustDelta) || 0,
            type: adjustType,
            note: adjustNote,
            by: session?.user?.fullName || 'Academy Admin',
        });
        setAdjustItem(null);
        await loadAll();
        showToast('Stock adjusted');
    };

    const handleDeleteItem = async () => {
        if (!deleteConfirmItem) return;
        const target = deleteConfirmItem;
        await welcomeKitService.deleteKitItem(target.id);
        setDeleteConfirmItem(null);
        await loadAll();
        showToast(`Removed "${target.name}" from inventory`);
    };

    const handleSaveTemplate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingTemplate) return;
        if (editingTemplate.id) {
            await welcomeKitService.updateKitTemplate(editingTemplate.id, editingTemplate);
            showToast('Kit template updated');
        } else {
            await welcomeKitService.createKitTemplate({
                name: editingTemplate.name || 'New Welcome Kit',
                category,
                branchId: editingTemplate.branchId || undefined,
                programIds: editingTemplate.programIds ?? [],
                items: editingTemplate.items ?? [],
                kitFeeMode: editingTemplate.kitFeeMode ?? 'Included in fee',
                kitFee: Number(editingTemplate.kitFee) || 0,
                active: editingTemplate.active ?? true,
                isDefault: editingTemplate.isDefault ?? false,
            });
            showToast('Kit template created');
        }
        setEditingTemplate(null);
        await loadAll();
    };

    return (
        <>
            <Topbar
                title="Welcome Kits"
                subtitle={`Issue welcome kits to new ${L.studentsLower} and track pending items`}
                action={canIssue ? {
                    label: 'Issue Kit',
                    onClick: () => setIssueTargetStudent(null),
                } : undefined}
            />

            <div className="page-body space-y-5">
                {/* Stock-In Waiting Students Banner */}
                {stockBanner && (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-900">
                        <div className="flex items-center gap-2 font-semibold">
                            <Package size={15} className="text-indigo-600" />
                            <span>
                                {stockBanner.count} {stockBanner.count === 1 ? L.studentLower : L.studentsLower} waiting for {stockBanner.itemName} — Issue now?
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                className="btn-primary text-xs"
                                style={{ padding: '5px 12px' }}
                                onClick={() => {
                                    setActiveTab('pending');
                                    setStockBanner(null);
                                }}
                            >
                                Go to Pending Items
                            </button>
                            <button type="button" className="btn-ghost text-xs" onClick={() => setStockBanner(null)}>
                                Dismiss
                            </button>
                        </div>
                    </div>
                )}

                {/* 4 Summary Cards */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px' }}>
                    <div className="cs-card p-4">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Kits Issued This Month</div>
                        <div className="text-2xl font-extrabold text-slate-900 mt-1">{loading ? '—' : summaryStats.issuedThisMonth}</div>
                        <div className="text-[11px] text-slate-500 mt-1">{notAssignedStudents.length} unassigned {L.studentsLower}</div>
                    </div>
                    <div className="cs-card p-4">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Fully Issued</div>
                        <div className="text-2xl font-extrabold text-emerald-600 mt-1">{loading ? '—' : summaryStats.fullyIssued}</div>
                        <div className="text-[11px] text-slate-500 mt-1">Complete kits handed over</div>
                    </div>
                    <div className="cs-card p-4">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Partially Issued</div>
                        <div className="text-2xl font-extrabold text-amber-600 mt-1">{loading ? '—' : summaryStats.partiallyIssued}</div>
                        <div className="text-[11px] text-slate-500 mt-1">{pendingRows.length} pending items</div>
                    </div>
                    <div className="cs-card p-4">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Low-Stock Items</div>
                        <div className="text-2xl font-extrabold text-rose-600 mt-1">{loading ? '—' : summaryStats.lowStockCount}</div>
                        <div className="text-[11px] text-slate-500 mt-1">Below reorder level</div>
                    </div>
                </div>

                {/* Segmented Tabs */}
                <div className="cs-card p-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                        {[
                            { id: 'distribution' as const, label: 'Distribution', icon: Package, count: scopedDistributions.length },
                            { id: 'pending' as const, label: 'Pending Items', icon: Clock, count: pendingRows.length },
                            { id: 'templates' as const, label: 'Kit Templates', icon: ClipboardList, count: templates.length },
                            { id: 'inventory' as const, label: 'Inventory', icon: Boxes, count: items.length },
                            { id: 'history' as const, label: 'Stock History', icon: History, count: transactions.length },
                        ].map(tab => {
                            const active = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                                        active ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
                                    }`}
                                >
                                    <tab.icon size={14} />
                                    <span>{tab.label}</span>
                                    <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}`}>
                                        {tab.count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    {activeTab === 'templates' && (
                        <button
                            type="button"
                            className="btn-primary text-xs"
                            onClick={() => setEditingTemplate({
                                name: '',
                                category,
                                programIds: [],
                                items: items[0] ? [{ itemId: items[0].id, qty: 1, required: true }] : [],
                                kitFeeMode: 'Included in fee',
                                kitFee: 0,
                                active: true,
                                isDefault: false,
                            })}
                        >
                            <Plus size={14} /> Create Template
                        </button>
                    )}
                    {activeTab === 'inventory' && (
                        <button type="button" className="btn-primary text-xs" onClick={() => setShowAddItem(true)}>
                            <Plus size={14} /> Add Item
                        </button>
                    )}
                </div>

                {/* TAB 1: DISTRIBUTION */}
                {activeTab === 'distribution' && (
                    <div className="space-y-4">
                        <div className="cs-card p-3.5 flex flex-wrap items-center gap-2.5">
                            <div className="relative flex-1 min-w-[220px]">
                                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    className="cs-input pl-8"
                                    style={{ height: '36px', fontSize: '12.5px' }}
                                    placeholder={`Search ${L.studentsLower}, receipt #...`}
                                    value={search}
                                    onChange={e => setSearch(e.target.value)}
                                />
                            </div>
                            <select className="cs-input" style={{ width: '165px', height: '36px', fontSize: '12.5px' }} value={distStatusFilter} onChange={e => setDistStatusFilter(e.target.value)}>
                                <option value="all">All Statuses</option>
                                <option value="Fully Issued">Fully Issued</option>
                                <option value="Partially Issued">Partially Issued</option>
                                <option value="Pending">Pending</option>
                                <option value="Not Assigned">Not Assigned ({notAssignedStudents.length})</option>
                            </select>
                            <select className="cs-input" style={{ width: '165px', height: '36px', fontSize: '12.5px' }} value={branchFilter} onChange={e => setBranchFilter(e.target.value)}>
                                <option value="all">All Branches</option>
                                {branches.map(b => <option key={b.branchId} value={b.branchId}>{b.name}</option>)}
                            </select>
                            <select className="cs-input" style={{ width: '165px', height: '36px', fontSize: '12.5px' }} value={programFilter} onChange={e => setProgramFilter(e.target.value)}>
                                <option value="all">All {L.courses}</option>
                                {(courses ?? []).map(c => <option key={c.courseId} value={c.courseId}>{c.title}</option>)}
                            </select>
                        </div>

                        {distStatusFilter === 'Not Assigned' ? (
                            <div className="cs-card overflow-hidden">
                                <table className="cs-table w-full">
                                    <thead>
                                        <tr>
                                            <th>{L.student}</th>
                                            <th>{L.course}</th>
                                            <th>Branch</th>
                                            <th>Status</th>
                                            <th style={{ textAlign: 'right' }}>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {notAssignedStudents.length === 0 ? (
                                            <tr><td colSpan={5} className="text-center py-8 text-xs text-slate-400">All {L.studentsLower} have been assigned a welcome kit.</td></tr>
                                        ) : notAssignedStudents.map(st => (
                                            <tr key={st.studentId}>
                                                <td className="font-semibold text-xs">{st.fullName}</td>
                                                <td className="text-xs text-slate-600">{st.programName || '—'}</td>
                                                <td className="text-xs text-slate-600">{st.branchName || 'Main Campus'}</td>
                                                <td><span className="inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold bg-slate-100 text-slate-600 border-slate-200">Not Assigned</span></td>
                                                <td style={{ textAlign: 'right' }}>
                                                    {canIssue && <button type="button" className="btn-primary text-xs" style={{ padding: '5px 12px' }} onClick={() => setIssueTargetStudent(st)}>
                                                        Issue Kit
                                                    </button>}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="cs-card overflow-hidden">
                                <div className="w-full overflow-x-hidden">
                                    <table className="cs-table w-full">
                                        <thead>
                                            <tr>
                                                <th style={{ padding: '10px 10px 10px 14px' }}>{L.student}</th>
                                                <th style={{ padding: '10px 8px' }}>{L.course}</th>
                                                <th style={{ padding: '10px 8px' }}>Branch</th>
                                                <th style={{ padding: '10px 8px' }}>Kit</th>
                                                <th style={{ padding: '10px 8px' }}>Items</th>
                                                <th style={{ padding: '10px 8px' }}>Status</th>
                                                <th style={{ padding: '10px 8px' }}>Date</th>
                                                <th style={{ padding: '10px 8px' }}>Issued By</th>
                                                <th style={{ padding: '10px 14px 10px 8px', textAlign: 'right' }}>Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {loading ? (
                                                <tr><td colSpan={9} className="p-6 text-center text-xs text-slate-400">Loading distributions…</td></tr>
                                            ) : filteredDistributions.length === 0 ? (
                                                <tr>
                                                    <td colSpan={9} className="p-10 text-center">
                                                        <Package size={24} className="mx-auto text-indigo-400 mb-2" />
                                                        <div className="text-sm font-semibold text-slate-700">No welcome kits issued yet</div>
                                                        <div className="text-xs text-slate-400 mt-1">Click &ldquo;+ Issue Kit&rdquo; or register a new {L.studentLower} to issue a kit.</div>
                                                    </td>
                                                </tr>
                                            ) : pagedDistributions.map(d => {
                                                const issuedCount = d.items.filter(i => i.qtyIssued >= i.qtyRequired).length;
                                                const totalCount = d.items.length || 1;
                                                const pct = Math.round((issuedCount / totalCount) * 100);
                                                return (
                                                    <tr key={d.id}>
                                                        <td className="font-semibold text-xs text-slate-900" style={{ padding: '10px 8px 10px 14px' }}>{d.studentName}</td>
                                                        <td className="text-xs text-slate-600" style={{ padding: '10px 8px' }}>{d.programName || programByStudent.get(d.studentId) || '—'}</td>
                                                        <td className="text-xs text-slate-600" style={{ padding: '10px 8px' }}>{d.branchName || d.branchId}</td>
                                                        <td className="text-xs font-medium text-slate-800" style={{ padding: '10px 8px' }}>{d.templateName}</td>
                                                        <td style={{ padding: '10px 8px' }}>
                                                            <div className="flex items-center gap-1.5 min-w-[74px]">
                                                                <div className="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
                                                                    <div
                                                                        className="h-full rounded-full transition-all"
                                                                        style={{
                                                                            width: `${pct}%`,
                                                                            background: pct === 100 ? 'var(--cs-success)' : 'var(--cs-primary)',
                                                                        }}
                                                                    />
                                                                </div>
                                                                <span className="text-[11px] font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                                                                    {issuedCount}/{totalCount}
                                                                </span>
                                                            </div>
                                                        </td>
                                                        <td className="whitespace-nowrap" style={{ padding: '10px 8px' }}>
                                                            <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${statusBadge(d.status)}`}>
                                                                {d.status}
                                                            </span>
                                                        </td>
                                                        <td className="text-xs text-slate-500 whitespace-nowrap" style={{ padding: '10px 8px' }}>{formatDate(d.createdAt)}</td>
                                                        <td className="text-xs text-slate-600" style={{ padding: '10px 8px' }}>{d.issuedBy}</td>
                                                        <td style={{ padding: '10px 14px 10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                            <div className="inline-flex items-center justify-end gap-1.5">
                                                                <button
                                                                    type="button"
                                                                    className="btn-secondary text-[11px]"
                                                                    style={{ padding: '4px 10px', height: '28px', borderRadius: '7px' }}
                                                                    onClick={() => setViewingDist(d)}
                                                                >
                                                                    View
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="btn-ghost text-[11px]"
                                                                    title="Print Receipt"
                                                                    aria-label="Print Receipt"
                                                                    style={{
                                                                        width: '28px',
                                                                        height: '28px',
                                                                        padding: 0,
                                                                        borderRadius: '7px',
                                                                        border: '1px solid var(--cs-border)',
                                                                        display: 'inline-flex',
                                                                        alignItems: 'center',
                                                                        justifyContent: 'center',
                                                                    }}
                                                                    onClick={() => printWelcomeKitReceipt({
                                                                        academyName: workspace?.organization?.name || 'Academy',
                                                                        studentLabel: L.student,
                                                                        programLabel: L.course,
                                                                        distribution: d,
                                                                        itemsById,
                                                                    })}
                                                                >
                                                                    <Printer size={13} />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                                {filteredDistributions.length > 0 && (
                                    <div
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            flexWrap: 'wrap',
                                            gap: '12px',
                                            padding: '12px 16px',
                                            borderTop: '1px solid var(--cs-border)',
                                        }}
                                    >
                                        <span style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                                            Showing {(safeDistPage - 1) * DIST_PAGE_SIZE + 1}–{Math.min(safeDistPage * DIST_PAGE_SIZE, filteredDistributions.length)} of {filteredDistributions.length} records
                                        </span>
                                        {distTotalPages > 1 && (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <button
                                                    type="button"
                                                    className="btn-ghost"
                                                    style={{
                                                        padding: '5px 10px',
                                                        fontSize: '12px',
                                                        fontWeight: 600,
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: '4px',
                                                        border: '1px solid var(--cs-border)',
                                                        borderRadius: '8px',
                                                        cursor: safeDistPage <= 1 ? 'not-allowed' : 'pointer',
                                                        opacity: safeDistPage <= 1 ? 0.4 : 1,
                                                        background: 'var(--cs-surface-2)',
                                                        color: 'var(--cs-text-primary)',
                                                    }}
                                                    disabled={safeDistPage <= 1}
                                                    onClick={() => setDistPage(Math.max(1, safeDistPage - 1))}
                                                >
                                                    <ChevronLeft size={14} /> Previous
                                                </button>
                                                <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                                                    {Array.from({ length: distTotalPages }, (_, i) => i + 1).map(pageNum => {
                                                        const isCurrent = pageNum === safeDistPage;
                                                        return (
                                                            <button
                                                                key={pageNum}
                                                                type="button"
                                                                onClick={() => setDistPage(pageNum)}
                                                                style={{
                                                                    minWidth: '30px',
                                                                    height: '30px',
                                                                    padding: '0 6px',
                                                                    fontSize: '12px',
                                                                    fontWeight: isCurrent ? 700 : 500,
                                                                    borderRadius: '6px',
                                                                    border: isCurrent ? '1px solid var(--cs-primary)' : '1px solid var(--cs-border)',
                                                                    background: isCurrent ? 'var(--cs-primary)' : 'var(--cs-surface-2)',
                                                                    color: isCurrent ? '#ffffff' : 'var(--cs-text-primary)',
                                                                    cursor: 'pointer',
                                                                }}
                                                            >
                                                                {pageNum}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                                <button
                                                    type="button"
                                                    className="btn-ghost"
                                                    style={{
                                                        padding: '5px 10px',
                                                        fontSize: '12px',
                                                        fontWeight: 600,
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: '4px',
                                                        border: '1px solid var(--cs-border)',
                                                        borderRadius: '8px',
                                                        cursor: safeDistPage >= distTotalPages ? 'not-allowed' : 'pointer',
                                                        opacity: safeDistPage >= distTotalPages ? 0.4 : 1,
                                                        background: 'var(--cs-surface-2)',
                                                        color: 'var(--cs-text-primary)',
                                                    }}
                                                    disabled={safeDistPage >= distTotalPages}
                                                    onClick={() => setDistPage(Math.min(distTotalPages, safeDistPage + 1))}
                                                >
                                                    Next <ChevronRight size={14} />
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* TAB 2: PENDING ITEMS */}
                {activeTab === 'pending' && (
                    <div className="space-y-4">
                        {/* Requirement Summary Card */}
                        <div className="cs-card p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                                <div>
                                    <div className="text-sm font-bold text-slate-900">Requirement Summary</div>
                                    <div className="text-xs text-slate-500">Total pending quantity per item/size vs current stock</div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        className="btn-secondary text-xs"
                                        onClick={() => showToast('Guardian notified that the item is ready for pickup')}
                                    >
                                        <Bell size={13} /> Send Reminder
                                    </button>
                                    {selectedPendingKeys.length > 0 && (
                                        <button type="button" className="btn-primary text-xs" onClick={handleBulkIssue}>
                                            Issue Selected ({selectedPendingKeys.length})
                                        </button>
                                    )}
                                </div>
                            </div>
                            {scopedReqSummary.length === 0 ? (
                                <div className="text-xs text-slate-400">No pending items across any kit distributions.</div>
                            ) : (
                                <div className="flex flex-wrap gap-2">
                                    {scopedReqSummary.map(r => (
                                        <div key={r.key} className={`rounded-xl border px-3 py-2 text-xs font-semibold ${r.inStock >= r.needed ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
                                            {r.itemName}{r.size !== 'default' ? ` (${r.size})` : ''}: {r.needed} needed, {r.inStock} in stock
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="cs-card overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="cs-table w-full">
                                    <thead>
                                        <tr>
                                            <th style={{ width: '36px' }} />
                                            <th>{L.student}</th>
                                            <th>Guardian Phone</th>
                                            <th>Item</th>
                                            <th>Size</th>
                                            <th>Qty Pending</th>
                                            <th>Reason</th>
                                            <th>Pending Since</th>
                                            <th>Stock Now</th>
                                            <th style={{ textAlign: 'right' }}>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {pendingRows.length === 0 ? (
                                            <tr><td colSpan={10} className="p-10 text-center text-xs text-slate-400">No pending kit items!</td></tr>
                                        ) : pagedPendingRows.map(row => {
                                            const canIssue = row.avail >= row.qtyPending;
                                            const checked = selectedPendingKeys.includes(row.key);
                                            return (
                                                <tr key={row.key}>
                                                    <td>
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            disabled={!canIssue}
                                                            onChange={e => setSelectedPendingKeys(prev => e.target.checked ? [...prev, row.key] : prev.filter(x => x !== row.key))}
                                                        />
                                                    </td>
                                                    <td className="font-semibold text-xs">{row.distribution.studentName}</td>
                                                    <td className="text-xs text-slate-600">{row.distribution.guardianPhone || '—'}</td>
                                                    <td className="text-xs font-semibold">{row.item?.name ?? row.line.itemId}</td>
                                                    <td className="text-xs">
                                                        {row.item?.hasSizes ? (
                                                            <select
                                                                className="cs-input"
                                                                style={{ height: '28px', fontSize: '11px', width: '70px', padding: '0 4px' }}
                                                                value={row.line.size}
                                                                onChange={async e => {
                                                                    await welcomeKitService.changePendingSize(row.distribution.id, row.line.itemId, e.target.value);
                                                                    await loadAll();
                                                                    showToast('Updated preferred size');
                                                                }}
                                                            >
                                                                {row.item.sizes.map(sz => <option key={sz} value={sz}>{sz}</option>)}
                                                            </select>
                                                        ) : '—'}
                                                    </td>
                                                    <td className="text-xs font-bold">{row.qtyPending}</td>
                                                    <td className="text-xs text-amber-700">{row.line.status}</td>
                                                    <td className={`text-xs font-semibold ${row.daysPending > 7 ? 'text-rose-600' : 'text-slate-600'}`}>
                                                        {row.daysPending}d
                                                    </td>
                                                    <td>
                                                        <span className={`badge ${canIssue ? 'badge-success' : 'badge-danger'} text-[11px]`}>
                                                            {canIssue ? `Yes (${row.avail})` : 'No (0)'}
                                                        </span>
                                                    </td>
                                                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                        <div className="inline-flex items-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                className="btn-primary text-[11px]"
                                                                style={{ padding: '4px 10px' }}
                                                                disabled={!canIssue}
                                                                onClick={() => handleIssueSinglePending(row.distribution.id, row.line.itemId)}
                                                            >
                                                                Issue Now
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className="btn-ghost text-[11px] text-slate-500"
                                                                style={{ padding: '4px 8px' }}
                                                                onClick={async () => {
                                                                    await welcomeKitService.markPendingNotRequired(row.distribution.id, row.line.itemId);
                                                                    await loadAll();
                                                                    showToast('Marked item as not required');
                                                                }}
                                                            >
                                                                Not Required
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                            {pendingRows.length > PENDING_PAGE_SIZE && (
                                <div className="border-t border-slate-100 px-4 py-3">
                                    <Pagination currentPage={safePendingPage} totalItems={pendingRows.length} pageSize={PENDING_PAGE_SIZE} onPageChange={setPendingPage} recordLabel="pending items" />
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* TAB 3: KIT TEMPLATES */}
                {activeTab === 'templates' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {templates.map(tpl => {
                            const branchLabel = tpl.branchId
                                ? (branches.find(b => b.branchId === tpl.branchId)?.name ?? tpl.branchId)
                                : 'All Branches';
                            const courseLabel = tpl.programIds?.length > 0
                                ? ((courses ?? []).find(c => c.courseId === tpl.programIds[0])?.title ?? tpl.programIds[0])
                                : null;
                            const isCharged = tpl.kitFeeMode === 'Charged separately' && tpl.kitFee > 0;
                            return (
                                <div
                                    key={tpl.id}
                                    className="cs-card overflow-hidden transition hover:shadow-md"
                                    style={{ borderTop: tpl.isDefault ? '3px solid #4F46E5' : '3px solid #E2E8F0' }}
                                >
                                    <div className="p-5 space-y-4">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex items-start gap-3 min-w-0">
                                                <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 border border-indigo-100">
                                                    <Package size={18} />
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <h3 className="text-sm font-bold text-slate-900 truncate">{tpl.name}</h3>
                                                        {tpl.isDefault && (
                                                            <span className="inline-flex items-center rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                                                                Default
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                                        <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                                            {branchLabel}
                                                        </span>
                                                        {courseLabel && (
                                                            <span className="inline-flex items-center rounded-md bg-sky-50 border border-sky-200/70 px-2 py-0.5 text-[11px] font-medium text-sky-700">
                                                                {courseLabel}
                                                            </span>
                                                        )}
                                                        <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${isCharged ? 'bg-amber-50 text-amber-700 border border-amber-200/70' : 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'}`}>
                                                            {isCharged ? `${formatMoney(tpl.kitFee, currency)} extra` : tpl.kitFeeMode}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                className="btn-secondary text-xs shrink-0"
                                                style={{ padding: '5px 12px', borderRadius: '8px' }}
                                                onClick={() => setEditingTemplate(tpl)}
                                            >
                                                Edit
                                            </button>
                                        </div>

                                        <div className="pt-3 border-t border-slate-100">
                                            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                                                Included Items ({tpl.items.length})
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {tpl.items.map(ti => (
                                                    <span
                                                        key={ti.itemId}
                                                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 bg-slate-50/80 px-2.5 py-1 text-[11.5px] font-semibold text-slate-700"
                                                    >
                                                        <span>{itemsById[ti.itemId]?.name ?? ti.itemId}</span>
                                                        <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-indigo-600 border border-slate-200/80">
                                                            ×{ti.qty}
                                                        </span>
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* TAB 4: INVENTORY */}
                {activeTab === 'inventory' && (
                    <div className="space-y-3">
                        {/* Branch -> Course Filter Bar */}
                        <div className="cs-card p-3 flex flex-wrap items-center gap-3">
                            <div className="relative flex-1 min-w-[200px]">
                                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    className="cs-input w-full"
                                    style={{ paddingLeft: '32px', height: '36px', fontSize: '12.5px' }}
                                    placeholder="Search item name, SKU, or type..."
                                    value={invSearch}
                                    onChange={e => setInvSearch(e.target.value)}
                                />
                            </div>
                            <select
                                className="cs-input"
                                style={{ width: '175px', height: '36px', fontSize: '12.5px' }}
                                value={invBranchFilter}
                                onChange={e => {
                                    setInvBranchFilter(e.target.value);
                                    setInvCourseFilter('all');
                                }}
                            >
                                <option value="all">All Branches</option>
                                {branches.map(b => (
                                    <option key={b.branchId} value={b.branchId}>{b.name}</option>
                                ))}
                            </select>
                            <select
                                className="cs-input"
                                style={{ width: '210px', height: '36px', fontSize: '12.5px' }}
                                value={invCourseFilter}
                                onChange={e => setInvCourseFilter(e.target.value)}
                            >
                                <option value="all">All {L.courses}</option>
                                {(courses ?? [])
                                    .filter(c => courseMatchesBranch(c, invBranchFilter))
                                    .map(c => (
                                        <option key={c.courseId} value={c.courseId}>{c.title}</option>
                                    ))}
                            </select>
                        </div>

                        <div className="cs-card overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="cs-table w-full">
                                <thead>
                                    <tr>
                                        <th>Item</th>
                                        <th>SKU</th>
                                        <th>Type</th>
                                        <th>Sizes</th>
                                        <th>Total Stock</th>
                                        <th>Reorder Level</th>
                                        <th>Status</th>
                                        <th style={{ textAlign: 'right' }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pagedInventoryItems.length === 0 && (
                                        <tr>
                                            <td colSpan={8} className="text-center py-8 text-xs text-slate-500">
                                                No inventory items found. Click &ldquo;+ Add Item&rdquo; to add one.
                                            </td>
                                        </tr>
                                    )}
                                    {pagedInventoryItems.map(item => {
                                        const branchEntries = Object.entries(item.branchStock).filter(
                                            ([bid]) => (!activeBranchIds || activeBranchIds.has(bid))
                                                && (invBranchFilter === 'all' || bid === invBranchFilter)
                                        );
                                        const totalStock = branchEntries.reduce(
                                            (s, [, b]) => s + Object.values(b).reduce((bs, q) => bs + q, 0),
                                            0
                                        );
                                        const expanded = !!expandedItemIds[item.id];
                                        const hasZeroBucket = branchEntries.some(([, b]) => Object.values(b).some(q => q <= 0));
                                        const stockStatus = totalStock <= 0 ? 'Out of Stock' : (totalStock <= item.reorderLevel || hasZeroBucket) ? 'Low' : 'In Stock';
                                        const itemBranchName = item.branchId ? (branches.find(b => b.branchId === item.branchId)?.name ?? item.branchId) : null;
                                        const itemCourseName = item.courseId ? ((courses ?? []).find(c => c.courseId === item.courseId)?.title ?? item.courseName) : null;
                                        return (
                                            <Fragment key={item.id}>
                                                <tr>
                                                    <td className="font-semibold text-xs">
                                                        <button
                                                            type="button"
                                                            className="inline-flex items-center gap-1.5 text-left hover:text-indigo-600"
                                                            onClick={() => setExpandedItemIds(prev => ({ ...prev, [item.id]: !expanded }))}
                                                        >
                                                            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                                            <span>
                                                                {item.name}
                                                                {(itemBranchName || itemCourseName) && (
                                                                    <span className="block text-[10px] font-normal text-slate-500">
                                                                        {[itemBranchName || 'All Branches', itemCourseName].filter(Boolean).join(' • ')}
                                                                    </span>
                                                                )}
                                                            </span>
                                                        </button>
                                                    </td>
                                                    <td className="text-xs font-mono text-slate-500">{item.sku}</td>
                                                    <td className="text-xs text-slate-600">{item.type}</td>
                                                    <td className="text-xs text-slate-600">{item.hasSizes ? item.sizes.join(', ') : 'One Size'}</td>
                                                    <td className="text-xs font-bold">{totalStock}</td>
                                                    <td className="text-xs text-slate-500">{item.reorderLevel}</td>
                                                    <td>
                                                        <span className={`badge ${stockStatus === 'In Stock' ? 'badge-success' : stockStatus === 'Low' ? 'badge-warning' : 'badge-danger'} text-[11px]`}>
                                                            {stockStatus}
                                                        </span>
                                                    </td>
                                                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                        <div className="inline-flex items-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                className="btn-primary text-[11px]"
                                                                style={{ padding: '4px 10px' }}
                                                                onClick={() => {
                                                                    setStockInItem(item);
                                                                    setStockInBranchId(branches[0]?.branchId || 'branch-1');
                                                                    setStockInQtys(item.hasSizes ? Object.fromEntries(item.sizes.map(sz => [sz, ''])) : { default: '' });
                                                                }}
                                                            >
                                                                Stock In
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className="btn-secondary text-[11px]"
                                                                style={{ padding: '4px 10px' }}
                                                                onClick={() => {
                                                                    setAdjustItem(item);
                                                                    setAdjustBranchId(branches[0]?.branchId || 'branch-1');
                                                                    setAdjustSize(item.hasSizes ? (item.sizes[0] || 'M') : 'default');
                                                                }}
                                                            >
                                                                <ArrowUpDown size={12} /> Adjust
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className="btn-ghost text-rose-600 hover:bg-rose-50"
                                                                style={{ padding: '5px 7px' }}
                                                                title="Delete item"
                                                                aria-label="Delete item"
                                                                onClick={() => setDeleteConfirmItem(item)}
                                                            >
                                                                <Trash2 size={14} />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                                {expanded && (
                                                    <tr className="bg-slate-50/70">
                                                        <td colSpan={8} className="px-6 py-3">
                                                            <div className="flex flex-wrap gap-3 text-xs">
                                                                {branchEntries.map(([bid, sizes]) => {
                                                                    const bName = branches.find(b => b.branchId === bid)?.name ?? bid;
                                                                    return (
                                                                        <div key={bid} className="rounded-xl border border-slate-200 bg-white px-3 py-2">
                                                                            <div className="font-bold text-slate-800 mb-1">{bName}</div>
                                                                            <div className="flex flex-wrap gap-2">
                                                                                {Object.entries(sizes).map(([sz, qty]) => (
                                                                                    <span key={sz} className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${qty === 0 ? 'bg-rose-50 text-rose-700' : qty <= item.reorderLevel ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-700'}`}>
                                                                                        {sz === 'default' ? 'Qty' : sz}: {qty}
                                                                                    </span>
                                                                                ))}
                                                                            </div>
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )}
                                            </Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        {filteredInventoryItems.length > 0 && (
                            <div
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    flexWrap: 'wrap',
                                    gap: '12px',
                                    padding: '12px 16px',
                                    borderTop: '1px solid var(--cs-border)',
                                }}
                            >
                                <span style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                                    Showing {(safeInventoryPage - 1) * INVENTORY_PAGE_SIZE + 1}–{Math.min(safeInventoryPage * INVENTORY_PAGE_SIZE, filteredInventoryItems.length)} of {filteredInventoryItems.length} items
                                </span>
                                {inventoryTotalPages > 1 && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <button
                                            type="button"
                                            className="btn-ghost"
                                            style={{
                                                padding: '5px 10px',
                                                fontSize: '12px',
                                                fontWeight: 600,
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                border: '1px solid var(--cs-border)',
                                                borderRadius: '8px',
                                                cursor: safeInventoryPage <= 1 ? 'not-allowed' : 'pointer',
                                                opacity: safeInventoryPage <= 1 ? 0.4 : 1,
                                                background: 'var(--cs-surface-2)',
                                                color: 'var(--cs-text-primary)',
                                            }}
                                            disabled={safeInventoryPage <= 1}
                                            onClick={() => setInventoryPage(Math.max(1, safeInventoryPage - 1))}
                                        >
                                            <ChevronLeft size={14} /> Previous
                                        </button>
                                        <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                                            {Array.from({ length: inventoryTotalPages }, (_, i) => i + 1).map(pageNum => {
                                                const isCurrent = pageNum === safeInventoryPage;
                                                return (
                                                    <button
                                                        key={pageNum}
                                                        type="button"
                                                        onClick={() => setInventoryPage(pageNum)}
                                                        style={{
                                                            minWidth: '30px',
                                                            height: '30px',
                                                            padding: '0 6px',
                                                            fontSize: '12px',
                                                            fontWeight: isCurrent ? 700 : 500,
                                                            borderRadius: '6px',
                                                            border: isCurrent ? '1px solid var(--cs-primary)' : '1px solid var(--cs-border)',
                                                            background: isCurrent ? 'var(--cs-primary)' : 'var(--cs-surface-2)',
                                                            color: isCurrent ? '#ffffff' : 'var(--cs-text-primary)',
                                                            cursor: 'pointer',
                                                        }}
                                                    >
                                                        {pageNum}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                        <button
                                            type="button"
                                            className="btn-ghost"
                                            style={{
                                                padding: '5px 10px',
                                                fontSize: '12px',
                                                fontWeight: 600,
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                border: '1px solid var(--cs-border)',
                                                borderRadius: '8px',
                                                cursor: safeInventoryPage >= inventoryTotalPages ? 'not-allowed' : 'pointer',
                                                opacity: safeInventoryPage >= inventoryTotalPages ? 0.4 : 1,
                                                background: 'var(--cs-surface-2)',
                                                color: 'var(--cs-text-primary)',
                                            }}
                                            disabled={safeInventoryPage >= inventoryTotalPages}
                                            onClick={() => setInventoryPage(Math.min(inventoryTotalPages, safeInventoryPage + 1))}
                                        >
                                            Next <ChevronRight size={14} />
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                        </div>
                    </div>
                )}

                {/* TAB 5: STOCK HISTORY */}
                {activeTab === 'history' && (
                    <div className="space-y-4">
                        <div className="cs-card p-3.5 flex flex-wrap items-center gap-2.5">
                            <select className="cs-input" style={{ width: '200px', height: '36px', fontSize: '12.5px' }} value={historyItemFilter} onChange={e => { setHistoryItemFilter(e.target.value); setHistoryPage(1); }}>
                                <option value="all">All Items</option>
                                {items.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                            </select>
                            <select className="cs-input" style={{ width: '165px', height: '36px', fontSize: '12.5px' }} value={historyTypeFilter} onChange={e => { setHistoryTypeFilter(e.target.value); setHistoryPage(1); }}>
                                <option value="all">All Types</option>
                                <option value="Stock In">Stock In</option>
                                <option value="Issued">Issued</option>
                                <option value="Returned">Returned</option>
                                <option value="Adjustment">Adjustment</option>
                                <option value="Damaged">Damaged</option>
                            </select>
                        </div>
                        <div className="cs-card overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="cs-table w-full">
                                    <thead>
                                        <tr>
                                            <th>Date</th>
                                            <th>Item</th>
                                            <th>Branch</th>
                                            <th>Size</th>
                                            <th>Type</th>
                                            <th>Qty</th>
                                            <th>Balance</th>
                                            <th>Reference</th>
                                            <th>By</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredTransactions.length === 0 ? (
                                            <tr><td colSpan={9} className="p-8 text-center text-xs text-slate-400">No stock transactions match the selected filters.</td></tr>
                                        ) : pagedTransactions.map(tx => (
                                            <tr key={tx.id}>
                                                <td className="text-xs text-slate-500">{formatDate(tx.date)}</td>
                                                <td className="text-xs font-semibold">{tx.itemName ?? itemsById[tx.itemId]?.name ?? tx.itemId}</td>
                                                <td className="text-xs text-slate-600">{tx.branchName || branches.find(b => b.branchId === tx.branchId)?.name || tx.branchId}</td>
                                                <td className="text-xs">{tx.size === 'default' ? '—' : tx.size}</td>
                                                <td><span className="badge badge-secondary text-[11px]">{tx.type}</span></td>
                                                <td className={`text-xs font-bold ${tx.qty >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                                    {tx.qty > 0 ? `+${tx.qty}` : tx.qty}
                                                </td>
                                                <td className="text-xs font-semibold">{tx.balanceAfter ?? '—'}</td>
                                                <td className="text-xs font-mono text-slate-500">{tx.reference}</td>
                                                <td className="text-xs text-slate-600">{tx.by}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            {filteredTransactions.length > HISTORY_PAGE_SIZE && (
                                <div className="border-t border-slate-100 px-4 py-3">
                                    <Pagination currentPage={safeHistoryPage} totalItems={filteredTransactions.length} pageSize={HISTORY_PAGE_SIZE} onPageChange={setHistoryPage} recordLabel="records" />
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Issue Kit Modal */}
            {issueTargetStudent !== undefined && (
                <IssueWelcomeKitModal
                    student={issueTargetStudent}
                    studentsList={studentOptions}
                    onClose={() => setIssueTargetStudent(undefined)}
                    onIssued={() => loadAll()}
                />
            )}

            {/* Distribution Detail Modal */}
            {viewingDist && (
                <Modal title={`Welcome Kit — ${viewingDist.studentName}`} onClose={() => setViewingDist(null)} maxWidth="580px">
                    <div className="space-y-3 text-xs">
                        <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 border border-slate-200">
                            <div>
                                <div className="font-bold text-slate-900">{viewingDist.templateName}</div>
                                <div className="text-slate-500">{viewingDist.id} • {formatDate(viewingDist.createdAt)}</div>
                            </div>
                            <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusBadge(viewingDist.status)}`}>
                                {viewingDist.status}
                            </span>
                        </div>
                        <div className="space-y-1.5">
                            {viewingDist.items.map(line => (
                                <div key={`${line.itemId}-${line.size}`} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                                    <div>
                                        <span className="font-semibold text-slate-800">{itemsById[line.itemId]?.name ?? line.itemId}</span>
                                        {line.size !== 'default' && <span className="ml-1.5 text-slate-500">({line.size})</span>}
                                    </div>
                                    <span className={line.qtyIssued >= line.qtyRequired ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                                        {line.qtyIssued >= line.qtyRequired ? 'Issued' : line.status}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                </Modal>
            )}

            {/* Add Item Modal */}
            {showAddItem && (
                <Modal title="Add Inventory Item" onClose={() => setShowAddItem(false)} maxWidth="480px">
                    <form onSubmit={handleAddItemSubmit} className="space-y-3.5">
                        <div>
                            <label className="cs-label">Item Name *</label>
                            <input
                                className="cs-input"
                                placeholder={(ITEM_EXAMPLES[category] ?? ITEM_EXAMPLES.tuition).item}
                                required
                                value={newItemForm.name}
                                onChange={e => setNewItemForm(f => ({ ...f, name: e.target.value }))}
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="cs-label">Branch</label>
                                <select
                                    className="cs-input"
                                    value={newItemForm.branchId}
                                    onChange={e => setNewItemForm(f => ({ ...f, branchId: e.target.value, courseId: '' }))}
                                >
                                    <option value="">All Branches</option>
                                    {branches.map(b => (
                                        <option key={b.branchId} value={b.branchId}>{b.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="cs-label">Applicable {L.course}</label>
                                <select
                                    className="cs-input"
                                    value={newItemForm.courseId}
                                    onChange={e => setNewItemForm(f => ({ ...f, courseId: e.target.value }))}
                                >
                                    <option value="">All {L.courses}</option>
                                    {(courses ?? [])
                                        .filter(c => courseMatchesBranch(c, newItemForm.branchId))
                                        .map(c => (
                                            <option key={c.courseId} value={c.courseId}>{c.title}</option>
                                        ))}
                                </select>
                            </div>
                        </div>
                        <div className="grid grid-cols-3 gap-3">
                            <div>
                                <label className="cs-label">Type</label>
                                <select className="cs-input" value={newItemForm.type} onChange={e => setNewItemForm(f => ({ ...f, type: e.target.value as KitItemType }))}>
                                    <option value="Uniform">Uniform</option>
                                    <option value="Equipment">Equipment</option>
                                    <option value="Stationery">Stationery</option>
                                    <option value="Merchandise">Merchandise</option>
                                    <option value="ID & Docs">ID &amp; Docs</option>
                                </select>
                            </div>
                            <div>
                                <label className="cs-label">Opening Qty</label>
                                <input type="number" min="0" className="cs-input" value={newItemForm.openingQty} onChange={e => setNewItemForm(f => ({ ...f, openingQty: e.target.value }))} />
                            </div>
                            <div>
                                <label className="cs-label">Reorder Level</label>
                                <input type="number" min="0" className="cs-input" value={newItemForm.reorderLevel} onChange={e => setNewItemForm(f => ({ ...f, reorderLevel: e.target.value }))} />
                            </div>
                        </div>
                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                            <input type="checkbox" checked={newItemForm.hasSizes} onChange={e => setNewItemForm(f => ({ ...f, hasSizes: e.target.checked }))} />
                            Item has multiple sizes (e.g. S, M, L, XL)
                        </label>
                        {newItemForm.hasSizes && (
                            <div>
                                <label className="cs-label">Sizes (comma-separated)</label>
                                <input className="cs-input" placeholder="XS, S, M, L, XL" value={newItemForm.sizesText} onChange={e => setNewItemForm(f => ({ ...f, sizesText: e.target.value }))} />
                            </div>
                        )}
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" className="btn-secondary" onClick={() => setShowAddItem(false)}>Cancel</button>
                            <button type="submit" className="btn-primary">Save Item</button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* Stock In Modal */}
            {stockInItem && (
                <Modal title={`Stock In — ${stockInItem.name}`} onClose={() => setStockInItem(null)} maxWidth="520px">
                    <form onSubmit={handleStockInSubmit} className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="cs-label">Branch</label>
                                <select className="cs-input" value={stockInBranchId} onChange={e => setStockInBranchId(e.target.value)}>
                                    {(branches.length > 0 ? branches : [{ branchId: 'branch-1', name: 'Main Campus' }]).map(b => (
                                        <option key={b.branchId} value={b.branchId}>{b.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="cs-label">Date</label>
                                <input type="date" className="cs-input" value={stockInDate} onChange={e => setStockInDate(e.target.value)} />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="cs-label">Supplier</label>
                                <input className="cs-input" placeholder={(ITEM_EXAMPLES[category] ?? ITEM_EXAMPLES.tuition).supplier} value={stockInSupplier} onChange={e => setStockInSupplier(e.target.value)} />
                            </div>
                            <div>
                                <label className="cs-label">Bill No</label>
                                <input className="cs-input" placeholder="e.g. INV-8821" value={stockInBillNo} onChange={e => setStockInBillNo(e.target.value)} />
                            </div>
                        </div>
                        <div>
                            <label className="cs-label">Quantities to Add</label>
                            <div className="grid grid-cols-3 gap-2">
                                {Object.entries(stockInQtys).map(([sz, q]) => {
                                    const currentQty = welcomeKitService.getStockSync(stockInItem, stockInBranchId, sz);
                                    return (
                                        <div key={sz} className={`rounded-lg border p-2 ${currentQty <= 0 ? 'border-rose-200 bg-rose-50/50' : 'border-slate-200 bg-white'}`}>
                                            <div className="flex items-center justify-between gap-1 mb-1">
                                                <span className="text-[11px] font-bold text-slate-700">{sz === 'default' ? 'Quantity' : `Size ${sz}`}</span>
                                                <span className={`text-[10px] font-bold ${currentQty <= 0 ? 'text-rose-600' : currentQty <= stockInItem.reorderLevel ? 'text-amber-600' : 'text-slate-400'}`}>
                                                    {currentQty <= 0 ? 'Out (0)' : `Now: ${currentQty}`}
                                                </span>
                                            </div>
                                            <input
                                                type="number"
                                                min="0"
                                                placeholder="0"
                                                className="cs-input"
                                                style={{ height: '30px', fontSize: '12px', padding: '0 8px', background: '#fff' }}
                                                value={q}
                                                onChange={e => setStockInQtys(prev => ({ ...prev, [sz]: e.target.value }))}
                                            />
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" className="btn-secondary" onClick={() => setStockInItem(null)}>Cancel</button>
                            <button
                                type="submit"
                                className="btn-primary"
                                disabled={!Object.values(stockInQtys).some(v => Number(v) > 0)}
                            >
                                Add Stock
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* Adjust Stock Modal */}
            {adjustItem && (
                <Modal title={`Adjust Stock — ${adjustItem.name}`} onClose={() => setAdjustItem(null)} maxWidth="460px">
                    <form onSubmit={handleAdjustSubmit} className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="cs-label">Branch</label>
                                <select className="cs-input" value={adjustBranchId} onChange={e => setAdjustBranchId(e.target.value)}>
                                    {(branches.length > 0 ? branches : [{ branchId: 'branch-1', name: 'Main Campus' }]).map(b => (
                                        <option key={b.branchId} value={b.branchId}>{b.name}</option>
                                    ))}
                                </select>
                            </div>
                            {adjustItem.hasSizes && (
                                <div>
                                    <label className="cs-label">Size</label>
                                    <select className="cs-input" value={adjustSize} onChange={e => setAdjustSize(e.target.value)}>
                                        {adjustItem.sizes.map(sz => <option key={sz} value={sz}>{sz}</option>)}
                                    </select>
                                </div>
                            )}
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="cs-label">Type</label>
                                <select className="cs-input" value={adjustType} onChange={e => setAdjustType(e.target.value as 'Adjustment' | 'Damaged' | 'Returned')}>
                                    <option value="Adjustment">Adjustment</option>
                                    <option value="Damaged">Damaged</option>
                                    <option value="Returned">Returned</option>
                                </select>
                            </div>
                            <div>
                                <label className="cs-label">Qty Change (+/-)</label>
                                <input type="number" className="cs-input" value={adjustDelta} onChange={e => setAdjustDelta(e.target.value)} />
                            </div>
                        </div>
                        <div>
                            <label className="cs-label">Note</label>
                            <input className="cs-input" value={adjustNote} onChange={e => setAdjustNote(e.target.value)} />
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" className="btn-secondary" onClick={() => setAdjustItem(null)}>Cancel</button>
                            <button type="submit" className="btn-primary">Save Adjustment</button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* Delete Inventory Item Modal */}
            {deleteConfirmItem && (
                <Modal title="Delete Inventory Item" onClose={() => setDeleteConfirmItem(null)} maxWidth="420px">
                    <div className="space-y-4">
                        <p className="text-xs text-slate-600">
                            Are you sure you want to remove <strong>{deleteConfirmItem.name}</strong> ({deleteConfirmItem.sku}) from inventory?
                        </p>
                        <div className="flex justify-end gap-2 pt-1">
                            <button type="button" className="btn-secondary" onClick={() => setDeleteConfirmItem(null)}>
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="btn-primary"
                                style={{ background: '#dc2626', borderColor: '#dc2626' }}
                                onClick={handleDeleteItem}
                            >
                                Delete Item
                            </button>
                        </div>
                    </div>
                </Modal>
            )}

            {/* Create / Edit Template Modal */}
            {editingTemplate && (
                <Modal title={editingTemplate.id ? 'Edit Kit Template' : 'Create Kit Template'} onClose={() => { setEditingTemplate(null); setTemplateItemSearch(''); setTemplateDropdownOpen(false); }} maxWidth="700px">
                    <form onSubmit={handleSaveTemplate} className="space-y-4">
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-3">
                            <div className="sm:col-span-6">
                                <label className="cs-label">Template Name *</label>
                                <input
                                    className="cs-input"
                                    style={{ height: '38px', padding: '0 12px', fontSize: '13px', background: '#fff' }}
                                    placeholder={`e.g. ${L.student} Starter Kit`}
                                    required
                                    value={editingTemplate.name ?? ''}
                                    onChange={e => setEditingTemplate(t => ({ ...t, name: e.target.value }))}
                                />
                            </div>
                            <div className="sm:col-span-6">
                                <label className="cs-label">Branch</label>
                                <select
                                    className="cs-input"
                                    style={{ height: '38px', padding: '0 10px', fontSize: '13px', lineHeight: 'normal', background: '#fff' }}
                                    value={editingTemplate.branchId ?? ''}
                                    onChange={e => setEditingTemplate(t => ({ ...t, branchId: e.target.value || undefined, programIds: [] }))}
                                >
                                    <option value="">All Branches</option>
                                    {branches.map(b => (
                                        <option key={b.branchId} value={b.branchId}>{b.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="sm:col-span-6">
                                <label className="cs-label">Applicable {L.course}</label>
                                <select
                                    className="cs-input"
                                    style={{ height: '38px', padding: '0 10px', fontSize: '13px', lineHeight: 'normal', background: '#fff' }}
                                    value={editingTemplate.programIds?.[0] ?? ''}
                                    onChange={e => setEditingTemplate(t => ({ ...t, programIds: e.target.value ? [e.target.value] : [] }))}
                                >
                                    <option value="">All {L.courses}</option>
                                    {(courses ?? [])
                                        .filter(c => courseMatchesBranch(c, editingTemplate.branchId ?? ''))
                                        .map(c => (
                                            <option key={c.courseId} value={c.courseId}>{c.title}</option>
                                        ))}
                                </select>
                            </div>
                            <div className="sm:col-span-4">
                                <label className="cs-label">Fee Mode</label>
                                <select
                                    className="cs-input"
                                    style={{ height: '38px', padding: '0 10px', fontSize: '13px', lineHeight: 'normal', background: '#fff' }}
                                    value={editingTemplate.kitFeeMode ?? 'Included in fee'}
                                    onChange={e => setEditingTemplate(t => ({ ...t, kitFeeMode: e.target.value as KitTemplate['kitFeeMode'] }))}
                                >
                                    <option value="Included in fee">Included in fee</option>
                                    <option value="Charged separately">Charged separately</option>
                                </select>
                            </div>
                            <div className="sm:col-span-2">
                                <label className="cs-label">Fee ({currency})</label>
                                <input
                                    type="number"
                                    min="0"
                                    disabled={(editingTemplate.kitFeeMode ?? 'Included in fee') === 'Included in fee'}
                                    className="cs-input"
                                    style={{ height: '38px', padding: '0 10px', fontSize: '13px', background: (editingTemplate.kitFeeMode ?? 'Included in fee') === 'Included in fee' ? '#f1f5f9' : '#fff' }}
                                    value={editingTemplate.kitFee ?? 0}
                                    onChange={e => setEditingTemplate(t => ({ ...t, kitFee: Number(e.target.value) || 0 }))}
                                />
                            </div>
                        </div>

                        {/* Add Items to Kit — Compact Searchable Popover Dropdown */}
                        <div className="relative">
                            <div className="flex items-center justify-between mb-1">
                                <label className="cs-label" style={{ marginBottom: 0 }}>Add Items to Kit</label>
                                {templateDropdownOpen && (
                                    <button
                                        type="button"
                                        onClick={() => setTemplateDropdownOpen(false)}
                                        className="text-[11px] font-semibold text-indigo-600 hover:underline"
                                    >
                                        Done
                                    </button>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={() => setTemplateDropdownOpen(o => !o)}
                                className={`cs-input w-full flex items-center justify-between text-left transition ${templateDropdownOpen ? 'border-indigo-400 ring-2 ring-indigo-100' : ''}`}
                                style={{ height: '38px', padding: '0 12px', fontSize: '13px', background: '#fff', cursor: 'pointer' }}
                            >
                                <span className="text-slate-600">Select items to add to this kit…</span>
                                <ChevronDown size={15} className={`text-slate-400 transition-transform ${templateDropdownOpen ? 'rotate-180 text-indigo-600' : ''}`} />
                            </button>

                            {templateDropdownOpen && (
                                <div className="mt-1.5 rounded-xl border border-indigo-200 bg-white shadow-md overflow-hidden">
                                    <div className="px-2.5 py-2 border-b border-slate-100 bg-slate-50/80 flex items-center gap-2">
                                        <Search size={13} className="text-slate-400 shrink-0" />
                                        <input
                                            type="text"
                                            autoFocus
                                            className="w-full bg-transparent text-xs text-slate-800 outline-none placeholder:text-slate-400"
                                            placeholder="Filter items by name or type..."
                                            value={templateItemSearch}
                                            onChange={e => setTemplateItemSearch(e.target.value)}
                                        />
                                    </div>
                                    <div className="p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                                        {items
                                            .filter(it => {
                                                const q = templateItemSearch.trim().toLowerCase();
                                                return !q || it.name.toLowerCase().includes(q) || it.type.toLowerCase().includes(q);
                                            })
                                            .map(it => {
                                                const added = (editingTemplate.items ?? []).some(r => r.itemId === it.id);
                                                return (
                                                    <button
                                                        key={it.id}
                                                        type="button"
                                                        disabled={added}
                                                        onClick={() => {
                                                            if (added) return;
                                                            setEditingTemplate(t => ({
                                                                ...t,
                                                                items: [{ itemId: it.id, qty: 1, required: true }, ...(t?.items ?? [])],
                                                            }));
                                                        }}
                                                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                                                            added
                                                                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700 cursor-default'
                                                                : 'border-slate-200/80 bg-white hover:border-indigo-300 hover:bg-indigo-50/60 text-slate-800 cursor-pointer'
                                                        }`}
                                                    >
                                                        <span className="flex items-center gap-1.5 font-semibold truncate">
                                                            {added && <CheckCircle2 size={12} className="text-emerald-600 shrink-0" />}
                                                            <span className="truncate">{it.name}</span>
                                                        </span>
                                                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold shrink-0 ${added ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                                                            {added ? 'Added' : it.type}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Included Items List */}
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label className="cs-label" style={{ marginBottom: 0 }}>
                                    Included Items ({(editingTemplate.items ?? []).length})
                                </label>
                            </div>
                            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5 max-h-44 overflow-y-auto">
                                {(editingTemplate.items ?? []).length === 0 ? (
                                    <div className="text-center py-5 text-xs text-slate-400">
                                        Click any item above to include it in this welcome kit.
                                    </div>
                                ) : (editingTemplate.items ?? []).map((ti: KitTemplateItem, idx: number) => {
                                    const itemObj = itemsById[ti.itemId];
                                    return (
                                        <div key={`${ti.itemId}-${idx}`} className="flex items-center justify-between gap-3 bg-white rounded-lg border border-slate-200/80 px-3 py-2">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <Package size={14} className="text-indigo-500 shrink-0" />
                                                <span className="text-xs font-bold text-slate-800 truncate">{itemObj?.name ?? ti.itemId}</span>
                                                {itemObj?.type && (
                                                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 shrink-0">
                                                        {itemObj.type}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-2.5 shrink-0">
                                                <div className="flex items-center gap-1">
                                                    <span className="text-[11px] text-slate-400">Qty</span>
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        className="cs-input"
                                                        style={{ width: '54px', height: '28px', padding: '0 6px', fontSize: '12px', textAlign: 'center' }}
                                                        value={ti.qty}
                                                        onChange={e => setEditingTemplate(t => ({
                                                            ...t,
                                                            items: (t?.items ?? []).map((row, i) => i === idx ? { ...row, qty: Number(e.target.value) || 1 } : row),
                                                        }))}
                                                    />
                                                </div>
                                                <button
                                                    type="button"
                                                    className="btn-ghost text-xs text-rose-600"
                                                    style={{ padding: '3px 8px' }}
                                                    onClick={() => setEditingTemplate(t => ({
                                                        ...t,
                                                        items: (t?.items ?? []).filter((_, i) => i !== idx),
                                                    }))}
                                                >
                                                    Remove
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={!!editingTemplate.isDefault}
                                    onChange={e => setEditingTemplate(t => ({ ...t, isDefault: e.target.checked }))}
                                    style={{ accentColor: '#4F46E5' }}
                                />
                                Set as default for {category}
                            </label>
                            <div className="flex items-center gap-2">
                                <button type="button" className="btn-secondary" onClick={() => { setEditingTemplate(null); setTemplateItemSearch(''); setTemplateDropdownOpen(false); }}>Cancel</button>
                                <button type="submit" className="btn-primary">Save Template</button>
                            </div>
                        </div>
                    </form>
                </Modal>
            )}
        </>
    );
}
