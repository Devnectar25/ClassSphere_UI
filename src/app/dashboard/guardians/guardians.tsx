'use client';

import React, { useState, useMemo, useCallback, useEffect, Suspense } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import Topbar from '@/components/Topbar';
import Modal from '@/components/Modal';
import Pagination from '@/components/Pagination';
import { useLabels } from '@/academy-categories/labels';
import CountryPhoneInput, { COUNTRIES, type CountryOption, validatePhoneNumber } from '@/components/CountryPhoneInput';
import {
    Plus,
    Upload,
    Bell,
    Send,
    X,
    Copy,
    Check,
    KeyRound,
    Users,
    AlertCircle,
    Clock,
    GraduationCap,
    Search,
} from 'lucide-react';
import { api, useApi, initials } from '@/lib/api';
import { confirmDialog, errorDialog, successDialog } from '@/lib/dialogs';
import { can, useSession } from '@/lib/session';
import { useWorkspace } from '@/lib/workspace';

import {
    RawGuardian,
    UIGuardian,
    PortalStatus,
    GuardianCredentials,
} from './components/types';
import DataTable from './components/DataTable';
import EditGuardianModal from './components/EditGuardianModal';
import GuardianPhotoField from './components/GuardianPhotoField';
import { useAutoClose } from '@/lib/use-auto-close';
import { RELATIONSHIPS, emailProblem, fieldErrorStyle, mobileProblem, nameProblem, passwordProblem } from './components/guardianValidation';


const emptyParent = {
    firstName: '',
    lastName: '',
    relationship: 'Mother',
    phone: '',
    email: '',
    studentIds: [] as string[],
    createLogin: true,
    photo: null as string | null,
};

export default function GuardiansPage() {
    return (
        <Suspense fallback={<div style={{ padding: '32px', textAlign: 'center', color: '#6B7280' }}>Loading guardians…</div>}>
            <GuardiansContent />
        </Suspense>
    );
}

