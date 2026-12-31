/**
 * Which notifications belong to which page. The bell on a module page shows (and counts) only that page's modules;
 * pages not listed here (the dashboard home, Notifications, Reports, Settings…) show every notification.
 */

export const MODULE_LABELS: Record<string, string> = {
    branches: 'Branches',
    courses: 'Programs',
    batches: 'Batches',
    students: 'Students',
    guardians: 'Guardians',
    id_cards: 'ID Cards',
    fees: 'Fees',
    invoices: 'Invoices',
    payments: 'Payments',
    attendance: 'Attendance',
    tests: 'Tests & Results',
    notices: 'Notice & Events',
    welcome_kits: 'Welcome Kit',
    advisory: 'Meeting Requests',
    memberships: 'Memberships',
    teams: 'Teams',
    matches: 'Matches',
    tournaments: 'Tournaments',
    events: 'Events',
    facilities: 'Facility Booking',
    assessments: 'Skill Assessments',
    equipment: 'Equipment',
    expenses: 'Expenses',
    payroll: 'Payroll',
    staff: 'Users & Roles',
    achievements: 'Achievements',
    system: 'System',
};

export interface PageScope {
    /** Shown in the bell's heading, e.g. "Programs notifications" */
    label: string;
    modules: string[];
}

const PAGE_SCOPES: Array<[prefix: string, scope: PageScope]> = [
    ['/dashboard/courses', { label: 'Programs', modules: ['courses', 'batches'] }],
    ['/dashboard/batches', { label: 'Batches', modules: ['batches'] }],
    ['/dashboard/students', { label: 'Students', modules: ['students'] }],
    ['/dashboard/guardians', { label: 'Guardians', modules: ['guardians'] }],
    ['/dashboard/id-cards', { label: 'ID Cards', modules: ['id_cards'] }],
    ['/dashboard/branches', { label: 'Branches', modules: ['branches'] }],
    ['/dashboard/fees', { label: 'Dues', modules: ['fees', 'payments'] }],
    ['/dashboard/invoices', { label: 'Invoice', modules: ['invoices', 'payments'] }],
    ['/dashboard/payments', { label: 'Payments', modules: ['payments'] }],
    ['/dashboard/expenses', { label: 'Expenses', modules: ['expenses'] }],
    ['/dashboard/salaries', { label: 'Staff Salaries', modules: ['payroll'] }],
    ['/dashboard/attendance', { label: 'Attendance', modules: ['attendance'] }],
    ['/dashboard/tests', { label: 'Assessments', modules: ['tests'] }],
    ['/dashboard/notices', { label: 'Notices & Events', modules: ['notices'] }],
    ['/dashboard/advisory-requests', { label: 'Parent Requests', modules: ['advisory', 'attendance'] }],
    ['/dashboard/achievements', { label: 'Achievements', modules: ['achievements'] }],
    ['/dashboard/welcome-kits', { label: 'Welcome Kits', modules: ['welcome_kits'] }],
    ['/dashboard/staff', { label: 'Users & Roles', modules: ['staff'] }],
    ['/dashboard/memberships', { label: 'Memberships', modules: ['memberships'] }],
    ['/dashboard/teams-matches', { label: 'Teams & Matches', modules: ['teams', 'matches'] }],
    ['/dashboard/tournaments', { label: 'Tournaments & Matches', modules: ['tournaments', 'teams', 'matches'] }],
    ['/dashboard/facility-booking', { label: 'Facility Booking', modules: ['facilities'] }],
    ['/dashboard/skill-assessments', { label: 'Skill Assessments', modules: ['assessments'] }],
    ['/dashboard/equipment', { label: 'Equipment', modules: ['equipment'] }],
    ['/dashboard/uniforms', { label: 'Uniforms', modules: ['equipment'] }],
    ['/dashboard/costumes', { label: 'Costumes', modules: ['equipment'] }],
    ['/dashboard/instrument-rental', { label: 'Instruments', modules: ['equipment'] }],
    ['/dashboard/material-kits', { label: 'Material Kits', modules: ['equipment'] }],
    ['/dashboard/performances', { label: 'Performances', modules: ['events'] }],
    ['/dashboard/recitals', { label: 'Performances', modules: ['events'] }],
    ['/dashboard/exhibitions', { label: 'Exhibitions', modules: ['events'] }],
    ['/dashboard/belt-grading', { label: 'Gradings', modules: ['events'] }],
];

/** The page's own notifications, or null where the bell shows everything. */
export function scopeForPath(pathname: string | null | undefined): PageScope | null {
    if (!pathname) return null;
    for (const [prefix, scope] of PAGE_SCOPES) {
        if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return scope;
    }
    return null;
}

/** A label for a module list, as the Notifications page filter shows it ("Teams, Matches"). */
export function modulesLabel(csv: string) {
    const scope = PAGE_SCOPES.find(([, s]) => s.modules.join(',') === csv)?.[1];
    return scope ? scope.label : csv.split(',').map(m => MODULE_LABELS[m] ?? m).join(', ');
}

export function notificationTime(dateString: string) {
    const d = new Date(dateString);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
}
