/**
 * Permission each academy dashboard route needs. The backend still enforces every API call; this keeps the UI from
 * showing pages (and their read data) that the signed-in role is not meant to use, even when opened by URL.
 * Routes not listed here (notifications) are open to any academy member.
 */
export const ROUTE_PERMISSIONS: ReadonlyArray<{ prefix: string; permission: string; exact?: boolean }> = [
    { prefix: '/dashboard', permission: 'reports.read', exact: true },
    { prefix: '/dashboard/branches', permission: 'staff.read' },
    { prefix: '/dashboard/staff', permission: 'staff.read' },
    { prefix: '/dashboard/settings', permission: 'settings.write' },
    { prefix: '/dashboard/reports', permission: 'reports.read' },
    { prefix: '/dashboard/students', permission: 'students.read' },
    { prefix: '/dashboard/id-cards', permission: 'students.read' },
    { prefix: '/dashboard/welcome-kits', permission: 'students.read' },
    { prefix: '/dashboard/guardians', permission: 'guardians.read' },
    { prefix: '/dashboard/fees', permission: 'billing.read' },
    { prefix: '/dashboard/invoices', permission: 'billing.read' },
    { prefix: '/dashboard/payments', permission: 'billing.read' },
    { prefix: '/dashboard/expenses', permission: 'expenses.read' },
    { prefix: '/dashboard/salaries', permission: 'payroll.read' },
    { prefix: '/dashboard/courses', permission: 'academics.read' },
    { prefix: '/dashboard/batches', permission: 'academics.read' },
    { prefix: '/dashboard/attendance', permission: 'academics.read' },
    { prefix: '/dashboard/tests', permission: 'academics.read' },
    { prefix: '/dashboard/notices', permission: 'academics.read' },
    { prefix: '/dashboard/advisory-requests', permission: 'academics.read' },
    { prefix: '/dashboard/achievements', permission: 'academics.read' },
    // Category modules (same read permission as their APIs)
    { prefix: '/dashboard/memberships', permission: 'students.read' },
    ...['teams-matches', 'facility-booking', 'skill-assessments', 'tournaments', 'equipment', 'uniforms', 'costumes', 'instrument-rental',
        'material-kits', 'belt-grading', 'belt-ranks', 'grade-exams', 'recitals', 'performances', 'exhibitions', 'practice-log',
        'video-assignments', 'portfolio', 'certificates']
        .map(slug => ({ prefix: `/dashboard/${slug}`, permission: 'academics.read' })),
];

/** Permission required for a pathname, or null when the route is open to every academy member. */
export function routePermission(pathname: string): string | null {
    const path = pathname.replace(/\/+$/, '') || '/';
    const match = ROUTE_PERMISSIONS.find(r => (r.exact ? path === r.prefix : path === r.prefix || path.startsWith(`${r.prefix}/`)));
    return match?.permission ?? null;
}
