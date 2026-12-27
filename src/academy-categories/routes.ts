import type { CategoryKey } from './config';

export const PATH_TO_SECTION: Record<string, string> = {
    '/dashboard': 'dashboard',
    '/dashboard/branches': 'branches',
    '/dashboard/courses': 'programs',
    '/dashboard/batches': 'sessions',
    '/dashboard/students': 'students',
    '/dashboard/guardians': 'guardians',
    '/dashboard/staff': 'instructors',
    '/dashboard/attendance': 'attendance',
    '/dashboard/fees': 'fees',
    '/dashboard/invoices': 'invoices',
    '/dashboard/payments': 'invoices',
    '/dashboard/reports': 'reports',
    '/dashboard/settings': 'settings',
    '/dashboard/certificates': 'certificates',
    '/dashboard/achievements': 'certificates',
    '/dashboard/notices': 'events',
    '/dashboard/tests': 'progress',
    '/dashboard/id-cards': 'students',
    // Sports
    '/dashboard/memberships': 'memberships',
    '/dashboard/teams-matches': 'teams-matches',
    '/dashboard/facility-booking': 'facility-booking',
    '/dashboard/skill-assessments': 'skill-assessments',
    '/dashboard/tournaments': 'tournaments',
    '/dashboard/equipment': 'equipment',
    // Karate
    '/dashboard/belt-ranks': 'belt-ranks',
    '/dashboard/belt-grading': 'belt-grading',
    '/dashboard/uniforms': 'uniforms',
    // Dance
    '/dashboard/performances': 'performances',
    '/dashboard/video-assignments': 'video-assignments',
    '/dashboard/grade-exams': 'grade-exams',
    '/dashboard/costumes': 'costumes',
    // Music
    '/dashboard/practice-log': 'practice-log',
    '/dashboard/recitals': 'recitals',
    '/dashboard/instrument-rental': 'instrument-rental',
    // Creative
    '/dashboard/portfolio': 'portfolio',
    '/dashboard/exhibitions': 'exhibitions',
    '/dashboard/material-kits': 'material-kits',
};

export function resolveSectionFromPath(pathname: string | null, _category: CategoryKey): string {
    if (!pathname) return 'dashboard';
    if (PATH_TO_SECTION[pathname]) return PATH_TO_SECTION[pathname];
    if (pathname.startsWith('/dashboard/courses/')) return 'programDetail';
    if (pathname.startsWith('/dashboard/students/')) return 'studentDetail';
    const slug = pathname.replace(/^\/dashboard\/?/, '').split('/')[0];
    return slug || 'dashboard';
}
