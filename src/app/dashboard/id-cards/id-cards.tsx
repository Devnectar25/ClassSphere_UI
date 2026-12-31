'use client';

import { useEffect, useMemo, useState } from 'react';
import {
    CreditCard, Search, Layers, RefreshCw, ShieldAlert,
    ShieldOff, ShieldCheck, Eye, Download, History, CheckCircle2,
    AlertTriangle, FileText, ChevronLeft, ChevronRight,
} from 'lucide-react';
import Topbar from '@/components/Topbar';
import Modal from '@/components/Modal';
import SelectMenu from '@/components/SelectMenu';
import StudentIdCard, {
    CARD_STATUS_META,
    downloadBulkIdCardsPdf,
    downloadIdCardPdf,
    downloadIdCardPng,
    printIdCard,
    type StudentIdCardData,
    type IdCardStatus,
} from '@/components/StudentIdCard';
import { api, useApi } from '@/lib/api';
import { can, useSession } from '@/lib/session';
import { useWorkspace } from '@/lib/workspace';
import { useLabels } from '@/academy-categories/labels';
import FieldError from '@/components/FieldError';

interface StudentOption {
    studentId: string;
    firstName: string;
    lastName: string;
    enrollmentNumber: string;
    status: string;
    batches?: string | null;
}

/** Mirrors parseAcademicSession in the API: "2026-27", "2026-2027" or "2026", up to 40 characters. Blank is allowed (auto-detected). */
function sessionError(value: string): string | undefined {
    const s = value.trim();
    if (!s) return undefined;
    const bad = 'Use a session like 2026-27, 2026-2027 or 2026.';
    if (s.length > 40) return 'Academic session must be 40 characters or fewer.';
    const m = /^(\d{4})(?:-(\d{2}|\d{4}))?$/.exec(s);
    if (!m) return bad;
    const start = Number(m[1]);
    if (start < 2000 || start > 2100) return bad;
    if (m[2]) {
        let end = Number(m[2]);
        if (m[2].length === 2) {
            end += start - (start % 100);
            if (end <= start) end += 100;
        }
        if (end <= start || end - start > 5) return bad;
    }
    return undefined;
}
const REASON_MAX = 250;

