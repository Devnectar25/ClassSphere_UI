'use client';

import { useMemo, useState } from 'react';
import {
    CreditCard, Search, Plus, Layers, RefreshCw, ShieldAlert,
    ShieldOff, ShieldCheck, Eye, Download, History, CheckCircle2,
    AlertTriangle, FileText,
} from 'lucide-react';
import Topbar from '@/components/Topbar';
import Modal from '@/components/Modal';
import StudentIdCard, {
    CARD_STATUS_META,
    downloadBulkIdCardsPdf,
    type StudentIdCardData,
    type IdCardStatus,
} from '@/components/StudentIdCard';
import { api, useApi } from '@/lib/api';
import { can, useSession } from '@/lib/session';
import { useWorkspace } from '@/lib/workspace';

interface StudentOption {
    studentId: string;
    firstName: string;
    lastName: string;
    enrollmentNumber: string;
    status: string;
    batches?: string | null;
}

export default function IdCardsPage() {
    const session = useSession();
    const { workspace } = useWorkspace();
    const canWrite = can(session, 'students.write');

    const [search, setSearch] = useState('');
    const [branchFilter, setBranchFilter] = useState('all');
    const [courseFilter, setCourseFilter] = useState('all');
    const [batchFilter, setBatchFilter] = useState('all');
    const [sessionFilter, setSessionFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('all');

    const [selectedCard, setSelectedCard] = useState<StudentIdCardData | null>(null);
    const [historyCards, setHistoryCards] = useState<StudentIdCardData[]>([]);
    const [loadingHistory, setLoadingHistory] = useState(false);

    const [showGenerateModal, setShowGenerateModal] = useState(false);
    const [genStudentId, setGenStudentId] = useState('');
    const [genSession, setGenSession] = useState('');
    const [genBusy, setGenBusy] = useState(false);

    const [showBulkModal, setShowBulkModal] = useState(false);
    const [bulkBranch, setBulkBranch] = useState('all');
    const [bulkCourse, setBulkCourse] = useState('all');
    const [bulkBatch, setBulkBatch] = useState('all');
    const [bulkSession, setBulkSession] = useState('');
    const [bulkBusy, setBulkBusy] = useState(false);
    const [bulkResult, setBulkResult] = useState<{
        generatedCount: number;
        skippedCount: number;
        skippedStudents: Array<{ studentId: string; fullName: string; enrollmentNumber: string; reason: string }>;
        cards: StudentIdCardData[];
    } | null>(null);

    const [replaceTarget, setReplaceTarget] = useState<StudentIdCardData | null>(null);
    const [replaceReason, setReplaceReason] = useState('Lost or damaged card');
    const [statusTarget, setStatusTarget] = useState<{ card: StudentIdCardData; nextStatus: 'active' | 'suspended' | 'revoked' } | null>(null);
    const [statusReason, setStatusReason] = useState('');

    const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);

    const queryParams = new URLSearchParams();
    if (search.trim()) queryParams.set('q', search.trim());
    if (branchFilter !== 'all') queryParams.set('branchId', branchFilter);
    if (courseFilter !== 'all') queryParams.set('courseId', courseFilter);
    if (batchFilter !== 'all') queryParams.set('batchId', batchFilter);
    if (sessionFilter !== 'all') queryParams.set('academicSession', sessionFilter);
    if (statusFilter !== 'all') queryParams.set('status', statusFilter);

    const { data, loading, error, reload } = useApi<{ cards: StudentIdCardData[] }>(`/id-cards?${queryParams.toString()}`);
    const { data: branchesApi } = useApi<Array<{ branchId: string; name: string }>>('/branches');
    const { data: courses } = useApi<Array<{ courseId: string; title: string; branchId?: string | null }>>('/courses');
    const { data: batches } = useApi<Array<{ batchId: string; name: string; courseId: string; branchId?: string | null }>>('/batches?branchId=all');
    const { data: studentsData } = useApi<{ students: StudentOption[] }>(showGenerateModal ? '/students?limit=200' : null);

    const cards = useMemo(() => data?.cards ?? [], [data]);
    const branches = branchesApi && branchesApi.length > 0 ? branchesApi : (workspace?.branches ?? []);

    const sessions = useMemo(() => {
        const set = new Set<string>();
        cards.forEach(c => { if (c.academicSession) set.add(c.academicSession); });
        return Array.from(set).sort().reverse();
    }, [cards]);

    const stats = useMemo(() => {
        const counts = { total: cards.length, active: 0, pending: 0, inactive: 0 };
        cards.forEach(c => {
            if (c.effectiveStatus === 'active') counts.active++;
            else if (c.effectiveStatus === 'pending') counts.pending++;
            else counts.inactive++;
        });
        return counts;
    }, [cards]);

    const openPreview = async (card: StudentIdCardData) => {
        setSelectedCard(card);
        setLoadingHistory(true);
        try {
            const res = await api<{ cards: StudentIdCardData[] }>(`/id-cards?studentId=${card.studentId}&history=true`);
            setHistoryCards(res.cards ?? []);
        } catch {
            setHistoryCards([]);
        } finally {
            setLoadingHistory(false);
        }
    };

    const handleRegenerate = async (card: StudentIdCardData) => {
        setBusyId(card.cardId);
        setBanner(null);
        try {
            const res = await api<{ card: StudentIdCardData }>('/id-cards', {
                method: 'POST',
                body: JSON.stringify({ action: 'regenerate', studentId: card.studentId }),
            });
            setBanner({ type: 'success', text: `Synced ID card ${res.card.cardNumber} for ${card.student.fullName}.` });
            reload();
            if (selectedCard?.cardId === card.cardId) setSelectedCard(res.card);
        } catch (err) {
            setBanner({ type: 'error', text: (err as Error).message });
        } finally {
            setBusyId(null);
        }
    };

    const handleGenerateSingle = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!genStudentId) return;
        setGenBusy(true);
        setBanner(null);
        try {
            const res = await api<{ card: StudentIdCardData }>('/id-cards', {
                method: 'POST',
                body: JSON.stringify({
                    action: 'generate',
                    studentId: genStudentId,
                    academicSession: genSession.trim() || undefined,
                }),
            });
            setShowGenerateModal(false);
            setGenStudentId('');
            setBanner({ type: 'success', text: `ID card ${res.card.cardNumber} (${res.card.effectiveStatus}) ready for ${res.card.student.fullName}.` });
            reload();
            openPreview(res.card);
        } catch (err) {
            setBanner({ type: 'error', text: (err as Error).message });
        } finally {
            setGenBusy(false);
        }
    };

    const handleReplace = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!replaceTarget) return;
        setGenBusy(true);
        setBanner(null);
        try {
            const res = await api<{ card: StudentIdCardData }>('/id-cards', {
                method: 'POST',
                body: JSON.stringify({
                    action: 'replace',
                    studentId: replaceTarget.studentId,
                    reason: replaceReason.trim() || 'Lost or damaged card',
                }),
            });
            setReplaceTarget(null);
            setBanner({ type: 'success', text: `Issued replacement card ${res.card.cardNumber} (previous QR token invalidated).` });
            reload();
            openPreview(res.card);
        } catch (err) {
            setBanner({ type: 'error', text: (err as Error).message });
        } finally {
            setGenBusy(false);
        }
    };

    const handleStatusChange = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!statusTarget) return;
        setGenBusy(true);
        setBanner(null);
        try {
            const res = await api<{ card: StudentIdCardData }>('/id-cards', {
                method: 'PATCH',
                body: JSON.stringify({
                    cardId: statusTarget.card.cardId,
                    status: statusTarget.nextStatus,
                    reason: statusReason.trim() || undefined,
                }),
            });
            setStatusTarget(null);
            setStatusReason('');
            setBanner({ type: 'success', text: `Card ${res.card.cardNumber} updated to ${res.card.effectiveStatus}.` });
            reload();
            if (selectedCard?.cardId === res.card.cardId) setSelectedCard(res.card);
        } catch (err) {
            setBanner({ type: 'error', text: (err as Error).message });
        } finally {
            setGenBusy(false);
        }
    };

    const handleBulkGenerate = async (e: React.FormEvent) => {
        e.preventDefault();
        setBulkBusy(true);
        setBulkResult(null);
        try {
            const res = await api<NonNullable<typeof bulkResult>>('/id-cards', {
                method: 'POST',
                body: JSON.stringify({
                    action: 'bulk',
                    branchId: bulkBranch,
                    courseId: bulkCourse,
                    batchId: bulkBatch,
                    academicSession: bulkSession.trim() || undefined,
                }),
            });
            setBulkResult(res);
            reload();
        } catch (err) {
            setBanner({ type: 'error', text: (err as Error).message });
        } finally {
            setBulkBusy(false);
        }
    };

    return (
        <>
            <Topbar
                title="Student ID Cards"
                subtitle="Issue, verify, export, and manage digital CR80 student identity cards"
                action={canWrite ? {
                    label: '+ Generate Card',
                    onClick: () => setShowGenerateModal(true),
                    hint: 'Generate or update an individual student ID card',
                } : undefined}
            />

            <div className="page-body space-y-5">
                {banner && (
                    <div className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
                        banner.type === 'success'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-red-200 bg-red-50 text-red-800'
                    }`}>
                        <span>{banner.text}</span>
                        <button type="button" onClick={() => setBanner(null)} className="text-xs font-bold opacity-70 hover:opacity-100">Dismiss</button>
                    </div>
                )}

                {/* Stats Row */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="cs-card p-4">
                        <div className="text-xs font-semibold text-slate-500 uppercase">Total Cards</div>
                        <div className="mt-1 text-2xl font-extrabold text-slate-900">{stats.total}</div>
                    </div>
                    <div className="cs-card p-4">
                        <div className="text-xs font-semibold text-emerald-600 uppercase">Active</div>
                        <div className="mt-1 text-2xl font-extrabold text-emerald-700">{stats.active}</div>
                    </div>
                    <div className="cs-card p-4">
                        <div className="text-xs font-semibold text-amber-600 uppercase">Pending Details</div>
                        <div className="mt-1 text-2xl font-extrabold text-amber-700">{stats.pending}</div>
                    </div>
                    <div className="cs-card p-4">
                        <div className="text-xs font-semibold text-slate-500 uppercase">Suspended / Expired / Revoked</div>
                        <div className="mt-1 text-2xl font-extrabold text-slate-700">{stats.inactive}</div>
                    </div>
                </div>

                {/* Filters & Bulk Toolbar */}
                <div className="cs-card p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="relative flex-1 min-w-[240px]">
                            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                className="cs-input pl-9"
                                placeholder="Search by student name, Student ID, Admission No., or Card No…"
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                            />
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {cards.filter(c => c.effectiveStatus === 'active').length > 0 && (
                                <button
                                    type="button"
                                    className="btn-secondary text-xs"
                                    onClick={() => downloadBulkIdCardsPdf(cards.filter(c => c.effectiveStatus === 'active'), 'active-student-id-cards.pdf')}
                                >
                                    <Download size={14} /> Export Active PDF ({cards.filter(c => c.effectiveStatus === 'active').length})
                                </button>
                            )}
                            {canWrite && (
                                <button
                                    type="button"
                                    className="btn-primary text-xs"
                                    onClick={() => { setBulkResult(null); setShowBulkModal(true); }}
                                >
                                    <Layers size={14} /> Bulk Generate
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
                        <select className="cs-input text-xs" value={branchFilter} onChange={e => setBranchFilter(e.target.value)}>
                            <option value="all">All Branches</option>
                            {branches.map(b => <option key={b.branchId} value={b.branchId}>{b.name}</option>)}
                        </select>
                        <select className="cs-input text-xs" value={courseFilter} onChange={e => setCourseFilter(e.target.value)}>
                            <option value="all">All Courses</option>
                            {(courses ?? []).map(c => <option key={c.courseId} value={c.courseId}>{c.title}</option>)}
                        </select>
                        <select className="cs-input text-xs" value={batchFilter} onChange={e => setBatchFilter(e.target.value)}>
                            <option value="all">All Batches</option>
                            {(batches ?? [])
                                .filter(b => courseFilter === 'all' || b.courseId === courseFilter)
                                .map(b => <option key={b.batchId} value={b.batchId}>{b.name}</option>)}
                        </select>
                        <select className="cs-input text-xs" value={sessionFilter} onChange={e => setSessionFilter(e.target.value)}>
                            <option value="all">All Sessions</option>
                            {sessions.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <select className="cs-input text-xs" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                            <option value="all">All Statuses</option>
                            <option value="active">Active</option>
                            <option value="pending">Pending</option>
                            <option value="suspended">Suspended</option>
                            <option value="expired">Expired</option>
                            <option value="revoked">Revoked</option>
                        </select>
                    </div>
                </div>

                {/* Cards Table */}
                <div className="cs-card overflow-hidden">
                    {loading ? (
                        <div className="p-8 text-center text-sm text-slate-500">Loading student ID cards…</div>
                    ) : error ? (
                        <div className="p-8 text-center text-sm text-red-600">{error}</div>
                    ) : cards.length === 0 ? (
                        <div className="p-10 text-center space-y-2">
                            <CreditCard className="w-9 h-9 text-slate-300 mx-auto" />
                            <div className="text-sm font-semibold text-slate-700">No student ID cards found</div>
                            <div className="text-xs text-slate-500">
                                ID cards are generated automatically when a student enrollment is approved, or you can use Generate / Bulk Generate above.
                            </div>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                                    <tr>
                                        <th className="px-4 py-3">Student</th>
                                        <th className="px-4 py-3">Card Ref / ID</th>
                                        <th className="px-4 py-3">Branch / Course / Batch</th>
                                        <th className="px-4 py-3">Validity</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {cards.map(card => {
                                        const meta = CARD_STATUS_META[card.effectiveStatus as IdCardStatus] ?? CARD_STATUS_META.pending;
                                        return (
                                            <tr key={card.cardId} className="hover:bg-slate-50/70">
                                                <td className="px-4 py-3">
                                                    <div className="flex items-center gap-3">
                                                        <div className="h-9 w-9 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                                                            {card.student.photoUrl ? (
                                                                // eslint-disable-next-line @next/next/no-img-element
                                                                <img src={card.student.photoUrl} alt={card.student.fullName} className="h-full w-full object-cover" />
                                                            ) : (
                                                                <span className="text-[11px] font-bold text-slate-400">
                                                                    {card.student.firstName?.[0]}{card.student.lastName?.[0]}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div>
                                                            <div className="font-bold text-slate-900">{card.student.fullName}</div>
                                                            <div className="text-xs text-slate-500">
                                                                ID: {card.student.enrollmentNumber} · Adm: {card.student.admissionNumber}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="font-mono text-xs font-bold text-slate-800">{card.cardNumber}</div>
                                                    <div className="text-[11px] text-slate-500">v{card.version} · {card.academicSession}</div>
                                                </td>
                                                <td className="px-4 py-3 text-xs">
                                                    <div className="font-semibold text-slate-800">{card.student.courseName || 'Unassigned'}</div>
                                                    <div className="text-slate-500">
                                                        {card.student.batchName || 'No batch'} · {card.student.branchName || 'Main Campus'}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-xs text-slate-600">
                                                    <div>Issued: {card.issueDate}</div>
                                                    <div>Expires: {card.expiryDate}</div>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span
                                                        className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
                                                        style={{ backgroundColor: meta.bg, color: meta.color, borderColor: meta.border }}
                                                    >
                                                        {meta.label}
                                                    </span>
                                                    {card.effectiveStatus === 'pending' && card.missingFields.length > 0 && (
                                                        <div className="mt-1 text-[11px] text-amber-700">
                                                            Missing: {card.missingFields.join(', ')}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => openPreview(card)}
                                                            className="btn-secondary px-2.5 py-1.5 text-xs"
                                                            title="Preview Front & Back / History"
                                                        >
                                                            <Eye size={13} /> Preview
                                                        </button>
                                                        {canWrite && (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    disabled={busyId === card.cardId}
                                                                    onClick={() => handleRegenerate(card)}
                                                                    className="btn-ghost px-2 py-1.5 text-xs"
                                                                    title="Regenerate / Sync Student Details"
                                                                >
                                                                    <RefreshCw size={13} />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setReplaceTarget(card)}
                                                                    className="btn-ghost px-2 py-1.5 text-xs text-indigo-600"
                                                                    title="Replace Lost/Damaged Card"
                                                                >
                                                                    Replace
                                                                </button>
                                                                {card.effectiveStatus === 'active' && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setStatusTarget({ card, nextStatus: 'suspended' })}
                                                                        className="btn-ghost px-2 py-1.5 text-xs text-amber-700"
                                                                        title="Suspend Card"
                                                                    >
                                                                        <ShieldAlert size={13} />
                                                                    </button>
                                                                )}
                                                                {card.effectiveStatus === 'suspended' && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setStatusTarget({ card, nextStatus: 'active' })}
                                                                        className="btn-ghost px-2 py-1.5 text-xs text-emerald-700"
                                                                        title="Reactivate Card"
                                                                    >
                                                                        <ShieldCheck size={13} />
                                                                    </button>
                                                                )}
                                                                {card.effectiveStatus !== 'revoked' && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setStatusTarget({ card, nextStatus: 'revoked' })}
                                                                        className="btn-ghost px-2 py-1.5 text-xs text-red-600"
                                                                        title="Revoke Card Permanently"
                                                                    >
                                                                        <ShieldOff size={13} />
                                                                    </button>
                                                                )}
                                                            </>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            {/* Preview & History Modal */}
            {selectedCard && (
                <Modal
                    title={`Student ID Card — ${selectedCard.student.fullName}`}
                    onClose={() => setSelectedCard(null)}
                    maxWidth="620px"
                >
                    <div className="space-y-5">
                        <div className="flex justify-center">
                            <StudentIdCard card={selectedCard} />
                        </div>

                        <div className="border-t border-slate-200 pt-4">
                            <div className="flex items-center gap-2 text-xs font-bold uppercase text-slate-500 mb-2">
                                <History size={14} /> Card Version History
                            </div>
                            {loadingHistory ? (
                                <div className="text-xs text-slate-500">Loading history…</div>
                            ) : (
                                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                                    {historyCards.map(h => (
                                        <div key={h.cardId} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                                            <div>
                                                <span className="font-mono font-bold text-slate-800">{h.cardNumber}</span>
                                                <span className="ml-2 text-slate-500">v{h.version} · Issued {h.issueDate}</span>
                                                {h.statusReason && <span className="ml-2 text-slate-500">({h.statusReason})</span>}
                                            </div>
                                            <span className="font-bold uppercase text-[11px]" style={{ color: CARD_STATUS_META[h.effectiveStatus]?.color }}>
                                                {h.effectiveStatus}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </Modal>
            )}

            {/* Generate Single Card Modal */}
            {showGenerateModal && (
                <Modal title="Generate Student ID Card" onClose={() => setShowGenerateModal(false)} maxWidth="480px">
                    <form onSubmit={handleGenerateSingle} className="space-y-4">
                        <div>
                            <label className="cs-label">Select Student</label>
                            <select
                                className="cs-input"
                                required
                                value={genStudentId}
                                onChange={e => setGenStudentId(e.target.value)}
                            >
                                <option value="">— Choose a student —</option>
                                {(studentsData?.students ?? []).map(s => (
                                    <option key={s.studentId} value={s.studentId}>
                                        {s.firstName} {s.lastName} ({s.enrollmentNumber}) {s.batches ? `— ${s.batches}` : ''}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="cs-label">Academic Session (Optional)</label>
                            <input
                                className="cs-input"
                                placeholder="e.g. 2026-27 (auto-detected if blank)"
                                value={genSession}
                                onChange={e => setGenSession(e.target.value)}
                            />
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" className="btn-secondary" onClick={() => setShowGenerateModal(false)}>Cancel</button>
                            <button type="submit" className="btn-primary" disabled={genBusy}>
                                <Plus size={14} /> {genBusy ? 'Generating…' : 'Generate ID Card'}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* Bulk Generate Modal */}
            {showBulkModal && (
                <Modal title="Bulk Generate Student ID Cards" onClose={() => setShowBulkModal(false)} maxWidth="560px">
                    <form onSubmit={handleBulkGenerate} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="cs-label">Branch</label>
                                <select className="cs-input" value={bulkBranch} onChange={e => setBulkBranch(e.target.value)}>
                                    <option value="all">All Branches</option>
                                    {branches.map(b => <option key={b.branchId} value={b.branchId}>{b.name}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="cs-label">Course</label>
                                <select className="cs-input" value={bulkCourse} onChange={e => setBulkCourse(e.target.value)}>
                                    <option value="all">All Courses</option>
                                    {(courses ?? []).map(c => <option key={c.courseId} value={c.courseId}>{c.title}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="cs-label">Batch</label>
                                <select className="cs-input" value={bulkBatch} onChange={e => setBulkBatch(e.target.value)}>
                                    <option value="all">All Batches</option>
                                    {(batches ?? [])
                                        .filter(b => bulkCourse === 'all' || b.courseId === bulkCourse)
                                        .map(b => <option key={b.batchId} value={b.batchId}>{b.name}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="cs-label">Academic Session (Optional)</label>
                                <input className="cs-input" placeholder="e.g. 2026-27" value={bulkSession} onChange={e => setBulkSession(e.target.value)} />
                            </div>
                        </div>

                        {bulkResult && (
                            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2 text-sm font-bold text-emerald-700">
                                        <CheckCircle2 size={16} /> Generated {bulkResult.generatedCount} card(s)
                                    </div>
                                    {bulkResult.cards.length > 0 && (
                                        <button
                                            type="button"
                                            className="btn-primary text-xs"
                                            onClick={() => downloadBulkIdCardsPdf(bulkResult.cards, 'bulk-generated-id-cards.pdf')}
                                        >
                                            <FileText size={13} /> Download Bulk PDF
                                        </button>
                                    )}
                                </div>
                                {bulkResult.skippedStudents.length > 0 && (
                                    <div className="space-y-1.5">
                                        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700">
                                            <AlertTriangle size={14} /> Skipped ({bulkResult.skippedCount}):
                                        </div>
                                        <div className="max-h-36 overflow-y-auto space-y-1">
                                            {bulkResult.skippedStudents.map(s => (
                                                <div key={s.studentId} className="text-xs bg-white border border-amber-100 rounded px-2.5 py-1.5 flex justify-between">
                                                    <span className="font-semibold text-slate-800">{s.fullName} ({s.enrollmentNumber})</span>
                                                    <span className="text-amber-700">{s.reason}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" className="btn-secondary" onClick={() => setShowBulkModal(false)}>Close</button>
                            <button type="submit" className="btn-primary" disabled={bulkBusy}>
                                <Layers size={14} /> {bulkBusy ? 'Generating…' : 'Generate Eligible Cards'}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* Replace Card Modal */}
            {replaceTarget && (
                <Modal title={`Replace Lost / Damaged Card — ${replaceTarget.student.fullName}`} onClose={() => setReplaceTarget(null)} maxWidth="460px">
                    <form onSubmit={handleReplace} className="space-y-4">
                        <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
                            Replacing <strong>{replaceTarget.cardNumber}</strong> will mark the old card as <strong>Replaced</strong> and immediately invalidate its QR verification token.
                        </div>
                        <div>
                            <label className="cs-label">Reason for Replacement</label>
                            <input
                                className="cs-input"
                                required
                                value={replaceReason}
                                onChange={e => setReplaceReason(e.target.value)}
                            />
                        </div>
                        <div className="flex justify-end gap-2">
                            <button type="button" className="btn-secondary" onClick={() => setReplaceTarget(null)}>Cancel</button>
                            <button type="submit" className="btn-primary" disabled={genBusy}>
                                {genBusy ? 'Issuing…' : 'Issue Replacement Card'}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* Suspend / Reactivate / Revoke Modal */}
            {statusTarget && (
                <Modal
                    title={`${statusTarget.nextStatus === 'active' ? 'Reactivate' : statusTarget.nextStatus === 'suspended' ? 'Suspend' : 'Revoke'} ID Card`}
                    onClose={() => setStatusTarget(null)}
                    maxWidth="460px"
                >
                    <form onSubmit={handleStatusChange} className="space-y-4">
                        <p className="text-sm text-slate-600">
                            Update card <strong>{statusTarget.card.cardNumber}</strong> ({statusTarget.card.student.fullName}) to{' '}
                            <strong className="uppercase">{statusTarget.nextStatus}</strong>?
                        </p>
                        <div>
                            <label className="cs-label">Reason / Note (Optional)</label>
                            <input
                                className="cs-input"
                                placeholder="Enter reason…"
                                value={statusReason}
                                onChange={e => setStatusReason(e.target.value)}
                            />
                        </div>
                        <div className="flex justify-end gap-2">
                            <button type="button" className="btn-secondary" onClick={() => setStatusTarget(null)}>Cancel</button>
                            <button type="submit" className="btn-primary" disabled={genBusy}>
                                {genBusy ? 'Updating…' : 'Confirm'}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}
        </>
    );
}