function GuardiansContent() {
    const L = useLabels();
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const session = useSession();
    const canManage = can(session, 'guardians.write');

    // Live API data
    const { data: rawGuardians, reload } = useApi<RawGuardian[]>('/guardians');
    const { data: batches } = useApi<Array<{ batchId: string; name: string; courseTitle?: string }>>('/batches');

    // Modals & local state
    const [adding, setAdding] = useState(false);
    const [importing, setImporting] = useState(false);
    const [importCsv, setImportCsv] = useState('');
    const [importBusy, setImportBusy] = useState(false);
    const [importError, setImportError] = useState<string | null>(null);
    const [editingGuardian, setEditingGuardian] = useState<RawGuardian | null>(null);
    const [resettingGuardian, setResettingGuardian] = useState<UIGuardian | null>(null);
    const [credentials, setCredentials] = useState<GuardianCredentials | null>(null);
    const [inviteResults, setInviteResults] = useState<GuardianCredentials[] | null>(null);
    const [actionBanner, setActionBanner] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);
    const [bulkBusy, setBulkBusy] = useState<'reminder' | 'invite' | null>(null);

    // Initial selected state (empty by default)
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [currentPage, setCurrentPage] = useState(1);
    const PAGE_SIZE = 10;

    // URL Query Params state synchronization
    const searchQuery = searchParams.get('q') || '';
    const payerParam = searchParams.get('payer') || 'all';
    const loginParam = searchParams.get('login') || 'all';
    const batchParam = searchParams.get('batch') || 'all';
    const statParam = searchParams.get('stat') || 'all';

    const updateQueryParams = useCallback(
        (updates: Record<string, string | null>) => {
            const current = new URLSearchParams(searchParams.toString());
            Object.entries(updates).forEach(([key, val]) => {
                if (val === null || val === '' || val === 'all') {
                    current.delete(key);
                } else {
                    current.set(key, val);
                }
            });
            const queryStr = current.toString();
            router.replace(`${pathname}${queryStr ? `?${queryStr}` : ''}`, { scroll: false });
        },
        [searchParams, router, pathname]
    );

    // Dynamic live guardians loaded from backend API
    const guardians: UIGuardian[] = useMemo(() => {
        if (!rawGuardians || rawGuardians.length === 0) {
            return [];
        }

        return rawGuardians.map((g) => {
            const fullName = `${g.firstName} ${g.lastName}`.trim();
            const portalStatus: PortalStatus = g.hasPortalAccess ? 'active' : 'none';

            const dueAmount = Number(g.dueAmount ?? 0);
            const overdueDays = Number(g.overdueDays ?? 0);

            return {
                ...g,
                fullName,
                portalStatus,
                dueAmount,
                overdueDays,
                formattedPhone: formatE164Phone(g.phone),
                batchIds: [],
            };
        });
    }, [rawGuardians]);

    // Stat card values computed dynamically from real-time live guardians
    const statCounts = useMemo(() => {
        const all = guardians.length;
        const overdue = guardians.filter(g => g.payerStatus?.toLowerCase() === 'overdue' || g.dueAmount > 0).length;
        const invited = guardians.filter(g => g.portalStatus === 'invited' || !g.hasPortalAccess).length;
        const multi_child = guardians.filter(g => g.students && g.students.length >= 2).length;
        return {
            all,
            overdue,
            invited,
            multi_child,
        };
    }, [guardians]);

    // Filter pipeline
    const filteredGuardians = useMemo(() => {
        return guardians.filter(g => {
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase().trim();
                const nameMatch = g.fullName.toLowerCase().includes(q);
                const phoneMatch = g.phone.toLowerCase().includes(q);
                const childMatch = g.students.some(s => s.name.toLowerCase().includes(q));
                if (!nameMatch && !phoneMatch && !childMatch) return false;
            }

            if (statParam === 'overdue' && !(g.payerStatus?.toLowerCase() === 'overdue' || g.dueAmount > 0)) return false;
            if (statParam === 'invited' && g.portalStatus !== 'invited') return false;
            if (statParam === 'multi_child' && g.students.length < 2) return false;

            if (payerParam === 'paid' && g.payerStatus?.toLowerCase() === 'overdue') return false;
            if (payerParam === 'overdue' && !(g.payerStatus?.toLowerCase() === 'overdue' || g.dueAmount > 0)) return false;

            if (loginParam !== 'all' && g.portalStatus !== loginParam) return false;

            return true;
        });
    }, [guardians, searchQuery, statParam, payerParam, loginParam]);

    useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery, statParam, payerParam, loginParam]);

    const totalPages = Math.max(1, Math.ceil(filteredGuardians.length / PAGE_SIZE));
    const safePage = Math.min(currentPage, totalPages);
    const paginatedGuardians = useMemo(() => {
        const start = (safePage - 1) * PAGE_SIZE;
        return filteredGuardians.slice(start, start + PAGE_SIZE);
    }, [filteredGuardians, safePage]);

    // Selection handlers
    const handleToggleSelectAll = () => {
        if (selectedIds.size === filteredGuardians.length) {
            setSelectedIds(new Set());
        } else {
            setSelectedIds(new Set(filteredGuardians.map(g => g.guardianId)));
        }
    };

    const handleToggleSelectRow = (id: string) => {
        const next = new Set(selectedIds);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        setSelectedIds(next);
    };

    // Bulk actions
    const handleBulkReminder = async () => {
        if (selectedIds.size === 0 || bulkBusy) return;
        const selectedGuardians = guardians.filter(g => selectedIds.has(g.guardianId));
        const targetStudentIds = Array.from(new Set(selectedGuardians.flatMap(g => g.students.map(s => s.studentId))));
        if (targetStudentIds.length === 0) {
            setActionBanner({ type: 'error', text: `No linked ${L.studentsLower} found for the selected parent(s).` });
            return;
        }
        setBulkBusy('reminder');
        try {
            await api('/notices', {
                method: 'POST',
                body: JSON.stringify({
                    title: 'Fee Payment Reminder',
                    content: 'This is a gentle reminder to review and pay any pending or upcoming fee installments from your parent portal.',
                    noticeType: 'notice',
                    priority: 'high',
                    targetAudience: 'individual',
                    targetStudentIds,
                    channels: ['in-app', 'email'],
                    status: 'published',
                }),
            });
            const count = selectedIds.size;
            setSelectedIds(new Set());
            setActionBanner({
                type: 'success',
                text: `Fee reminder sent to ${count} selected parent(s).`,
            });
        } catch (err) {
            setActionBanner({ type: 'error', text: (err as Error).message });
        } finally {
            setBulkBusy(null);
        }
    };

    const handleBulkInvite = async () => {
        if (selectedIds.size === 0 || bulkBusy) return;
        const ids = Array.from(selectedIds);
        setBulkBusy('invite');
        try {
            const results = await Promise.allSettled(
                ids.map(async guardianId => {
                    const res = await api<{ credentials: Omit<GuardianCredentials, 'name'> }>('/guardians/portal-access', {
                        method: 'POST',
                        body: JSON.stringify({ guardianId }),
                    });
                    const g = rawGuardians?.find(rg => rg.guardianId === guardianId);
                    return { ...res.credentials, name: g ? `${g.firstName} ${g.lastName}`.trim() : res.credentials.email };
                })
            );
            const succeeded = results.filter((r): r is PromiseFulfilledResult<GuardianCredentials> => r.status === 'fulfilled');
            const failedCount = results.length - succeeded.length;
            reload();
            setSelectedIds(new Set());
            if (succeeded.length === 1 && failedCount === 0) {
                setCredentials(succeeded[0].value);
                setActionBanner({
                    type: 'success',
                    text: `Portal invite ready for ${succeeded[0].value.name}.`,
                });
            } else if (succeeded.length > 0) {
                setInviteResults(succeeded.map(r => r.value));
                setActionBanner({
                    type: failedCount > 0 ? 'info' : 'success',
                    text: `Portal invites ready for ${succeeded.length} parent(s)${failedCount > 0 ? ` (${failedCount} failed)` : ''}.`,
                });
            } else {
                const firstErr = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
                setActionBanner({ type: 'error', text: (firstErr?.reason as Error)?.message || 'Failed to send portal invites.' });
            }
        } finally {
            setBulkBusy(null);
        }
    };

    // Row actions
    const handleRowClick = (guardianId: string) => {
        router.push(`/dashboard/guardians/${guardianId}`);
    };

    const handleIssueLogin = (g: UIGuardian) => {
        setResettingGuardian(g);
    };

    const handleResendInvite = async (g: UIGuardian) => {
        try {
            const res = await api<{ credentials: Omit<GuardianCredentials, 'name'> }>('/guardians/portal-access', {
                method: 'POST',
                body: JSON.stringify({ guardianId: g.guardianId }),
            });
            reload();
            setCredentials({ ...res.credentials, name: g.fullName });
            setActionBanner({
                type: 'success',
                text: `Portal invite ready for ${g.fullName}.`,
            });
        } catch (err) {
            setActionBanner({ type: 'error', text: (err as Error).message });
        }
    };

    const handleDisableLogin = async (g: UIGuardian) => {
        if (!(await confirmDialog('Disable portal login?', `${g.fullName} will no longer be able to sign in to the parent portal.`, 'Disable login', { icon: 'warning', cancelText: 'Keep it' }))) return;
        try {
            await api('/guardians/portal-access', { method: 'POST', body: JSON.stringify({ guardianId: g.guardianId, action: 'disable' }) });
            await successDialog('Portal login disabled', `${g.fullName} can no longer sign in to the parent portal. Use Send invite to switch it back on.`);
            reload();
        } catch (err) {
            await errorDialog((err as Error).message, 'Login not disabled');
        }
    };

    // No "Remove parent" action: the API cannot remove a parent yet, and offering it only ended in an error (QA O-17)

    const handleStatCardClick = (target: 'all' | 'overdue' | 'invited' | 'multi_child') => {
        const nextStat = statParam === target ? 'all' : target;
        updateQueryParams({ stat: nextStat });
    };

    const handleResetAllFilters = () => {
        updateQueryParams({
            q: null,
            payer: null,
            login: null,
            batch: null,
            stat: null,
        });
        setSelectedIds(new Set());
    };

    const stats = [
        { label: 'All Guardians', value: statCounts.all, color: '#4F46E5', icon: Users, id: 'all' as const },
        { label: 'Overdue Payers', value: statCounts.overdue, color: '#EF4444', icon: AlertCircle, id: 'overdue' as const },
        { label: 'Invite Pending', value: statCounts.invited, color: '#F59E0B', icon: Clock, id: 'invited' as const },
        { label: '2+ Children', value: statCounts.multi_child, color: '#10B981', icon: GraduationCap, id: 'multi_child' as const },
    ];

    return (
        <>
            <Topbar title={L.guardiansPageTitle} subtitle={L.guardiansPageSubtitle} />

            <div className="page-body" style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {/* Action Feedback Banner */}
                {actionBanner && (
                    <div
                        className="cs-card"
                        style={{
                            padding: '12px 18px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: actionBanner.type === 'error' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                            border: `1px solid ${actionBanner.type === 'error' ? 'rgba(239, 68, 68, 0.3)' : 'rgba(16, 185, 129, 0.3)'}`,
                            color: actionBanner.type === 'error' ? '#DC2626' : '#059669',
                            fontSize: '13px',
                            fontWeight: 500,
                        }}
                    >
                        <span>{actionBanner.text}</span>
                        <button
                            type="button"
                            onClick={() => setActionBanner(null)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}
                        >
                            <X size={16} />
                        </button>
                    </div>
                )}

                {/* 1. Four Stat Cards matching Students/Courses theme */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', width: '100%' }}>
                    {stats.map(s => {
                        const isActive = statParam === s.id;
                        return (
                            <div
                                key={s.label}
                                className="cs-card"
                                onClick={() => handleStatCardClick(s.id)}
                                style={{
                                    padding: '18px 20px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '14px',
                                    cursor: 'pointer',
                                    borderRadius: '16px',
                                    border: isActive ? `2px solid ${s.color}` : '1px solid var(--cs-border)',
                                    background: isActive ? `${s.color}0a` : 'var(--cs-surface)',
                                    boxShadow: isActive ? `0 4px 14px ${s.color}22` : '0 1px 3px rgba(0, 0, 0, 0.04)',
                                    transition: 'all 0.2s ease'
                                }}
                                onMouseEnter={e => {
                                    e.currentTarget.style.transform = 'translateY(-1px)';
                                    if (!isActive) e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.06)';
                                }}
                                onMouseLeave={e => {
                                    e.currentTarget.style.transform = 'none';
                                    if (!isActive) e.currentTarget.style.boxShadow = '0 1px 3px rgba(0, 0, 0, 0.04)';
                                }}
                            >
                                <div style={{
                                    width: 44,
                                    height: 44,
                                    borderRadius: '12px',
                                    background: `linear-gradient(135deg, ${s.color}22 0%, ${s.color}0a 100%)`,
                                    border: `1px solid ${s.color}35`,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0
                                }}>
                                    <s.icon size={20} color={s.color} />
                                </div>
                                <div>
                                    <div style={{
                                        fontSize: '24px',
                                        fontWeight: 800,
                                        color: 'var(--cs-text-primary)',
                                        fontFamily: "'Plus Jakarta Sans', sans-serif",
                                        lineHeight: 1.1,
                                        letterSpacing: '-0.02em'
                                    }}>
                                        {s.value}
                                    </div>
                                    <div style={{
                                        fontSize: '12px',
                                        fontWeight: 500,
                                        color: 'var(--cs-text-secondary)',
                                        marginTop: '3px'
                                    }}>
                                        {s.label}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* 2. Main Table Card with Toolbar, Selection Bar and DataTable */}
                <div className="cs-card" style={{
                    width: '100%',
                    overflow: 'visible',
                    borderRadius: '16px',
                    border: '1px solid var(--cs-border)',
                    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)'
                }}>
                    {/* Toolbar */}
                    <div style={{
                        padding: '16px 20px',
                        borderBottom: '1px solid var(--cs-border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '16px',
                        flexWrap: 'wrap'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', flex: '1', minWidth: 0 }}>
                            {/* Search */}
                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                background: 'var(--cs-surface-2)',
                                border: '1px solid var(--cs-border)',
                                borderRadius: '10px',
                                padding: '0 12px',
                                height: '38px',
                                boxSizing: 'border-box',
                                flex: '1 1 360px',
                                minWidth: '240px'
                            }}>
                                <Search size={14} color="var(--cs-text-muted)" style={{ flexShrink: 0 }} />
                                <input
                                    placeholder="Search parent, child or phone..."
                                    style={{
                                        background: 'none',
                                        border: 'none',
                                        outline: 'none',
                                        padding: 0,
                                        height: '100%',
                                        fontSize: '13px',
                                        width: '100%',
                                        color: 'var(--cs-text-primary)'
                                    }}
                                    value={searchQuery}
                                    onChange={e => updateQueryParams({ q: e.target.value || null })}
                                />
                                {searchQuery && (
                                    <button
                                        type="button"
                                        onClick={() => updateQueryParams({ q: null })}
                                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'var(--cs-text-muted)', display: 'flex' }}
                                    >
                                        <X size={14} />
                                    </button>
                                )}
                            </div>

                            {/* Payer Filter Select */}
                            <select
                                className="cs-input"
                                style={{
                                    height: '38px',
                                    fontSize: '12.5px',
                                    fontWeight: 600,
                                    padding: '0 12px',
                                    width: 'auto',
                                    borderRadius: '10px',
                                    background: 'var(--cs-surface-2)',
                                    border: '1px solid var(--cs-border)',
                                    color: 'var(--cs-text-primary)',
                                    cursor: 'pointer'
                                }}
                                value={payerParam}
                                onChange={e => updateQueryParams({ payer: e.target.value })}
                            >
                                <option value="all">Payer: All</option>
                                <option value="paid">Paid up</option>
                                <option value="overdue">Overdue</option>
                            </select>

                            {(searchQuery || payerParam !== 'all' || loginParam !== 'all' || batchParam !== 'all' || statParam !== 'all') && (
                                <button
                                    type="button"
                                    onClick={handleResetAllFilters}
                                    style={{
                                        background: 'none',
                                        border: 'none',
                                        fontSize: '12px',
                                        fontWeight: 600,
                                        color: 'var(--cs-primary)',
                                        cursor: 'pointer',
                                        textDecoration: 'underline'
                                    }}
                                >
                                    Reset filters
                                </button>
                            )}
                        </div>

                        {/* Action buttons on the right */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            {/* Import adds parents: only for roles that may add them (QA-A-19) */}
                            {canManage && <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => { setImportCsv(''); setImportError(null); setImporting(true); }}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    height: '38px',
                                    fontSize: '13px',
                                    fontWeight: 600,
                                    padding: '0 16px',
                                    borderRadius: '10px',
                                    cursor: 'pointer'
                                }}
                            >
                                <Upload size={14} /> Import
                            </button>}
                            {canManage && (
                                <button
                                    type="button"
                                    className="btn-primary"
                                    onClick={() => setAdding(true)}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        height: '38px',
                                        fontSize: '13px',
                                        fontWeight: 700,
                                        padding: '0 18px',
                                        borderRadius: '10px',
                                        cursor: 'pointer',
                                        boxShadow: '0 2px 8px rgba(108, 99, 255, 0.28)'
                                    }}
                                >
                                    <Plus size={15} /> Add parent
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Bulk Selection Bar */}
                    {selectedIds.size > 0 && (
                        <div style={{
                            padding: '10px 20px',
                            background: 'rgba(79, 70, 229, 0.08)',
                            borderBottom: '1px solid rgba(79, 70, 229, 0.2)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '12px'
                        }}>
                            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--cs-primary)' }}>
                                {selectedIds.size} parent{selectedIds.size > 1 ? 's' : ''} selected
                            </span>
                            <div style={{ display: 'flex', gap: '8px' }}>
                                <button
                                    type="button"
                                    className="btn-secondary"
                                    style={{ height: '28px', fontSize: '12px', padding: '0 10px', borderRadius: '6px' }}
                                    disabled={bulkBusy !== null}
                                    onClick={handleBulkReminder}
                                >
                                    <Bell size={12} /> {bulkBusy === 'reminder' ? 'Sending…' : 'Send fee reminder'}
                                </button>
                                <button
                                    type="button"
                                    className="btn-primary"
                                    style={{ height: '28px', fontSize: '12px', padding: '0 10px', borderRadius: '6px' }}
                                    disabled={bulkBusy !== null}
                                    onClick={handleBulkInvite}
                                >
                                    <Send size={12} /> {bulkBusy === 'invite' ? 'Sending…' : 'Send invite'}
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Table */}
                    <DataTable
                        guardians={paginatedGuardians}
                        selectedIds={selectedIds}
                        onToggleSelectAll={handleToggleSelectAll}
                        onToggleSelectRow={handleToggleSelectRow}
                        onRowClick={handleRowClick}
                        canManage={canManage}
                        isLoading={!rawGuardians}
                        onResendInvite={handleResendInvite}
                        onCreateLogin={handleIssueLogin}
                        onViewDetail={g => router.push(`/dashboard/guardians/${g.guardianId}`)}
                        onEdit={g => {
                            const raw = rawGuardians?.find(rg => rg.guardianId === g.guardianId);
                            if (raw) setEditingGuardian(raw);
                        }}
                        onResetPassword={handleIssueLogin}
                        onDisableLogin={handleDisableLogin}
                        totalCount={filteredGuardians.length}
                        startIndex={filteredGuardians.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}
                        endIndex={Math.min(safePage * PAGE_SIZE, filteredGuardians.length)}
                    />
                    <Pagination
                        currentPage={safePage}
                        totalItems={filteredGuardians.length}
                        pageSize={PAGE_SIZE}
                        onPageChange={setCurrentPage}
                        recordLabel="guardians"
                    />
                </div>
            </div>

            {/* Edit Parent Modal */}
            {editingGuardian && (
                <EditGuardianModal
                    guardian={editingGuardian}
                    onClose={() => setEditingGuardian(null)}
                    onSaved={() => {
                        setEditingGuardian(null);
                        reload();
                        setActionBanner({ type: 'success', text: 'Parent details updated successfully.' });
                    }}
                />
            )}

            {/* Preserved Add Parent Modal with Validation & Searchable Country Flags */}
            {adding && (
                <AddParent
                    onClose={() => setAdding(false)}
                    onCreated={creds => {
                        setAdding(false);
                        reload();
                        if (creds) setCredentials(creds);
                        setActionBanner({ type: 'success', text: 'New parent registered successfully.' });
                    }}
                />
            )}

            {/* Custom Styled Reset Password Confirmation Modal */}
            {resettingGuardian && (
                <ResetPasswordModal
                    guardian={resettingGuardian}
                    onClose={() => setResettingGuardian(null)}
                    onSuccess={creds => {
                        setResettingGuardian(null);
                        setCredentials(creds);
                        reload();
                        setActionBanner(creds.password
                            ? { type: 'success', text: creds.reset ? `Password reset for ${creds.name}.` : `Portal login created for ${creds.name}.` }
                            : { type: 'info', text: `${creds.name} keeps their existing password.` });
                    }}
                />
            )}

            {inviteResults && <InviteResultsDialog invites={inviteResults} onClose={() => setInviteResults(null)} />}

            {/* Preserved Credentials Dialog */}
            {credentials && (
                <CredentialsDialog
                    credentials={credentials}
                    onClose={() => setCredentials(null)}
                />
            )}

            {/* Import Parents CSV Modal */}
            {importing && (
                <Modal title="Import Parents (CSV)" onClose={() => setImporting(false)} maxWidth="560px">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <div style={{ fontSize: '12.5px', color: 'var(--cs-text-secondary)' }}>
                            Upload a CSV file or paste rows with columns: <code>firstName, lastName, relationship, phone, email, studentCode</code>
                        </div>
                        <input
                            type="file"
                            accept=".csv,text/csv"
                            onChange={async e => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                setImportCsv(await file.text());
                            }}
                        />
                        <textarea
                            className="cs-input"
                            rows={6}
                            placeholder={'firstName,lastName,relationship,phone,email,studentCode\nRohan,Desai,Father,+91 9820001122,rohan@example.com,STUD-50'}
                            value={importCsv}
                            onChange={e => setImportCsv(e.target.value)}
                            style={{ fontFamily: 'monospace', fontSize: '12px' }}
                        />
                        {importError && <div style={{ fontSize: '12.5px', color: 'var(--cs-danger)', whiteSpace: 'pre-line', maxHeight: '160px', overflowY: 'auto' }}>{importError}</div>}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                            <button type="button" className="btn-secondary" onClick={() => setImporting(false)} disabled={importBusy}>Cancel</button>
                            <button
                                type="button"
                                className="btn-primary"
                                disabled={importBusy || !importCsv.trim()}
                                onClick={async () => {
                                    setImportBusy(true);
                                    setImportError(null);
                                    let createdCount = 0;
                                    try {
                                        const lines = importCsv.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
                                        const startIdx = lines[0]?.toLowerCase().includes('firstname') ? 1 : 0;
                                        const studentRes = await api<{ students: Array<{ studentId: string; enrollmentNumber: string }> }>('/students?limit=200');
                                        const byCode = new Map(studentRes.students.map(s => [String(s.enrollmentNumber || '').toUpperCase(), s.studentId]));
                                        const knownEmails = new Set((rawGuardians ?? []).map(g => String(g.email || '').toLowerCase()));
                                        const seenEmails = new Set<string>();
                                        const rows: Array<{ firstName: string; lastName: string; relationship: string; phone: string; email: string; studentIds: string[] }> = [];
                                        const problems: string[] = [];
                                        if (lines.length <= startIdx) problems.push('Add at least one parent row.');
                                        // Every row is checked before anything is saved, so a bad file never leaves half an import
                                        for (let i = startIdx; i < lines.length; i++) {
                                            const [firstName = '', lastName = '', relationship = '', phone = '', email = '', studentCode = ''] = lines[i].split(',').map(c => c.trim());
                                            const sid = byCode.get(studentCode.toUpperCase());
                                            const relation = relationship ? [...RELATIONSHIPS, 'Parent'].find(r => r.toLowerCase() === relationship.toLowerCase()) : 'Parent';
                                            const lowerEmail = email.toLowerCase();
                                            const rowProblems = [
                                                nameProblem(firstName, 'First name'),
                                                nameProblem(lastName, 'Last name'),
                                                relation ? '' : `Relationship must be one of: ${RELATIONSHIPS.join(', ')}.`,
                                                phone ? mobileProblem(phone) : 'Phone is required.',
                                                emailProblem(email),
                                                !emailProblem(email) && knownEmails.has(lowerEmail) ? 'A parent with this email already exists. Link the student to them instead.' : '',
                                                !emailProblem(email) && seenEmails.has(lowerEmail) ? 'This email appears on an earlier row.' : '',
                                                !studentCode ? 'Student code is required.' : !sid ? `Unknown student code "${studentCode}".` : '',
                                            ].filter(Boolean);
                                            seenEmails.add(lowerEmail);
                                            if (rowProblems.length > 0) problems.push(`Row ${i + 1}: ${rowProblems.join(' ')}`);
                                            else rows.push({ firstName, lastName, relationship: relation as string, phone, email: lowerEmail, studentIds: [sid as string] });
                                        }
                                        if (problems.length > 0) {
                                            setImportError(`Nothing was imported. Fix these rows and try again:\n${problems.join('\n')}`);
                                            return;
                                        }
                                        for (const row of rows) {
                                            await api('/guardians', { method: 'POST', body: JSON.stringify({ ...row, createLogin: false }) });
                                            createdCount++;
                                        }
                                        setImporting(false);
                                        reload();
                                        setActionBanner({ type: 'success', text: `Imported ${createdCount} parent${createdCount === 1 ? '' : 's'} successfully.` });
                                    } catch (err) {
                                        // Rows already saved stay; say how far the import got
                                        setImportError(createdCount > 0
                                            ? `${createdCount} parent${createdCount === 1 ? ' was' : 's were'} imported, then the import stopped: ${(err as Error).message} Remove the imported rows before retrying.`
                                            : (err as Error).message);
                                        if (createdCount > 0) reload();
                                    } finally {
                                        setImportBusy(false);
                                    }
                                }}
                            >
                                {importBusy ? 'Importing…' : 'Import Parents'}
                            </button>
                        </div>
                    </div>
                </Modal>
            )}
        </>
    );
}

