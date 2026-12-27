'use client';
import { useEffect, useState } from 'react';
import Link, { useLinkStatus } from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
    LayoutDashboard, Users, GraduationCap, BookOpen, Calendar,
    CreditCard, Receipt, ClipboardList, Bell, Trophy, BarChart3,
    Settings, LogOut, ChevronLeft, ChevronRight, Building2,
    Shield, ShieldCheck, UserCog, FileCheck, X, CreditCard as IdCardIcon,
    MapPin, QrCode, Star, Award, Package, Sparkles, Video, Clock, Image as ImageIcon, MessageSquare, Wallet, Banknote, CalendarCheck,
} from 'lucide-react';
import { api } from '@/lib/api';
import { can, clearSession, homePath, saveSession, useSession, type SessionState } from '@/lib/session';
import { useWorkspace } from '@/lib/workspace';
import LogoutConfirmationModal from '@/components/LogoutConfirmationModal';
import { useAcademyCategory } from '@/academy-categories/CategoryContext';
import { useLabels } from '@/academy-categories/labels';
import { routeHiddenForRole, routePermission } from '@/lib/route-permissions';

const navGroups = [
    {
        label: 'Core',
        items: [
            { href: '/dashboard', icon: LayoutDashboard, label: 'Dashboard', permission: 'reports.read' },
            { href: '/dashboard/branches', icon: Building2, label: 'Branches', permission: 'staff.read' },
            { href: '/dashboard/courses', icon: BookOpen, label: 'Courses', permission: 'academics.read' },
            { href: '/dashboard/batches', icon: Calendar, label: 'Batches & Schedule', permission: 'academics.read' },
            { href: '/dashboard/students', icon: GraduationCap, label: 'Students', permission: 'students.read' },
            { href: '/dashboard/id-cards', icon: IdCardIcon, label: 'Student ID Cards', permission: 'students.read' },
            { href: '/dashboard/guardians', icon: Users, label: 'Guardians', permission: 'guardians.read' },
        ]
    },
    {
        label: 'Finance',
        items: [
            { href: '/dashboard/fees', icon: CreditCard, label: 'Dues', permission: 'billing.read' },
            { href: '/dashboard/invoices', icon: Receipt, label: 'Invoice', permission: 'billing.read' },
            { href: '/dashboard/expenses', icon: Wallet, label: 'Expenses', permission: 'expenses.read' },
            { href: '/dashboard/salaries', icon: Banknote, label: 'Staff Salaries', permission: 'payroll.read' },
        ]
    },
    {
        label: 'Academic',
        items: [
            { href: '/dashboard/attendance', icon: ClipboardList, label: 'Attendance', permission: 'academics.read' },
            // Each staff member's own attendance; academy admins see everyone's on the Attendance page
            { href: '/dashboard/my-attendance', icon: CalendarCheck, label: 'My Attendance', permission: 'academics.read', hideFor: ['TenantAdmin', 'PlatformAdmin'] },
            { href: '/dashboard/tests', icon: FileCheck, label: 'Tests & Results', permission: 'academics.read' },
            { href: '/dashboard/notices', icon: Bell, label: 'Notices & Events', permission: 'academics.read' },
            { href: '/dashboard/advisory-requests', icon: MessageSquare, label: 'Parent Requests', permission: 'academics.read' },
            { href: '/dashboard/achievements', icon: Trophy, label: 'Achievements', permission: 'academics.read' },
        ]
    },
    {
        label: 'Inventory',
        items: [
            { href: '/dashboard/welcome-kits', icon: Package, label: 'Welcome Kits', permission: 'students.read' },
        ]
    },
    {
        label: 'Administration',
        items: [
            { href: '/dashboard/staff', icon: UserCog, label: 'Users & Roles', permission: 'staff.read' },
            { href: '/dashboard/reports', icon: BarChart3, label: 'Reports', permission: 'reports.read' },
            { href: '/dashboard/settings', icon: Settings, label: 'Settings', permission: 'settings.write' },
        ]
    },
];

/** Icons named in academy-categories/config.ts sidebars (category-only modules). */
const CATEGORY_NAV_ICONS: Record<string, React.ElementType> = {
    ShieldCheck, Trophy, MapPin, QrCode, Star, Award, Package, Sparkles, Video, Clock, Image: ImageIcon, Shield, FileCheck,
};

/** Event the Topbar's menu button dispatches to open the sidebar drawer on small screens. */
export const SIDEBAR_TOGGLE_EVENT = 'cs:toggle-sidebar';

