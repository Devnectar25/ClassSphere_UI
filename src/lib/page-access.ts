'use client';
import { useApi } from '@/lib/api';
import { useSession } from '@/lib/session';

/**
 * Role & Page Access saved by the academy owner (GET /page-access): pages lowered to "View only" or turned off for a role.
 * The API enforces it; the web app hides turned-off pages from the menu and refuses them by direct URL (QA O-1).
 */
export type PageAccessMap = Record<string, Record<string, 'full' | 'read' | 'none'>>;

const RESTRICTABLE = ['BranchManager', 'Finance', 'Instructor', 'Staff'];

/** The academy's saved restrictions, fetched only for the roles they can apply to. */
export function usePageAccess(): PageAccessMap | undefined {
    const session = useSession();
    const role = session?.session.role ?? '';
    const { data } = useApi<{ access: PageAccessMap }>(RESTRICTABLE.includes(role) ? '/page-access' : null);
    return data?.access;
}

/** Whether the owner turned this page (or the section it belongs to) off for the role. */
export function routeTurnedOffForRole(pathname: string, role: string | null | undefined, access: PageAccessMap | undefined): boolean {
    if (!role || !access?.[role]) return false;
    const path = pathname.replace(/\/+$/, '') || '/';
    return Object.entries(access[role]).some(([page, level]) => level === 'none' && (path === page || (page !== '/dashboard' && path.startsWith(`${page}/`))));
}