function AddParent({
    onClose,
    onCreated,
}: {
    onClose: () => void;
    onCreated: (credentials: GuardianCredentials | null) => void;
}) {
    const L = useLabels();
    const { data: students } = useApi<{
        students: Array<{ studentId: string; firstName: string; lastName: string; enrollmentNumber: string }>;
    }>('/students?limit=200');
    const [form, setForm] = useState(emptyParent);
    const [phoneCountry, setPhoneCountry] = useState<CountryOption>(
        COUNTRIES.find(c => c.code === 'IN') || COUNTRIES[0]
    );
    const [filter, setFilter] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

    const toggleStudent = (id: string) =>
        setForm(f => ({
            ...f,
            studentIds: f.studentIds.includes(id) ? f.studentIds.filter(x => x !== id) : [...f.studentIds, id],
        }));

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        const errors = Object.fromEntries(Object.entries({
            firstName: nameProblem(form.firstName, 'First name'),
            lastName: nameProblem(form.lastName, 'Last name'),
            email: emailProblem(form.email),
            phone: validatePhoneNumber(form.phone, phoneCountry, true),
            studentIds: form.studentIds.length === 0 ? `Select at least one ${L.studentLower}.` : '',
        }).filter(([, message]) => message));
        setFieldErrors(errors);
        if (Object.keys(errors).length > 0) return;

        const phoneDigits = form.phone.replace(/\D/g, '');
        const finalPhone = `${phoneCountry.dialCode} ${phoneDigits}`.trim();

        try {
            const res = await api<{ credentials?: { email: string; password: string | null; existingAccount?: boolean } }>('/guardians', {
                method: 'POST',
                body: JSON.stringify({
                    firstName: form.firstName.trim(),
                    lastName: form.lastName.trim(),
                    relationship: form.relationship,
                    phone: finalPhone,
                    email: form.email.trim(),
                    studentIds: form.studentIds,
                    createLogin: form.createLogin,
                    ...(form.photo ? { photo: form.photo } : {}),
                }),
            });
            onCreated(res.credentials ? { name: `${form.firstName} ${form.lastName}`, ...res.credentials } : null);
        } catch (err) {
            setError((err as Error).message);
        }
    };

    const visible =
        students?.students.filter(s =>
            `${s.firstName} ${s.lastName} ${s.enrollmentNumber}`.toLowerCase().includes(filter.toLowerCase())
        ) ?? [];

    return (
        <Modal title="Add Parent / Guardian" onClose={onClose} maxWidth="660px">
            <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <GuardianPhotoField value={form.photo} onChange={photo => setForm(f => ({ ...f, photo }))} name={`${form.firstName} ${form.lastName}`.trim()} />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div>
                        <label className="cs-label">First Name <span style={{ color: '#EF4444' }}>*</span></label>
                        <input
                            className="cs-input"
                            required
                            placeholder="First name"
                            maxLength={100}
                            value={form.firstName}
                            onChange={e => setForm({ ...form, firstName: e.target.value })}
                            style={fieldErrors.firstName ? { borderColor: '#EF4444' } : undefined}
                        />
                        {fieldErrors.firstName && <div style={fieldErrorStyle}>{fieldErrors.firstName}</div>}
                    </div>
                    <div>
                        <label className="cs-label">Last Name <span style={{ color: '#EF4444' }}>*</span></label>
                        <input
                            className="cs-input"
                            required
                            placeholder="Last name"
                            maxLength={100}
                            value={form.lastName}
                            onChange={e => setForm({ ...form, lastName: e.target.value })}
                            style={fieldErrors.lastName ? { borderColor: '#EF4444' } : undefined}
                        />
                        {fieldErrors.lastName && <div style={fieldErrorStyle}>{fieldErrors.lastName}</div>}
                    </div>
                    <div>
                        <label className="cs-label">Relationship <span style={{ color: '#EF4444' }}>*</span></label>
                        <select
                            className="cs-input"
                            value={form.relationship}
                            onChange={e => setForm({ ...form, relationship: e.target.value })}
                        >
                            {RELATIONSHIPS.map(r => (
                                <option key={r} value={r}>
                                    {r}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="cs-label">Phone <span style={{ color: '#EF4444' }}>*</span></label>
                        <CountryPhoneInput
                            value={form.phone}
                            selectedCountry={phoneCountry}
                            onCountryChange={setPhoneCountry}
                            onChange={(val: string) => setForm({ ...form, phone: val })}
                            required={true}
                            error={fieldErrors.phone}
                            touched={Boolean(fieldErrors.phone)}
                        />
                    </div>
                </div>
                <div>
                    <label className="cs-label">Email (portal login) <span style={{ color: '#EF4444' }}>*</span></label>
                    <input
                        className="cs-input"
                        type="email"
                        required
                        placeholder="parent@example.com"
                        maxLength={254}
                        value={form.email}
                        onChange={e => setForm({ ...form, email: e.target.value })}
                        style={fieldErrors.email ? { borderColor: '#EF4444' } : undefined}
                    />
                    {fieldErrors.email && <div style={fieldErrorStyle}>{fieldErrors.email}</div>}
                </div>
                <div>
                    <label className="cs-label">Linked Children ({form.studentIds.length} selected) <span style={{ color: '#EF4444' }}>*</span></label>
                    <input
                        className="cs-input"
                        placeholder={`Search ${L.studentLower} by name or enrollment number…`}
                        value={filter}
                        onChange={e => setFilter(e.target.value)}
                        style={{ marginBottom: '6px' }}
                    />
                    <div
                        style={{
                            maxHeight: '160px',
                            overflowY: 'auto',
                            border: '1px solid var(--cs-border)',
                            borderRadius: '8px',
                            padding: '6px',
                        }}
                    >
                        {visible.length === 0 ? (
                            <div style={{ padding: '8px', fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                                No {L.studentsLower} match your search.
                            </div>
                        ) : (
                            visible.map(s => (
                                <label
                                    key={s.studentId}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '8px',
                                        fontSize: '13px',
                                        padding: '4px 6px',
                                        cursor: 'pointer',
                                    }}
                                >
                                    <input
                                        type="checkbox"
                                        checked={form.studentIds.includes(s.studentId)}
                                        onChange={() => toggleStudent(s.studentId)}
                                    />
                                    <span style={{ flex: 1 }}>
                                        {s.firstName} {s.lastName}
                                    </span>
                                    <span style={{ fontSize: '11px', color: 'var(--cs-text-muted)' }}>
                                        {s.enrollmentNumber}
                                    </span>
                                </label>
                            ))
                        )}
                    </div>
                    {fieldErrors.studentIds && <div style={fieldErrorStyle}>{fieldErrors.studentIds}</div>}
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                    <input
                        type="checkbox"
                        checked={form.createLogin}
                        onChange={e => setForm({ ...form, createLogin: e.target.checked })}
                    />
                    Create parent-portal login now
                </label>
                {error && <div style={{ color: 'var(--cs-danger)', fontSize: '13px' }}>{error}</div>}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                    <button type="button" className="btn-secondary" onClick={onClose}>
                        Cancel
                    </button>
                    <button
                        className="btn-primary"
                        type="submit"
                        disabled={form.studentIds.length === 0}
                        style={{ cursor: 'pointer' }}
                    >
                        Add Parent
                    </button>
                </div>
            </form>
        </Modal>
    );
}

function ResetPasswordModal({
    guardian,
    onClose,
    onSuccess,
}: {
    guardian: UIGuardian;
    onClose: () => void;
    onSuccess: (credentials: GuardianCredentials) => void;
}) {
    const isReset = guardian.hasPortalAccess || guardian.portalStatus === 'active';
    const [customPassword, setCustomPassword] = useState('');
    const [useCustom, setUseCustom] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [passwordTouched, setPasswordTouched] = useState(false);
    const customPasswordError = useCustom && (passwordTouched || customPassword) ? passwordProblem(customPassword) : '';

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setPasswordTouched(true);
        if (useCustom && passwordProblem(customPassword)) return;

        setSaving(true);
        try {
            const body: { guardianId: string; reset: boolean; password?: string } = {
                guardianId: guardian.guardianId,
                reset: isReset,
            };
            if (useCustom) body.password = customPassword;

            const res = await api<{ credentials: { email: string; password: string | null; existingAccount?: boolean } }>('/guardians/portal-access', {
                method: 'POST',
                body: JSON.stringify(body),
            });

            onSuccess({
                name: guardian.fullName,
                reset: isReset,
                ...res.credentials,
            });
        } catch (err) {
            setError((err as Error).message || 'Failed to process request.');
            setSaving(false);
        }
    };

    return (
        <Modal title={isReset ? 'Reset Portal Password' : 'Create Portal Access'} onClose={onClose}>
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {error && (
                    <div style={{
                        background: '#FEF2F2',
                        border: '1px solid #F87171',
                        color: '#991B1B',
                        borderRadius: '10px',
                        padding: '12px 14px',
                        fontSize: '13px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                    }}>
                        <span style={{ fontWeight: 600 }}>Error:</span> {error}
                    </div>
                )}

                {/* Guardian Summary Card */}
                <div style={{
                    background: 'var(--cs-surface-2)',
                    border: '1px solid var(--cs-border)',
                    borderRadius: '12px',
                    padding: '14px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '14px'
                }}>
                    <div style={{
                        width: '42px',
                        height: '42px',
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, #6C63FF 0%, #4F46E5 100%)',
                        color: '#fff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '15px',
                        fontWeight: 700,
                        flexShrink: 0
                    }}>
                        {initials(guardian.fullName)}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontWeight: 600, fontSize: '15px', color: 'var(--cs-text-primary)' }}>
                                {guardian.fullName}
                            </span>
                            <span className="badge badge-secondary" style={{ fontSize: '11px', textTransform: 'capitalize' }}>
                                {guardian.relationship}
                            </span>
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--cs-text-secondary)', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {guardian.email || guardian.portalEmail || 'No email specified'}
                        </div>
                    </div>
                </div>

                <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)', lineHeight: 1.5 }}>
                    {isReset
                        ? `Are you sure you want to reset the portal login password for ${guardian.fullName}? Their current password will stop working. You can then email or copy the new password to them.`
                        : `Generate parent portal login access for ${guardian.fullName}. They will be able to log in to view their linked children's academic records, fees, and attendance.`
                    }
                </div>

                {/* Optional Custom Password Checkbox */}
                <div style={{ borderTop: '1px solid var(--cs-border)', paddingTop: '14px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 500, color: 'var(--cs-text-primary)' }}>
                        <input
                            type="checkbox"
                            checked={useCustom}
                            onChange={(e) => setUseCustom(e.target.checked)}
                            style={{ width: '16px', height: '16px', accentColor: 'var(--cs-primary, #6C63FF)', cursor: 'pointer' }}
                        />
                        Set a custom password manually
                    </label>

                    {useCustom && (
                        <div style={{ marginTop: '10px' }}>
                            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '6px', color: 'var(--cs-text-secondary)' }}>
                                New Password (8–64 characters, with upper and lower case, a number and a symbol)
                            </label>
                            <input
                                type="text"
                                className="input-field"
                                placeholder="Enter custom password (e.g. Parent@1234)"
                                maxLength={64}
                                value={customPassword}
                                onChange={(e) => setCustomPassword(e.target.value)}
                                onBlur={() => setPasswordTouched(true)}
                                style={{ width: '100%', boxSizing: 'border-box', ...(customPasswordError ? { borderColor: '#EF4444' } : {}) }}
                                autoFocus
                            />
                            {customPasswordError && <div style={fieldErrorStyle}>{customPasswordError}</div>}
                        </div>
                    )}
                </div>

                {/* Action Buttons */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px', borderTop: '1px solid var(--cs-border)', paddingTop: '16px' }}>
                    <button
                        type="button"
                        className="btn-secondary"
                        onClick={onClose}
                        disabled={saving}
                        style={{ cursor: 'pointer' }}
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        className="btn-primary"
                        disabled={saving}
                        style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: saving ? 'not-allowed' : 'pointer' }}
                    >
                        <KeyRound size={14} />
                        {saving ? (isReset ? 'Resetting...' : 'Creating...') : (isReset ? 'Reset Password' : 'Create Login')}
                    </button>
                </div>
            </form>
        </Modal>
    );
}