export default function Sidebar() {
    const [collapsedPref, setCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const pathname = usePathname();
    // The drawer always shows full labels, whatever the desktop collapse preference
    const collapsed = collapsedPref && !mobileOpen;

    useEffect(() => {
        const toggle = () => setMobileOpen(o => !o);
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileOpen(false); };
        window.addEventListener(SIDEBAR_TOGGLE_EVENT, toggle);
        window.addEventListener('keydown', onKey);
        return () => { window.removeEventListener(SIDEBAR_TOGGLE_EVENT, toggle); window.removeEventListener('keydown', onKey); };
    }, []);

    const router = useRouter();
    const session = useSession();
    const { workspace } = useWorkspace();
    const { config } = useAcademyCategory();
    const L = useLabels();
    const navLabelMap: Record<string, string> = {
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
        '/dashboard/advisory-requests': 'Parent Requests',
        '/dashboard/achievements': L.navAchievements,
        '/dashboard/staff': L.navStaff,
        '/dashboard/reports': L.navReports,
        '/dashboard/settings': L.navSettings,
    };
    const logoUrl = workspace?.organization.branding.logoUrl;
    const branchScoped = !!session?.session.branchId;
    const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
    const [pendingHref, setPendingHref] = useState<string | null>(null);

    useEffect(() => {
        setPendingHref(null);
    }, [pathname]);

    const switchAcademy = async (tenantId: string | null) => {
        const next = await api<SessionState>('/auth/switch', { method: 'POST', body: JSON.stringify({ tenantId }) });
        saveSession({ ...next, selectedBranchId: null });
        router.push(homePath(next));
    };

    const handleSignOutConfirm = () => {
        setShowLogoutConfirm(false);
        clearSession();
        router.replace('/login');
    };

    // The academy type's own modules (e.g. Sports: Memberships, Teams & Matches, Facility Booking…), from its config,
    // placed after the core group. Core routes are listed once, in the fixed groups below.
    const coreHrefs = new Set(navGroups.flatMap(g => g.items.map(i => i.href)));
    const categoryGroups = config.sidebar
        .map(g => ({
            label: g.label,
            items: g.items
                .filter(i => i.route.startsWith('/dashboard/') && !coreHrefs.has(i.route) && !i.hidden)
                .map(i => ({ href: i.route, icon: CATEGORY_NAV_ICONS[i.icon] ?? Sparkles, label: i.label, permission: routePermission(i.route) ?? 'academics.read' })),
        }))
        .filter(g => g.items.length > 0);
    const menuGroups = [navGroups[0], ...categoryGroups, ...navGroups.slice(1)];

    const academies = session?.memberships.filter(m => m.role !== 'Guardian') ?? [];
    const canSwitchAcademy = session?.session.role !== 'Instructor'
        && Boolean(session && (academies.length > 1 || session.user.isPlatformAdmin));

    return (
        <>
            <style>{SIDEBAR_CSS}</style>
            {mobileOpen && <div className="cs-sidebar-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />}
            <aside className={`cs-sidebar${mobileOpen ? ' is-open' : ''}`} style={{
                width: collapsed ? '72px' : '232px',
                background: 'var(--cs-surface)',
                borderRight: '1px solid var(--cs-border)',
                display: 'flex',
                flexDirection: 'column',
                transition: 'width 0.3s ease',
                flexShrink: 0,
                position: 'relative',
                zIndex: 10,
            }}>
                {/* Mobile close bar */}
                <div className="cs-sidebar-close-wrap" style={{
                    padding: '12px 16px 4px',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                }}>
                    <button type="button" className="cs-sidebar-close" onClick={() => setMobileOpen(false)} aria-label="Close menu">
                        <X size={18} />
                    </button>
                </div>

                {/* Academy & branch context (the branch view is chosen on the Branches page) */}
                {!collapsed && session && canSwitchAcademy && (
                    <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--cs-border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {(academies.length > 1 || session.user.isPlatformAdmin) && (
                            <select className="cs-input" style={{ fontSize: '12px', padding: '6px 8px' }} aria-label="Academy"
                                value={session.session.tenantId ?? ''} onChange={e => switchAcademy(e.target.value || null)}>
                                {academies.map(m => <option key={m.tenantId} value={m.tenantId}>{m.tenantName}</option>)}
                                {session.user.isPlatformAdmin && !academies.some(m => m.tenantId === session.session.tenantId) && session.session.tenantId && (
                                    <option value={session.session.tenantId}>{session.session.tenantName}</option>
                                )}
                                {session.user.isPlatformAdmin && <option value="">← Platform console</option>}
                            </select>
                        )}
                    </div>
                )}

                {/* Nav */}
                <nav className="no-scrollbar" style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: '12px 10px' }}>
                    {menuGroups.map(group => {
                        const role = session?.session.role ?? '';
                        const items = group.items.filter(item => can(session, item.permission) && !('hideFor' in item && (item.hideFor as string[] | undefined)?.includes(role)) && !routeHiddenForRole(item.href, role));
                        if (items.length === 0) return null;
                        return (
                            <div key={group.label} style={{ marginBottom: '8px' }}>
                                {!collapsed && (
                                    <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--cs-text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', padding: '6px 8px', marginTop: '8px' }}>
                                        {group.label}
                                    </div>
                                )}
                                {items.map(item => {
                                    const active = (pendingHref ?? pathname) === item.href;
                                    const label = navLabelMap[item.href] ?? item.label;
                                    return (
                                        <Link
                                            key={item.href}
                                            href={item.href}
                                            prefetch={true}
                                            onMouseEnter={() => router.prefetch(item.href)}
                                            onFocus={() => router.prefetch(item.href)}
                                            onClick={() => {
                                                if (pathname !== item.href) setPendingHref(item.href);
                                                setMobileOpen(false);
                                            }}
                                            style={{ textDecoration: 'none' }}
                                        >
                                            <div className={`sidebar-link${active ? ' active' : ''}`} style={collapsed ? { justifyContent: 'center', padding: '12px' } : {}}>
                                                <item.icon size={18} style={{ flexShrink: 0 }} />
                                                {!collapsed && <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>}
                                                <LinkPending />
                                            </div>
                                        </Link>
                                    );
                                })}
                            </div>
                        );
                    })}
                </nav>

                {/* Bottom */}
                <div style={{ borderTop: '1px solid var(--cs-border)', padding: '8px 10px' }}>
                    {!collapsed && branchScoped && session && (
                        <div style={{ padding: '4px 14px 0', fontSize: '14px', fontWeight: 600, color: 'var(--cs-text-secondary)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <Building2 size={18} /> {workspace?.branches.find(b => b.branchId === session.session.branchId)?.name ?? 'Your branch'}
                        </div>
                    )}
                    {session?.user.isPlatformAdmin && (
                        <Link href="/admin" onClick={() => setMobileOpen(false)} style={{ textDecoration: 'none' }}>
                            <div className="sidebar-link" style={collapsed ? { justifyContent: 'center', padding: '12px' } : {}}>
                                <ShieldCheck size={18} />
                                {!collapsed && <span>Platform Admin</span>}
                            </div>
                        </Link>
                    )}
                    <button
                        type="button"
                        onClick={() => setShowLogoutConfirm(true)}
                        className="sidebar-link"
                        style={{ width: '100%', border: 'none', background: 'none', cursor: 'pointer', ...(collapsed ? { justifyContent: 'center', padding: '12px' } : {}) }}
                    >
                        <LogOut size={18} />
                        {!collapsed && <span>Sign Out</span>}
                    </button>
                </div>
                <button
                    className="cs-sidebar-collapse"
                    onClick={() => setCollapsed(!collapsedPref)}
                    aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                    style={{
                        position: 'absolute',
                        right: '-14px',
                        top: '18px',
                        width: 28,
                        height: 28,
                        borderRadius: '50%',
                        background: 'var(--cs-surface-2)',
                        border: '1px solid var(--cs-border-strong)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--cs-text-secondary)',
                        transition: 'all 0.2s',
                        zIndex: 11,
                    }}
                >
                    {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
                </button>
            </aside>

            <LogoutConfirmationModal
                isOpen={showLogoutConfirm}
                onClose={() => setShowLogoutConfirm(false)}
                onConfirm={handleSignOutConfirm}
                userName={session?.user.fullName}
                userEmail={session?.user.email}
            />
        </>
    );
}

const SIDEBAR_CSS = `
.cs-sidebar-close-wrap { display: none; }
.cs-sidebar-close { display: none; }
/* Desktop: the Sidebar fills the height under the header and never moves; only its menu list scrolls (Sign Out stays at the bottom) */
@media (min-width: 1024px) {
  .cs-sidebar { min-height: 0; }
}
@media (max-width: 1023px) {
  .cs-sidebar-close-wrap { display: flex; }
  .cs-sidebar {
    position: fixed !important; top: 0; left: 0; bottom: 0; height: 100dvh; min-height: 0 !important;
    width: min(280px, 86vw) !important; z-index: 70 !important;
    transform: translateX(-100%); transition: transform 0.28s ease !important;
    box-shadow: 0 0 0 rgba(0,0,0,0);
  }
  .cs-sidebar.is-open { transform: translateX(0); box-shadow: 0 24px 60px -12px rgba(15,23,42,0.45); }
  .cs-sidebar-collapse { display: none !important; }
  .cs-sidebar-close {
    display: inline-flex; margin-left: auto; width: 34px; height: 34px; flex-shrink: 0; border-radius: 10px;
    border: 1px solid var(--cs-border); background: var(--cs-surface-2); color: var(--cs-text-secondary);
    align-items: center; justify-content: center; cursor: pointer;
  }
  .cs-sidebar-backdrop { position: fixed; inset: 0; z-index: 69; background: rgba(15,23,42,0.45); backdrop-filter: blur(2px); }
}
@media (prefers-reduced-motion: reduce) {
  .cs-sidebar { transition: none !important; }
}
`;

/** Shows at once that a menu click registered, until the page opens (styled by .sidebar-link:has(.sidebar-pending)). */
function LinkPending() {
    const { pending } = useLinkStatus();
    return pending ? <span className="sidebar-pending" role="status" aria-label="Opening" /> : null;
}
