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
    { prefix: '/dashboard/finance', permission: 'reports.read' },
    { prefix: '/dashboard/fees', permission: 'billing.read' },
    { prefix: '/dashboard/invoices', permission: 'billing.read' },
    { prefix: '/dashboard/payments', permission: 'billing.read' },
    { prefix: '/dashboard/expenses', permission: 'expenses.read' },
    { prefix: '/dashboard/salaries', permission: 'payroll.read' },
    { prefix: '/dashboard/courses', permission: 'academics.read' },
    { prefix: '/dashboard/batches', permission: 'academics.read' },
    { prefix: '/dashboard/attendance', permission: 'academics.read' },
    { prefix: '/dashboard/my-attendance', permission: 'academics.read' },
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

/**
 * Pages hidden from a role even though it holds the read permission, because the role cannot do that page's work
 * (Staff panel audit, QA 2026-12-24): Finance does not grade tests, answer parent requests, record achievements or issue
 * ID cards; teachers do not issue welcome kits or ID cards; the front desk does not grade tests. The API still enforces
 * every action; this keeps the menu to what each role uses, and the page is refused by direct URL too.
 */
/** Score and grading pages of the academy types (Skill Assessments, Belt Grading, Grade Exams, Practice Log, …). */
const GRADING_ROUTES = ['skill-assessments', 'belt-grading', 'grade-exams', 'practice-log', 'video-assignments', 'portfolio'].map(s => `/dashboard/${s}`);

// The API refuses the same roles (ClassSphere_api/src/lib/api/hidden-pages.ts): keep both lists in step
const ROLE_HIDDEN_ROUTES: Record<string, string[]> = {
    // Finance does not issue welcome kits either (QA-A-19)
    Finance: ['/dashboard/tests', ...GRADING_ROUTES, '/dashboard/advisory-requests', '/dashboard/achievements', '/dashboard/id-cards', '/dashboard/welcome-kits'],
    Instructor: ['/dashboard/welcome-kits', '/dashboard/id-cards'],
    Staff: ['/dashboard/tests', ...GRADING_ROUTES],
};

/** Whether the page is hidden from this role (see ROLE_HIDDEN_ROUTES). */
export function routeHiddenForRole(pathname: string, role: string | null | undefined): boolean {
    if (!role) return false;
    const path = pathname.replace(/\/+$/, '') || '/';
    return (ROLE_HIDDEN_ROUTES[role] ?? []).some(p => path === p || path.startsWith(`${p}/`));
}
