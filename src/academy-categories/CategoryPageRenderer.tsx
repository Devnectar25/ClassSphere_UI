'use client';

import type { CategoryKey } from './config';
import type { NonTuitionCategory } from '@/mocks/types';
import { resolveSectionFromPath } from './routes';
import CategoryDashboard from './pages/CategoryDashboard';
import GenericCategoryPage from './components/GenericCategoryPage';

const SECTION_TO_DATA_KEY: Record<string, string> = {
    sessions: 'batches',
    instructors: 'staff',
    'teams-matches': 'teamsMatches',
    'facility-booking': 'facilityBooking',
    'skill-assessments': 'skillAssessments',
    'belt-ranks': 'beltRanks',
    'belt-grading': 'beltGrading',
    'video-assignments': 'videoAssignments',
    'grade-exams': 'gradeExams',
    'practice-log': 'practiceLog',
    'instrument-rental': 'instrumentRental',
    'material-kits': 'materialKits',
};

export default function CategoryPageRenderer({
    category,
    pathname,
}: {
    category: CategoryKey;
    pathname: string | null;
}) {
    if (category === 'tuition') return null;

    const resolved = resolveSectionFromPath(pathname, category);

    if (resolved === 'dashboard') {
        return <CategoryDashboard />;
    }

    if (resolved === 'programDetail') {
        const id = pathname?.split('/').pop();
        return (
            <GenericCategoryPage
                category={category as NonTuitionCategory}
                section="programs"
                initialDetailId={id}
            />
        );
    }

    if (resolved === 'studentDetail') {
        const id = pathname?.split('/').pop();
        return (
            <GenericCategoryPage
                category={category as NonTuitionCategory}
                section="students"
                initialDetailId={id}
            />
        );
    }

    const sectionKey = SECTION_TO_DATA_KEY[resolved] ?? resolved;

    return (
        <GenericCategoryPage
            category={category as NonTuitionCategory}
            section={sectionKey}
        />
    );
}
