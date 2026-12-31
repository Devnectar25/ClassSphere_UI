'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { can, homePath, useSession } from '@/lib/session';
import { routeHiddenForRole, routePermission } from '@/lib/route-permissions';
import { routeTurnedOffForRole, usePageAccess } from '@/lib/page-access';

/**
 * Renders a dashboard page only when the signed-in role has the permission that route needs
 * (see ROUTE_PERMISSIONS). The dashboard home sends such users to their own landing page instead.
 */
export default function RoutePermissionGuard({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const session = useSession();
    const permission = routePermission(pathname);
    const pageAccess = usePageAccess();
    // Pages the academy owner turned off for this role on Role & Page Access are refused too (QA O-1)
    const allowed = (!permission || can(session, permission)) && !routeHiddenForRole(pathname, session?.session.role)
        && !routeTurnedOffForRole(pathname, session?.session.role, pageAccess);
    const isHome = pathname.replace(/\/+$/, '') === '/dashboard';
    const home = session ? homePath(session) : '/login';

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
                    Your role does not include this section. Ask your academy admin if you need access.
                </p>
                <Link href={home} className="btn-primary">Go to my home page</Link>
            </div>
        </div>
    );
}