function portalLoginUrl() {
    return typeof window !== 'undefined' ? `${window.location.origin}/login` : '/login';
}

/** Emails one parent through the academy's server; without a password the email says to use the existing one. */
function emailCredentials(c: GuardianCredentials) {
    return api('/guardians/send-credentials', {
        method: 'POST',
        body: JSON.stringify({ to: c.email, password: c.password, reset: Boolean(c.reset && c.password), portalUrl: portalLoginUrl() }),
    });
}

/** Result of inviting several parents: new passwords are shown only now, and everyone can be emailed at once. */
function InviteResultsDialog({ invites, onClose }: { invites: GuardianCredentials[]; onClose: () => void }) {
    const [status, setStatus] = useState<Record<string, 'sent' | string>>({});
    const [sending, setSending] = useState(false);
    const unsent = invites.filter(c => status[c.email] !== 'sent');
    // Closes itself a few seconds after every parent was emailed (stays open if any email failed)
    useAutoClose(!sending && invites.length > 0 && unsent.length === 0, onClose);

    const sendAll = async () => {
        setSending(true);
        // One at a time: mail providers throttle parallel sends
        for (const c of unsent) {
            const result = await emailCredentials(c).then(() => 'sent', err => (err as Error).message);
            setStatus(prev => ({ ...prev, [c.email]: result }));
        }
        setSending(false);
    };

    return (
        <Modal title="Parent portal invites" onClose={onClose}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)' }}>
                    Nothing has been emailed yet. New passwords are shown only now. Parents who already had a login keep their password.
                </div>
                <div style={{ border: '1px solid var(--cs-border)', borderRadius: '10px', maxHeight: '320px', overflowY: 'auto' }}>
                    {invites.map((c, i) => (
                        <div key={c.email} style={{ padding: '10px 12px', fontSize: '13px', borderTop: i ? '1px solid var(--cs-border)' : 'none' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                                <span style={{ fontWeight: 600 }}>{c.name}</span>
                                {c.password
                                    ? <code style={{ fontWeight: 700, color: 'var(--cs-primary)' }}>{c.password}</code>
                                    : <span style={{ color: 'var(--cs-text-muted)' }}>Existing password (unchanged)</span>}
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', overflowWrap: 'anywhere' }}>{c.email}</div>
                            {status[c.email] && (
                                <div style={{ fontSize: '12px', marginTop: '2px', color: status[c.email] === 'sent' ? '#059669' : '#DC2626' }}>
                                    {status[c.email] === 'sent' ? 'Email sent' : status[c.email]}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
                <div className="cs-modal-actions" style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                    <button type="button" className="btn-secondary" onClick={onClose} disabled={sending}>Close</button>
                    <button type="button" className="btn-primary" onClick={sendAll} disabled={sending || unsent.length === 0}>
                        <Send size={14} /> {sending ? 'Sending…' : unsent.length === 0 ? 'All emails sent' : `Email ${unsent.length} parent${unsent.length === 1 ? '' : 's'}`}
                    </button>
                </div>
            </div>
        </Modal>
    );
}

function CredentialsDialog({
    credentials,
    onClose,
}: {
    credentials: GuardianCredentials;
    onClose: () => void;
}) {
    const { workspace } = useWorkspace();
    const [copied, setCopied] = useState(false);
    const academy = workspace?.organization.name ?? 'our academy';
    const [sending, setSending] = useState(false);
    const [sent, setSent] = useState(false);
    // Once the email is sent the pop-up closes itself after a few seconds
    useAutoClose(sent, onClose);
    const [sendError, setSendError] = useState<string | null>(null);
    const portalUrl = portalLoginUrl();
    const isReset = Boolean(credentials.reset && credentials.password);
    const intro = isReset ? `Your parent portal password for ${academy} has been reset. Your old password no longer works.` : `Your parent portal for ${academy} is ready.`;
    const text = `Dear ${credentials.name},\n\n${intro} Sign in to see your children's attendance, fees, payment slips, test results and notices.\n\nPortal: ${portalUrl}\nEmail: ${credentials.email}\n${credentials.password ? `${isReset ? 'New password' : 'Temporary password'}: ${credentials.password}` : 'Password: use your existing ClassSphere password'}\n\nRegards,\n${academy}`;

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        } catch {
            // fallback
        }
    };

    const send = async () => {
        setSending(true);
        setSendError(null);
        try {
            await emailCredentials(credentials);
            setSent(true);
        } catch (err) {
            setSendError((err as Error).message);
        } finally {
            setSending(false);
        }
    };

    return (
        <Modal title={isReset ? 'Send the new password' : 'Parent portal login'} onClose={onClose}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)' }}>
                    {credentials.password ? (
                        <>{isReset ? `The password was reset. Send it to ${credentials.name} now.` : `Share these details with ${credentials.name}.`}{' '}
                        The password is shown only now. Use <b>Reset password</b> to issue a new one later.</>
                    ) : credentials.existingAccount
                        ? 'This parent also uses this sign-in elsewhere, so their password was not changed. They sign in with their existing password.'
                        : <>This parent already has a login, so their password was not changed. If they have forgotten it, use <b>Reset password</b>.</>}
                </div>
                <div
                    style={{
                        background: 'var(--cs-surface-2)',
                        border: '1px solid var(--cs-border)',
                        borderRadius: '10px',
                        padding: '12px',
                        fontSize: '13px',
                        display: 'grid',
                        gridTemplateColumns: 'auto 1fr',
                        gap: '6px 12px',
                    }}
                >
                    <span style={{ color: 'var(--cs-text-muted)' }}>Portal</span>
                    <span>{portalUrl}</span>
                    <span style={{ color: 'var(--cs-text-muted)' }}>Email</span>
                    <span style={{ fontWeight: 600 }}>{credentials.email}</span>
                    <span style={{ color: 'var(--cs-text-muted)' }}>Password</span>
                    <code style={{ fontWeight: 700, fontSize: '14px', color: 'var(--cs-primary)' }}>
                        {credentials.password ?? 'Existing password (unchanged)'}
                    </code>
                </div>
                {sent && (
                    <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#065F46', background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: '8px', padding: '8px 12px' }}>
                        Email sent to {credentials.email}. Closing…
                    </div>
                )}
                {sendError && (
                    <div style={{ fontSize: '12.5px', color: '#991B1B', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '8px', padding: '8px 12px' }}>
                        {sendError}
                    </div>
                )}
                <div className="cs-modal-actions" style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '4px', flexWrap: 'wrap' }}>
                    <button type="button" className="btn-secondary" onClick={copy}>
                        {copied ? <Check size={14} color="#10B981" /> : <Copy size={14} />}
                        {copied ? 'Copied' : 'Copy message'}
                    </button>
                    <button type="button" className="btn-primary" onClick={send} disabled={sending || sent}>
                        <Send size={14} /> {sending ? 'Sending…' : sent ? 'Email sent' : 'Email to parent'}
                    </button>
                </div>
            </div>
        </Modal>
    );
}

function formatE164Phone(phoneStr: string | null | undefined): string {
    if (!phoneStr) return '—';
    const cleaned = phoneStr.trim();
    if (cleaned.startsWith('+')) return cleaned;
    if (/^\d{10}$/.test(cleaned)) return `+91 ${cleaned.slice(0, 5)} ${cleaned.slice(5)}`;
    return cleaned;
}
