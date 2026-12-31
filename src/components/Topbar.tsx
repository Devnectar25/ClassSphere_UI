'use client';
import { useState, useRef, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
    Bell, Plus, ChevronDown, LogOut, User, Shield, ShieldCheck, Menu,
    CheckCircle2, XCircle, ExternalLink, Megaphone, Info, AlertTriangle, Calendar, X, BookOpen, Building2
} from 'lucide-react';
import { useWorkspace } from '@/lib/workspace';
import { SIDEBAR_TOGGLE_EVENT } from '@/components/Sidebar';
import { api, initials, useApi, formatDate } from '@/lib/api';
import { ROLE_LABELS, can, clearSession, useSession } from '@/lib/session';
import Modal from '@/components/Modal';
import LogoutConfirmationModal from '@/components/LogoutConfirmationModal';
import NotificationCenter from '@/components/NotificationCenter';
import { useLabels } from '@/academy-categories/labels';
import { routeHiddenForRole } from '@/lib/route-permissions';
import { useAcademyCategory } from '@/academy-categories/CategoryContext';

interface TopbarProps {
    title: string;
    subtitle?: string;
    action?: { label: string; onClick: () => void; disabled?: boolean; hint?: string };
    actions?: React.ReactNode;
}

// Default titles of the shared real-data pages; other academy types show their own sidebar label instead
const SHARED_PAGE_TITLES = new Set([
    'Branches', 'Courses', 'Batches & Schedule', 'Students', 'Parents & Guardians', 'Users & Roles',
    'Attendance & Register', 'Fee Management', 'Invoice', 'Reports & Analytics', 'Settings',
]);

const ALL_PAGES = [
    { name: 'Dashboard', path: '/dashboard', permission: 'reports.read', group: 'Core' },
    { name: 'Branches', path: '/dashboard/branches', permission: 'staff.read', group: 'Core' },
    { name: 'Courses', path: '/dashboard/courses', permission: 'academics.read', group: 'Core' },
    { name: 'Batches & Schedule', path: '/dashboard/batches', permission: 'academics.read', group: 'Core' },
    { name: 'Students', path: '/dashboard/students', permission: 'students.read', group: 'Core' },
    { name: 'Guardians', path: '/dashboard/guardians', permission: 'guardians.read', group: 'Core' },
    { name: 'Dues', path: '/dashboard/fees', permission: 'billing.read', group: 'Finance' },
    { name: 'Invoice', path: '/dashboard/invoices', permission: 'billing.read', group: 'Finance' },
    { name: 'Payments & Receipts', path: '/dashboard/payments', permission: 'billing.read', group: 'Finance' },
    { name: 'Attendance', path: '/dashboard/attendance', permission: 'academics.read', group: 'Academic' },
    { name: 'Tests & Results', path: '/dashboard/tests', permission: 'academics.read', group: 'Academic' },
    { name: 'Notices & Events', path: '/dashboard/notices', permission: 'academics.read', group: 'Academic' },
    { name: 'Achievements', path: '/dashboard/achievements', permission: 'academics.read', group: 'Academic' },
    { name: 'Parent Portal', path: '/portal', permission: 'portal.read', group: 'Academic' },
    { name: 'Users & Roles', path: '/dashboard/staff', permission: 'staff.read', group: 'Administration' },
    { name: 'Reports', path: '/dashboard/reports', permission: 'reports.read', group: 'Administration' },
    { name: 'Settings', path: '/dashboard/settings', permission: 'settings.write', group: 'Administration' },
];

/** Sidebar names of the shared pages in the academy's own words (also used by the Pages access list, QA-A-18). */
function navLabels(L: ReturnType<typeof useLabels>): Record<string, string> {
    return {
        '/dashboard': L.navDashboard,
        '/dashboard/branches': L.navBranches,
        '/dashboard/courses': L.navCourses,
        '/dashboard/batches': L.navBatches,
        '/dashboard/students': L.navStudents,
        '/dashboard/id-cards': L.navIdCards,
        '/dashboard/guardians': L.navGuardians,
        '/dashboard/fees': L.navFees,
        '/dashboard/invoices': L.navInvoices,
        '/dashboard/payments': L.navPayments,
        '/dashboard/attendance': L.navAttendance,
        '/dashboard/tests': L.navTests,
        '/dashboard/notices': L.navNotices,
        '/dashboard/achievements': L.navAchievements,
        '/dashboard/staff': L.navStaff,
        '/dashboard/reports': L.navReports,
        '/dashboard/settings': L.navSettings,
    };
}

