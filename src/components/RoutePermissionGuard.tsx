'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { can, homePath, useSession } from '@/lib/session';
import { routeHiddenForRole, routePermission } from '@/lib/route-permissions';
import { routeTurnedOffForRole, usePageAccess } from '@/lib/page-access';

/** Where to land when the usual home page is turned off for the role on Role & Page Access, in this order (owner QA O-24). */
const HOME_FALLBACKS = ['/dashboard', '/dashboard/students', '/dashboard/attendance', '/dashboard/batches', '/dashboard/courses',
    '/dashboard/fees', '/dashboard/invoices', '/dashboard/finance', '/dashboard/notices', '/dashboard/notifications'];

/**
 * Renders a dashboard page only when the signed-in role has the permission that route needs
 * (see ROUTE_PERMISSIONS). The dashboard home sends such users to their own landing page instead.
 */
export default function RoutePermissionGuard({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const session = useSession();
    const pageAccess = usePageAccess();
    // Pages the academy owner turned off for this role on Role & Page Access are refused too (QA O-1)
    const role = session?.session.role;
    const usable = (path: string) => {
        const needs = routePermission(path);
        return (!needs || can(session, needs)) && !routeHiddenForRole(path, role) && !routeTurnedOffForRole(path, role, pageAccess);
    };
    const allowed = usable(pathname);
    const turnedOff = routeTurnedOffForRole(pathname, role, pageAccess);
    const isHome = pathname.replace(/\/+$/, '') === '/dashboard';
    const usualHome = session ? homePath(session) : '/login';
    const home = !session || usable(usualHome) ? usualHome : HOME_FALLBACKS.find(usable) ?? '/dashboard/notifications';

    useEffect(() => {
        if (!allowed && isHome && home !== '/dashboard') router.replace(home);
    }, [allowed, isHome, home, router]);

    if (allowed) return <>{children}</>;
    if (isHome && home !== '/dashboard') return null;
    return (
        <div style={{ padding: '64px 24px', display: 'flex', justifyContent: 'center' }}>
            <div className="cs-card" style={{ maxWidth: '440px', padding: '32px', textAlign: 'center' }}>
                <ShieldAlert size={36} style={{ color: 'var(--cs-danger)', marginBottom: '12px' }} aria-hidden="true" />
                <h1 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '8px' }}>You don&apos;t have access to this page</h1>
                <p style={{ fontSize: '14px', color: 'var(--cs-text-muted)', marginBottom: '20px' }}>
                    {turnedOff
                        ? 'Your academy has turned off this page for your role. Ask your academy admin if you need access.'
                        : 'Your role does not include this section. Ask your academy admin if you need access.'}
                </p>
                <Link href={home} className="btn-primary">Go to my home page</Link>
            </div>
        </div>
    );
}