export default function IdCardsPage() {
    const L = useLabels();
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
    const [genBranch, setGenBranch] = useState('all');
    const [genCourse, setGenCourse] = useState('all');
    const [genBatch, setGenBatch] = useState('all');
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
    const [currentPage, setCurrentPage] = useState(1);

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
    const genStudentParams = new URLSearchParams({ limit: '200' });
    if (genBranch !== 'all') genStudentParams.set('branchId', genBranch);
    if (genCourse !== 'all') genStudentParams.set('courseId', genCourse);
    if (genBatch !== 'all') genStudentParams.set('batchId', genBatch);
    const { data: studentsData, loading: studentsLoading } = useApi<{ students: StudentOption[] }>(
        showGenerateModal ? `/students?${genStudentParams.toString()}` : null
    );

    const cards = useMemo(() => data?.cards ?? [], [data]);
    const PAGE_SIZE = 7;
    const totalPages = Math.max(1, Math.ceil(cards.length / PAGE_SIZE));
    const safePage = Math.min(currentPage, totalPages);
    const pagedCards = useMemo(() => {
        const start = (safePage - 1) * PAGE_SIZE;
        return cards.slice(start, start + PAGE_SIZE);
    }, [cards, safePage]);

    useEffect(() => {
        setCurrentPage(1);
    }, [search, branchFilter, courseFilter, batchFilter, sessionFilter, statusFilter]);

    useEffect(() => {
        if (currentPage > totalPages) setCurrentPage(totalPages);
    }, [currentPage, totalPages]);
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
        if (!genStudentId || sessionError(genSession)) return;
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
        if (!replaceTarget || !replaceReason.trim()) return;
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
        if (sessionError(bulkSession)) return;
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
                title={L.idCardsPageTitle}
                subtitle={L.idCardsPageSubtitle}
                action={canWrite ? {
                    label: 'Generate Card',
                    onClick: () => {
                        setGenBranch('all');
                        setGenCourse('all');
                        setGenBatch('all');
                        setGenStudentId('');
                        setGenSession('');
                        setShowGenerateModal(true);
                    },
                    hint: `Generate or update an individual ${L.studentLower} ID card`,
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
                                placeholder={`Search by ${L.studentLower} name, ${L.student} ID, Admission No., or Card No…`}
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
                            <option value="all">All {L.courses}</option>
                            {(courses ?? []).map(c => <option key={c.courseId} value={c.courseId}>{c.title}</option>)}
                        </select>
                        <select className="cs-input text-xs" value={batchFilter} onChange={e => setBatchFilter(e.target.value)}>
                            <option value="all">All {L.batches}</option>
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
                        <div className="p-8 text-center text-sm text-slate-500">Loading {L.studentLower} ID cards…</div>
                    ) : error ? (
                        <div className="p-8 text-center text-sm text-red-600">{error}</div>
                    ) : cards.length === 0 ? (
                        <div className="p-10 text-center space-y-2">
                            <CreditCard className="w-9 h-9 text-slate-300 mx-auto" />
                            <div className="text-sm font-semibold text-slate-700">No {L.studentLower} ID cards found</div>
                            <div className="text-xs text-slate-500">
                                ID cards are generated automatically when a {L.studentLower} enrollment is approved, or you can use Generate / Bulk Generate above.
                            </div>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                                    <tr>
                                        <th className="px-4 py-3">{L.student}</th>
                                        <th className="px-4 py-3">Card Ref / ID</th>
                                        <th className="px-4 py-3">Branch / {L.course} / {L.batch}</th>
                                        <th className="px-4 py-3">Validity</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {pagedCards.map(card => {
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
                                                        {card.student.batchName || `No ${L.batchLower}`} · {card.student.branchName || 'Main Campus'}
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
                            {cards.length > 0 && (
                                <div className="px-4 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                                    <span>
                                        Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, cards.length)} of {cards.length} cards
                                    </span>
                                    {totalPages > 1 && (
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                disabled={safePage <= 1}
                                                onClick={() => setCurrentPage(Math.max(1, safePage - 1))}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                            >
                                                <ChevronLeft size={13} /> Previous
                                            </button>
                                            {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                                                <button
                                                    key={p}
                                                    type="button"
                                                    onClick={() => setCurrentPage(p)}
                                                    className={`min-w-[28px] h-7 px-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${p === safePage ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}
                                                >
                                                    {p}
                                                </button>
                                            ))}
                                            <button
                                                type="button"
                                                disabled={safePage >= totalPages}
                                                onClick={() => setCurrentPage(Math.min(totalPages, safePage + 1))}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                            >
                                                Next <ChevronRight size={13} />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Preview & History Modal */}
            {selectedCard && (
                <Modal
                    title={`${L.student} ID Card — ${selectedCard.student.fullName}`}
                    onClose={() => setSelectedCard(null)}
                    maxWidth="840px"
                >
                    <div className="grid grid-cols-1 md:grid-cols-[310px_1fr] gap-5 items-stretch">
                        {/* Left: ID Card Stage */}
                        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 flex items-center justify-center">
                            <StudentIdCard card={selectedCard} showActions={false} compact />
                        </div>

                        {/* Right: Card Details, Actions & Version History */}
                        <div className="flex flex-col justify-between gap-4">
                            <div className="space-y-4">
                                {/* Card Metadata Summary */}
                                <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Card Details</span>
                                        <span
                                            className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase"
                                            style={{
                                                backgroundColor: CARD_STATUS_META[selectedCard.effectiveStatus]?.bg,
                                                color: CARD_STATUS_META[selectedCard.effectiveStatus]?.color,
                                            }}
                                        >
                                            {CARD_STATUS_META[selectedCard.effectiveStatus]?.label ?? selectedCard.effectiveStatus}
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2 text-xs">
                                        <div className="rounded-lg bg-slate-50 px-2.5 py-2">
                                            <div className="text-[10px] font-semibold uppercase text-slate-400">Card Number</div>
                                            <div className="font-mono font-bold text-slate-800 mt-0.5 truncate">{selectedCard.cardNumber}</div>
                                        </div>
                                        <div className="rounded-lg bg-slate-50 px-2.5 py-2">
                                            <div className="text-[10px] font-semibold uppercase text-slate-400">{L.student} ID</div>
                                            <div className="font-bold text-slate-800 mt-0.5">{selectedCard.student.enrollmentNumber}</div>
                                        </div>
                                        <div className="rounded-lg bg-slate-50 px-2.5 py-2">
                                            <div className="text-[10px] font-semibold uppercase text-slate-400">Issued</div>
                                            <div className="font-semibold text-slate-700 mt-0.5">{selectedCard.issueDate}</div>
                                        </div>
                                        <div className="rounded-lg bg-slate-50 px-2.5 py-2">
                                            <div className="text-[10px] font-semibold uppercase text-slate-400">Valid Until</div>
                                            <div className="font-semibold text-slate-700 mt-0.5">{selectedCard.expiryDate}</div>
                                        </div>
                                    </div>
                                </div>

                                {/* Export & Print Actions */}
                                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">Export &amp; Print</div>
                                    <div className="grid grid-cols-3 gap-2">
                                        <button
                                            type="button"
                                            onClick={() => downloadIdCardPng(selectedCard, 'both')}
                                            className="btn-secondary text-xs justify-center py-2"
                                        >
                                            <Download size={14} /> PNG
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => downloadIdCardPdf(selectedCard)}
                                            className="btn-secondary text-xs justify-center py-2"
                                        >
                                            <FileText size={14} /> PDF
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => printIdCard(selectedCard)}
                                            className="btn-primary text-xs justify-center py-2"
                                        >
                                            Print
                                        </button>
                                    </div>
                                </div>

                                {/* Version History */}
                                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                                    <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                                        <History size={13} /> Card Version History
                                    </div>
                                    {loadingHistory ? (
                                        <div className="text-xs text-slate-500">Loading history…</div>
                                    ) : (
                                        <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                                            {historyCards.map(h => (
                                                <div key={h.cardId} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                                                    <div className="min-w-0">
                                                        <div className="font-mono font-bold text-slate-800 truncate">{h.cardNumber}</div>
                                                        <div className="text-[11px] text-slate-500">
                                                            v{h.version} · Issued {h.issueDate}{h.statusReason ? ` · ${h.statusReason}` : ''}
                                                        </div>
                                                    </div>
                                                    <span className="font-bold uppercase text-[10.5px] shrink-0" style={{ color: CARD_STATUS_META[h.effectiveStatus]?.color }}>
                                                        {h.effectiveStatus}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </Modal>
            )}

            {/* Generate Single Card Modal */}
            {showGenerateModal && (
                <Modal title={`Generate ${L.student} ID Card`} onClose={() => setShowGenerateModal(false)} maxWidth="560px">
                    <form onSubmit={handleGenerateSingle} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="cs-label">Branch</label>
                                <SelectMenu
                                    label="Branch"
                                    placeholder="All Branches"
                                    value={genBranch === 'all' ? '' : genBranch}
                                    options={branches.map(b => ({ value: b.branchId, label: b.name }))}
                                    onChange={v => {
                                        setGenBranch(v || 'all');
                                        setGenCourse('all');
                                        setGenBatch('all');
                                        setGenStudentId('');
                                    }}
                                />
                            </div>
                            <div>
                                <label className="cs-label">{L.course}</label>
                                <SelectMenu
                                    label={L.course}
                                    placeholder={`All ${L.courses}`}
                                    value={genCourse === 'all' ? '' : genCourse}
                                    options={(courses ?? [])
                                        .filter(c => genBranch === 'all' || !c.branchId || c.branchId === genBranch)
                                        .map(c => ({ value: c.courseId, label: c.title }))}
                                    onChange={v => {
                                        setGenCourse(v || 'all');
                                        setGenBatch('all');
                                        setGenStudentId('');
                                    }}
                                />
                            </div>
                            <div>
                                <label className="cs-label">{L.batch}</label>
                                <SelectMenu
                                    label={L.batch}
                                    placeholder={`All ${L.batches}`}
                                    value={genBatch === 'all' ? '' : genBatch}
                                    options={(batches ?? [])
                                        .filter(b => (genBranch === 'all' || !b.branchId || b.branchId === genBranch) && (genCourse === 'all' || b.courseId === genCourse))
                                        .map(b => ({ value: b.batchId, label: b.name }))}
                                    onChange={v => {
                                        setGenBatch(v || 'all');
                                        setGenStudentId('');
                                    }}
                                />
                            </div>
                            <div>
                                <label className="cs-label">Academic Session (Optional)</label>
                                <input
                                    className="cs-input"
                                    placeholder="e.g. 2026-27 (auto-detected if blank)"
                                    maxLength={40}
                                    value={genSession}
                                    onChange={e => setGenSession(e.target.value)}
                                    aria-invalid={Boolean(sessionError(genSession))}
                                />
                                <FieldError message={sessionError(genSession)} />
                            </div>
                        </div>
                        <div>
                            <div className="flex items-center justify-between">
                                <label className="cs-label">Select {L.student}</label>
                                {!studentsLoading && (
                                    <span className="text-xs text-slate-500">
                                        {(studentsData?.students ?? []).length} {(studentsData?.students ?? []).length === 1 ? L.studentLower : L.studentsLower}
                                    </span>
                                )}
                            </div>
                            <SelectMenu
                                label={`Select ${L.student}`}
                                placeholder={studentsLoading ? `Loading ${L.studentsLower}…` : `— Choose a ${L.studentLower} —`}
                                required
                                value={genStudentId}
                                options={(studentsData?.students ?? []).map(s => ({
                                    value: s.studentId,
                                    label: `${s.firstName} ${s.lastName} (${s.enrollmentNumber})${s.batches ? ` — ${s.batches}` : ''}`,
                                }))}
                                onChange={v => setGenStudentId(v)}
                            />
                            {!studentsLoading && (studentsData?.students ?? []).length === 0 && (
                                <p className="mt-1.5 text-xs text-amber-700">
                                    No {L.studentsLower} found for this {genBatch !== 'all' ? L.batchLower : genCourse !== 'all' ? L.courseLower : 'branch'}.
                                </p>
                            )}
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" className="btn-secondary" onClick={() => setShowGenerateModal(false)}>Cancel</button>
                            <button type="submit" className="btn-primary" disabled={genBusy || !genStudentId || Boolean(sessionError(genSession))}>
                                {genBusy ? 'Generating…' : 'Generate ID Card'}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* Bulk Generate Modal */}
            {showBulkModal && (
                <Modal title={`Bulk Generate ${L.student} ID Cards`} onClose={() => setShowBulkModal(false)} maxWidth="560px">
                    <form onSubmit={handleBulkGenerate} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="cs-label">Branch</label>
                                <SelectMenu
                                    label="Branch"
                                    placeholder="All Branches"
                                    value={bulkBranch === 'all' ? '' : bulkBranch}
                                    options={branches.map(b => ({ value: b.branchId, label: b.name }))}
                                    onChange={v => setBulkBranch(v || 'all')}
                                />
                            </div>
                            <div>
                                <label className="cs-label">{L.course}</label>
                                <SelectMenu
                                    label={L.course}
                                    placeholder={`All ${L.courses}`}
                                    value={bulkCourse === 'all' ? '' : bulkCourse}
                                    options={(courses ?? []).map(c => ({ value: c.courseId, label: c.title }))}
                                    onChange={v => { setBulkCourse(v || 'all'); setBulkBatch('all'); }}
                                />
                            </div>
                            <div>
                                <label className="cs-label">{L.batch}</label>
                                <SelectMenu
                                    label={L.batch}
                                    placeholder={`All ${L.batches}`}
                                    placement="top"
                                    value={bulkBatch === 'all' ? '' : bulkBatch}
                                    options={(batches ?? [])
                                        .filter(b => bulkCourse === 'all' || b.courseId === bulkCourse)
                                        .map(b => ({ value: b.batchId, label: b.name }))}
                                    onChange={v => setBulkBatch(v || 'all')}
                                />
                            </div>
                            <div>
                                <label className="cs-label">Academic Session (Optional)</label>
                                <input className="cs-input" placeholder="e.g. 2026-27" maxLength={40} value={bulkSession} onChange={e => setBulkSession(e.target.value)}
                                    aria-invalid={Boolean(sessionError(bulkSession))} />
                                <FieldError message={sessionError(bulkSession)} />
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
                                maxLength={REASON_MAX}
                                value={replaceReason}
                                onChange={e => setReplaceReason(e.target.value)}
                                aria-invalid={!replaceReason.trim()}
                            />
                            <FieldError message={replaceReason.trim() ? undefined : 'Enter a reason for the replacement.'} />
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
                                maxLength={REASON_MAX}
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