export default function Topbar({ title: pageTitle, subtitle, action, actions }: TopbarProps) {
    const pathname = usePathname();
    const L = useLabels();
    const navLabelMap = navLabels(L);
    const navLabel = SHARED_PAGE_TITLES.has(pageTitle) && pathname ? navLabelMap[pathname] : undefined;
    const title = navLabel ?? pageTitle;

    return (
        <div
            className="cs-page-header"
            style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '16px',
                flexWrap: 'wrap',
                padding: '18px 24px 0',
            }}
        >
            <div style={{ minWidth: 0, flex: '1 1 240px' }}>
                <h1
                    className="cs-page-title"
                    style={{
                        fontFamily: "'Plus Jakarta Sans', sans-serif",
                        fontSize: '20px',
                        fontWeight: 800,
                        color: 'var(--cs-text-primary)',
                        lineHeight: 1.2,
                        margin: 0,
                    }}
                >
                    {title}
                </h1>
                {subtitle && (
                    <p style={{ fontSize: '13px', color: 'var(--cs-text-muted)', marginTop: '3px', marginBottom: 0 }}>
                        {subtitle}
                    </p>
                )}
            </div>
            {(actions || action) && (
                <div
                    className="cs-page-actions"
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        flexWrap: 'wrap',
                    }}
                >
                    {actions}
                    {action && (
                        <button
                            className="btn-primary"
                            onClick={action.onClick}
                            disabled={action.disabled}
                            title={action.hint}
                            style={{ whiteSpace: 'nowrap' }}
                        >
                            <Plus size={16} />
                            <span className="cs-topbar-action-label">{action.label}</span>
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}

export function DashboardHeader() {
    const router = useRouter();
    const { category, config } = useAcademyCategory();
    const { workspace } = useWorkspace();
    const session = useSession();
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [notifOpen, setNotifOpen] = useState(false);
    const [showProfileModal, setShowProfileModal] = useState(false);
    const [showPagesModal, setShowPagesModal] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const notifRef = useRef<HTMLDivElement>(null);
    const [readIds, setReadIds] = useState<string[]>([]);

    const { data: noticesData } = useApi<Array<{
        noticeId?: string;
        notice_id?: string;
        title: string;
        content: string;
        noticeType?: string;
        notice_type?: string;
        status: string;
        priority?: string;
        publishedAt?: string;
        published_at?: string;
    }>>('/notices');

    useEffect(() => {
        try {
            const stored = localStorage.getItem('classsphere_read_notifs');
            if (stored) setReadIds(JSON.parse(stored));
        } catch {}
    }, []);

    const rawNotices = (noticesData || []).filter(n => n.status !== 'draft');
    const unreadCount = rawNotices.filter(n => {
        const id = n.noticeId || n.notice_id || n.title;
        return !readIds.includes(id);
    }).length;

    const handleMarkAllAsRead = () => {
        const allIds = rawNotices.map(n => n.noticeId || n.notice_id || n.title);
        setReadIds(allIds);
        try {
            localStorage.setItem('classsphere_read_notifs', JSON.stringify(allIds));
        } catch {}
    };

    const handleOpenNotice = (n: typeof rawNotices[0]) => {
        const id = n.noticeId || n.notice_id || n.title;
        if (!readIds.includes(id)) {
            const next = [...readIds, id];
            setReadIds(next);
            try {
                localStorage.setItem('classsphere_read_notifs', JSON.stringify(next));
            } catch {}
        }
        setNotifOpen(false);
        router.push('/dashboard/notices');
    };

    const userName = session?.user.fullName ?? '';
    const userEmail = session?.user.email ?? '';
    const userRole = session?.session.role ?? '';
    const pageLabels = navLabels(useLabels());
    const branchView = session?.session.branchId ?? session?.selectedBranchId;
    const scope = branchView ? workspace?.branches.find(b => b.branchId === branchView)?.name : 'All branches';
    // Sports academies call instructors coaches
    const roleLabel = userRole === 'Instructor' && category === 'sports' ? 'Coach' : ROLE_LABELS[userRole] ?? userRole;
    const actorLabel = [roleLabel, scope].filter(Boolean).join(' • ');

    // Close dropdowns on outside click
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            const target = event.target as Node;
            if (dropdownRef.current && !dropdownRef.current.contains(target)) {
                setDropdownOpen(false);
            }
            if (notifRef.current && !notifRef.current.contains(target)) {
                setNotifOpen(false);
            }
        }
        if (dropdownOpen || notifOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [dropdownOpen, notifOpen]);

    const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

    const handleLogoutConfirm = () => {
        setShowLogoutConfirm(false);
        setDropdownOpen(false);
        clearSession();
        router.replace('/login');
    };

    const handleLogout = () => {
        setDropdownOpen(false);
        setShowLogoutConfirm(true);
    };

    const handleOpenProfile = () => {
        setDropdownOpen(false);
        setShowProfileModal(true);
    };

    const handleOpenPagesAccess = () => {
        setDropdownOpen(false);
        setShowPagesModal(true);
    };

    return (
        <>
            <style>{TOPBAR_CSS}</style>
            <header className="cs-topbar" style={{
                width: '100%',
                minHeight: '89px',
                height: '89px',
                overflow: 'visible', // the account and notification menus open below the bar; long names truncate themselves
                gap: '16px',
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 24px',
                background: 'rgba(255,255,255,0.95)',
                backdropFilter: 'blur(20px)',
                flexShrink: 0,
                zIndex: 20,
            }}>
                <button
                    type="button"
                    className="cs-topbar-menu"
                    aria-label="Open menu"
                    onClick={() => window.dispatchEvent(new Event(SIDEBAR_TOGGLE_EVENT))}
                >
                    <Menu size={20} />
                </button>

                {/* Academy Logo & Name */}
                <div className="cs-dashboard-brand" style={{
                    display: 'flex', alignItems: 'center', gap: '22px', minWidth: 0, flex: 1,
                    height: '88px', clipPath: 'inset(0 -100vw)', // keeps a tall logo inside the bar
                }}>
                    {workspace?.organization.branding.logoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- tenant logo is a data URL
                        <img
                            src={workspace.organization.branding.logoUrl}
                            alt={workspace?.organization.name || 'Academy logo'}
                            style={{
                                height: 79.65, // shown at 1.2x: about 95.6px
                                width: 'auto',
                                maxWidth: 254,
                                objectFit: 'contain',
                                transform: 'scale(1.2)',
                                transformOrigin: 'left center',
                                marginRight: '12px',
                                flexShrink: 0,
                            }}
                        />
                    ) : (
                        <div style={{
                            width: 58,
                            height: 58,
                            borderRadius: '14px',
                            flexShrink: 0,
                            background: 'linear-gradient(135deg, #4F46E5, #06B6D4)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            boxShadow: '0 4px 14px rgba(79, 70, 229, 0.25)',
                        }}>
                            <Shield size={30} color="white" />
                        </div>
                    )}
                    <div style={{ minWidth: 0, marginTop: '5px' }}>
                        <div
                            style={{
                                fontFamily: "'Plus Jakarta Sans', sans-serif",
                                fontWeight: 800,
                                fontSize: '23px',
                                letterSpacing: '-0.025em',
                                color: 'var(--cs-text-primary)',
                                lineHeight: 1.15,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                            }}
                        >
                            {workspace?.organization.name || session?.session.tenantName || 'ClassSphere'}
                        </div>
                        <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--cs-text-muted)', marginTop: '2px' }}>
                            {category !== 'tuition'
                                ? config.subtitle
                                : (workspace?.organization.academyType ? `${workspace.organization.academyType} Academy` : 'Academy Portal')}
                        </div>
                    </div>
                </div>

                <div className="cs-dashboard-actions" style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                    {/* Staff and role users see the branch they work in (academy admins choose a branch view in the profile menu) */}
                    {userRole && userRole !== 'TenantAdmin' && userRole !== 'PlatformAdmin' && scope && (
                        <span className="cs-branch-chip" title={`Branch: ${scope}`}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', maxWidth: '200px', padding: '8px 12px', borderRadius: '999px',
                                border: '1px solid var(--cs-border)', background: 'var(--cs-surface, #fff)', color: 'var(--cs-text-secondary)', fontSize: '13px', fontWeight: 600 }}>
                            <Building2 size={15} style={{ flexShrink: 0, color: 'var(--cs-primary, #4F46E5)' }} />
                            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{scope}</span>
                        </span>
                    )}
                    {/* Notifications */}
                    {/* No unread-count badge on the bell in the academy panel; the parent portal keeps it */}
                    <NotificationCenter showBadge={false} />

                    {/* User profile with dropdown */}
                    <div ref={dropdownRef} style={{ position: 'relative' }}>
                        <div
                            onClick={() => setDropdownOpen(prev => !prev)}
                            style={{
                                display: 'flex', alignItems: 'center', gap: '10px',
                                background: dropdownOpen ? 'var(--cs-surface-3, #f1f5f9)' : 'var(--cs-surface-2)',
                                border: '1px solid var(--cs-border)',
                                borderRadius: '10px', padding: '6px 12px', cursor: 'pointer',
                                transition: 'all 0.2s',
                                userSelect: 'none'
                            }}
                        >
                            <div className="avatar-placeholder" style={{ width: 30, height: 30, fontSize: '12px' }}>{initials(userName)}</div>
                            <div className="cs-topbar-usertext" style={{ display: 'flex', flexDirection: 'column' }}>
                                <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--cs-text-primary)' }}>{userName}</span>
                                <span style={{ fontSize: '11px', color: 'var(--cs-text-muted)', whiteSpace: 'nowrap' }}>{actorLabel}</span>
                            </div>
                            <ChevronDown
                                size={14}
                                color="var(--cs-text-muted)"
                                style={{
                                    transform: dropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                                    transition: 'transform 0.2s ease'
                                }}
                            />
                        </div>

                        {/* Dropdown Menu */}
                        {dropdownOpen && (
                            <div style={{
                                position: 'absolute',
                                top: 'calc(100% + 8px)',
                                right: 0,
                                width: '220px',
                                background: '#ffffff',
                                border: '1px solid var(--cs-border)',
                                borderRadius: '12px',
                                boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.05)',
                                padding: '6px',
                                zIndex: 100,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '2px'
                            }}>
                                {/* User summary info */}
                                <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--cs-border)', marginBottom: '4px' }}>
                                    <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--cs-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {userName}
                                    </div>
                                    <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {userEmail}
                                    </div>
                                </div>

                                {/* 1) Logout */}
                                <button
                                    onClick={handleLogout}
                                    className="dropdown-item"
                                    style={{
                                        display: 'flex', alignItems: 'center', gap: '10px',
                                        padding: '9px 12px', borderRadius: '8px', border: 'none', background: 'none',
                                        width: '100%', textAlign: 'left', fontSize: '13px', fontWeight: 500,
                                        color: '#EF4444', cursor: 'pointer', transition: 'background 0.15s ease'
                                    }}
                                    onMouseEnter={e => (e.currentTarget.style.background = '#FEE2E2')}
                                    onMouseLeave={e => (e.currentTarget.style.background = 'none')}
                                >
                                    <LogOut size={16} />
                                    <span>Logout</span>
                                </button>

                                {/* 2) Profile */}
                                <button
                                    onClick={handleOpenProfile}
                                    className="dropdown-item"
                                    style={{
                                        display: 'flex', alignItems: 'center', gap: '10px',
                                        padding: '9px 12px', borderRadius: '8px', border: 'none', background: 'none',
                                        width: '100%', textAlign: 'left', fontSize: '13px', fontWeight: 500,
                                        color: 'var(--cs-text-primary)', cursor: 'pointer', transition: 'background 0.15s ease'
                                    }}
                                    onMouseEnter={e => (e.currentTarget.style.background = 'var(--cs-surface-2, #f8fafc)')}
                                    onMouseLeave={e => (e.currentTarget.style.background = 'none')}
                                >
                                    <User size={16} color="var(--cs-text-secondary)" />
                                    <span>Profile</span>
                                </button>

                                {/* 3) Pages access */}
                                <button
                                    onClick={handleOpenPagesAccess}
                                    className="dropdown-item"
                                    style={{
                                        display: 'flex', alignItems: 'center', gap: '10px',
                                        padding: '9px 12px', borderRadius: '8px', border: 'none', background: 'none',
                                        width: '100%', textAlign: 'left', fontSize: '13px', fontWeight: 500,
                                        color: 'var(--cs-text-primary)', cursor: 'pointer', transition: 'background 0.15s ease'
                                    }}
                                    onMouseEnter={e => (e.currentTarget.style.background = 'var(--cs-surface-2, #f8fafc)')}
                                    onMouseLeave={e => (e.currentTarget.style.background = 'none')}
                                >
                                    <ShieldCheck size={16} color="var(--cs-text-secondary)" />
                                    <span>Pages access</span>
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </header>

            {/* Profile Modal */}
            {showProfileModal && (
                <Modal title="User Profile" onClose={() => setShowProfileModal(false)}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                        {/* Header card with avatar */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '16px', background: 'var(--cs-surface-2, #f8fafc)', borderRadius: '12px', border: '1px solid var(--cs-border)' }}>
                            <div className="avatar-placeholder" style={{ width: 56, height: 56, fontSize: '20px', fontWeight: 700 }}>
                                {initials(userName)}
                            </div>
                            <div>
                                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: 'var(--cs-text-primary)' }}>{userName}</h3>
                                <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'var(--cs-text-muted)' }}>{userEmail}</p>
                                <span className="badge badge-success" style={{ marginTop: '6px', display: 'inline-block' }}>
                                    {roleLabel}
                                </span>
                            </div>
                        </div>

                        {/* Details grid */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                            <div style={{ padding: '12px', border: '1px solid var(--cs-border)', borderRadius: '10px' }}>
                                <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>Academy</div>
                                <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--cs-text-primary)', marginTop: '4px' }}>
                                    {workspace?.organization.name || 'Apex Music & Arts'}
                                </div>
                            </div>
                            <div style={{ padding: '12px', border: '1px solid var(--cs-border)', borderRadius: '10px' }}>
                                <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>Branch Scope</div>
                                <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--cs-text-primary)', marginTop: '4px' }}>
                                    {scope}
                                </div>
                            </div>
                            <div style={{ padding: '12px', border: '1px solid var(--cs-border)', borderRadius: '10px' }}>
                                <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>Assigned Role</div>
                                <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--cs-text-primary)', marginTop: '4px' }}>
                                    {roleLabel}
                                </div>
                            </div>
                            <div style={{ padding: '12px', border: '1px solid var(--cs-border)', borderRadius: '10px' }}>
                                <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>Timezone</div>
                                <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--cs-text-primary)', marginTop: '4px' }}>
                                    {workspace?.organization.timezone || 'Asia/Kolkata'}
                                </div>
                            </div>
                        </div>

                        {/* Footer actions */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '10px', borderTop: '1px solid var(--cs-border)' }}>
                            <button
                                className="btn-ghost"
                                onClick={() => {
                                    setShowProfileModal(false);
                                    handleLogout();
                                }}
                                style={{ color: '#EF4444', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
                            >
                                <LogOut size={15} /> Sign out
                            </button>
                            {can(session, 'settings.write') && (
                                <Link
                                    href="/dashboard/settings"
                                    onClick={() => setShowProfileModal(false)}
                                    className="btn-primary"
                                    style={{ display: 'flex', alignItems: 'center', gap: '6px', textDecoration: 'none' }}
                                >
                                    Academy Settings <ExternalLink size={14} />
                                </Link>
                            )}
                        </div>
                    </div>
                </Modal>
            )}

            {/* Pages Access Modal */}
            {showPagesModal && (
                <Modal title="Pages Access & Permissions" onClose={() => setShowPagesModal(false)}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        <div style={{ padding: '10px 14px', background: 'var(--cs-surface-2, #f8fafc)', borderRadius: '10px', border: '1px solid var(--cs-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                                <span style={{ fontSize: '13px', color: 'var(--cs-text-muted)' }}>Signed in as: </span>
                                <strong style={{ fontSize: '13px', color: 'var(--cs-text-primary)' }}>{userName}</strong>
                                <span style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}> ({roleLabel})</span>
                            </div>
                            <span className="badge badge-info">{scope}</span>
                        </div>

                        <div style={{ maxHeight: '360px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px', paddingRight: '4px' }}>
                            {ALL_PAGES.map(page => {
                                // A page hidden from the role is not "Authorized", and pages carry the academy's own names (QA-A-18 / QA-A-19)
                                const hasAccess = can(session, page.permission) && !routeHiddenForRole(page.path, userRole);
                                return (
                                    <div
                                        key={page.path}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            padding: '10px 14px',
                                            borderRadius: '8px',
                                            border: '1px solid var(--cs-border)',
                                            background: hasAccess ? '#ffffff' : 'rgba(0,0,0,0.02)'
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                            {hasAccess ? (
                                                <CheckCircle2 size={16} color="#10B981" />
                                            ) : (
                                                <XCircle size={16} color="#94A3B8" />
                                            )}
                                            <div>
                                                <div style={{ fontSize: '13px', fontWeight: 600, color: hasAccess ? 'var(--cs-text-primary)' : 'var(--cs-text-muted)' }}>
                                                    {pageLabels[page.path] ?? page.name}
                                                </div>
                                                <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)' }}>
                                                    {page.group} • <code>{page.path}</code>
                                                </div>
                                            </div>
                                        </div>

                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                            <span className={`badge ${hasAccess ? 'badge-success' : 'badge-secondary'}`} style={{ fontSize: '11px' }}>
                                                {hasAccess ? 'Authorized' : 'Restricted'}
                                            </span>
                                            {hasAccess && (
                                                <Link
                                                    href={page.path}
                                                    onClick={() => setShowPagesModal(false)}
                                                    className="btn-ghost"
                                                    style={{ padding: '4px 8px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}
                                                >
                                                    Open <ExternalLink size={12} />
                                                </Link>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </Modal>
            )}

            {/* Logout Confirmation Modal */}
            <LogoutConfirmationModal
                isOpen={showLogoutConfirm}
                onClose={() => setShowLogoutConfirm(false)}
                onConfirm={handleLogoutConfirm}
                userName={userName}
                userEmail={userEmail}
            />
        </>
    );
}

const TOPBAR_CSS = `
@keyframes csDropdownFadeIn {
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: translateY(0); }
}
.cs-topbar::after { content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 1px; background: var(--cs-border); pointer-events: none; }
.cs-topbar-menu { display: none; width: 40px; height: 40px; flex-shrink: 0; border-radius: 10px; border: 1px solid var(--cs-border); background: var(--cs-surface-2); color: var(--cs-text-primary); align-items: center; justify-content: center; cursor: pointer; }
.cs-topbar-menu:focus-visible { outline: 2px solid #4F46E5; outline-offset: 2px; }
@media (max-width: 1280px) { .cs-topbar-search { width: 260px !important; } }
@media (max-width: 1023px) {
  .cs-topbar-menu { display: inline-flex; }
  .cs-topbar { gap: 10px !important; padding: 0 14px !important; }
  .cs-topbar-search { display: none !important; }
}
@media (max-width: 767px) {
  .cs-topbar-usertext { display: none !important; }
  .cs-topbar-title { font-size: 16px !important; }
}
@media (max-width: 480px) {
  .cs-topbar { padding: 0 10px !important; }
  .cs-topbar-bell { display: none !important; }
  .cs-topbar-action-label { display: none; }
}
`;
